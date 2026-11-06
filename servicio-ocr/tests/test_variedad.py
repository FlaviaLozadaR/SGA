"""Pruebas con entradas de distinto tipo, orientación, tamaño, color y resolución.

Verifica que limpiar_imagen() no rompe con ninguna de estas entradas y que el resultado es siempre
válido. Las pruebas de rendimiento miden el tiempo real y fallan si exceden un límite generoso.

Supuestos (no son reglas del cliente):
- Se espera que las páginas tengan texto visible. Una imagen completamente de un solo color puede
  tener un comportamiento diferente en la normalización de contraste.
- El límite de rendimiento de 20 s/página a 200 ppp es una estimación para hardware promedio; en
  equipos muy lentos o con imágenes de 300 ppp puede superarse sin que eso sea un fallo real.
"""

import io
import time

import cv2
import numpy as np
import pytest

from app.limpieza import limpiar_imagen


# ---------------------------------------------------------------- generador de páginas sintéticas


def pagina(alto: int, ancho: int, fondo=(255, 255, 255), color=True) -> np.ndarray:
    """Imagen sintética con texto simulado, lista para pasar a limpiar_imagen (BGR)."""
    if color:
        img = np.full((alto, ancho, 3), fondo, np.uint8)
    else:
        gris_valor = int(sum(fondo) / 3)
        img = np.full((alto, ancho, 3), gris_valor, np.uint8)
    paso = max(1, int(0.035 * alto))
    escala = max(0.4, min(1.5, ancho / 1654.0))
    for i, y in enumerate(range(int(0.08 * alto), int(0.92 * alto), paso)):
        cv2.putText(img, f"Renglon {i + 1}: Texto de prueba del documento escaneado.", (int(0.04 * ancho), y),
                    cv2.FONT_HERSHEY_SIMPLEX, escala * 0.6, (20, 20, 20), 1, cv2.LINE_AA)
    return img


# ---------------------------------------------------------------- orientación


class TestOrientacion:
    def test_apaisada_a4(self):
        """A4 en paisaje: 297 × 210 mm → ~2338 × 1654 px girado a 1654 × 2338."""
        img = pagina(1654, 2338)
        r = limpiar_imagen(img)
        assert r.imagen.shape[0] > 0 and r.imagen.shape[1] > 0
        assert 0.0 <= r.confianza <= 1.0

    def test_vertical_a4(self):
        """A4 en retrato: 2338 × 1654 px."""
        img = pagina(2338, 1654)
        r = limpiar_imagen(img)
        assert 0.0 <= r.confianza <= 1.0


# ---------------------------------------------------------------- tamaños no A4


class TestTamanhos:
    def test_carta_eeuu(self):
        """Letter 8.5 × 11 pulgadas a 200 ppp → 1700 × 2200 px."""
        img = pagina(2200, 1700)
        assert 0.0 <= limpiar_imagen(img).confianza <= 1.0

    def test_legal(self):
        """Legal 8.5 × 14 pulgadas a 200 ppp → 1700 × 2800 px."""
        img = pagina(2800, 1700)
        assert 0.0 <= limpiar_imagen(img).confianza <= 1.0

    def test_a5(self):
        """A5 148 × 210 mm → 1169 × 1654 px a 200 ppp."""
        img = pagina(1654, 1169)
        assert 0.0 <= limpiar_imagen(img).confianza <= 1.0

    def test_a3(self):
        """A3 420 × 297 mm → 3307 × 2338 px a 200 ppp."""
        img = pagina(3307, 2338)
        assert 0.0 <= limpiar_imagen(img).confianza <= 1.0

    def test_muy_pequena(self):
        """Imagen mínima: no debe causar error."""
        img = np.full((200, 150, 3), 255, np.uint8)
        cv2.putText(img, "Hola", (10, 100), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (20, 20, 20), 1)
        assert 0.0 <= limpiar_imagen(img).confianza <= 1.0


# ---------------------------------------------------------------- resoluciones


class TestResoluciones:
    @pytest.mark.parametrize("escala,etiqueta", [(0.5, "100 ppp"), (1.0, "200 ppp"), (1.5, "300 ppp")])
    def test_distintas_resoluciones(self, escala, etiqueta):
        """La limpieza termina sin error a 100, 200 y 300 ppp."""
        h, w = int(2338 * escala), int(1654 * escala)
        img = pagina(h, w)
        r = limpiar_imagen(img)
        assert 0.0 <= r.confianza <= 1.0, f"Falló a {etiqueta}"


# ---------------------------------------------------------------- color y escala de grises


class TestColor:
    def test_imagen_en_escala_de_grises_convertida_a_bgr(self):
        """Escala de grises convertida a BGR (como hace almacen.py con PDFs)."""
        gris = np.full((2338, 1654), 240, np.uint8)
        cv2.putText(gris, "Texto en gris", (200, 400), cv2.FONT_HERSHEY_SIMPLEX, 2.0, 30, 3)
        bgr = cv2.cvtColor(gris, cv2.COLOR_GRAY2BGR)
        r = limpiar_imagen(bgr)
        assert 0.0 <= r.confianza <= 1.0

    def test_imagen_en_color_sello_azul_no_lo_borra(self):
        """Un sello azul no se confunde con una mancha y se conserva."""
        img = np.full((2338, 1654, 3), 255, np.uint8)
        cv2.putText(img, "Documento oficial", (200, 400), cv2.FONT_HERSHEY_SIMPLEX, 2.0, (20, 20, 20), 3)
        cv2.circle(img, (800, 1200), 120, (200, 50, 50), -1)  # sello azul (BGR)
        r = limpiar_imagen(img)
        assert r.imagen[1200, 800][0] > 100, "El canal B del sello debe conservarse"

    def test_imagen_en_color_sello_rojo(self):
        """Un sello rojo (saturación alta) no se toma por una mancha."""
        img = np.full((2338, 1654, 3), 255, np.uint8)
        cv2.putText(img, "Texto", (200, 400), cv2.FONT_HERSHEY_SIMPLEX, 2.0, (20, 20, 20), 3)
        cv2.circle(img, (800, 1200), 120, (30, 30, 200), -1)  # sello rojo
        r = limpiar_imagen(img)
        assert r.imagen[1200, 800][2] > 150, "El canal R del sello debe conservarse"


