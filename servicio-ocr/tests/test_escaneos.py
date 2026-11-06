"""El almacén de escaneos y sus endpoints: original intacto, conteo de páginas, limpieza y correcciones a mano."""

import hashlib
import io
import os
import stat

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.main import crear_app
from generar_escaneos import Defectos, degradar, paginas_base


@pytest.fixture(scope="module")
def paginas():
    """Tres páginas escaneadas con defectos distintos."""
    bases = paginas_base(3, semilla=9)
    completas = [
        degradar(bases[0], Defectos("a", angulo=3.0, motas=20), 1).imagen,
        degradar(bases[1], Defectos("b", angulo=-2.0, bandas=(0, 0, 60, 70)), 2).imagen,
        degradar(bases[2], Defectos("c", grapas=1), 3).imagen,
    ]
    # A media resolución: estas pruebas miden el almacenamiento, no la calidad (esa se prueba en test_limpieza).
    return [cv2.resize(i, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA) for i in completas]


def png(imagen) -> bytes:
    ok, datos = cv2.imencode(".png", imagen)
    assert ok
    return datos.tobytes()


def pdf(imagenes) -> bytes:
    salida = io.BytesIO()
    fotos = [Image.fromarray(cv2.cvtColor(i, cv2.COLOR_BGR2RGB)) for i in imagenes]
    fotos[0].save(salida, "PDF", resolution=200, save_all=True, append_images=fotos[1:])
    return salida.getvalue()


@pytest.fixture
def almacen(tmp_path):
    return tmp_path / "almacen"


@pytest.fixture
def http(almacen, motor_falso):
    with TestClient(crear_app(motor=motor_falso, almacen=almacen)) as c:
        yield c


def subir(http, documento, archivos, nombres=None):
    nombres = nombres or [f"pagina{i}.png" for i in range(len(archivos))]
    tipo = lambda n: "application/pdf" if n.endswith(".pdf") else "image/png"
    return http.post(
        "/escaneos", data={"documentoId": documento}, files=[("archivos", (n, a, tipo(n))) for n, a in zip(nombres, archivos)]
    )


def hash_de(ruta) -> str:
    return hashlib.sha256(ruta.read_bytes()).hexdigest()


# ---------------------------------------------------------------- subir el escaneo y contar las páginas


class TestSubirEscaneo:
    def test_un_pdf_de_tres_paginas_se_cuenta_en_tres(self, http, paginas):
        respuesta = subir(http, "d-1", [pdf(paginas)], ["escaneo.pdf"])
        assert respuesta.status_code == 200
        cuerpo = respuesta.json()
        assert cuerpo["totalPaginas"] == 3 and cuerpo["tipo"] == "pdf"
        assert [p["indice"] for p in cuerpo["paginas"]] == [1, 2, 3]

    def test_varias_imagenes_son_una_pagina_cada_una(self, http, paginas):
        cuerpo = subir(http, "d-2", [png(p) for p in paginas]).json()
        assert cuerpo["totalPaginas"] == 3 and cuerpo["tipo"] == "imagenes"

    def test_un_documento_de_mas_de_cien_paginas_no_se_parte(self, http, paginas):
        """Hoy se dividen en 50 y 50 por una limitación del programa de renderizado: aquí es un solo documento."""
        chica = cv2.resize(paginas[0], (220, 310))
        cuerpo = subir(http, "d-largo", [pdf([chica] * 130)], ["largo.pdf"]).json()
        assert cuerpo["totalPaginas"] == 130

    def test_subir_el_mismo_archivo_otra_vez_no_crea_otro_escaneo(self, http, paginas):
        archivo = pdf(paginas)
        primero = subir(http, "d-3", [archivo], ["x.pdf"]).json()
        segundo = subir(http, "d-3", [archivo], ["x.pdf"]).json()
        assert primero["escaneo"] == segundo["escaneo"] == 1

    def test_subir_otro_archivo_crea_un_escaneo_nuevo_y_deja_el_anterior_intacto(self, http, paginas, almacen):
        subir(http, "d-4", [pdf(paginas)], ["x.pdf"])
        antes = hash_de(almacen / "d-4" / "e1" / "archivo.pdf")
        nuevo = subir(http, "d-4", [pdf(paginas[:2])], ["y.pdf"]).json()
        assert nuevo["escaneo"] == 2 and nuevo["totalPaginas"] == 2
        assert hash_de(almacen / "d-4" / "e1" / "archivo.pdf") == antes
        assert http.get("/escaneos/d-4").json()["totalPaginas"] == 2

    def test_un_archivo_vacio_o_ilegible_se_rechaza_con_un_mensaje_claro(self, http):
        assert subir(http, "d-5", [b""], ["vacio.png"]).json()["codigo"] == "archivo_vacio"
        malo = subir(http, "d-5", [b"no soy una imagen"], ["raro.png"])
        assert malo.status_code == 422 and "PDF o una imagen" in malo.json()["mensaje"]
        assert subir(http, "d-5", [b"%PDF-1.4 roto"], ["roto.pdf"]).json()["codigo"] == "archivo_ilegible"

    @pytest.mark.parametrize("malo", ["../afuera", "a/b", "..", "con espacio", "x" * 80, ""])
    def test_un_identificador_con_rutas_o_caracteres_raros_se_rechaza(self, http, paginas, malo, almacen):
        respuesta = subir(http, malo, [png(paginas[0])])
        assert respuesta.status_code in (404, 405, 422)
        assert not (almacen.parent / "afuera").exists()


