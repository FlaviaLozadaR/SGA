"""API del servicio de OCR."""

import json
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, Form, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.formparsers import MultiPartParser

from . import configuracion, errores
from .correccion import limpiar_listas
from .esquemas import RespuestaOcr, RespuestaSalud, TipoDisponible
from .motores import MotorOcr, crear_motor
from .plantillas import cargar_plantillas
from .servicio import procesar_documento

# Por defecto Starlette pasa a un archivo temporal lo que supera 1 MB. Aquí nada se escribe en
# disco: el tamaño se limita antes de leer la petición, y todo queda en memoria.
MultiPartParser.spool_max_size = configuracion.TAMANO_MAXIMO_BYTES + 1024 * 1024


def _leer_listas(texto: str | None) -> dict[str, list[str]] | None:
    """Listas de valores conocidos (JSON) que el cliente manda para corregir lo leído."""
    if not texto:
        return None
    try:
        return limpiar_listas(json.loads(texto))
    except (json.JSONDecodeError, ValueError) as error:
        detalle = str(error) if isinstance(error, ValueError) and not isinstance(error, json.JSONDecodeError) else "No es JSON válido."
        raise errores.ErrorOcr("peticion_invalida", f"Las listas conocidas no son válidas. {detalle}") from error


def crear_app(motor: MotorOcr | None = None) -> FastAPI:
    """`motor` permite usar uno de prueba. Sin él, se carga el configurado."""
    plantillas = cargar_plantillas()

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
        if largo and largo.isdigit() and int(largo) > configuracion.TAMANO_MAXIMO_BYTES + 1024 * 1024:
            error = errores.archivo_muy_grande(configuracion.TAMANO_MAXIMO_MB)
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
    async def manejar_error_inesperado(_: Request, __: Exception):
        return JSONResponse(
            {"codigo": "error_interno", "mensaje": "El servicio de OCR tuvo un problema al leer este archivo."},
            status_code=500,
        )

    @app.get("/salud", response_model=RespuestaSalud)
    def salud(request: Request) -> RespuestaSalud:
        return RespuestaSalud(
            estado="activo",
            motor=request.app.state.motor.nombre,
            tipos_documentales=[TipoDisponible(id=p.id, nombre=p.nombre) for p in plantillas.values()],
            tamano_maximo_mb=configuracion.TAMANO_MAXIMO_MB,
            paginas_maximas=configuracion.PAGINAS_MAXIMAS,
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

    return app
