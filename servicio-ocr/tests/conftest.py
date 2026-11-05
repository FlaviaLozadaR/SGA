from dataclasses import dataclass

import pytest
from fastapi.testclient import TestClient

from app.main import crear_app
from app.motores.base import LineaTexto


def linea(texto: str, x: float = 100, y: float = 100, ancho: float = 400, alto: float = 30, confianza: float = 0.97) -> LineaTexto:
    return LineaTexto(
        texto=texto,
        confianza=confianza,
        poligono=((x, y), (x + ancho, y), (x + ancho, y + alto), (x, y + alto)),
    )


@dataclass
class MotorFalso:
    """Motor de prueba: devuelve líneas fijas, sin hacer OCR."""

    lineas: list[LineaTexto]
    nombre: str = "Motor de prueba"

    def leer(self, imagen_bgr) -> list[LineaTexto]:
        return list(self.lineas)


@pytest.fixture
def motor_falso() -> MotorFalso:
    return MotorFalso(
        [
            linea("Boletín de medición", y=100),
            linea("BoletinN°BM-2417", y=160),
            linea("Número de pedido:", y=300, ancho=200),
            linea("4500123456", x=500, y=300, ancho=200),
        ]
    )


@pytest.fixture
def cliente(motor_falso: MotorFalso):
    with TestClient(crear_app(motor=motor_falso)) as c:
        yield c
