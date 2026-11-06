"""API del servicio de OCR."""

import base64
import json
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, File, Form, Request, Response, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.formparsers import MultiPartParser

from . import configuracion, errores
from .almacen import Almacen, _codificar_png, _decodificar, sha256
from .correccion import limpiar_listas
from .esquemas import (
    PeticionCorreccion,
    RespuestaEscaneo,
    RespuestaInsercion,
    RespuestaLimpiezaSuelta,
    RespuestaOcr,
    RespuestaPagina,
    RespuestaSalud,
    TipoDisponible,
)
from .limpieza import limpiar_imagen
from .motores import MotorOcr, crear_motor
from .plantillas import cargar_plantillas
from .servicio import procesar_documento

# Por defecto Starlette pasa a un archivo temporal lo que supera 1 MB. Aquí nada se escribe en
# disco: el tamaño se limita antes de leer la petición, y todo queda en memoria.
MultiPartParser.spool_max_size = configuracion.ESCANEO_MAXIMO_BYTES + 1024 * 1024


def _leer_listas(texto: str | None) -> dict[str, list[str]] | None:
    """Listas de valores conocidos (JSON) que el cliente manda para corregir lo leído."""
    if not texto:
        return None
    try:
        return limpiar_listas(json.loads(texto))
    except (json.JSONDecodeError, ValueError) as error:
        detalle = str(error) if isinstance(error, ValueError) and not isinstance(error, json.JSONDecodeError) else "No es JSON válido."
        raise errores.ErrorOcr("peticion_invalida", f"Las listas conocidas no son válidas. {detalle}") from error


