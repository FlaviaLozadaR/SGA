import pytest

from app.correccion import SIMILITUD_MINIMA, buscar, clave, limpiar_listas

PROVEEDORES = [
    "Servicios Andinos de Ingeniería S.R.L.",
    "Transportes del Oriente S.A.",
    "Montajes Chaco Ltda.",
    "Inspecciones Técnicas Sucre S.R.L.",
    "Suministros Industriales Tarija S.A.",
    "Consultores Valle Alto S.R.L.",
]


class TestClave:
    def test_ignora_tildes_mayusculas_espacios_y_puntuacion(self):
        assert clave("Servicios Andinos de Ingeniería S.R.L.") == clave("serviciosandinos de INGENIERIA srl")

    def test_un_texto_sin_letras_queda_vacio(self):
        assert clave(" .,- ") == ""


class TestBuscar:
    @pytest.mark.parametrize(
        "leido,esperado",
        [
            ("Servicios Andinos de Ingenieria S.R.L.", "Servicios Andinos de Ingeniería S.R.L."),  # tilde
            ("Suministros IndustrialesTarijaS.A.", "Suministros Industriales Tarija S.A."),  # palabras pegadas
            ("Montajes Chaco.Ltdà.", "Montajes Chaco Ltda."),  # signos de más
            ("Transportes del Oriente S.A", "Transportes del Oriente S.A."),  # punto de menos
            ("TRANSPORTES DEL ORIENTE SA", "Transportes del Oriente S.A."),
        ],
    )
    def test_corrige_lo_que_solo_cambia_en_tildes_espacios_o_puntuacion(self, leido, esperado):
        coincidencia = buscar(leido, PROVEEDORES)
        assert coincidencia is not None
        assert coincidencia.valor == esperado
        assert coincidencia.exacta
        assert coincidencia.cambia_letras is False

    def test_corrige_una_letra_mal_leida_pero_lo_marca_como_con_cambio_de_letras(self):
        coincidencia = buscar("Montajes Chaco Ltda", ["Montajes Chaco Ltda."])
        assert coincidencia is not None and coincidencia.exacta
        mal = buscar("Montajes Chaoc Ltda.", PROVEEDORES)
        assert mal is not None
        assert mal.valor == "Montajes Chaco Ltda."
        assert mal.cambia_letras is True
        assert SIMILITUD_MINIMA <= mal.similitud < 1.0

    @pytest.mark.parametrize(
        "desconocido",
        ["Constructora Mamoré Ltda.", "Hidrocarburos del Sur S.A.", "Banco Ejemplo", "abc", "Servicios de Limpieza S.R.L."],
    )
    def test_no_corrige_lo_que_no_esta_en_la_lista(self, desconocido):
        assert buscar(desconocido, PROVEEDORES) is None

    def test_no_adivina_cuando_dos_candidatos_son_casi_iguales(self):
        parecidas = ["Servicios Andinos S.A.", "Servicios Andinas S.A."]
        assert buscar("Servicios Andinos S.A", parecidas) is not None  # Este sí coincide exacto con uno
        assert buscar("Servicios Andinxs S.A.", parecidas) is None  # Este queda en medio de los dos

    def test_una_empresa_parecida_pero_distinta_se_corrige_solo_marcada(self):
        """El caso peligroso: otra empresa con nombre casi igual. Nunca debe quedar como segura."""
        coincidencia = buscar("Servicios Andinos de Ingeniería Civil S.A.", PROVEEDORES)
        if coincidencia is not None:
            assert coincidencia.cambia_letras is True
            assert not coincidencia.exacta

    def test_listas_vacias_o_sin_texto_no_fallan(self):
        assert buscar("Algo", []) is None
        assert buscar("", PROVEEDORES) is None
        assert buscar("Algo", ["", " ", "."]) is None


class TestLimpiarListas:
    def test_acepta_listas_de_textos(self):
        assert limpiar_listas({"proveedores": ["A", " ", "B"]}) == {"proveedores": ["A", "B"]}

    @pytest.mark.parametrize("malo", [[], "texto", {"a": "no es lista"}, {"a": [1, 2]}, {"a": ["x"] * 2001}])
    def test_rechaza_lo_que_no_es_un_objeto_de_listas_de_textos(self, malo):
        with pytest.raises(ValueError):
            limpiar_listas(malo)

    def test_recorta_textos_demasiado_largos(self):
        assert len(limpiar_listas({"a": ["x" * 1000]})["a"][0]) == 200
