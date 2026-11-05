import re

import pytest

from app.extraccion import (
    PaginaLeida,
    agrupar_filas,
    corregir_confusiones,
    detectar_plantilla,
    extraer_campo,
    normalizar,
    normalizar_valor,
    poligono_de_tramo,
)
from app.plantillas import CampoPlantilla, Plantilla, Zona

from .conftest import linea


def campo(**ajustes) -> CampoPlantilla:
    base = dict(campo="numeroPedido", etiqueta="Pedido", regex=re.compile(r"pedido\D{0,6}(?P<valor>\d{10})", re.I), tipo="numero")
    return CampoPlantilla(**{**base, **ajustes})


def pagina(*lineas, numero: int = 1, alto: int = 1000, ancho: int = 1000) -> PaginaLeida:
    return PaginaLeida(numero=numero, ancho=ancho, alto=alto, filas=agrupar_filas(list(lineas)))


class TestFilas:
    def test_junta_trozos_a_la_misma_altura_de_izquierda_a_derecha(self):
        filas = agrupar_filas([linea("derecha", x=600, y=102), linea("izquierda", x=100, y=100), linea("abajo", y=200)])
        assert [f.texto for f in filas] == ["izquierda derecha", "abajo"]

    def test_tolera_una_pequena_inclinacion_pero_no_mezcla_renglones(self):
        filas = agrupar_filas([linea("a", y=100, alto=30), linea("b", x=600, y=110, alto=30), linea("c", y=140, alto=30)])
        assert [f.texto for f in filas] == ["a b", "c"]

    def test_los_tramos_ubican_cada_trozo_en_el_texto(self):
        fila = agrupar_filas([linea("ab", x=0), linea("cde", x=500)])[0]
        assert fila.tramos == ((0, 2), (3, 6))


class TestNormalizar:
    def test_quita_tildes_sin_cambiar_la_longitud(self):
        assert normalizar("Número Ñandú") == "Numero Nandu"
        assert len(normalizar("áéíóúñ°–")) == len("áéíóúñ°–")

    def test_corrige_confusiones_solo_dentro_de_codigos(self):
        assert corregir_confusiones("45OO1234l6") == "4500123416"
        assert corregir_confusiones("Oficina Lima") == "Oficina Lima"


class TestValores:
    @pytest.mark.parametrize(
        "crudo,esperado",
        [("128.000,50", "128000.50"), ("128.000,00", "128000"), ("1.234.567,25", "1234567.25"), ("12000", "12000"), ("128,000.50", "128000.50")],
    )
    def test_monto(self, crudo, esperado):
        assert normalizar_valor(crudo, campo(tipo="monto")) == (esperado, True)

    def test_monto_invalido_no_se_inventa(self):
        assert normalizar_valor("12.34.56", campo(tipo="monto"))[1] is False

    @pytest.mark.parametrize("crudo,esperado", [("05/11/2026", "2026-11-05"), ("5-1-2026", "2026-01-05"), ("05 / 11 / 2026", "2026-11-05")])
    def test_fecha_pasa_a_iso(self, crudo, esperado):
        assert normalizar_valor(crudo, campo(tipo="fecha")) == (esperado, True)

    @pytest.mark.parametrize("crudo", ["31/13/2026", "32/01/2026", "ayer"])
    def test_fecha_imposible_queda_invalida(self, crudo):
        assert normalizar_valor(crudo, campo(tipo="fecha"))[1] is False

    def test_codigo_sin_espacios_y_en_mayusculas(self):
        assert normalizar_valor("cm - 2024 - 017", campo(tipo="codigo")) == ("CM-2024-017", True)

    def test_lista_solo_acepta_sus_opciones(self):
        lista = campo(tipo="lista", opciones=("BOB", "USD"))
        assert normalizar_valor("bob", lista) == ("BOB", True)
        assert normalizar_valor("EUR", lista)[1] is False

    def test_el_texto_conserva_el_punto_final(self):
        assert normalizar_valor(" Montajes Chaco Ltda. ", campo(tipo="texto")) == ("Montajes Chaco Ltda.", True)

    def test_formato_que_no_coincide_invalida(self):
        con_formato = campo(tipo="numero", formato=re.compile(r"^\d{10}$"))
        assert normalizar_valor("123", con_formato)[1] is False


