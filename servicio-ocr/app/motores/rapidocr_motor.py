"""RapidOCR sobre onnxruntime: solo CPU y sin red. Los modelos vienen en el paquete o en `modelos/`."""

from pathlib import Path
from threading import Lock

import numpy as np
import onnxruntime
from rapidocr_onnxruntime import RapidOCR

from .. import configuracion
from .base import LineaTexto


class MotorRapidOcr:
    def __init__(self) -> None:
        onnxruntime.disable_telemetry_events()
        opciones: dict[str, str] = {}
        modelo, diccionario = configuracion.REC_MODELO, configuracion.REC_DICCIONARIO
        if modelo:
            if not Path(modelo).is_file() or not diccionario or not Path(diccionario).is_file():
                raise FileNotFoundError(
                    "Falta el modelo de reconocimiento o su diccionario. Revisa OCR_REC_MODELO y OCR_REC_DICCIONARIO."
                )
            opciones = {"rec_model_path": modelo, "rec_keys_path": diccionario}
        self.nombre = "RapidOCR (PP-OCRv4, onnxruntime)" if not modelo else "RapidOCR (reconocimiento latino PP-OCRv5)"
        self._motor = RapidOCR(**opciones)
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