# ---------------------------------------------------------------- limpiar y el original intacto


class TestLimpiar:
    def test_limpia_una_pagina_y_devuelve_hashes_y_metricas(self, http, paginas):
        subir(http, "d-10", [pdf(paginas)], ["x.pdf"])
        respuesta = http.post("/limpiar", data={"documentoId": "d-10", "pagina": 1})
        assert respuesta.status_code == 200
        cuerpo = respuesta.json()
        assert len(cuerpo["hashOriginal"]) == 64 and len(cuerpo["hashLimpia"]) == 64
        assert cuerpo["limpia"] is True and cuerpo["corregida"] is False
        assert 0.0 <= cuerpo["confianza"] <= 1.0
        assert "anguloCorregido" in cuerpo["metricas"]

    def test_el_original_queda_exactamente_como_llego(self, http, paginas, almacen):
        archivos = [png(p) for p in paginas]
        subir(http, "d-11", archivos)
        original = almacen / "d-11" / "e1" / "p0001" / "original.png"
        assert original.read_bytes() == archivos[0], "el original son los mismos bytes que se subieron"
        hash_antes = hash_de(original)
        http.post("/limpiar", data={"documentoId": "d-11", "pagina": 1})
        http.post("/corregir", json={"documentoId": "d-11", "pagina": 1, "operacion": "girar", "parametros": {"grados": 90}})
        http.post("/limpiar", data={"documentoId": "d-11", "pagina": 1})
        assert hash_de(original) == hash_antes

    def test_el_original_de_un_pdf_tambien_queda_intacto(self, http, paginas, almacen):
        archivo = pdf(paginas)
        subir(http, "d-12", [archivo], ["x.pdf"])
        assert (almacen / "d-12" / "e1" / "archivo.pdf").read_bytes() == archivo
        http.post("/limpiar", data={"documentoId": "d-12", "pagina": 2})
        original = almacen / "d-12" / "e1" / "p0002" / "original.png"
        hash_antes = hash_de(original)
        http.post("/limpiar", data={"documentoId": "d-12", "pagina": 2})
        assert hash_de(original) == hash_antes
        assert http.get("/escaneos/d-12").json()["paginas"][1]["hashOriginal"] == hash_antes

    def test_el_original_es_de_solo_lectura(self, http, paginas, almacen):
        subir(http, "d-13", [png(paginas[0])])
        original = almacen / "d-13" / "e1" / "p0001" / "original.png"
        assert not os.access(original, os.W_OK) or not (original.stat().st_mode & stat.S_IWRITE)
        with pytest.raises(PermissionError):
            open(original, "wb")

    def test_la_limpia_se_guarda_aparte_y_su_hash_coincide_con_lo_que_se_descarga(self, http, paginas, almacen):
        subir(http, "d-14", [png(paginas[0])])
        cuerpo = http.post("/limpiar", data={"documentoId": "d-14", "pagina": 1}).json()
        descarga = http.get("/paginas/d-14/1/limpia")
        assert descarga.status_code == 200 and descarga.headers["content-type"] == "image/png"
        assert hashlib.sha256(descarga.content).hexdigest() == cuerpo["hashLimpia"]
        assert descarga.headers["etag"] == f'"{cuerpo["hashLimpia"]}"'
        assert cuerpo["hashLimpia"] != cuerpo["hashOriginal"]
        original = http.get("/paginas/d-14/1/original")
        assert hashlib.sha256(original.content).hexdigest() == cuerpo["hashOriginal"]

    def test_si_alguien_altera_el_original_no_se_usa_y_se_avisa(self, http, paginas, almacen):
        subir(http, "d-15", [png(paginas[0])])
        http.post("/limpiar", data={"documentoId": "d-15", "pagina": 1})
        original = almacen / "d-15" / "e1" / "p0001" / "original.png"
        os.chmod(original, stat.S_IWRITE | stat.S_IREAD)
        original.write_bytes(original.read_bytes() + b"x")
        respuesta = http.post("/limpiar", data={"documentoId": "d-15", "pagina": 1})
        assert respuesta.status_code == 409 and respuesta.json()["codigo"] == "original_alterado"
        assert http.get("/paginas/d-15/1/original").status_code == 409

    def test_pedir_una_pagina_que_no_existe_dice_cuantas_hay(self, http, paginas):
        subir(http, "d-16", [pdf(paginas)], ["x.pdf"])
        respuesta = http.post("/limpiar", data={"documentoId": "d-16", "pagina": 4})
        assert respuesta.status_code == 404 and "3 páginas" in respuesta.json()["mensaje"]
        assert http.post("/limpiar", data={"documentoId": "d-16", "pagina": 0}).status_code == 404

    def test_sin_escaneo_subido_no_hay_nada_que_limpiar(self, http):
        respuesta = http.post("/limpiar", data={"documentoId": "d-nada", "pagina": 1})
        assert respuesta.status_code == 404 and respuesta.json()["codigo"] == "escaneo_no_existe"

    def test_limpiar_una_imagen_suelta_no_guarda_nada(self, http, paginas, almacen):
        respuesta = http.post("/limpiar", files={"archivo": ("p.png", png(paginas[0]), "image/png")})
        assert respuesta.status_code == 200
        cuerpo = respuesta.json()
        assert cuerpo["imagenLimpia"].startswith("data:image/png;base64,")
        assert len(cuerpo["hashOriginal"]) == 64
        assert not almacen.exists(), "limpiar una imagen suelta no escribe nada en disco"

    def test_sin_documento_ni_imagen_la_peticion_no_es_valida(self, http):
        assert http.post("/limpiar", data={}).json()["codigo"] == "peticion_invalida"

    def test_limpiar_de_nuevo_descarta_las_correcciones_a_mano_de_esa_limpia(self, http, paginas):
        subir(http, "d-17", [png(paginas[0])])
        http.post("/limpiar", data={"documentoId": "d-17", "pagina": 1})
        http.post("/corregir", json={"documentoId": "d-17", "pagina": 1, "operacion": "girar", "parametros": {"grados": 90}})
        cuerpo = http.post("/limpiar", data={"documentoId": "d-17", "pagina": 1}).json()
        assert cuerpo["corregida"] is False and cuerpo["correcciones"] == []
        assert http.get("/paginas/d-17/1/corregida").status_code == 404


