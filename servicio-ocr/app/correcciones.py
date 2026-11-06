"""Correcciones a mano sobre una página ya limpia. Todas devuelven una imagen nueva; no tocan la que reciben.

Las posiciones y medidas van de 0 a 1 respecto al ancho y al alto de la imagen, para que valgan a cualquier zoom.
"""

import cv2
import numpy as np

from . import errores

ANGULO_MAXIMO_MANUAL = 30.0
OPERACIONES = ("girar", "enderezar", "recortar", "quitar_mancha", "volver_al_original", "volver_a_la_limpia")


def _numero(parametros: dict, nombre: str, minimo: float, maximo: float) -> float:
    try:
        valor = float(parametros[nombre])
    except (KeyError, TypeError, ValueError) as error:
        raise errores.ErrorOcr("parametro_invalido", f"Falta «{nombre}» o no es un número.", 422) from error
    if not minimo <= valor <= maximo:
        raise errores.ErrorOcr("parametro_invalido", f"«{nombre}» debe estar entre {minimo} y {maximo}.", 422)
    return valor


def _rotar(imagen: np.ndarray, grados: float, expandir: bool) -> np.ndarray:
    alto, ancho = imagen.shape[:2]
    m = cv2.getRotationMatrix2D((ancho / 2, alto / 2), grados, 1.0)
    nuevo = (ancho, alto)
    if expandir:
        cos, sen = abs(m[0, 0]), abs(m[0, 1])
        nuevo = (int(alto * sen + ancho * cos), int(alto * cos + ancho * sen))
        m[0, 2] += nuevo[0] / 2 - ancho / 2
        m[1, 2] += nuevo[1] / 2 - alto / 2
    return cv2.warpAffine(imagen, m, nuevo, flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=(255, 255, 255))


def aplicar(operacion: str, imagen: np.ndarray, parametros: dict) -> np.ndarray:
    if operacion == "girar":
        grados = int(_numero(parametros, "grados", -180, 180))
        if grados not in (90, -90, 180, -180):
            raise errores.ErrorOcr("parametro_invalido", "Girar admite 90, -90 o 180 grados.", 422)
        vueltas = {90: cv2.ROTATE_90_COUNTERCLOCKWISE, -90: cv2.ROTATE_90_CLOCKWISE, 180: cv2.ROTATE_180, -180: cv2.ROTATE_180}[grados]
        return cv2.rotate(imagen, vueltas)

    if operacion == "enderezar":
        return _rotar(imagen, _numero(parametros, "grados", -ANGULO_MAXIMO_MANUAL, ANGULO_MAXIMO_MANUAL), expandir=False)

    if operacion == "recortar":
        x, y = _numero(parametros, "x", 0, 1), _numero(parametros, "y", 0, 1)
        ancho, alto = _numero(parametros, "ancho", 0.02, 1), _numero(parametros, "alto", 0.02, 1)
        h, w = imagen.shape[:2]
        x0, y0 = int(round(x * w)), int(round(y * h))
        x1, y1 = min(w, x0 + int(round(ancho * w))), min(h, y0 + int(round(alto * h)))
        if x1 - x0 < 20 or y1 - y0 < 20:
            raise errores.ErrorOcr("parametro_invalido", "El recorte es demasiado pequeño.", 422)
        return imagen[y0:y1, x0:x1].copy()

    if operacion == "quitar_mancha":
        h, w = imagen.shape[:2]
        cx, cy = _numero(parametros, "x", 0, 1) * w, _numero(parametros, "y", 0, 1) * h
        radio = max(3, int(_numero(parametros, "radio", 0.003, 0.15) * w))
        mascara = np.zeros((h, w), np.uint8)
        cv2.circle(mascara, (int(cx), int(cy)), radio, 255, -1)
        # Se rellena con el papel de alrededor: el mismo método que usa la limpieza automática.
        return cv2.inpaint(imagen, mascara, max(3, radio // 2), cv2.INPAINT_TELEA)

    raise errores.ErrorOcr("operacion_invalida", f"La operación «{operacion}» no existe. Usa: {', '.join(OPERACIONES)}.", 422)