def crear_app(motor: MotorOcr | None = None, almacen: Path | None = None) -> FastAPI:
    """`motor` permite usar uno de prueba y `almacen`, otra carpeta de escaneos. Sin ellos, se usa lo configurado."""
    plantillas = cargar_plantillas()
    escaneos = Almacen(almacen or configuracion.ALMACEN)

    @asynccontextmanager
    async def ciclo_de_vida(app: FastAPI):
        app.state.motor = motor or crear_motor(configuracion.MOTOR)
        yield

    app = FastAPI(title="Servicio de OCR de Archivo Digital", lifespan=ciclo_de_vida, docs_url="/docs", redoc_url=None)
    app.state.motor = motor

    app.add_middleware(
        CORSMiddleware,
        allow_origins=configuracion.ORIGENES_PERMITIDOS,
        allow_methods=["GET", "POST"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def limitar_tamano(request: Request, siguiente):
        largo = request.headers.get("content-length")
        # Un escaneo completo es más grande que una página que se lee con OCR.
        es_escaneo = request.url.path.startswith("/escaneos")
        limite_mb = configuracion.ESCANEO_MAXIMO_MB if es_escaneo else configuracion.TAMANO_MAXIMO_MB
        if largo and largo.isdigit() and int(largo) > limite_mb * 1024 * 1024 + 1024 * 1024:
            error = errores.archivo_muy_grande(limite_mb)
            return JSONResponse({"codigo": error.codigo, "mensaje": error.mensaje}, status_code=error.estado_http)
        return await siguiente(request)

    @app.exception_handler(errores.ErrorOcr)
    async def manejar_error_ocr(_: Request, error: errores.ErrorOcr):
        return JSONResponse({"codigo": error.codigo, "mensaje": error.mensaje}, status_code=error.estado_http)

    @app.exception_handler(RequestValidationError)
    async def manejar_peticion_invalida(_: Request, error: RequestValidationError):
        falta_archivo = any("archivo" in map(str, detalle.get("loc", ())) for detalle in error.errors())
        mensaje = "Falta el archivo que se debe leer." if falta_archivo else "La petición no es válida."
        return JSONResponse({"codigo": "peticion_invalida", "mensaje": mensaje}, status_code=422)

    @app.exception_handler(Exception)
    async def manejar_error_inesperado(request: Request, __: Exception):
        # Esta respuesta sale por fuera del middleware de CORS: sin su cabecera, el navegador la tomaría por una caída
        # del servicio y la persona no vería el mensaje.
        origen = request.headers.get("origin")
        cabeceras = {"Access-Control-Allow-Origin": origen, "Vary": "Origin"} if origen in configuracion.ORIGENES_PERMITIDOS else {}
        return JSONResponse(
            {"codigo": "error_interno", "mensaje": "El servicio de OCR tuvo un problema al procesar este archivo."},
            status_code=500,
            headers=cabeceras,
        )

    @app.get("/salud", response_model=RespuestaSalud)
    def salud(request: Request) -> RespuestaSalud:
        return RespuestaSalud(
            estado="activo",
            motor=request.app.state.motor.nombre,
            tipos_documentales=[TipoDisponible(id=p.id, nombre=p.nombre) for p in plantillas.values()],
            tamano_maximo_mb=configuracion.TAMANO_MAXIMO_MB,
            paginas_maximas=configuracion.PAGINAS_MAXIMAS,
            limpieza=True,
            escaneo_paginas_maximas=configuracion.ESCANEO_PAGINAS_MAXIMAS,
        )

    # `def`, no `async def`: el OCR ocupa la CPU y FastAPI lo corre en otro hilo.
    @app.post("/ocr", response_model=RespuestaOcr)
    def ocr(
        request: Request,
        archivo: UploadFile = File(...),
        tipo_documental: str | None = Form(None, alias="tipoDocumentalId"),
        incluir_imagenes: bool = Form(False, alias="incluirImagenes"),
        listas: str | None = Form(None),
    ) -> RespuestaOcr:
        contenido = archivo.file.read()
        if len(contenido) > configuracion.TAMANO_MAXIMO_BYTES:
            raise errores.archivo_muy_grande(configuracion.TAMANO_MAXIMO_MB)
        return procesar_documento(
            contenido=contenido,
            nombre_archivo=archivo.filename or "sin nombre",
            tipo_documental=tipo_documental or None,
            motor=request.app.state.motor,
            plantillas=plantillas,
            incluir_imagenes=incluir_imagenes,
            listas=_leer_listas(listas),
        )

    # ---------- Limpieza de escaneos ----------

    @app.post("/escaneos", response_model=RespuestaEscaneo)
    def subir_escaneo(
        documento: str = Form(..., alias="documentoId"),
        archivos: list[UploadFile] = File(...),
    ) -> dict:
        """Guarda el escaneo de un documento (un PDF o varias imágenes). Aún no limpia: eso va página por página."""
        contenidos = [(a.filename or "sin nombre", a.file.read()) for a in archivos]
        manifiesto = escaneos.subir_escaneo(documento, contenidos)
        return {**manifiesto, "paginas": [{"indice": p["indice"]} for p in manifiesto["paginas"]]}

    @app.get("/escaneos/{documento}", response_model=RespuestaEscaneo)
    def ver_escaneo(documento: str) -> dict:
        return escaneos.manifiesto(documento)

    @app.post("/limpiar")
    def limpiar(
        documento: str | None = Form(None, alias="documentoId"),
        pagina: int | None = Form(None),
        archivo: UploadFile | None = File(None),
    ):
        """Limpia una página.

        Con `documentoId` y `pagina`, limpia esa página del escaneo guardado (el original no se toca; se guarda la
        versión limpia). Con `archivo`, limpia esa imagen sin guardar nada y devuelve la limpia en la respuesta.
        """
        if archivo is not None:
            contenido = archivo.file.read()
            if not contenido:
                raise errores.archivo_vacio()
            if len(contenido) > configuracion.TAMANO_MAXIMO_BYTES:
                raise errores.archivo_muy_grande(configuracion.TAMANO_MAXIMO_MB)
            resultado = limpiar_imagen(_decodificar(contenido))
            png = _codificar_png(resultado.imagen)
            return RespuestaLimpiezaSuelta(
                confianza=resultado.confianza,
                dudosa=resultado.dudosa,
                razones=resultado.razones,
                metricas=resultado.metricas,
                angulo_corregido=resultado.angulo,
                hash_original=sha256(contenido),
                hash_limpia=sha256(png),
                imagen_limpia="data:image/png;base64," + base64.b64encode(png).decode(),
            )
        if not documento or pagina is None:
            raise errores.ErrorOcr("peticion_invalida", "Indica el documento y la página, o sube una imagen.", 422)
        return RespuestaPagina(**escaneos.limpiar_pagina(documento, pagina))

    @app.get("/paginas/{documento}/{indice}/{version}")
    def imagen_de_pagina(documento: str, indice: int, version: str) -> Response:
        """La imagen de una página: `original`, `limpia`, `corregida` o `actual` (la corregida si existe, si no la limpia)."""
        contenido, tipo, hash_imagen = escaneos.imagen(documento, indice, version)
        return Response(contenido, media_type=tipo, headers={"ETag": f'"{hash_imagen}"', "Cache-Control": "no-cache"})

    @app.post("/corregir", response_model=RespuestaPagina)
    def corregir(peticion: PeticionCorreccion) -> dict:
        """Corrección a mano sobre una página. Siempre parte de la limpia o de la ya corregida; el original no se toca."""
        return escaneos.corregir_pagina(peticion.documento_id, peticion.pagina, peticion.operacion, peticion.parametros)

    @app.post("/reemplazar", response_model=RespuestaPagina)
    def reemplazar_pagina(
        documento: str = Form(..., alias="documentoId"),
        pagina: int = Form(...),
        archivo: UploadFile = File(...),
    ):
        """Reemplaza el original de una página con una imagen/PDF de una sola hoja y la limpia automáticamente."""
        contenido = archivo.file.read()
        if not contenido:
            raise errores.archivo_vacio()
        if len(contenido) > configuracion.TAMANO_MAXIMO_BYTES:
            raise errores.archivo_muy_grande(configuracion.TAMANO_MAXIMO_MB)
        return RespuestaPagina(**escaneos.reemplazar_pagina(documento, pagina, contenido))

    @app.post("/restaurar_anterior", response_model=RespuestaPagina)
    def restaurar_pagina_anterior(
        documento: str = Form(..., alias="documentoId"),
        pagina: int = Form(...),
    ):
        """Restaura el original anterior de una página (deshace el último reemplazo)."""
        return RespuestaPagina(**escaneos.restaurar_pagina_anterior(documento, pagina))

    @app.post("/insertar", response_model=RespuestaInsercion)
    def insertar_pagina(
        documento: str = Form(..., alias="documentoId"),
        posicion: int = Form(...),
        archivo: UploadFile = File(...),
    ):
        """Inserta una página nueva (una sola hoja) al final del escaneo."""
        contenido = archivo.file.read()
        if not contenido:
            raise errores.archivo_vacio()
        if len(contenido) > configuracion.TAMANO_MAXIMO_BYTES:
            raise errores.archivo_muy_grande(configuracion.TAMANO_MAXIMO_MB)
        return RespuestaInsercion(**escaneos.insertar_pagina(documento, posicion, contenido))

    return app
