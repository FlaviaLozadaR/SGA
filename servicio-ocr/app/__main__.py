"""Levanta el servicio: `python -m app`. Escucha solo en este computador."""

import uvicorn

from . import configuracion
from .main import crear_app

if __name__ == "__main__":
    uvicorn.run(crear_app(), host=configuracion.HOST, port=configuracion.PUERTO, log_level="info")