# ---------------------------------------------------------------- correcciones a mano


def alto_ancho(respuesta):
    imagen = cv2.imdecode(np.frombuffer(respuesta.content, np.uint8), cv2.IMREAD_COLOR)
    return imagen.shape[:2]


class TestCorregir:
    @pytest.fixture
    def listo(self, http, paginas):
        subir(http, "d-20", [png(paginas[0])])
        http.post("/limpiar", data={"documentoId": "d-20", "pagina": 1})
        return http

    def corregir(self, http, operacion, **parametros):
        return http.post("/corregir", json={"documentoId": "d-20", "pagina": 1, "operacion": operacion, "parametros": parametros})

    def test_girar_cambia_las_dimensiones_y_queda_registrado(self, listo):
        alto0, ancho0 = alto_ancho(listo.get("/paginas/d-20/1/actual"))
        cuerpo = self.corregir(listo, "girar", grados=90).json()
        assert cuerpo["corregida"] is True and cuerpo["hashCorregida"]
        assert cuerpo["correcciones"][0]["operacion"] == "girar"
        assert alto_ancho(listo.get("/paginas/d-20/1/actual")) == (ancho0, alto0)

    def test_actual_es_la_corregida_si_existe_y_si_no_la_limpia(self, listo):
        limpia = listo.get("/paginas/d-20/1/actual").content
        self.corregir(listo, "girar", grados=180)
        corregida = listo.get("/paginas/d-20/1/actual").content
        assert corregida != limpia and corregida == listo.get("/paginas/d-20/1/corregida").content
        assert listo.get("/paginas/d-20/1/limpia").content == limpia, "la limpia automática no se toca"

    def test_recortar_deja_solo_lo_pedido(self, listo):
        alto0, ancho0 = alto_ancho(listo.get("/paginas/d-20/1/actual"))
        self.corregir(listo, "recortar", x=0.1, y=0.1, ancho=0.5, alto=0.5)
        alto, ancho = alto_ancho(listo.get("/paginas/d-20/1/actual"))
        assert abs(ancho - ancho0 * 0.5) <= 2 and abs(alto - alto0 * 0.5) <= 2

    def test_enderezar_a_mano_conserva_el_tamano(self, listo):
        tamano = alto_ancho(listo.get("/paginas/d-20/1/actual"))
        self.corregir(listo, "enderezar", grados=1.5)
        assert alto_ancho(listo.get("/paginas/d-20/1/actual")) == tamano

    def test_quitar_mancha_se_aplica_y_cambia_la_imagen(self, listo):
        antes = listo.get("/paginas/d-20/1/actual").content
        cuerpo = self.corregir(listo, "quitar_mancha", x=0.5, y=0.5, radio=0.05).json()
        assert cuerpo["correcciones"][0]["operacion"] == "quitar_mancha"
        assert listo.get("/paginas/d-20/1/actual").content != antes

    def test_volver_al_original_deja_la_imagen_sin_limpiar(self, listo, paginas):
        self.corregir(listo, "girar", grados=90)
        self.corregir(listo, "volver_al_original")
        assert listo.get("/paginas/d-20/1/actual").content != listo.get("/paginas/d-20/1/limpia").content
        assert alto_ancho(listo.get("/paginas/d-20/1/actual")) == paginas[0].shape[:2]

    def test_volver_a_la_limpia_descarta_lo_corregido(self, listo):
        limpia = listo.get("/paginas/d-20/1/limpia").content
        self.corregir(listo, "girar", grados=90)
        cuerpo = self.corregir(listo, "volver_a_la_limpia").json()
        assert cuerpo["corregida"] is False
        assert listo.get("/paginas/d-20/1/actual").content == limpia

    def test_las_correcciones_se_acumulan_en_orden(self, listo):
        self.corregir(listo, "girar", grados=90)
        cuerpo = self.corregir(listo, "enderezar", grados=-1).json()
        assert [c["operacion"] for c in cuerpo["correcciones"]] == ["girar", "enderezar"]

    @pytest.mark.parametrize(
        ("operacion", "parametros"),
        [
            ("girar", {"grados": 45}),
            ("girar", {}),
            ("enderezar", {"grados": 80}),
            ("recortar", {"x": 0.1, "y": 0.1, "ancho": 0.001, "alto": 0.5}),
            ("recortar", {"x": 2, "y": 0, "ancho": 0.5, "alto": 0.5}),
            ("quitar_mancha", {"x": 0.5}),
            ("no_existe", {}),
        ],
    )
    def test_parametros_invalidos_se_rechazan_con_un_mensaje(self, listo, operacion, parametros):
        respuesta = self.corregir(listo, operacion, **parametros)
        assert respuesta.status_code == 422 and respuesta.json()["mensaje"]

    def test_no_se_corrige_lo_que_todavia_no_se_limpio(self, http, paginas):
        subir(http, "d-21", [png(paginas[0])])
        respuesta = http.post("/corregir", json={"documentoId": "d-21", "pagina": 1, "operacion": "girar", "parametros": {"grados": 90}})
        assert respuesta.status_code == 409 and respuesta.json()["codigo"] == "pagina_sin_limpiar"

    def test_la_corrida_de_correcciones_no_toca_el_original(self, listo, almacen):
        original = almacen / "d-20" / "e1" / "p0001" / "original.png"
        antes = hash_de(original)
        for operacion, parametros in (("girar", {"grados": 90}), ("recortar", {"x": 0, "y": 0, "ancho": 0.8, "alto": 0.8}), ("volver_al_original", {})):
            self.corregir(listo, operacion, **parametros)
        assert hash_de(original) == antes


