"""Ajustes del servicio. Se cambian con variables de entorno, sin tocar el código."""

import os

# Solo esta máquina: el servicio no queda expuesto a la red.
HOST = "127.0.0.1"
PUERTO = int(os.environ.get("OCR_PUERTO", "8765"))

# Únicos orígenes que pueden llamarlo desde un navegador: el frontend local.
ORIGENES_PERMITIDOS = os.environ.get(
    "OCR_ORIGENES", "http://localhost:5173,http://127.0.0.1:5173"
).split(",")

MOTOR = os.environ.get("OCR_MOTOR", "rapidocr")

TAMANO_MAXIMO_MB = 50
TAMANO_MAXIMO_BYTES = TAMANO_MAXIMO_MB * 1024 * 1024
PAGINAS_MAXIMAS = 50

DPI_PDF = 200
# Lado largo de la imagen que recibe el motor.
LADO_MINIMO = 1800
LADO_MAXIMO = 3000
# Lado largo de la vista previa que se devuelve al frontend.
LADO_VISTA_PREVIA = 1400

# Por debajo de esto, un campo se marca "requiere revisión" si su plantilla no indica otro valor.
UMBRAL_REVISION = 0.80
