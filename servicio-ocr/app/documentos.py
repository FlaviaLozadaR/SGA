"""Convierte lo recibido (PDF o imagen) en páginas. Trabaja solo en memoria."""

import cv2
import numpy as np
import pypdfium2

from . import configuracion, errores
from .pdf import BLOQUEO_PDFIUM


def cargar_paginas(contenido: bytes) -> list[np.ndarray]:
    """Devuelve las páginas como imágenes BGR. Rechaza con un error claro lo que no puede leer."""
    if not contenido:
        raise errores.archivo_vacio()
    if contenido[:5] == b"%PDF-":
        return _paginas_de_pdf(contenido)
    return _paginas_de_imagen(contenido)


def _paginas_de_pdf(contenido: bytes) -> list[np.ndarray]:
    with BLOQUEO_PDFIUM:
        return _leer_pdf(contenido)


def _leer_pdf(contenido: bytes) -> list[np.ndarray]:
    try:
        pdf = pypdfium2.PdfDocument(contenido)
    except pypdfium2.PdfiumError as error:
        if "password" in str(error).lower():
            raise errores.archivo_ilegible("El PDF está protegido con contraseña.") from error
        raise errores.archivo_ilegible("El PDF está dañado.") from error

    try:
        total = len(pdf)
        if total == 0:
            raise errores.archivo_ilegible("El PDF no tiene páginas.")
        if total > configuracion.PAGINAS_MAXIMAS:
            raise errores.demasiadas_paginas(total, configuracion.PAGINAS_MAXIMAS)
        paginas = []
        for indice in range(total):
            pagina = pdf[indice]
            mapa = pagina.render(scale=configuracion.DPI_PDF / 72).to_numpy()
            paginas.append(_a_bgr(mapa, rev_rgb=mapa.ndim == 3))
            pagina.close()
        return paginas
    finally:
        pdf.close()


def _paginas_de_imagen(contenido: bytes) -> list[np.ndarray]:
    datos = np.frombuffer(contenido, dtype=np.uint8)
    # Un TIFF puede traer varias páginas.
    ok, imagenes = cv2.imdecodemulti(datos, cv2.IMREAD_COLOR)
    if not ok or not imagenes:
        raise errores.archivo_ilegible()
    if len(imagenes) > configuracion.PAGINAS_MAXIMAS:
        raise errores.demasiadas_paginas(len(imagenes), configuracion.PAGINAS_MAXIMAS)
    return list(imagenes)


def _a_bgr(mapa: np.ndarray, rev_rgb: bool) -> np.ndarray:
    if mapa.ndim == 2:
        return cv2.cvtColor(mapa, cv2.COLOR_GRAY2BGR)
    if mapa.shape[2] == 4:
        return mapa[:, :, :3].copy() if rev_rgb else cv2.cvtColor(mapa, cv2.COLOR_RGBA2BGR)
    return mapa.copy()
