"""La API con un motor de prueba. Rápido: no hace OCR de verdad."""

import io
import tempfile

import cv2
import numpy as np
import pytest
from PIL import Image

from app import configuracion

ORIGEN_FRONTEND = "http://localhost:5173"


def png(ancho: int = 1000, alto: int = 1000) -> bytes:
    ok, datos = cv2.imencode(".png", np.full((alto, ancho, 3), 255, dtype=np.uint8))
    assert ok
    return datos.tobytes()


def pdf(paginas: int) -> bytes:
    hojas = [Image.new("RGB", (400, 500), "white") for _ in range(paginas)]
    salida = io.BytesIO()
    hojas[0].save(salida, "PDF", save_all=True, append_images=hojas[1:])
    return salida.getvalue()


def enviar(cliente, contenido: bytes = b"", nombre: str = "doc.png", **datos):
    return cliente.post("/ocr", files={"archivo": (nombre, contenido)}, data=datos)


class TestSalud:
    def test_informa_que_esta_activo_y_que_tipos_lee(self, cliente):
        cuerpo = cliente.get("/salud").json()
        assert cuerpo["estado"] == "activo"
        assert cuerpo["motor"] == "Motor de prueba"
        assert {t["id"] for t in cuerpo["tiposDocumentales"]} == {"td-bm", "td-pedido", "td-contrato", "td-factura"}


class TestOcr:
    def test_devuelve_campos_texto_y_datos_de_pagina(self, cliente):
        respuesta = enviar(cliente, png(), tipoDocumentalId="td-bm")
        assert respuesta.status_code == 200
        cuerpo = respuesta.json()
        assert cuerpo["nombreArchivo"] == "doc.png"
        assert cuerpo["tipoDocumentalId"] == "td-bm"
        assert cuerpo["tipoDetectado"] is False
        assert cuerpo["simulado"] is False
        assert "Número de pedido:" in cuerpo["paginas"][0]["texto"]
        assert cuerpo["paginas"][0]["imagen"] is None
        campos = {c["campo"]: c for c in cuerpo["campos"]}
        assert campos["numeroPedido"]["valor"] == "4500123456"
        assert campos["numeroBoletin"]["valor"] == "BM-2417"
        assert 0 <= campos["numeroPedido"]["confianza"] <= 1

    def test_la_posicion_va_de_0_a_1_y_se_ubica_sobre_el_valor(self, cliente):
        campos = {c["campo"]: c for c in enviar(cliente, png(), tipoDocumentalId="td-bm").json()["campos"]}
        posicion = campos["numeroPedido"]["posicion"]
        assert posicion["pagina"] == 1
        puntos = posicion["poligono"]
        assert len(puntos) == 4
        # El motor de prueba lo puso en x = 500..700 de una imagen ampliada a 1800.
        escala = 1000 / configuracion.LADO_MINIMO
        assert puntos[0] == pytest.approx([500 * escala / 1000, 300 * escala / 1000], abs=0.001)
        assert all(0 <= v <= 1 for p in puntos for v in p)

    def test_los_campos_no_hallados_vuelven_vacios_y_piden_revision(self, cliente):
        campos = {c["campo"]: c for c in enviar(cliente, png(), tipoDocumentalId="td-bm").json()["campos"]}
        assert campos["ges"] == {
            "campo": "ges",
            "etiqueta": "GES",
            "valor": "",
            "confianza": 0.0,
            "requiereRevision": True,
            "posicion": None,
            "valorLeido": None,
            "coincidencia": None,
        }

    def test_detecta_el_tipo_si_no_se_indica(self, cliente):
        cuerpo = enviar(cliente, png()).json()
        assert cuerpo["tipoDocumentalId"] == "td-bm"
        assert cuerpo["tipoDetectado"] is True

    def test_sin_tipo_y_sin_coincidencias_devuelve_solo_el_texto(self, cliente, motor_falso):
        motor_falso.lineas = []
        cuerpo = enviar(cliente, png()).json()
        assert cuerpo["tipoDocumentalId"] is None
        assert cuerpo["campos"] == []

    def test_soporta_pdf_de_varias_paginas(self, cliente):
        cuerpo = enviar(cliente, pdf(3), "doc.pdf", tipoDocumentalId="td-bm").json()
        assert [p["numero"] for p in cuerpo["paginas"]] == [1, 2, 3]

    def test_incluye_la_vista_previa_solo_si_se_pide(self, cliente):
        cuerpo = enviar(cliente, png(), incluirImagenes="true").json()
        assert cuerpo["paginas"][0]["imagen"].startswith("data:image/jpeg;base64,")


