"""Ajustes del servicio. Se cambian con variables de entorno, sin tocar el código."""

import os
from pathlib import Path

# Por defecto solo esta máquina. En un servidor (Render) se pone OCR_HOST=0.0.0.0 y el puerto lo da PORT.
HOST = os.environ.get("OCR_HOST", "127.0.0.1")
PUERTO = int(os.environ.get("PORT") or os.environ.get("OCR_PUERTO", "8765"))

# Únicos orígenes que pueden llamarlo desde un navegador: el frontend local y, si se aloja, el de Vercel.
ORIGENES_PERMITIDOS = os.environ.get(
    "OCR_ORIGENES", "http://localhost:5173,http://127.0.0.1:5173"
).split(",")

MOTOR = os.environ.get("OCR_MOTOR", "rapidocr")
# Modelo de reconocimiento latino (PP-OCRv5), que lee mejor las tildes que el del paquete. Lo deja en
# `modelos/` el comando de instalación, ya verificado. Si no está, se usa el modelo del paquete.
# `OCR_REC_MODELO` y `OCR_REC_DICCIONARIO` lo cambian; `OCR_REC_MODELO=paquete` fuerza el del paquete.
_MODELOS = Path(__file__).resolve().parent.parent / "modelos"
_latino = (_MODELOS / "latin_rec.onnx", _MODELOS / "latin_dict.txt")
_instalado = all(p.is_file() for p in _latino)
_pedido = os.environ.get("OCR_REC_MODELO")
if _pedido == "paquete":
    REC_MODELO, REC_DICCIONARIO = None, None
elif _pedido:
    REC_MODELO, REC_DICCIONARIO = _pedido, os.environ.get("OCR_REC_DICCIONARIO") or None
elif _instalado:
    REC_MODELO, REC_DICCIONARIO = str(_latino[0]), str(_latino[1])
else:
    REC_MODELO, REC_DICCIONARIO = None, None

TAMANO_MAXIMO_MB = 50
TAMANO_MAXIMO_BYTES = TAMANO_MAXIMO_MB * 1024 * 1024
PAGINAS_MAXIMAS = 50

DPI_PDF = 200
# Lado largo de la imagen que recibe el motor.
LADO_MINIMO = 1800
LADO_MAXIMO = 3000
# Lado largo de la vista previa que se devuelve al frontend.
LADO_VISTA_PREVIA = 1400

# ---------- Limpieza de escaneos ----------
# Dónde se guardan los originales y las versiones limpias. Es una carpeta de esta máquina; nada sale de ella.
ALMACEN = Path(os.environ.get("OCR_ALMACEN", Path(__file__).resolve().parent.parent / "almacen"))
# Un escaneo completo (por ejemplo, un documento de más de 100 páginas) es más grande que una página de OCR.
ESCANEO_MAXIMO_MB = 400
ESCANEO_MAXIMO_BYTES = ESCANEO_MAXIMO_MB * 1024 * 1024
ESCANEO_PAGINAS_MAXIMAS = 1000
PIXELES_MAXIMOS = 60_000_000

# Por debajo de esto, un campo se marca "requiere revisión" si su plantilla no indica otro valor.
UMBRAL_REVISION = 0.80
