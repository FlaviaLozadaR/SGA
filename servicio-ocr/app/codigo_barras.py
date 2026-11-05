"""Lee códigos de barras. El código del sistema tiene 9 dígitos."""

import re
from dataclasses import dataclass

import cv2
import numpy as np
import zxingcpp

FORMATO_ESPERADO = re.compile(r"^\d{9}$")


@dataclass(frozen=True)
class CodigoLeido:
    codigo: str
    formato: str
    formato_valido: bool
    # Cuatro puntos en píxeles de la imagen original.
    poligono: tuple[tuple[float, float], ...]


def _leer(imagen: np.ndarray, escala: float) -> list[CodigoLeido]:
    leidos = []
    for resultado in zxingcpp.read_barcodes(imagen):
        if not resultado.text:
            continue
        p = resultado.position
        puntos = (p.top_left, p.top_right, p.bottom_right, p.bottom_left)
        leidos.append(
            CodigoLeido(
                codigo=resultado.text,
                formato=str(resultado.format).split(".")[-1],
                formato_valido=bool(FORMATO_ESPERADO.match(resultado.text)),
                poligono=tuple((q.x / escala, q.y / escala) for q in puntos),
            )
        )
    return leidos


def leer_codigos(imagen_bgr: np.ndarray) -> list[CodigoLeido]:
    """Prueba la original y luego versiones ampliadas o suavizadas, para escaneos de baja calidad."""
    gris = cv2.cvtColor(imagen_bgr, cv2.COLOR_BGR2GRAY)
    intentos: list[tuple[np.ndarray, float]] = [
        (gris, 1.0),
        (cv2.resize(gris, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC), 2.0),
        (cv2.GaussianBlur(gris, (3, 3), 0), 1.0),
    ]
    for imagen, escala in intentos:
        leidos = _leer(imagen, escala)
        if any(c.formato_valido for c in leidos):
            return sorted(leidos, key=lambda c: not c.formato_valido)
        if leidos:
            return leidos
    return []
