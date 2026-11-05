"""RapidOCR sobre onnxruntime: modelos PP-OCRv4 incluidos en el paquete, solo CPU, sin red."""

from threading import Lock

import numpy as np
import onnxruntime
from rapidocr_onnxruntime import RapidOCR

from .base import LineaTexto


class MotorRapidOcr:
    nombre = "RapidOCR (PP-OCRv4, onnxruntime)"

    def __init__(self) -> None:
        onnxruntime.disable_telemetry_events()
        self._motor = RapidOCR()
        # La sesión de inferencia ya usa todos los núcleos: se atiende una página a la vez.
        self._cerrojo = Lock()

    def leer(self, imagen_bgr: np.ndarray) -> list[LineaTexto]:
        with self._cerrojo:
            resultado, _ = self._motor(imagen_bgr)
        if not resultado:
            return []
        return [
            LineaTexto(
                texto=str(texto).strip(),
                confianza=float(confianza),
                poligono=tuple((float(x), float(y)) for x, y in caja),
            )
            for caja, texto, confianza in resultado
            if str(texto).strip()
        ]