# ---------------------------------------------------------------- fondos no blancos


class TestFondos:
    def test_fondo_gris_claro(self):
        """Un fondo gris claro (220, 220, 220) se normaliza hacia blanco."""
        img = pagina(2338, 1654, fondo=(220, 220, 220))
        r = limpiar_imagen(img)
        gris = cv2.cvtColor(r.imagen, cv2.COLOR_BGR2GRAY)
        assert float(np.median(gris)) > 200, "El fondo debe quedar casi blanco tras normalizar"

    def test_fondo_beige_papel_envejecido(self):
        """Un fondo beige / crema no causa error."""
        img = pagina(2338, 1654, fondo=(220, 210, 190))
        r = limpiar_imagen(img)
        assert 0.0 <= r.confianza <= 1.0

    def test_fondo_azulado_escaner(self):
        """Un fondo ligeramente azulado (escaners de bandeja) no causa error."""
        img = pagina(2338, 1654, fondo=(240, 240, 255))
        r = limpiar_imagen(img)
        assert 0.0 <= r.confianza <= 1.0


# ---------------------------------------------------------------- páginas especiales


class TestPaginasEspeciales:
    def test_pagina_en_blanco(self):
        """Una página totalmente en blanco: confianza 1.0 y sin error."""
        r = limpiar_imagen(np.full((2339, 1654, 3), 255, np.uint8))
        assert r.confianza == 1.0

    def test_pagina_casi_vacia(self):
        """Una página con una sola línea de texto no rompe el cleaner."""
        img = np.full((2338, 1654, 3), 255, np.uint8)
        cv2.putText(img, "Solo una linea", (200, 1000), cv2.FONT_HERSHEY_SIMPLEX, 2.0, (20, 20, 20), 3)
        assert 0.0 <= limpiar_imagen(img).confianza <= 1.0

    def test_pagina_completamente_negra(self):
        """Una imagen negra (escaneo tapado) no provoca excepción."""
        r = limpiar_imagen(np.zeros((2338, 1654, 3), np.uint8))
        assert 0.0 <= r.confianza <= 1.0

    def test_imagen_pequena_extrema(self):
        """Imagen mínima (50×50) no provoca división por cero ni excepción."""
        img = np.full((50, 50, 3), 255, np.uint8)
        r = limpiar_imagen(img)
        assert 0.0 <= r.confianza <= 1.0


# ---------------------------------------------------------------- formatos de archivo (via almacen)


class TestFormatos:
    """El almacén lee el archivo y pasa numpy a limpiar_imagen; aquí solo se prueba la decodificación."""

    def _png_bytes(self) -> bytes:
        img = pagina(2338, 1654)
        ok, buf = cv2.imencode(".png", img)
        assert ok
        return buf.tobytes()

    def _jpg_bytes(self) -> bytes:
        img = pagina(2338, 1654)
        ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 85])
        assert ok
        return buf.tobytes()

    def test_decodifica_png_y_limpia(self):
        contenido = self._png_bytes()
        img = cv2.imdecode(np.frombuffer(contenido, np.uint8), cv2.IMREAD_COLOR)
        assert img is not None
        r = limpiar_imagen(img)
        assert 0.0 <= r.confianza <= 1.0

    def test_decodifica_jpg_y_limpia(self):
        contenido = self._jpg_bytes()
        img = cv2.imdecode(np.frombuffer(contenido, np.uint8), cv2.IMREAD_COLOR)
        assert img is not None
        r = limpiar_imagen(img)
        assert 0.0 <= r.confianza <= 1.0

    def test_jpg_calidad_baja_no_rompe(self):
        """Un JPG de calidad muy baja (artefactos de compresión) se limpia sin error."""
        orig = pagina(2338, 1654)
        ok, buf = cv2.imencode(".jpg", orig, [cv2.IMWRITE_JPEG_QUALITY, 20])
        assert ok
        img = cv2.imdecode(np.frombuffer(buf.tobytes(), np.uint8), cv2.IMREAD_COLOR)
        r = limpiar_imagen(img)
        assert 0.0 <= r.confianza <= 1.0


# ---------------------------------------------------------------- rendimiento


class TestRendimiento:
    def test_una_pagina_tarda_menos_de_20_segundos(self):
        """Una sola página a 200 ppp debe limpiar en menos de 20 s en hardware promedio."""
        img = pagina(2338, 1654)
        inicio = time.time()
        limpiar_imagen(img)
        duracion = time.time() - inicio
        assert duracion < 20.0, f"Demasiado lento: {duracion:.1f} s para una página"

    def test_150_paginas_mide_tiempo_total(self, capsys):
        """Mide el tiempo real de 150 páginas (semilla fija para reproducibilidad)."""
        img = pagina(2338, 1654)
        inicio = time.time()
        for _ in range(150):
            limpiar_imagen(img)
        total = time.time() - inicio
        por_pagina = total / 150
        with capsys.disabled():
            print(f"\n[tiempo] 150 paginas: {total:.1f} s  ({por_pagina:.2f} s/pagina)")
        # Solo falla si es extremadamente lento (>20 s/página = 50 min total)
        assert por_pagina < 20.0, f"Demasiado lento: {por_pagina:.1f} s/página"
