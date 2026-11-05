"""Descarga el modelo de reconocimiento latino (PP-OCRv5) a `modelos/`. Se corre al instalar, no al leer.

El modelo es de PaddleOCR (Apache-2.0) convertido a ONNX en un repositorio comunitario de Hugging Face,
no oficial. Por eso cada archivo se verifica contra un hash fijo: si no coincide, no se usa.

Uso: python descargar_modelo.py
"""

import hashlib
import sys
import urllib.request
from pathlib import Path

CARPETA = Path(__file__).resolve().parent / "modelos"
BASE = "https://huggingface.co/monkt/paddleocr-onnx/resolve/main/languages/latin"
ARCHIVOS = {
    "latin_rec.onnx": ("rec.onnx", "614ffc2d6d3902d360fad7f1b0dd455ee45e877069d14c4e51a99dc4ef144409"),
    "latin_dict.txt": ("dict.txt", "3c0a8a79b612653c25f765271714f71281e4e955962c153e272b7b8c1d2b13ff"),
}


def sha256(ruta: Path) -> str:
    return hashlib.sha256(ruta.read_bytes()).hexdigest()


def principal() -> int:
    CARPETA.mkdir(exist_ok=True)
    for local, (remoto, esperado) in ARCHIVOS.items():
        destino = CARPETA / local
        if destino.is_file() and sha256(destino) == esperado:
            print(f"  {local}: ya está y coincide con el hash esperado.")
            continue
        temporal = destino.with_suffix(destino.suffix + ".descarga")
        try:
            print(f"  {local}: descargando…")
            with urllib.request.urlopen(f"{BASE}/{remoto}", timeout=120) as respuesta:
                temporal.write_bytes(respuesta.read())
        except OSError as error:
            temporal.unlink(missing_ok=True)
            print(f"  No se pudo descargar {local}: {error}")
            print("  El servicio seguirá con el modelo que trae RapidOCR (menos preciso con tildes).")
            return 1
        if sha256(temporal) != esperado:
            temporal.unlink(missing_ok=True)
            print(f"  {local}: el hash no coincide con el esperado. No se usará.")
            return 1
        temporal.replace(destino)
        print(f"  {local}: listo y verificado.")
    return 0


if __name__ == "__main__":
    sys.exit(principal())
