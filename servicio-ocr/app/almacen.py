"""Almacén local de escaneos. Guarda cada página tal como llegó (el original) y sus versiones derivadas.

Reglas:
- El original se escribe una sola vez y se marca de solo lectura. Nunca se modifica ni se reemplaza.
- Cada original y cada versión (limpia, corregida) tiene su hash SHA-256. Antes de usar un original se
  comprueba que su hash sigue siendo el que se guardó: si cambió, se rechaza con un mensaje claro.
- Todo queda en una carpeta de esta máquina (`OCR_ALMACEN`). Nada sale de ella.

Estructura (un documento puede tener varios escaneos; el último es el vigente):

    <raíz>/<documento>/actual.json          qué escaneo es el vigente
    <raíz>/<documento>/e1/escaneo.json      archivo, hash, páginas
    <raíz>/<documento>/e1/archivo.pdf       el archivo subido, tal cual (si era un PDF)
    <raíz>/<documento>/e1/p0001/original.png|jpg|…
    <raíz>/<documento>/e1/p0001/limpia.png
    <raíz>/<documento>/e1/p0001/corregida.png     solo si se corrigió a mano
    <raíz>/<documento>/e1/p0001/pagina.json       métricas, hashes y registro de correcciones
"""

import hashlib
import json
import os
import re
import shutil
import stat
import threading
from datetime import datetime
from pathlib import Path

import cv2
import numpy as np
import pypdfium2

from . import configuracion, errores
from .limpieza import ResultadoLimpieza, limpiar_imagen
from .pdf import BLOQUEO_PDFIUM

ID_VALIDO = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")
VERSIONES = ("original", "limpia", "corregida", "actual")
EXTENSIONES = {"image/png": "png", "image/jpeg": "jpg", "image/tiff": "tif", "image/bmp": "bmp"}


def sha256(contenido: bytes) -> str:
    return hashlib.sha256(contenido).hexdigest()


def _codificar_png(imagen: np.ndarray) -> bytes:
    ok, datos = cv2.imencode(".png", imagen, [cv2.IMWRITE_PNG_COMPRESSION, 3])
    if not ok:
        raise errores.ErrorOcr("error_interno", "No se pudo guardar la imagen.", 500)
    return datos.tobytes()


def _escribir_atomico(ruta: Path, contenido: bytes) -> None:
    temporal = ruta.with_name(ruta.name + ".tmp")
    temporal.write_bytes(contenido)
    os.replace(temporal, ruta)


def _escribir_original(ruta: Path, contenido: bytes) -> None:
    """Se escribe una vez ('x' falla si ya existe) y queda de solo lectura."""
    with open(ruta, "xb") as archivo:
        archivo.write(contenido)
    os.chmod(ruta, stat.S_IREAD)


