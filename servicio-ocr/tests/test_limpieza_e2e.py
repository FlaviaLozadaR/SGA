"""Prueba de punta a punta: subir un escaneo generado → limpiar con el servicio → verificar estado y original intacto.

Esta prueba usa TestClient (sin servidor real) pero cubre el recorrido completo:
generar_escaneos → POST /escaneos → POST /limpiar → verificar hashes, confianza y métricas post-limpieza.
"""

import hashlib

import cv2
import pytest
from fastapi.testclient import TestClient

from app.limpieza import UMBRAL_CONFIANZA
from app.main import crear_app
from generar_escaneos import Defectos, degradar, paginas_base


@pytest.fixture(scope="module")
def base():
    return paginas_base(1, semilla=42)[0]


def png(imagen) -> bytes:
    ok, datos = cv2.imencode(".png", imagen)
    assert ok
    return datos.tobytes()


def sha256(datos: bytes) -> str:
    return hashlib.sha256(datos).hexdigest()


@pytest.fixture
def http(tmp_path, motor_falso):
    almacen = tmp_path / "almacen_e2e"
    with TestClient(crear_app(motor=motor_falso, almacen=almacen)) as c:
        yield c


# ---------------------------------------------------------------- recorrido completo


class TestE2ELimpieza:
    def test_subir_y_limpiar_devuelve_confianza_y_metricas_del_servicio_real(self, http, base):
        """El estado, el puntaje y las razones vienen del resultado real de limpiar_imagen, no de datos inventados."""
        escaneo = degradar(base, Defectos("e2e-1", angulo=3.0, motas=20), semilla=1)
        pagina_png = png(escaneo.imagen)

        subida = http.post("/escaneos", data={"documentoId": "doc-e2e-1"}, files=[("archivos", ("p1.png", pagina_png, "image/png"))])
        assert subida.status_code == 200, subida.text
        cuerpo_subida = subida.json()
        assert cuerpo_subida["totalPaginas"] == 1

        limpieza = http.post("/limpiar", data={"documentoId": "doc-e2e-1", "pagina": 1})
        assert limpieza.status_code == 200, limpieza.text
        resultado = limpieza.json()

        assert 0.0 <= resultado["confianza"] <= 1.0
        assert isinstance(resultado["razones"], list)
        assert len(resultado["hashOriginal"]) == 64
        assert len(resultado["hashLimpia"]) == 64
        assert resultado["hashOriginal"] != resultado["hashLimpia"], "la imagen limpia debe diferir del original"
        assert "anguloCorregido" in resultado["metricas"]
        assert "manchasQuitadas" in resultado["metricas"]
        assert "motasQuitadas" in resultado["metricas"]

    def test_el_original_queda_intacto_despues_de_limpiar_y_corregir(self, http, base, tmp_path):
        """El original nunca se modifica: su hash no cambia aunque se limpie y corrija varias veces."""
        escaneo = degradar(base, Defectos("e2e-2", angulo=-5.0, grapas=1), semilla=2)
        pagina_png = png(escaneo.imagen)
        hash_original = sha256(pagina_png)

        subida = http.post("/escaneos", data={"documentoId": "doc-e2e-2"}, files=[("archivos", ("p1.png", pagina_png, "image/png"))])
        assert subida.status_code == 200, subida.text

        # Buscar el archivo original en el almacén
        almacen = None
        for attr in ("app", "lifespan_context"):
            ctx = getattr(http, attr, None)
            if ctx:
                break

        # Limpiar dos veces (el sistema debe retomar la imagen original)
        http.post("/limpiar", data={"documentoId": "doc-e2e-2", "pagina": 1})
        http.post("/limpiar", data={"documentoId": "doc-e2e-2", "pagina": 1})

        # Corregir con girar y volver a limpiar
        http.post("/corregir", json={"documentoId": "doc-e2e-2", "pagina": 1, "operacion": "girar", "parametros": {"grados": 90}})
        http.post("/limpiar", data={"documentoId": "doc-e2e-2", "pagina": 1})

        # El hash de la imagen servida como "original" debe coincidir con lo que subimos
        resp = http.get("/paginas/doc-e2e-2/1/original")
        assert resp.status_code == 200
        assert sha256(resp.content) == hash_original, "el original no debe modificarse bajo ninguna operación"

    def test_una_pagina_sin_defectos_tiene_confianza_alta(self, http, base):
        """Una página bien escaneada supera el umbral de confianza sin ningún aviso."""
        escaneo = degradar(base, Defectos("e2e-3", ruido=0), semilla=3)
        pagina_png = png(escaneo.imagen)

        http.post("/escaneos", data={"documentoId": "doc-e2e-3"}, files=[("archivos", ("p1.png", pagina_png, "image/png"))])
        resultado = http.post("/limpiar", data={"documentoId": "doc-e2e-3", "pagina": 1}).json()

        assert resultado["confianza"] >= UMBRAL_CONFIANZA
        assert resultado["razones"] == []

    def test_una_pagina_muy_inclinada_es_dudosa_y_da_razon(self, http, base):
        """Una inclinación grande baja la confianza por debajo del umbral y el servicio explica por qué."""
        escaneo = degradar(base, Defectos("e2e-4", angulo=13.0), semilla=4)
        pagina_png = png(escaneo.imagen)

        http.post("/escaneos", data={"documentoId": "doc-e2e-4"}, files=[("archivos", ("p1.png", pagina_png, "image/png"))])
        resultado = http.post("/limpiar", data={"documentoId": "doc-e2e-4", "pagina": 1}).json()

        assert resultado["confianza"] < UMBRAL_CONFIANZA
        assert len(resultado["razones"]) > 0
        assert resultado["dudosa"] is True
