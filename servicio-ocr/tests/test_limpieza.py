"""La limpieza automática: el puntaje de confianza y lo que hace sobre páginas con defectos conocidos."""

import pathlib

import cv2
import numpy as np
import pytest

from app.limpieza import UMBRAL_CONFIANZA, calcular_confianza, limpiar_imagen, _detectar_borde_cortado
from generar_escaneos import Defectos, degradar, paginas_base


@pytest.fixture(scope="module")
def base():
    return paginas_base(1, semilla=5)[0]


def escanear(base, **defectos):
    return degradar(base, Defectos("prueba", **defectos), semilla=7)


# ---------------------------------------------------------------- puntaje de confianza


class TestPuntajeDeConfianza:
    SIN_PROBLEMAS = dict(angulo=0.0, manchas_que_quedan=0, tinta_perdida=0.0, recorte=0.0, contraste=0.95)

    def puntaje(self, **cambios):
        return calcular_confianza(**{**self.SIN_PROBLEMAS, **cambios})

    def test_una_pagina_sin_problemas_tiene_confianza_total_y_ninguna_razon(self):
        assert self.puntaje() == (1.0, [])

    def test_un_giro_pequeno_casi_no_resta(self):
        puntaje, razones = self.puntaje(angulo=2.5)
        assert puntaje == 1.0 and razones == []
        assert self.puntaje(angulo=-4.0)[0] > UMBRAL_CONFIANZA

    def test_un_angulo_grande_baja_la_confianza_y_dice_por_que(self):
        puntaje, razones = self.puntaje(angulo=-13.0)
        assert puntaje < UMBRAL_CONFIANZA
        assert "ángulo" in razones[0] and "13°" in razones[0]

    def test_el_signo_del_giro_no_importa(self):
        assert self.puntaje(angulo=11)[0] == self.puntaje(angulo=-11)[0]

    def test_cada_mancha_que_no_se_pudo_quitar_resta_y_se_explica(self):
        uno, razones_uno = self.puntaje(manchas_que_quedan=1)
        dos, razones_dos = self.puntaje(manchas_que_quedan=2)
        assert 1.0 > uno > dos
        assert "mancha" in razones_uno[0] and "2 manchas" in razones_dos[0]

    def test_perder_trazo_es_cambio_excesivo(self):
        assert self.puntaje(tinta_perdida=0.03) == (1.0, [])
        puntaje, razones = self.puntaje(tinta_perdida=0.12)
        assert puntaje < UMBRAL_CONFIANZA
        assert "Cambió demasiado" in razones[0]

    def test_recortar_mucho_papel_se_avisa(self):
        puntaje, razones = self.puntaje(recorte=0.40)
        assert puntaje < 1.0
        assert "recortó mucho" in razones[0]

    def test_poco_contraste_en_el_original_se_avisa(self):
        puntaje, razones = self.puntaje(contraste=0.35)
        assert puntaje < UMBRAL_CONFIANZA
        assert "contraste" in razones[0]

    def test_una_grapa_en_la_imagen_limpia_baja_la_confianza_y_avisa(self):
        puntaje, razones = self.puntaje(grapas_restantes=1)
        assert puntaje < 1.0
        assert "grapa" in razones[0] or "mancha" in razones[0]

    def test_varias_grapas_en_la_imagen_limpia_bajan_mas(self):
        uno, _ = self.puntaje(grapas_restantes=1)
        dos, _ = self.puntaje(grapas_restantes=2)
        assert uno > dos

    def test_pocas_motas_en_la_imagen_limpia_no_penalizan(self):
        puntaje, razones = self.puntaje(motas_restantes=10)
        assert puntaje == 1.0 and razones == []

    def test_exceso_de_motas_en_la_imagen_limpia_avisa(self):
        puntaje, razones = self.puntaje(motas_restantes=60)
        assert puntaje < 1.0
        assert "motas" in razones[0]

    def test_varias_razones_se_suman_y_el_puntaje_no_baja_de_cero(self):
        puntaje, razones = calcular_confianza(angulo=14, manchas_que_quedan=3, tinta_perdida=0.3, recorte=0.5, contraste=0.2)
        assert puntaje == 0.0 and len(razones) == 5

    def test_el_puntaje_siempre_esta_entre_cero_y_uno(self):
        for angulo in (0, 5, 12, 40):
            for manchas in (0, 1, 5):
                for contraste in (0.1, 0.9):
                    puntaje, _ = calcular_confianza(
                        angulo=angulo, manchas_que_quedan=manchas, tinta_perdida=0.0, recorte=0.0, contraste=contraste
                    )
                    assert 0.0 <= puntaje <= 1.0

    def test_la_confianza_baja_se_marca_como_dudosa(self, base):
        pagina = limpiar_imagen(escanear(base, angulo=0).imagen)
        assert pagina.confianza >= UMBRAL_CONFIANZA and not pagina.dudosa
        dudosa = limpiar_imagen(escanear(base, angulo=13).imagen)
        assert dudosa.confianza < UMBRAL_CONFIANZA and dudosa.dudosa