class TestListasConocidas:
    """Corrección de lo leído con valores conocidos, por ejemplo los proveedores."""

    PROVEEDORES = ["Servicios Andinos de Ingeniería S.R.L.", "Montajes Chaco Ltda."]

    @staticmethod
    def con_empresa(motor_falso, texto: str):
        from .conftest import linea

        motor_falso.lineas = [
            linea("Boletín de medición", y=100),
            linea(f"Empresa: {texto}", y=400, ancho=700, confianza=0.99),
        ]

    def leer(self, cliente, listas=None):
        import json

        datos = {"tipoDocumentalId": "td-bm"}
        if listas is not None:
            datos["listas"] = json.dumps(listas)
        campos = {c["campo"]: c for c in enviar(cliente, png(), **datos).json()["campos"]}
        return campos["proveedorEmpresa"]

    def test_corrige_tildes_y_guarda_lo_leido(self, cliente, motor_falso):
        self.con_empresa(motor_falso, "Servicios Andinos de Ingenieria S.R.L.")
        campo = self.leer(cliente, {"proveedores": self.PROVEEDORES})
        assert campo["valor"] == "Servicios Andinos de Ingeniería S.R.L."
        assert campo["valorLeido"] == "Servicios Andinos de Ingenieria S.R.L."
        assert campo["coincidencia"] == {"lista": "proveedores", "similitud": 1.0}

    def test_lo_que_coincide_con_la_lista_deja_de_pedir_revision(self, cliente, motor_falso):
        self.con_empresa(motor_falso, "Montajes Chaco Ltda.")
        sin_lista = self.leer(cliente)
        con_lista = self.leer(cliente, {"proveedores": self.PROVEEDORES})
        assert sin_lista["requiereRevision"] is True  # El texto libre pide revisión: tiene tope de confianza.
        assert con_lista["requiereRevision"] is False
        assert con_lista["valorLeido"] is None  # No hubo nada que corregir
        assert con_lista["coincidencia"]["similitud"] == 1.0

    def test_sin_listas_no_cambia_nada(self, cliente, motor_falso):
        self.con_empresa(motor_falso, "Servicios Andinos de Ingenieria S.R.L.")
        campo = self.leer(cliente)
        assert campo["valor"] == "Servicios Andinos de Ingenieria S.R.L."
        assert campo["valorLeido"] is None and campo["coincidencia"] is None

    def test_una_empresa_que_no_esta_en_la_lista_queda_como_se_leyo(self, cliente, motor_falso):
        self.con_empresa(motor_falso, "Constructora Mamoré Ltda.")
        campo = self.leer(cliente, {"proveedores": self.PROVEEDORES})
        assert campo["valor"] == "Constructora Mamoré Ltda."
        assert campo["valorLeido"] is None and campo["coincidencia"] is None
        assert campo["requiereRevision"] is True

    def test_una_correccion_que_cambia_letras_siempre_pide_revision(self, cliente, motor_falso):
        self.con_empresa(motor_falso, "Montajes Chaoc Ltda.")
        campo = self.leer(cliente, {"proveedores": self.PROVEEDORES})
        assert campo["valor"] == "Montajes Chaco Ltda."
        assert campo["valorLeido"] == "Montajes Chaoc Ltda."
        assert campo["requiereRevision"] is True
        assert 0.9 <= campo["coincidencia"]["similitud"] < 1.0

    def test_una_lista_con_otro_nombre_no_se_usa(self, cliente, motor_falso):
        self.con_empresa(motor_falso, "Servicios Andinos de Ingenieria S.R.L.")
        campo = self.leer(cliente, {"gerencias": self.PROVEEDORES})
        assert campo["valorLeido"] is None

    @pytest.mark.parametrize("malo", ["no es json", "[1, 2]", '{"proveedores": "texto"}', '{"proveedores": [1]}'])
    def test_listas_invalidas_dan_un_error_claro(self, cliente, malo):
        respuesta = enviar(cliente, png(), tipoDocumentalId="td-bm", listas=malo)
        assert respuesta.status_code == 422
        assert respuesta.json()["codigo"] == "peticion_invalida"
        assert "listas conocidas" in respuesta.json()["mensaje"]


