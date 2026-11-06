"""Las correcciones a mano, una por una, sobre imágenes sencillas."""

import numpy as np
import pytest

from app.correcciones import aplicar
from app.errores import ErrorOcr


@pytest.fixture
def pagina():
    imagen = np.full((600, 400, 3), 255, np.uint8)
    imagen[100:140, 50:350] = 0  # un renglón de «texto»
    return imagen


def test_quitar_mancha_borra_un_disco_negro_y_deja_el_texto():
    imagen = np.full((600, 400, 3), 255, np.uint8)
    imagen[100:140, 50:350] = 0
    imagen[400:460, 200:260] = 0
    resultado = aplicar("quitar_mancha", imagen, {"x": 230 / 400, "y": 430 / 600, "radio": 0.15})
    assert resultado[400:460, 200:260].mean() > 245, "la mancha desapareció"
    assert resultado[100:140, 50:350].mean() < 10, "el texto sigue"
    assert imagen[400:460, 200:260].mean() == 0, "la imagen recibida no se modifica"


def test_girar_90_intercambia_ancho_y_alto(pagina):
    assert aplicar("girar", pagina, {"grados": 90}).shape[:2] == (400, 600)
    assert aplicar("girar", pagina, {"grados": -90}).shape[:2] == (400, 600)
    assert aplicar("girar", pagina, {"grados": 180}).shape == pagina.shape


def test_girar_a_la_derecha_y_a_la_izquierda_son_opuestos(pagina):
    izquierda = aplicar("girar", pagina, {"grados": 90})
    derecha = aplicar("girar", pagina, {"grados": -90})
    assert not np.array_equal(izquierda, derecha)
    assert np.array_equal(aplicar("girar", izquierda, {"grados": -90}), pagina)


def test_enderezar_a_mano_gira_un_poco_y_rellena_de_blanco(pagina):
    resultado = aplicar("enderezar", pagina, {"grados": 5})
    assert resultado.shape == pagina.shape
    assert tuple(resultado[0, 0]) == (255, 255, 255)
    assert not np.array_equal(resultado, pagina)


def test_recortar_usa_proporciones_de_la_imagen(pagina):
    resultado = aplicar("recortar", pagina, {"x": 0.25, "y": 0.5, "ancho": 0.5, "alto": 0.25})
    assert resultado.shape[:2] == (150, 200)


def test_recortar_no_sale_de_la_imagen(pagina):
    assert aplicar("recortar", pagina, {"x": 0.8, "y": 0.8, "ancho": 1.0, "alto": 1.0}).shape[:2] == (120, 80)


@pytest.mark.parametrize(
    "operacion,parametros",
    [("girar", {"grados": 45}), ("enderezar", {"grados": 31}), ("recortar", {"x": 0, "y": 0, "ancho": 0, "alto": 1}), ("quitar_mancha", {"y": 0.5, "radio": 0.1}), ("mágica", {})],
)
def test_lo_invalido_se_rechaza_con_un_mensaje_en_espanol(pagina, operacion, parametros):
    with pytest.raises(ErrorOcr) as error:
        aplicar(operacion, pagina, parametros)
    assert error.value.estado_http == 422 and error.value.mensaje