# ---------------------------------------------------------------- lo que hace sobre la imagen


def giro_residual(resultado, escaneo) -> float:
    a = np.vstack([escaneo.verdad["aDegradada"], [0, 0, 1]])
    total = np.vstack([resultado.a_limpia, [0, 0, 1]]) @ a
    return float(np.degrees(np.arctan2(total[1, 0], total[0, 0])))


def texto_conservado(resultado, escaneo) -> float:
    alto, ancho = resultado.imagen.shape[:2]
    tinta = cv2.warpAffine(escaneo.tinta.astype(np.uint8), resultado.a_limpia, (ancho, alto), flags=cv2.INTER_NEAREST)
    oscuro = cv2.dilate((cv2.cvtColor(resultado.imagen, cv2.COLOR_BGR2GRAY) < 140).astype(np.uint8), np.ones((5, 5), np.uint8))
    return float(np.count_nonzero(tinta & oscuro)) / max(int(escaneo.tinta.sum()), 1)


class TestLimpieza:
    @pytest.mark.parametrize("grados", [-6, -2.5, 3, 8])
    def test_endereza_una_pagina_inclinada(self, base, grados):
        escaneo = escanear(base, angulo=grados)
        resultado = limpiar_imagen(escaneo.imagen)
        assert abs(giro_residual(resultado, escaneo)) < 0.5
        assert abs(resultado.metricas["anguloCorregido"] + 0) > 0  # se corrigió algo
        assert texto_conservado(resultado, escaneo) > 0.985

    @pytest.mark.parametrize("grados", [-5, 4])
    def test_endereza_un_papel_girado_sobre_fondo_oscuro_y_lo_recorta(self, base, grados):
        escaneo = escanear(base, angulo=grados, fondo_oscuro=True)
        resultado = limpiar_imagen(escaneo.imagen)
        assert abs(giro_residual(resultado, escaneo)) < 0.5
        gris = cv2.cvtColor(resultado.imagen, cv2.COLOR_BGR2GRAY)
        borde = np.concatenate([gris[:6].ravel(), gris[-6:].ravel(), gris[:, :6].ravel(), gris[:, -6:].ravel()])
        assert np.mean(borde < 80) < 0.01, "no deben quedar bordes negros"
        assert resultado.imagen.shape[0] < escaneo.imagen.shape[0]

    def test_quita_las_bandas_negras_de_los_costados_sin_comerse_el_texto(self, base):
        escaneo = escanear(base, bandas=(0, 0, 70, 90))
        resultado = limpiar_imagen(escaneo.imagen)
        assert resultado.imagen.shape[1] < escaneo.imagen.shape[1] - 120
        assert texto_conservado(resultado, escaneo) > 0.985

    def test_aclara_la_sombra_del_escaner(self, base):
        escaneo = escanear(base, sombra_izquierda=200)
        resultado = limpiar_imagen(escaneo.imagen)
        gris = cv2.cvtColor(resultado.imagen, cv2.COLOR_BGR2GRAY)
        original = cv2.cvtColor(escaneo.imagen, cv2.COLOR_BGR2GRAY)
        # Lo más oscuro de la sombra (junto al borde) mejora mucho; lo demás vuelve a ser papel blanco.
        assert np.median(gris[1000:1200, 0:60]) > np.median(original[1000:1200, 0:60]) + 90
        assert np.median(gris[1000:1200, 100:300]) > 240

    def test_quita_motas_aisladas_y_no_toca_el_texto(self, base):
        escaneo = escanear(base, motas=60)
        resultado = limpiar_imagen(escaneo.imagen)
        assert resultado.metricas["motasQuitadas"] >= 40
        assert texto_conservado(resultado, escaneo) > 0.99

    def test_quita_una_grapa_aislada(self, base):
        escaneo = escanear(base, grapas=1)
        resultado = limpiar_imagen(escaneo.imagen)
        alto, ancho = resultado.imagen.shape[:2]
        grapa = cv2.warpAffine(escaneo.grapas.astype(np.uint8), resultado.a_limpia, (ancho, alto), flags=cv2.INTER_NEAREST) > 0
        gris = cv2.cvtColor(resultado.imagen, cv2.COLOR_BGR2GRAY)
        if grapa.any():
            assert np.mean(gris[grapa] < 140) < 0.2

    def test_una_pagina_limpia_queda_casi_igual_y_con_confianza_total(self, base):
        escaneo = escanear(base, ruido=0)
        resultado = limpiar_imagen(escaneo.imagen)
        assert resultado.imagen.shape == escaneo.imagen.shape
        assert resultado.confianza == 1.0 and resultado.razones == []
        assert texto_conservado(resultado, escaneo) > 0.999

    def test_no_borra_el_codigo_de_barras(self, base):
        """Las barras de un código de barras son sólidas y finas: no deben tomarse por manchas."""
        escaneo = escanear(base, ruido=0)
        resultado = limpiar_imagen(escaneo.imagen)
        franja_antes = escaneo.imagen[80:200, 1040:1560]
        franja_despues = resultado.imagen[80:200, 1040:1560]
        oscuras_antes = np.count_nonzero(cv2.cvtColor(franja_antes, cv2.COLOR_BGR2GRAY) < 128)
        oscuras_despues = np.count_nonzero(cv2.cvtColor(franja_despues, cv2.COLOR_BGR2GRAY) < 128)
        assert oscuras_despues >= 0.99 * oscuras_antes

    def test_un_sello_de_color_no_se_toma_por_una_mancha(self):
        pagina = np.full((2339, 1654, 3), 255, np.uint8)
        cv2.putText(pagina, "Texto de ejemplo", (200, 400), cv2.FONT_HERSHEY_SIMPLEX, 2.0, (20, 20, 20), 3)
        cv2.circle(pagina, (900, 1200), 90, (30, 30, 200), -1)  # un sello rojo, macizo
        resultado = limpiar_imagen(pagina)
        rojo = resultado.imagen[1200, 900]
        assert rojo[2] > 150 and rojo[0] < 120, "el sello sigue ahí"

    def test_una_pagina_en_blanco_no_rompe_y_tiene_confianza_alta(self):
        resultado = limpiar_imagen(np.full((2339, 1654, 3), 255, np.uint8))
        assert resultado.confianza == 1.0
        assert resultado.imagen.shape == (2339, 1654, 3)

    def test_vale_a_otra_resolucion(self, base):
        escaneo = escanear(base, angulo=-4, motas=40)
        mitad = cv2.resize(escaneo.imagen, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
        resultado = limpiar_imagen(mitad)
        assert abs(resultado.metricas["anguloCorregido"] - 4) < 0.6 or abs(resultado.metricas["anguloCorregido"] + 4) < 0.6

    def test_nunca_modifica_la_imagen_que_recibe(self, base):
        escaneo = escanear(base, angulo=5, fondo_oscuro=True, grapas=1, motas=30)
        copia = escaneo.imagen.copy()
        limpiar_imagen(escaneo.imagen)
        assert np.array_equal(escaneo.imagen, copia)

    def test_devuelve_las_metricas_de_lo_que_hizo(self, base):
        resultado = limpiar_imagen(escanear(base, angulo=6, fondo_oscuro=True, motas=30).imagen)
        for clave in ("anguloCorregido", "recortePct", "manchasQuitadas", "motasQuitadas", "tintaPerdidaPct", "contrasteAntes", "contrasteDespues"):
            assert clave in resultado.metricas
        assert resultado.metricas["recortePct"] < 10, "el fondo negro que se quita no cuenta como papel perdido"

    def test_una_pagina_con_poco_contraste_se_marca(self, base):
        escaneo = escanear(base, contraste=0.38)
        resultado = limpiar_imagen(escaneo.imagen)
        assert resultado.dudosa
        assert any("contraste" in r for r in resultado.razones)

    def test_contenido_en_borde_se_detecta_y_avisa(self):
        """Texto que llega al borde derecho se detecta como posible contenido cortado.

        Se ponen renglones de texto que empiezan tan a la derecha que los caracteres
        se cortan en el borde. No son ni motas aisladas ni una banda sólida de escáner,
        por lo que el cleaner los deja y _detectar_borde_cortado los ve.
        """
        imagen = np.full((2339, 1654, 3), 255, np.uint8)
        # Texto centrado (para que no dispare el aviso)
        cv2.putText(imagen, "Texto de ejemplo", (200, 400), cv2.FONT_HERSHEY_SIMPLEX, 2.0, (20, 20, 20), 3)
        # Renglones de texto que se cortan en el borde derecho
        for y in range(300, 2200, 80):
            cv2.putText(imagen, "Rengl", (1620, y), cv2.FONT_HERSHEY_SIMPLEX, 1.2, (20, 20, 20), 2, cv2.LINE_AA)
        resultado = limpiar_imagen(imagen)
        assert any("derecho" in r for r in resultado.razones)

    def test_pagina_limpia_sin_borde_cortado_no_avisa(self, base):
        """Una página limpia sin contenido en el borde no genera avisos de borde cortado."""
        escaneo = escanear(base, ruido=0)
        resultado = limpiar_imagen(escaneo.imagen)
        assert not any("borde" in r for r in resultado.razones)

    def test_metricas_incluyen_borde_cortado(self, base):
        """Las métricas siempre incluyen el campo bordeCortado."""
        resultado = limpiar_imagen(escanear(base).imagen)
        assert "bordeCortado" in resultado.metricas
        assert isinstance(resultado.metricas["bordeCortado"], list)


# ---------------------------------------------------------------- puntaje: borde cortado


class TestBordeCortado:
    def test_sin_tinta_en_borde_no_detecta_nada(self):
        imagen = np.full((2339, 1654, 3), 255, np.uint8)
        cv2.putText(imagen, "Centrado", (200, 400), cv2.FONT_HERSHEY_SIMPLEX, 2.0, (20, 20, 20), 3)
        from app.limpieza import estimar_ppp
        bordes = _detectar_borde_cortado(imagen, estimar_ppp(imagen))
        assert bordes == []

    def test_tinta_en_borde_derecho_se_detecta(self):
        # Texto que desborda el borde derecho: densidad moderada, no fondo sólido de escáner.
        imagen = np.full((2339, 1654, 3), 255, np.uint8)
        for y in range(100, 2200, 60):
            cv2.putText(imagen, "Rengl", (1620, y), cv2.FONT_HERSHEY_SIMPLEX, 1.2, (20, 20, 20), 2, cv2.LINE_AA)
        from app.limpieza import estimar_ppp
        bordes = _detectar_borde_cortado(imagen, estimar_ppp(imagen))
        assert "derecho" in bordes

    def test_tinta_en_borde_superior_se_detecta(self):
        # Fila de texto en el borde superior: densidad moderada (no 100 % de banda negra de escáner).
        imagen = np.full((2339, 1654, 3), 255, np.uint8)
        cv2.putText(imagen, "Encabezado cortado por el margen superior", (10, 8),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, (20, 20, 20), 1, cv2.LINE_AA)
        from app.limpieza import estimar_ppp
        bordes = _detectar_borde_cortado(imagen, estimar_ppp(imagen))
        assert "superior" in bordes

    def test_calcular_confianza_con_borde_cortado_baja_puntaje_y_da_razon(self):
        SIN = dict(angulo=0.0, manchas_que_quedan=0, tinta_perdida=0.0, recorte=0.0, contraste=0.95)
        puntaje_sin, _ = calcular_confianza(**SIN, bordes_cortados=[])
        puntaje_con, razones = calcular_confianza(**SIN, bordes_cortados=["izquierdo"])
        assert puntaje_con < puntaje_sin
        assert any("izquierdo" in r for r in razones)

    def test_dos_bordes_cortados_mencionan_ambos(self):
        SIN = dict(angulo=0.0, manchas_que_quedan=0, tinta_perdida=0.0, recorte=0.0, contraste=0.95)
        _, razones = calcular_confianza(**SIN, bordes_cortados=["superior", "inferior"])
        assert any("superior" in r and "inferior" in r for r in razones)

    def test_borde_cortado_sin_otros_problemas_baja_de_umbral(self):
        SIN = dict(angulo=0.0, manchas_que_quedan=0, tinta_perdida=0.0, recorte=0.0, contraste=0.95)
        puntaje, _ = calcular_confianza(**SIN, bordes_cortados=["derecho"])
        assert puntaje < 1.0


# ---------------------------------------------------------------- archivo de ejemplo: boletín de medición


BOLETIN_PNG = (
    pathlib.Path(__file__).parent.parent / "escaneos_ejemplo" / "reemplazo_boletin.png"
)


@pytest.fixture(scope="module")
def boletin_original():
    img = cv2.imread(str(BOLETIN_PNG))
    assert img is not None, f"No se pudo leer {BOLETIN_PNG}"
    return img


@pytest.fixture(scope="module")
def boletin_limpio(boletin_original):
    return limpiar_imagen(boletin_original)


@pytest.mark.skipif(not BOLETIN_PNG.exists(), reason="archivo de ejemplo no generado")
class TestLimpiezaBoletin:
    """El boletín de medición (encabezado de color, tabla con números pequeños) se limpia sin destruir contenido.

    Caso de regresión para el bug donde solo_polvo eliminaba texto de fuente pequeña
    porque agrupaba caracteres aislados con área < 100 px sin verificar cuántas piezas
    había en el grupo. Con el fix (piezas_por_grupo >= COMPONENTES_DE_TEXTO), el texto
    de la tabla se conserva.
    """

    def test_confianza_alta(self, boletin_limpio):
        resultado = boletin_limpio
        """Un boletín bien generado debe pasar el umbral sin avisos."""
        assert resultado.confianza >= UMBRAL_CONFIANZA, (
            f"confianza {resultado.confianza} < {UMBRAL_CONFIANZA}; razones: {resultado.razones}"
        )

    def test_motas_quitadas_pocas(self, boletin_limpio):
        """El fix a solo_polvo debe preservar el texto: pocas motas eliminadas."""
        assert boletin_limpio.metricas["motasQuitadas"] <= 20, (
            f"motasQuitadas={boletin_limpio.metricas['motasQuitadas']} — probable destrucción de texto"
        )

    def test_tabla_conservada(self, boletin_original, boletin_limpio):
        """La zona de la tabla (filas de datos) conserva al menos el 90 % de su tinta."""
        # Coordenadas de la zona de datos de la tabla (calculadas con el layout del generador):
        # y_tab_top=1024, 6 filas x 84px = y_tab_bot=1528
        y0, y1 = 1024, 1528
        gris_antes = cv2.cvtColor(boletin_original, cv2.COLOR_BGR2GRAY)[y0:y1, :]
        gris_limpia = cv2.cvtColor(boletin_limpio.imagen, cv2.COLOR_BGR2GRAY)[y0:y1, :]
        tinta_antes = float((gris_antes < 128).sum())
        tinta_limpia = float((gris_limpia < 128).sum())
        if tinta_antes == 0:
            return  # nada que medir
        conservacion = tinta_limpia / tinta_antes
        assert conservacion >= 0.90, (
            f"Tabla destruida: tinta antes={tinta_antes:.0f}, limpia={tinta_limpia:.0f}, "
            f"conservación={conservacion*100:.1f}% < 90%"
        )

    def test_no_borde_inferior_falso(self, boletin_limpio):
        """No debe detectarse borde inferior cortado en un documento bien formado."""
        bordes = boletin_limpio.metricas["bordeCortado"]
        assert "inferior" not in bordes, (
            f"borde 'inferior' detectado incorrectamente; bordes={bordes}"
        )


# ---------------------------------------------------------------- tabla densa: 29 filas a escala 0.45


def _imagen_tabla_densa_29filas() -> tuple[np.ndarray, int, int]:
    """Tabla de 29 filas, escala 0.45: cada carácter ~36 px (bien por debajo de 100 px).

    Propósito: verificar que el fix a solo_polvo preserva las celdas de lecturas
    (5-6 caracteres → ≥ 4 piezas → no es polvo) aunque los caracteres sean muy pequeños.
    La columna "Dia" (2 caracteres) sigue siendo eliminada por diseño: 2 piezas < 4 no se
    distinguen de polvo sin información adicional de disposición horizontal.
    """
    H, W = 2338, 1654
    img = np.full((H, W, 3), 255, np.uint8)
    FT = cv2.FONT_HERSHEY_DUPLEX
    rng = np.random.default_rng(99)
    mar = 80
    cv2.rectangle(img, (mar, mar), (W - mar, mar + 60), (150, 60, 20), -1)
    cv2.putText(img, "REGISTRO DE LECTURAS DIARIAS", (mar + 10, mar + 42), FT, 0.65, (255, 255, 255), 1, cv2.LINE_AA)
    cols  = [mar, 230, 430, 630, 830, 1030, 1230, 1430]
    heads = ["Dia", "00:00", "03:00", "09:00", "12:00", "15:00", "18:00", "21:00"]
    alto  = 72
    y = mar + 80
    cv2.rectangle(img, (mar, y), (W - mar, y + alto), (220, 230, 255), -1)
    for x, h in zip(cols, heads):
        cv2.putText(img, h, (x + 4, y + alto - 10), FT, 0.55, (120, 40, 10), 1, cv2.LINE_AA)
    y += alto
    y_top = y
    for dia in range(1, 30):
        if dia % 2 == 0:
            cv2.rectangle(img, (mar, y), (W - mar, y + alto), (248, 248, 250), -1)
        vals   = rng.uniform(98.5, 101.5, 7)
        celdas = [str(dia).zfill(2)] + [f"{v:.2f}" for v in vals]
        for x, v in zip(cols, celdas):
            cv2.putText(img, v, (x + 4, y + alto - 10), FT, 0.45, (0, 0, 0), 1, cv2.LINE_AA)
        cv2.line(img, (mar, y + alto), (W - mar, y + alto), (170, 170, 170), 1)
        y += alto
    return img, y_top, y


@pytest.fixture(scope="module")
def tabla_densa_29():
    img, y_top, y_bot = _imagen_tabla_densa_29filas()
    return img, y_top, y_bot, limpiar_imagen(img)


class TestTablaDensa29Filas:
    """El fix a solo_polvo reduce drásticamente las falsas eliminaciones de texto en tablas densas.

    Escenario: 29 filas de lecturas a escala 0.45 (carácter ~36 px, umbral = 100 px).
    Sin el fix: solo_polvo eliminaba todos los grupos pequeños sin importar cuántas piezas
    hubiera, destruyendo las celdas de lecturas (627 motas).
    Con el fix: las celdas de 5-6 caracteres (≥ 4 piezas) se conservan (< 200 motas).
    La columna Dia (2 caracteres = 2 piezas) sigue siendo eliminada por el fix actual;
    distinguirla de polvo requeriría analizar disposición espacial, lo que está fuera del
    alcance del fix presente.
    """

    def test_motas_reducidas_frente_a_sin_fix(self, tabla_densa_29):
        """Con el fix, las motas eliminadas bajan de ~627 (sin fix) a < 200."""
        _, _, _, resultado = tabla_densa_29
        assert resultado.metricas["motasQuitadas"] < 200, (
            f"motasQuitadas={resultado.metricas['motasQuitadas']} >= 200; "
            "el fix solo_polvo no redujo la eliminación de texto en tabla densa"
        )

    def test_tinta_no_perdida_por_normalizacion(self, tabla_densa_29):
        """El pipeline no reporta pérdida de tinta tras el fix (tintaPerdidaPct ≤ 5%)."""
        _, _, _, resultado = tabla_densa_29
        assert resultado.metricas["tintaPerdidaPct"] <= 5.0, (
            f"tintaPerdidaPct={resultado.metricas['tintaPerdidaPct']}% > 5%"
        )

    def test_confianza_alta(self, tabla_densa_29):
        _, _, _, resultado = tabla_densa_29
        assert resultado.confianza >= UMBRAL_CONFIANZA

    def test_no_borde_falso(self, tabla_densa_29):
        _, _, _, resultado = tabla_densa_29
        assert resultado.metricas["bordeCortado"] == []
