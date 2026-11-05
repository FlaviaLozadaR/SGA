"""Motores de OCR. El resto del servicio solo conoce la interfaz de `base.py`."""

from .base import LineaTexto, MotorOcr


def crear_motor(nombre: str) -> MotorOcr:
    """Para agregar un motor (por ejemplo, Tesseract): implementar `MotorOcr` y sumarlo aquí."""
    if nombre == "rapidocr":
        from .rapidocr_motor import MotorRapidOcr

        return MotorRapidOcr()
    raise ValueError(f"Motor de OCR desconocido: {nombre}")


__all__ = ["LineaTexto", "MotorOcr", "crear_motor"]