class TestExtraerCampo:
    def test_valor_en_la_misma_linea_que_su_etiqueta(self):
        hallado = extraer_campo(campo(), [pagina(linea("Número de pedido: 4500123456"))], 0.8)
        assert hallado.valor == "4500123456"
        assert hallado.requiere_revision is False
        assert hallado.confianza == pytest.approx(0.97)

    def test_valor_en_otro_trozo_de_la_fila(self):
        hallado = extraer_campo(campo(), [pagina(linea("Pedido:", x=100), linea("4500123456", x=600))], 0.8)
        assert hallado.valor == "4500123456"
        # El resaltado cae sobre el valor, no sobre la etiqueta.
        assert hallado.poligono[0][0] >= 600

    def test_resalta_solo_el_valor_aunque_venga_junto_a_la_etiqueta(self):
        hallado = extraer_campo(campo(), [pagina(linea("Pedido:4500123456", x=100, ancho=170))], 0.8)
        assert hallado.poligono[0][0] == pytest.approx(170)  # 7 de 17 letras
        assert hallado.poligono[1][0] == pytest.approx(270)

    def test_si_no_lo_halla_lo_dice_y_no_inventa(self):
        hallado = extraer_campo(campo(), [pagina(linea("Sin nada que ver"))], 0.8)
        assert (hallado.valor, hallado.confianza, hallado.requiere_revision, hallado.poligono) == ("", 0.0, True, None)

    def test_baja_confianza_del_motor_pide_revision(self):
        hallado = extraer_campo(campo(), [pagina(linea("Pedido 4500123456", confianza=0.6))], 0.8)
        assert hallado.valor == "4500123456"
        assert hallado.requiere_revision is True

    def test_confusiones_se_corrigen_pero_bajan_la_confianza(self):
        hallado = extraer_campo(campo(), [pagina(linea("Pedido 45OO123456", confianza=0.99))], 0.8)
        assert hallado.valor == "4500123456"
        assert hallado.confianza == pytest.approx(0.99 * 0.9)

    def test_valor_con_formato_invalido_pide_revision(self):
        fecha = campo(tipo="fecha", regex=re.compile(r"inicio\D*(?P<valor>\d+/\d+/\d+)", re.I))
        hallado = extraer_campo(fecha, [pagina(linea("Inicio 45/13/2026"))], 0.8)
        assert hallado.requiere_revision is True

    def test_prefiere_la_zona_esperada(self):
        en_zona = campo(zona=Zona(0, 0.5, 1, 0.5))
        arriba = linea("Pedido 1111111111", y=100)
        abajo = linea("Pedido 2222222222", y=800)
        hallado = extraer_campo(en_zona, [pagina(arriba, abajo)], 0.8)
        assert hallado.valor == "2222222222"

    def test_fuera_de_la_zona_lo_halla_con_menos_confianza(self):
        en_zona = campo(zona=Zona(0, 0.5, 1, 0.5))
        hallado = extraer_campo(en_zona, [pagina(linea("Pedido 1111111111", y=100, confianza=0.9))], 0.8)
        assert hallado.valor == "1111111111"
        assert hallado.confianza == pytest.approx(0.9 * 0.85)
        assert hallado.requiere_revision is True

    def test_busca_en_todas_las_paginas(self):
        paginas = [pagina(linea("Portada"), numero=1), pagina(linea("Pedido 4500123456"), numero=2)]
        hallado = extraer_campo(campo(), paginas, 0.8)
        assert (hallado.valor, hallado.pagina) == ("4500123456", 2)

    def test_puede_limitarse_a_una_pagina(self):
        paginas = [pagina(linea("Pedido 1111111111"), numero=1), pagina(linea("Pedido 2222222222"), numero=2)]
        assert extraer_campo(campo(pagina=2), paginas, 0.8).valor == "2222222222"

    def test_el_tope_de_confianza_obliga_a_revisar_el_texto_libre(self):
        texto = campo(tipo="texto", regex=re.compile(r"empresa\W*(?P<valor>\S.+)$", re.I), confianza_maxima=0.75)
        hallado = extraer_campo(texto, [pagina(linea("Empresa: Montajes Chaco", confianza=0.99))], 0.8)
        assert hallado.confianza == 0.75
        assert hallado.requiere_revision is True

    def test_lee_una_etiqueta_con_tilde_con_regex_sin_tilde(self):
        fecha = campo(tipo="fecha", regex=re.compile(r"emision\D*(?P<valor>\d+/\d+/\d+)", re.I))
        assert extraer_campo(fecha, [pagina(linea("Fecha de emisión: 05/11/2026"))], 0.8).valor == "2026-11-05"


class TestPoligono:
    def test_fuera_de_la_fila_no_da_poligono(self):
        fila = agrupar_filas([linea("abc")])[0]
        assert poligono_de_tramo(fila, 10, 12) == ([], 0.0)


class TestDeteccion:
    def plantillas(self):
        def plantilla(identificador, *palabras):
            return Plantilla(id=identificador, nombre=identificador, deteccion=palabras, campos=())

        return {"a": plantilla("a", "boletin de medicion"), "b": plantilla("b", "factura")}

    def test_elige_por_palabras_clave_aunque_falten_espacios_y_tildes(self):
        assert detectar_plantilla(self.plantillas(), "Boletindemedicion N° 1").id == "a"
        assert detectar_plantilla(self.plantillas(), "FACTURA N° 123").id == "b"

    def test_sin_coincidencias_no_elige(self):
        assert detectar_plantilla(self.plantillas(), "Carta de agradecimiento") is None