class TestImagenes:
    def test_una_version_que_no_existe_se_rechaza(self, http, paginas):
        subir(http, "d-30", [png(paginas[0])])
        assert http.get("/paginas/d-30/1/inventada").json()["codigo"] == "version_invalida"

    def test_pedir_la_limpia_antes_de_limpiar_dice_que_falta(self, http, paginas):
        subir(http, "d-31", [png(paginas[0])])
        respuesta = http.get("/paginas/d-31/1/limpia")
        assert respuesta.status_code == 404 and "todavía no se limpió" in respuesta.json()["mensaje"]

    def test_la_salud_dice_que_hay_limpieza(self, http):
        cuerpo = http.get("/salud").json()
        assert cuerpo["limpieza"] is True and cuerpo["escaneoPaginasMaximas"] >= 100


# ---------------------------------------------------------------- varias peticiones a la vez


class TestEnParalelo:
    def test_limpiar_paginas_de_pdf_de_dos_documentos_a_la_vez_no_tumba_el_servicio(self, http, paginas):
        """pdfium no es seguro entre hilos; la cola de digitalización limpia dos documentos a la vez."""
        from concurrent.futures import ThreadPoolExecutor

        for documento in ("d-p1", "d-p2"):
            subir(http, documento, [pdf(paginas)], ["x.pdf"])
        trabajos = [(d, n) for n in (1, 2, 3) for d in ("d-p1", "d-p2")]
        with ThreadPoolExecutor(max_workers=4) as pool:
            respuestas = list(pool.map(lambda t: http.post("/limpiar", data={"documentoId": t[0], "pagina": t[1]}), trabajos))
        assert [r.status_code for r in respuestas] == [200] * len(trabajos)
        assert all(r.json()["limpia"] for r in respuestas)


