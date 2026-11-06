"""Limpia la página antes del OCR: tinta de color, escala, ruido, contraste y enderezado."""

from dataclasses import dataclass

import cv2
import numpy as np

from . import configuracion

ANGULO_MAXIMO = 7.0
ANGULO_MINIMO_PARA_ROTAR = 0.15
# Promedio de |imagen - suavizada| a partir del cual se considera que hay ruido.
UMBRAL_RUIDO = 3.0
TINTA_MINIMA = 0.002
MEJORA_MINIMA = 1.25


@dataclass(frozen=True)
class PaginaProcesada:
    imagen: np.ndarray  # BGR, lista para el motor
    angulo: float  # Grados que se corrigieron
    ruido_eliminado: bool
    # Transformación afín 2x3 de la página procesada a la original: sirve para resaltar sobre la original.
    a_original: np.ndarray

    def punto_a_original(self, x: float, y: float) -> tuple[float, float]:
        m = self.a_original
        return (float(m[0, 0] * x + m[0, 1] * y + m[0, 2]), float(m[1, 0] * x + m[1, 1] * y + m[1, 2]))


def a_grises_sin_color(imagen_bgr: np.ndarray) -> np.ndarray:
    """Usa el canal más claro de cada píxel: un sello rojo o azul casi desaparece y la tinta negra queda."""
    return imagen_bgr.max(axis=2)


def estimar_angulo(gris: np.ndarray, maximo: float = ANGULO_MAXIMO) -> float:
    """Busca el giro que deja las líneas de texto más marcadas en la proyección horizontal, hasta `maximo` grados."""
    alto, ancho = gris.shape
    escala = min(1.0, 1000 / max(alto, ancho))
    chica = cv2.resize(gris, None, fx=escala, fy=escala, interpolation=cv2.INTER_AREA)
    _, binaria = cv2.threshold(chica, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    centro = (binaria.shape[1] / 2, binaria.shape[0] / 2)
    tamano = (binaria.shape[1], binaria.shape[0])

    def nitidez(angulo: float) -> float:
        giro = cv2.getRotationMatrix2D(centro, angulo, 1.0)
        rotada = cv2.warpAffine(binaria, giro, tamano, flags=cv2.INTER_NEAREST, borderValue=0)
        perfil = rotada.sum(axis=1, dtype=np.float64)
        return float(np.sum(np.diff(perfil) ** 2))

    # Sin tinta suficiente no hay líneas que medir: una página casi vacía no se gira.
    if np.count_nonzero(binaria) < binaria.size * TINTA_MINIMA:
        return 0.0

    candidatos = np.arange(-maximo, maximo + 0.01, 0.5)
    mejor = max(candidatos, key=nitidez)
    finos = np.arange(mejor - 0.5, mejor + 0.51, 0.1)
    angulo = float(round(max(finos, key=nitidez), 2))
    # Solo se gira si mejora de verdad: un dibujo o una tabla no deben torcerse por una diferencia mínima.
    if nitidez(angulo) < nitidez(0.0) * MEJORA_MINIMA:
        return 0.0
    # El signo es el que se aplica para enderezar.
    return angulo


def hay_ruido(imagen_bgr: np.ndarray) -> bool:
    """Se mide en la imagen tal como llegó: quitar el color esconde buena parte del ruido."""
    gris = cv2.cvtColor(imagen_bgr, cv2.COLOR_BGR2GRAY)
    diferencia = cv2.absdiff(gris, cv2.medianBlur(gris, 3))
    return float(np.mean(diferencia)) >= UMBRAL_RUIDO


def _reducir_ruido(gris: np.ndarray) -> np.ndarray:
    return cv2.fastNlMeansDenoising(gris, h=12, templateWindowSize=7, searchWindowSize=15)


def _mejorar_contraste(gris: np.ndarray) -> np.ndarray:
    claro = float(np.percentile(gris, 95))
    oscuro = float(np.percentile(gris, 1))
    if claro - oscuro > 1:
        gris = np.clip((gris.astype(np.float32) - oscuro) * 255.0 / (claro - oscuro), 0, 255).astype(np.uint8)
    return cv2.createCLAHE(clipLimit=1.5, tileGridSize=(8, 8)).apply(gris)


def preprocesar(imagen_bgr: np.ndarray) -> PaginaProcesada:
    gris = a_grises_sin_color(imagen_bgr)
    alto, ancho = gris.shape
    lado = max(alto, ancho)
    escala = 1.0
    if lado < configuracion.LADO_MINIMO:
        escala = configuracion.LADO_MINIMO / lado
    elif lado > configuracion.LADO_MAXIMO:
        escala = configuracion.LADO_MAXIMO / lado
    if escala != 1.0:
        interpolacion = cv2.INTER_CUBIC if escala > 1 else cv2.INTER_AREA
        gris = cv2.resize(gris, None, fx=escala, fy=escala, interpolation=interpolacion)

    ruido_eliminado = hay_ruido(imagen_bgr)
    if ruido_eliminado:
        gris = _reducir_ruido(gris)
    gris = _mejorar_contraste(gris)

    angulo = estimar_angulo(gris)
    alto_e, ancho_e = gris.shape
    giro = np.eye(3)
    if abs(angulo) >= ANGULO_MINIMO_PARA_ROTAR:
        giro[:2] = cv2.getRotationMatrix2D((ancho_e / 2, alto_e / 2), angulo, 1.0)
        gris = cv2.warpAffine(
            gris, giro[:2], (ancho_e, alto_e), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=255
        )
    else:
        angulo = 0.0

    original_a_procesada = giro @ np.array([[escala, 0, 0], [0, escala, 0], [0, 0, 1]], dtype=np.float64)
    a_original = np.linalg.inv(original_a_procesada)[:2]
    return PaginaProcesada(
        imagen=cv2.cvtColor(gris, cv2.COLOR_GRAY2BGR),
        angulo=angulo,
        ruido_eliminado=ruido_eliminado,
        a_original=a_original,
    )