class TestErrores:
    def assert_error(self, respuesta, estado: int, codigo: str, *fragmentos: str):
        assert respuesta.status_code == estado
        cuerpo = respuesta.json()
        assert cuerpo["codigo"] == codigo
        for fragmento in fragmentos:
            assert fragmento in cuerpo["mensaje"]

    def test_tipo_desconocido(self, cliente):
        self.assert_error(enviar(cliente, png(), tipoDocumentalId="td-otro"), 422, "tipo_desconocido", "td-otro", "td-bm")

    def test_archivo_ilegible(self, cliente):
        self.assert_error(enviar(cliente, b"esto no es una imagen"), 422, "archivo_ilegible", "PDF", "imagen")

    def test_pdf_danado(self, cliente):
        self.assert_error(enviar(cliente, b"%PDF-1.7 roto", "doc.pdf"), 422, "archivo_ilegible", "dañado")

    def test_archivo_vacio(self, cliente):
        self.assert_error(enviar(cliente, b""), 422, "archivo_vacio", "vacío")

    def test_falta_el_archivo(self, cliente):
        self.assert_error(cliente.post("/ocr", data={"tipoDocumentalId": "td-bm"}), 422, "peticion_invalida", "Falta el archivo")

    def test_demasiadas_paginas(self, cliente, monkeypatch):
        monkeypatch.setattr(configuracion, "PAGINAS_MAXIMAS", 2)
        self.assert_error(enviar(cliente, pdf(3), "doc.pdf"), 422, "demasiadas_paginas", "3 páginas")

    def test_archivo_muy_grande(self, cliente, monkeypatch):
        monkeypatch.setattr(configuracion, "TAMANO_MAXIMO_BYTES", 10)
        self.assert_error(enviar(cliente, png()), 413, "archivo_muy_grande", "MB")

    def test_un_fallo_interno_no_muestra_detalles_tecnicos(self, motor_falso):
        from fastapi.testclient import TestClient

        from app.main import crear_app

        def falla(_):
            raise RuntimeError("detalle técnico interno")

        motor_falso.leer = falla
        with TestClient(crear_app(motor=motor_falso), raise_server_exceptions=False) as cliente:
            respuesta = enviar(cliente, png())
        self.assert_error(respuesta, 500, "error_interno", "problema")
        assert "detalle técnico" not in respuesta.text


class TestSeguridad:
    def test_cors_solo_para_el_frontend_local(self, cliente):
        permitido = cliente.options(
            "/ocr", headers={"Origin": ORIGEN_FRONTEND, "Access-Control-Request-Method": "POST"}
        )
        assert permitido.headers["access-control-allow-origin"] == ORIGEN_FRONTEND
        ajeno = cliente.get("/salud", headers={"Origin": "http://ejemplo.com"})
        assert "access-control-allow-origin" not in ajeno.headers

    def test_escucha_solo_en_este_computador(self):
        assert configuracion.HOST == "127.0.0.1"

    def test_un_archivo_grande_no_se_escribe_en_disco(self, cliente, monkeypatch):
        """Por defecto, lo que supera 1 MB iría a un archivo temporal."""

        def prohibido(*_, **__):
            raise AssertionError("Se intentó crear un archivo temporal")

        for nombre in ("TemporaryFile", "NamedTemporaryFile", "mkstemp", "mkdtemp"):
            monkeypatch.setattr(tempfile, nombre, prohibido)
        ruido = np.random.default_rng(1).integers(0, 255, (1200, 1200, 3), dtype=np.uint8)
        ok, grande = cv2.imencode(".png", ruido)
        assert ok and len(grande) > 2 * 1024 * 1024
        assert enviar(cliente, grande.tobytes()).status_code == 200