class TestErroresInesperados:
    @pytest.fixture
    def http_sin_excepciones(self, almacen, motor_falso):
        """El cliente de prueba relanza los errores del servidor; aquí se quiere ver la respuesta que recibiría el navegador."""
        with TestClient(crear_app(motor=motor_falso, almacen=almacen), raise_server_exceptions=False) as c:
            yield c

    @staticmethod
    def romper(monkeypatch):
        def falla(_imagen):
            raise RuntimeError("fallo inesperado")

        monkeypatch.setattr("app.almacen.limpiar_imagen", falla)

    def test_un_error_interno_llega_con_su_mensaje_y_la_cabecera_de_cors(self, http_sin_excepciones, paginas, monkeypatch):
        """Sin la cabecera, el navegador lo tomaría por una caída del servicio."""
        subir(http_sin_excepciones, "d-e1", [png(paginas[0])])
        self.romper(monkeypatch)
        respuesta = http_sin_excepciones.post("/limpiar", data={"documentoId": "d-e1", "pagina": 1}, headers={"Origin": "http://localhost:5173"})
        assert respuesta.status_code == 500
        assert respuesta.json()["codigo"] == "error_interno"
        assert "fallo inesperado" not in respuesta.text
        assert respuesta.headers["access-control-allow-origin"] == "http://localhost:5173"

    def test_a_un_origen_desconocido_no_se_le_da_la_cabecera(self, http_sin_excepciones, paginas, monkeypatch):
        subir(http_sin_excepciones, "d-e2", [png(paginas[0])])
        self.romper(monkeypatch)
        respuesta = http_sin_excepciones.post("/limpiar", data={"documentoId": "d-e2", "pagina": 1}, headers={"Origin": "http://otro-sitio.com"})
        assert respuesta.status_code == 500 and "access-control-allow-origin" not in respuesta.headers
