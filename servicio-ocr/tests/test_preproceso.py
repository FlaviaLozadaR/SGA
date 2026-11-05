import cv2
import numpy as np
import pytest

from app import configuracion
from app.preproceso import a_grises_sin_color, estimar_angulo, preprocesar


def pagina_con_texto(ancho: int = 1200, alto: int = 1600) -> np.ndarray:
    imagen = np.full((alto, ancho, 3), 255, dtype=np.uint8)
    for y in range(100, alto - 100, 60):
        cv2.putText(imagen, "Linea de texto de prueba 0123456789", (80, y), cv2.FONT_HERSHEY_SIMPLEX, 1.1, (0, 0, 0), 2)
    return imagen


def rotar(imagen: np.ndarray, angulo: float) -> np.ndarray:
    alto, ancho = imagen.shape[:2]
    giro = cv2.getRotationMatrix2D((ancho / 2, alto / 2), angulo, 1.0)
    return cv2.warpAffine(imagen, giro, (ancho, alto), borderValue=(255, 255, 255))


@pytest.mark.parametrize("angulo", [-5.0, -2.5, -0.8, 0.0, 1.1, 3.0, 6.0])
def test_estima_el_giro_que_endereza(angulo):
    gris = cv2.cvtColor(rotar(pagina_con_texto(), angulo), cv2.COLOR_BGR2GRAY)
    assert estimar_angulo(gris) == pytest.approx(-angulo, abs=0.3)


def test_una_pagina_derecha_no_se_toca():
    assert preprocesar(pagina_con_texto()).angulo == 0.0


def test_una_pagina_en_blanco_no_se_gira():
    assert preprocesar(np.full((1000, 800, 3), 255, dtype=np.uint8)).angulo == 0.0


def test_una_imagen_sin_lineas_de_texto_no_se_gira_por_una_mejora_minima():
    generador = np.random.default_rng(3)
    imagen = np.full((1000, 800), 255, dtype=np.uint8)
    for _ in range(400):
        x, y = int(generador.integers(0, 790)), int(generador.integers(0, 990))
        imagen[y : y + 8, x : x + 8] = 0
    assert estimar_angulo(imagen) == 0.0


def test_un_sello_de_color_casi_desaparece_y_la_tinta_negra_no():
    imagen = np.full((10, 10, 3), 255, dtype=np.uint8)
    imagen[0, 0] = (40, 30, 190)  # Rojo, en BGR
    imagen[0, 1] = (170, 60, 30)  # Azul, en BGR
    imagen[0, 2] = (20, 20, 20)  # Tinta negra
    gris = a_grises_sin_color(imagen)
    assert gris[0, 0] > 150
    assert gris[0, 1] > 150
    assert gris[0, 2] < 40


def test_elimina_el_ruido_solo_cuando_hay_ruido():
    limpia = pagina_con_texto()
    assert preprocesar(limpia).ruido_eliminado is False
    generador = np.random.default_rng(1)
    ruidosa = np.clip(limpia.astype(np.float32) + generador.normal(0, 18, limpia.shape), 0, 255).astype(np.uint8)
    assert preprocesar(ruidosa).ruido_eliminado is True


def test_mejora_el_contraste_de_una_pagina_lavada():
    lavada = (pagina_con_texto().astype(np.float32) * 0.4 + 120).astype(np.uint8)
    salida = cv2.cvtColor(preprocesar(lavada).imagen, cv2.COLOR_BGR2GRAY)
    assert int(np.percentile(salida, 99.9)) - int(np.percentile(salida, 0.5)) > 150


def test_amplia_una_imagen_chica_y_reduce_una_enorme():
    chica = preprocesar(pagina_con_texto(600, 800))
    assert max(chica.imagen.shape[:2]) == configuracion.LADO_MINIMO
    enorme = preprocesar(cv2.resize(pagina_con_texto(), (3000, 4000)))
    assert max(enorme.imagen.shape[:2]) == configuracion.LADO_MAXIMO


@pytest.mark.parametrize("angulo,tamano", [(0.0, (1200, 1600)), (3.0, (1200, 1600)), (-2.0, (600, 800))])
def test_lleva_una_marca_de_la_pagina_procesada_a_la_original(angulo, tamano):
    """Lo que se resalta debe caer sobre el mismo lugar del documento original."""
    ancho, alto = tamano
    original = rotar(pagina_con_texto(ancho, alto), angulo)
    marca = (int(ancho * 0.6), int(alto * 0.3))
    original[marca[1] - 10 : marca[1] + 10, marca[0] - 10 : marca[0] + 10] = (0, 0, 255)

    procesada = preprocesar(original)
    m = np.vstack([procesada.a_original, [0, 0, 1]])
    directa = np.linalg.inv(m)
    x, y, _ = directa @ np.array([marca[0], marca[1], 1.0])
    assert procesada.punto_a_original(float(x), float(y)) == pytest.approx(marca, abs=0.01)
    assert 0 <= x < procesada.imagen.shape[1]
    assert 0 <= y < procesada.imagen.shape[0]
