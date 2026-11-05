"""De punta a punta, con el motor y los documentos de ejemplo reales. Más lento."""

import json
import socket
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import crear_app

EJEMPLOS = Path(__file__).resolve().parent.parent / "ejemplos"


@pytest.fixture(scope="module")
def cliente():
    with TestClient(crear_app()) as c:
        yield c


def leer(cliente, nombre: str, **datos):
    verdad = json.loads((EJEMPLOS / f"{nombre}.json").read_text(encoding="utf-8"))
    archivo = EJEMPLOS / verdad["archivo"]
    respuesta = cliente.post("/ocr", files={"archivo": (archivo.name, archivo.read_bytes())}, data=datos)
    assert respuesta.status_code == 200
    return verdad, respuesta.json()


def test_lee_un_boletin_limpio(cliente):
    verdad, cuerpo = leer(cliente, "01_boletin_limpio", tipoDocumentalId="td-bm")
    campos = {c["campo"]: c for c in cuerpo["campos"]}
    for campo in ("numeroBoletin", "numeroPedido", "ges", "contratoMarco", "proveedor", "fechaInicio", "c-monto"):
        assert campos[campo]["valor"] == verdad["campos"][campo], campo
        assert campos[campo]["requiereRevision"] is False, campo
        assert campos[campo]["posicion"]["pagina"] == 1
    assert cuerpo["codigoBarras"]["codigo"] == verdad["codigoBarras"]
    assert cuerpo["codigoBarras"]["formatoValido"] is True


def test_detecta_el_tipo_de_un_documento(cliente):
    _, cuerpo = leer(cliente, "08_factura_limpia")
    assert cuerpo["tipoDocumentalId"] == "td-factura"
    assert cuerpo["tipoDetectado"] is True


def test_endereza_y_ubica_los_campos_sobre_la_imagen_original_rotada(cliente):
    _, cuerpo = leer(cliente, "02_boletin_rotado", tipoDocumentalId="td-bm")
    assert abs(cuerpo["paginas"][0]["anguloEnderezado"]) == pytest.approx(2.5, abs=0.3)
    campos = {c["campo"]: c for c in cuerpo["campos"]}
    # La página está girada: el valor no queda horizontal en la imagen original.
    poligono = campos["numeroPedido"]["posicion"]["poligono"]
    assert poligono[0][1] != pytest.approx(poligono[1][1], abs=0.0001)


def test_lee_las_tres_paginas_de_un_pdf(cliente):
    verdad, cuerpo = leer(cliente, "10_contrato_varias_paginas", tipoDocumentalId="td-contrato")
    assert len(cuerpo["paginas"]) == 3
    campos = {c["campo"]: c for c in cuerpo["campos"]}
    # La vigencia está en la página 2, y no se confunde con otra fecha del mismo texto.
    assert campos["fechaInicio"]["valor"] == verdad["campos"]["fechaInicio"]
    assert campos["fechaInicio"]["posicion"]["pagina"] == 2


def test_ningun_documento_sale_del_computador(cliente, monkeypatch):
    """Falla si el servicio intenta abrir cualquier conexión de red durante la lectura."""

    def prohibido(self, direccion):
        raise AssertionError(f"Intento de conexión a {direccion}")

    monkeypatch.setattr(socket.socket, "connect", prohibido)
    monkeypatch.setattr(socket.socket, "connect_ex", prohibido)
    monkeypatch.setattr(socket, "create_connection", lambda *a, **k: prohibido(None, a))
    _, cuerpo = leer(cliente, "04_pedido_limpio", tipoDocumentalId="td-pedido")
    assert cuerpo["campos"]


def test_los_modelos_vienen_en_el_paquete():
    """Si faltaran, el motor los descargaría."""
    import rapidocr_onnxruntime

    modelos = Path(rapidocr_onnxruntime.__file__).parent / "models"
    assert {m.name for m in modelos.glob("*.onnx")} >= {
        "ch_PP-OCRv4_det_infer.onnx",
        "ch_PP-OCRv4_rec_infer.onnx",
        "ch_ppocr_mobile_v2.0_cls_infer.onnx",
    }