def _extension(contenido: bytes) -> str:
    if contenido[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if contenido[:3] == b"\xff\xd8\xff":
        return "jpg"
    if contenido[:4] in (b"II*\x00", b"MM\x00*"):
        return "tif"
    if contenido[:2] == b"BM":
        return "bmp"
    return "png"


def _validar_id(valor: str, nombre: str = "El documento") -> str:
    if not ID_VALIDO.match(valor or ""):
        raise errores.ErrorOcr(
            "id_invalido", f"{nombre} no tiene un identificador válido. Usa letras, números, guion o guion bajo.", 422
        )
    return valor


def _decodificar(contenido: bytes) -> np.ndarray:
    imagen = cv2.imdecode(np.frombuffer(contenido, dtype=np.uint8), cv2.IMREAD_COLOR)
    if imagen is None:
        raise errores.archivo_ilegible()
    if imagen.shape[0] * imagen.shape[1] > configuracion.PIXELES_MAXIMOS:
        raise errores.ErrorOcr("imagen_muy_grande", "La imagen es demasiado grande para limpiarla en este equipo.", 413)
    return imagen


class Almacen:
    def __init__(self, raiz: Path) -> None:
        self.raiz = Path(raiz)  # Se crea al guardar el primer escaneo.
        self._candados: dict[str, threading.Lock] = {}
        self._candado_general = threading.Lock()

    # ------------------------------------------------------------ rutas

    def _candado(self, documento: str) -> threading.Lock:
        with self._candado_general:
            return self._candados.setdefault(documento, threading.Lock())

    def _carpeta_documento(self, documento: str) -> Path:
        return self.raiz / _validar_id(documento)

    def _numero_vigente(self, documento: str) -> int | None:
        marca = self._carpeta_documento(documento) / "actual.json"
        if not marca.is_file():
            return None
        return int(json.loads(marca.read_text(encoding="utf-8"))["escaneo"])

    def _carpeta_escaneo(self, documento: str, numero: int | None = None) -> Path:
        numero = numero or self._numero_vigente(documento)
        if numero is None:
            raise errores.ErrorOcr("escaneo_no_existe", "Este documento todavía no tiene un escaneo subido.", 404)
        return self._carpeta_documento(documento) / f"e{numero}"

    def _manifiesto(self, documento: str) -> dict:
        ruta = self._carpeta_escaneo(documento) / "escaneo.json"
        return json.loads(ruta.read_text(encoding="utf-8"))

    def _carpeta_pagina(self, documento: str, indice: int) -> Path:
        manifiesto = self._manifiesto(documento)
        if not 1 <= indice <= manifiesto["totalPaginas"]:
            raise errores.ErrorOcr(
                "pagina_no_existe", f"El escaneo tiene {manifiesto['totalPaginas']} páginas; no existe la página {indice}.", 404
            )
        return self._carpeta_escaneo(documento) / f"p{indice:04d}"

    # ------------------------------------------------------------ ingreso del escaneo

    def subir_escaneo(self, documento: str, archivos: list[tuple[str, bytes]]) -> dict:
        """Guarda el archivo subido (PDF o imágenes) y devuelve el escaneo. No procesa nada todavía.

        Subir el mismo archivo otra vez devuelve el escaneo que ya existe. Subir otro distinto crea un escaneo nuevo
        y deja el anterior intacto.
        """
        _validar_id(documento)
        if not archivos:
            raise errores.archivo_vacio()
        total_bytes = sum(len(c) for _, c in archivos)
        if total_bytes == 0:
            raise errores.archivo_vacio()
        if total_bytes > configuracion.ESCANEO_MAXIMO_BYTES:
            raise errores.archivo_muy_grande(configuracion.ESCANEO_MAXIMO_MB)
        hash_archivo = sha256(b"".join(sha256(c).encode() for _, c in archivos))

        with self._candado(documento):
            vigente = self._numero_vigente(documento)
            if vigente is not None:
                existente = json.loads((self._carpeta_escaneo(documento, vigente) / "escaneo.json").read_text(encoding="utf-8"))
                if existente["hashArchivo"] == hash_archivo:
                    return existente
            numero = (vigente or 0) + 1

            # Primero se valida todo, sin escribir nada: un archivo ilegible no debe dejar una carpeta a medias.
            if len(archivos) == 1 and archivos[0][1][:5] == b"%PDF-":
                nombre, contenido = archivos[0]
                total = self._contar_paginas_pdf(contenido)
                tipo, imagenes = "pdf", []
                origen = [{"indice": i, "archivo": "archivo.pdf"} for i in range(1, total + 1)]
            else:
                tipo, origen, nombre, imagenes = "imagenes", [], ", ".join(n for n, _ in archivos), []
                for nombre_archivo, contenido in archivos:
                    for pagina in self._paginas_de_imagenes(contenido):
                        imagenes.append(pagina)
                        origen.append({"indice": len(imagenes), "archivo": nombre_archivo})
                total = len(imagenes)
            if total > configuracion.ESCANEO_PAGINAS_MAXIMAS:
                raise errores.ErrorOcr(
                    "demasiadas_paginas",
                    f"El escaneo tiene {total} páginas y el límite es {configuracion.ESCANEO_PAGINAS_MAXIMAS}.",
                )

            carpeta = self._carpeta_documento(documento) / f"e{numero}"
            try:
                carpeta.mkdir(parents=True)
                if tipo == "pdf":
                    _escribir_original(carpeta / "archivo.pdf", archivos[0][1])
                for indice, (extension, bytes_original) in enumerate(imagenes, 1):
                    carpeta_pagina = carpeta / f"p{indice:04d}"
                    carpeta_pagina.mkdir()
                    _escribir_original(carpeta_pagina / f"original.{extension}", bytes_original)
                manifiesto = {
                    "version": 1,
                    "documentoId": documento,
                    "escaneo": numero,
                    "nombreArchivo": nombre,
                    "tipo": tipo,
                    "hashArchivo": hash_archivo,
                    "totalPaginas": total,
                    "creado": datetime.now().isoformat(timespec="seconds"),
                    "paginas": origen,
                }
                _escribir_atomico(carpeta / "escaneo.json", json.dumps(manifiesto, ensure_ascii=False, indent=1).encode("utf-8"))
                _escribir_atomico(self._carpeta_documento(documento) / "actual.json", json.dumps({"escaneo": numero}).encode("utf-8"))
            except BaseException:
                self._borrar_incompleto(carpeta)
                raise
            return manifiesto

    @staticmethod
    def _borrar_incompleto(carpeta: Path) -> None:
        """Quita un escaneo que no se terminó de guardar. Los originales son de solo lectura: se habilitan para borrarlos."""

        def habilitar(funcion, ruta, _):
            os.chmod(ruta, stat.S_IWRITE | stat.S_IREAD)
            funcion(ruta)

        shutil.rmtree(carpeta, onerror=habilitar)

    @staticmethod
    def _contar_paginas_pdf(contenido: bytes) -> int:
        with BLOQUEO_PDFIUM:
            try:
                pdf = pypdfium2.PdfDocument(contenido)
            except pypdfium2.PdfiumError as error:
                if "password" in str(error).lower():
                    raise errores.archivo_ilegible("El PDF está protegido con contraseña.") from error
                raise errores.archivo_ilegible("El PDF está dañado.") from error
            try:
                total = len(pdf)
            finally:
                pdf.close()
        if total == 0:
            raise errores.archivo_ilegible("El PDF no tiene páginas.")
        return total

    @staticmethod
    def _paginas_de_imagenes(contenido: bytes) -> list[tuple[str, bytes]]:
        """Una imagen es una página y se guarda tal cual. Un TIFF de varias páginas se separa sin pérdida en PNG."""
        if _extension(contenido) == "tif":
            ok, cuadros = cv2.imdecodemulti(np.frombuffer(contenido, dtype=np.uint8), cv2.IMREAD_COLOR)
            if not ok or not cuadros:
                raise errores.archivo_ilegible()
            if len(cuadros) > 1:
                return [("png", _codificar_png(c)) for c in cuadros]
        _decodificar(contenido)  # Que se pueda leer; el original se guarda sin tocar.
        return [(_extension(contenido), contenido)]

    def manifiesto(self, documento: str) -> dict:
        manifiesto = self._manifiesto(documento)
        return {**manifiesto, "paginas": [self.estado_pagina(documento, p["indice"]) for p in manifiesto["paginas"]]}

    # ------------------------------------------------------------ páginas

    def _original(self, documento: str, indice: int) -> tuple[Path, str]:
        """La ruta del original y su hash. Si es de un PDF, lo extrae la primera vez."""
        carpeta = self._carpeta_pagina(documento, indice)
        existentes = list(carpeta.glob("original.*")) if carpeta.exists() else []
        if not existentes:
            manifiesto = self._manifiesto(documento)
            if manifiesto["tipo"] != "pdf":
                raise errores.ErrorOcr("escaneo_no_existe", "Falta la imagen original de esa página.", 404)
            with self._candado(documento):
                carpeta.mkdir(exist_ok=True)
                if not list(carpeta.glob("original.*")):
                    contenido_pdf = (self._carpeta_escaneo(documento) / "archivo.pdf").read_bytes()
                    with BLOQUEO_PDFIUM:
                        pdf = pypdfium2.PdfDocument(contenido_pdf)
                        try:
                            pagina = pdf[indice - 1]
                            mapa = pagina.render(scale=configuracion.DPI_PDF / 72).to_numpy()
                            pagina.close()
                        finally:
                            pdf.close()
                    imagen = cv2.cvtColor(mapa, cv2.COLOR_GRAY2BGR) if mapa.ndim == 2 else mapa[:, :, :3].copy()
                    _escribir_original(carpeta / "original.png", _codificar_png(imagen))
            existentes = list(carpeta.glob("original.*"))
        ruta = existentes[0]
        datos = self._leer_json(carpeta / "pagina.json")
        hash_actual = sha256(ruta.read_bytes())
        if "hashOriginal" not in datos:
            datos["hashOriginal"] = hash_actual
            self._guardar_json(carpeta / "pagina.json", datos)
        elif datos["hashOriginal"] != hash_actual:
            raise errores.ErrorOcr(
                "original_alterado",
                f"El original de la página {indice} no coincide con el que se guardó. No se usa para no perder el original.",
                409,
            )
        return ruta, hash_actual

    @staticmethod
    def _leer_json(ruta: Path) -> dict:
        return json.loads(ruta.read_text(encoding="utf-8")) if ruta.is_file() else {}

    @staticmethod
    def _guardar_json(ruta: Path, datos: dict) -> None:
        _escribir_atomico(ruta, json.dumps(datos, ensure_ascii=False, indent=1).encode("utf-8"))

    def estado_pagina(self, documento: str, indice: int) -> dict:
        carpeta = self._carpeta_pagina(documento, indice)
        datos = self._leer_json(carpeta / "pagina.json") if carpeta.exists() else {}
        return {
            "indice": indice,
            "hashOriginal": datos.get("hashOriginal"),
            "hashLimpia": datos.get("hashLimpia"),
            "hashCorregida": datos.get("hashCorregida"),
            "limpia": "hashLimpia" in datos,
            "corregida": "hashCorregida" in datos,
            "confianza": datos.get("confianza"),
            "dudosa": datos.get("dudosa"),
            "razones": datos.get("razones", []),
            "metricas": datos.get("metricas", {}),
            "correcciones": datos.get("correcciones", []),
        }

    def limpiar_pagina(self, documento: str, indice: int) -> dict:
        """Limpia una página del escaneo guardado. El original queda intacto; se guarda la versión limpia."""
        ruta, hash_original = self._original(documento, indice)
        carpeta = ruta.parent
        resultado = limpiar_imagen(_decodificar(ruta.read_bytes()))
        # Se vuelve a comprobar: lo que se acaba de procesar es lo que se guardó.
        if sha256(ruta.read_bytes()) != hash_original:
            raise errores.ErrorOcr("original_alterado", "El original cambió mientras se limpiaba. Vuelve a intentarlo.", 409)
        contenido = _codificar_png(resultado.imagen)
        with self._candado(documento):
            _escribir_atomico(carpeta / "limpia.png", contenido)
            datos = self._leer_json(carpeta / "pagina.json")
            datos.update(
                {
                    "hashOriginal": hash_original,
                    "hashLimpia": sha256(contenido),
                    "confianza": resultado.confianza,
                    "dudosa": resultado.dudosa,
                    "razones": resultado.razones,
                    "metricas": resultado.metricas,
                    "limpiadaEn": datetime.now().isoformat(timespec="seconds"),
                }
            )
            # Limpiar de nuevo descarta lo corregido a mano antes: la limpia es otra.
            datos.pop("hashCorregida", None)
            datos["correcciones"] = []
            corregida = carpeta / "corregida.png"
            if corregida.exists():
                corregida.unlink()
            self._guardar_json(carpeta / "pagina.json", datos)
        return self.estado_pagina(documento, indice)

    def imagen(self, documento: str, indice: int, version: str) -> tuple[bytes, str, str]:
        """Los bytes de una versión de la página, su tipo y su hash. `actual` es la corregida si existe, si no la limpia."""
        if version not in VERSIONES:
            raise errores.ErrorOcr("version_invalida", f"La versión «{version}» no existe. Usa: {', '.join(VERSIONES)}.", 422)
        carpeta = self._carpeta_pagina(documento, indice)
        if version == "original":
            ruta, hash_original = self._original(documento, indice)
            tipo = {"png": "image/png", "jpg": "image/jpeg", "tif": "image/tiff", "bmp": "image/bmp"}[ruta.suffix[1:]]
            return ruta.read_bytes(), tipo, hash_original
        elegida = "corregida" if version == "actual" and (carpeta / "corregida.png").is_file() else ("limpia" if version == "actual" else version)
        ruta = carpeta / f"{elegida}.png"
        if not ruta.is_file():
            raise errores.ErrorOcr(
                "pagina_sin_limpiar" if elegida == "limpia" else "pagina_sin_corregir",
                "Esa página todavía no se limpió." if elegida == "limpia" else "Esa página no tiene correcciones a mano.",
                404,
            )
        contenido = ruta.read_bytes()
        return contenido, "image/png", sha256(contenido)

    # ------------------------------------------------------------ correcciones a mano

    def corregir_pagina(self, documento: str, indice: int, operacion: str, parametros: dict) -> dict:
        from .correcciones import aplicar

        carpeta = self._carpeta_pagina(documento, indice)
        ruta_original, hash_original = self._original(documento, indice)
        datos = self._leer_json(carpeta / "pagina.json")
        if operacion == "volver_a_la_limpia":
            with self._candado(documento):
                corregida = carpeta / "corregida.png"
                if corregida.exists():
                    corregida.unlink()
                datos.pop("hashCorregida", None)
                datos["correcciones"] = [*datos.get("correcciones", []), self._registro(operacion, parametros)]
                self._guardar_json(carpeta / "pagina.json", datos)
            return self.estado_pagina(documento, indice)

        if operacion == "volver_al_original":
            base = _decodificar(ruta_original.read_bytes())
            nueva = base
        else:
            base_ruta = carpeta / "corregida.png"
            if not base_ruta.is_file():
                base_ruta = carpeta / "limpia.png"
            if not base_ruta.is_file():
                raise errores.ErrorOcr("pagina_sin_limpiar", "Esa página todavía no se limpió: no hay nada que corregir.", 409)
            nueva = aplicar(operacion, _decodificar(base_ruta.read_bytes()), parametros)

        contenido = _codificar_png(nueva)
        with self._candado(documento):
            _escribir_atomico(carpeta / "corregida.png", contenido)
            datos = self._leer_json(carpeta / "pagina.json")
            datos["hashCorregida"] = sha256(contenido)
            datos["correcciones"] = [*datos.get("correcciones", []), self._registro(operacion, parametros)]
            self._guardar_json(carpeta / "pagina.json", datos)
        if sha256(ruta_original.read_bytes()) != hash_original:
            raise errores.ErrorOcr("original_alterado", "El original cambió. No debería pasar.", 409)
        return self.estado_pagina(documento, indice)

    @staticmethod
    def _registro(operacion: str, parametros: dict) -> dict:
        return {"operacion": operacion, "parametros": parametros, "fecha": datetime.now().isoformat(timespec="seconds")}


def resultado_a_dict(resultado: ResultadoLimpieza) -> dict:
    return {
        "confianza": resultado.confianza,
        "dudosa": resultado.dudosa,
        "razones": resultado.razones,
        "metricas": resultado.metricas,
        "anguloCorregido": resultado.angulo,
    }
