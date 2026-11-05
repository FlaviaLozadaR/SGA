"""Interfaz interna del motor de OCR."""

from dataclasses import dataclass
from typing import Protocol

import numpy as np


@dataclass(frozen=True)
class LineaTexto:
    """Un trozo de texto reconocido, con su posición en píxeles de la imagen recibida."""

    texto: str
    confianza: float
    # Cuatro puntos (x, y): arriba-izquierda, arriba-derecha, abajo-derecha, abajo-izquierda.
    poligono: tuple[tuple[float, float], ...]

    @property
    def x0(self) -> float:
        return min(p[0] for p in self.poligono)

    @property
    def x1(self) -> float:
        return max(p[0] for p in self.poligono)

    @property
    def y0(self) -> float:
        return min(p[1] for p in self.poligono)

    @property
    def y1(self) -> float:
        return max(p[1] for p in self.poligono)

    @property
    def alto(self) -> float:
        return self.y1 - self.y0


class MotorOcr(Protocol):
    nombre: str

    def leer(self, imagen_bgr: np.ndarray) -> list[LineaTexto]:
        """Devuelve el texto de una imagen BGR. No debe guardar nada ni usar la red."""
        ...
