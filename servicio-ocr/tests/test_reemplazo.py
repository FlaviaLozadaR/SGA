"""Reemplazar y agregar páginas: reemplazar, deshacer, insertar, historial, original anterior conservado."""

import hashlib
import io
import stat

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.main import crear_app
from generar_escaneos import Defectos, degradar, paginas_base


@pytest.fixture(scope="module")
def paginas():
    bases = paginas_base(3, semilla=42)
    imgs = [
        degradar(bases[0], Defectos("a", angulo=1.0), 1).imagen,
        degradar(bases[1], Defectos("b", angulo=-2.0), 2).imagen,
        degradar(bases[2], Defectos("c"), 3).imagen,
    ]
    return [cv2.resize(i, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA) for i in imgs]


def png(imagen) -> bytes:
    ok, datos = cv2.imencode(".png", imagen)
    assert ok
    return datos.tobytes()


def pdf_una_pagina(imagen) -> bytes:
    salida = io.BytesIO()
    foto = Image.fromarray(cv2.cvtColor(imagen, cv2.COLOR_BGR2RGB))
    foto.save(salida, "PDF", resolution=200)
    return salida.getvalue()


def pdf_dos_paginas(paginas) -> bytes:
    salida = io.BytesIO()
    fotos = [Image.fromarray(cv2.cvtColor(i, cv2.COLOR_BGR2RGB)) for i in paginas]
    fotos[0].save(salida, "PDF", resolution=200, save_all=True, append_images=fotos[1:])
    return salida.getvalue()


@pytest.fixture
def almacen(tmp_path):
    return tmp_path / "almacen"


@pytest.fixture
def http(almacen, motor_falso):
    with TestClient(crear_app(motor=motor_falso, almacen=almacen)) as c:
        yield c


def subir_escaneo(http, documento, archivos_bytes, nombres=None):
    nombres = nombres or [f"pagina{i}.png" for i in range(len(archivos_bytes))]
    tipo = lambda n: "application/pdf" if n.endswith(".pdf") else "image/png"
    return http.post(
        "/escaneos",
        data={"documentoId": documento},
        files=[("archivos", (n, a, tipo(n))) for n, a in zip(nombres, archivos_bytes)],
    )


def limpiar(http, documento, indice):
    return http.post("/limpiar", data={"documentoId": documento, "pagina": str(indice)})


def sha256(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


# ---------------------------------------------------------------- reemplazar página


class TestReemplazarPagina:
    def _preparar(self, http, paginas, documento="doc-reemplazo"):
        subir_escaneo(http, documento, [png(p) for p in paginas])
        limpiar(http, documento, 1)
        return documento

    def test_reemplazar_devuelve_200_y_datos_de_la_nueva_pagina(self, http, paginas):
        doc = self._preparar(http, paginas)
        nueva = cv2.flip(paginas[0], 1)
        resp = http.post(
            "/reemplazar",
            data={"documentoId": doc, "pagina": "1"},
            files=[("archivo", ("nueva.png", png(nueva), "image/png"))],
        )
        assert resp.status_code == 200
        cuerpo = resp.json()
        assert cuerpo["indice"] == 1
        assert cuerpo["hashOriginal"] is not None

    def test_reemplazar_registra_en_correcciones(self, http, paginas, almacen):
        doc = "doc-historial"
        self._preparar(http, paginas, doc)
        nueva = cv2.flip(paginas[0], 1)
        http.post(
            "/reemplazar",
            data={"documentoId": doc, "pagina": "1"},
            files=[("archivo", ("nueva.png", png(nueva), "image/png"))],
        )
        import json
        datos = json.loads((almacen / doc / "e1" / "p0001" / "pagina.json").read_text())
        ops = [c["operacion"] for c in datos.get("correcciones", [])]
        assert "reemplazar" in ops

    def test_original_anterior_queda_guardado(self, http, paginas, almacen):
        doc = "doc-anterior"
        self._preparar(http, paginas, doc)
        carpeta = almacen / doc / "e1" / "p0001"
        hash_antes = sha256(list(carpeta.glob("original.*"))[0].read_bytes())
        nueva = cv2.flip(paginas[0], 1)
        http.post(
            "/reemplazar",
            data={"documentoId": doc, "pagina": "1"},
            files=[("archivo", ("nueva.png", png(nueva), "image/png"))],
        )
        anteriores = list(carpeta.glob("original_anterior.*"))
        assert len(anteriores) == 1
        assert sha256(anteriores[0].read_bytes()) == hash_antes

    def test_original_anterior_es_de_solo_lectura(self, http, paginas, almacen):
        doc = "doc-readonly"
        self._preparar(http, paginas, doc)
        nueva = cv2.flip(paginas[0], 1)
        http.post(
            "/reemplazar",
            data={"documentoId": doc, "pagina": "1"},
            files=[("archivo", ("nueva.png", png(nueva), "image/png"))],
        )
        carpeta = almacen / doc / "e1" / "p0001"
        ant = list(carpeta.glob("original_anterior.*"))[0]
        permisos = stat.S_IMODE(ant.stat().st_mode)
        assert not (permisos & stat.S_IWRITE), "original_anterior debe ser de solo lectura"

    def test_pdf_de_mas_de_una_pagina_es_rechazado(self, http, paginas):
        doc = "doc-multi"
        self._preparar(http, paginas, doc)
        resp = http.post(
            "/reemplazar",
            data={"documentoId": doc, "pagina": "1"},
            files=[("archivo", ("multi.pdf", pdf_dos_paginas(paginas[:2]), "application/pdf"))],
        )
        assert resp.status_code == 422
        assert "demasiadas_paginas" in resp.json().get("codigo", "")

    def test_conteo_de_paginas_no_cambia(self, http, paginas):
        doc = "doc-conteo"
        self._preparar(http, paginas, doc)
        total_antes = http.get(f"/escaneos/{doc}").json()["totalPaginas"]
        nueva = cv2.flip(paginas[0], 1)
        http.post(
            "/reemplazar",
            data={"documentoId": doc, "pagina": "1"},
            files=[("archivo", ("nueva.png", png(nueva), "image/png"))],
        )
        total_despues = http.get(f"/escaneos/{doc}").json()["totalPaginas"]
        assert total_antes == total_despues


# ---------------------------------------------------------------- restaurar versión anterior


class TestRestaurarPaginaAnterior:
    def _preparar_con_reemplazo(self, http, paginas, documento="doc-restaurar"):
        subir_escaneo(http, documento, [png(p) for p in paginas])
        limpiar(http, documento, 1)
        hash_original = sha256(png(paginas[0]))
        nueva = cv2.flip(paginas[0], 1)
        http.post(
            "/reemplazar",
            data={"documentoId": documento, "pagina": "1"},
            files=[("archivo", ("nueva.png", png(nueva), "image/png"))],
        )
        return documento, hash_original

    def test_restaurar_devuelve_200(self, http, paginas):
        doc, _ = self._preparar_con_reemplazo(http, paginas)
        resp = http.post("/restaurar_anterior", data={"documentoId": doc, "pagina": "1"})
        assert resp.status_code == 200

    def test_restaurar_recupera_el_original_anterior(self, http, paginas, almacen):
        doc, hash_original = self._preparar_con_reemplazo(http, paginas, "doc-recuperar")
        http.post("/restaurar_anterior", data={"documentoId": doc, "pagina": "1"})
        carpeta = almacen / doc / "e1" / "p0001"
        orig = list(carpeta.glob("original.*"))[0]
        assert sha256(orig.read_bytes()) == hash_original

    def test_restaurar_registra_en_correcciones(self, http, paginas, almacen):
        doc = "doc-historial-restaurar"
        self._preparar_con_reemplazo(http, paginas, doc)
        http.post("/restaurar_anterior", data={"documentoId": doc, "pagina": "1"})
        import json
        datos = json.loads((almacen / doc / "e1" / "p0001" / "pagina.json").read_text())
        ops = [c["operacion"] for c in datos.get("correcciones", [])]
        assert "restaurar_anterior" in ops

    def test_restaurar_sin_version_anterior_da_409(self, http, paginas):
        doc = "doc-sin-anterior"
        subir_escaneo(http, doc, [png(p) for p in paginas])
        limpiar(http, doc, 1)
        resp = http.post("/restaurar_anterior", data={"documentoId": doc, "pagina": "1"})
        assert resp.status_code == 409
        assert "pagina_sin_version_anterior" in resp.json().get("codigo", "")

    def test_restaurar_elimina_original_anterior(self, http, paginas, almacen):
        doc = "doc-limpia-ant"
        self._preparar_con_reemplazo(http, paginas, doc)
        http.post("/restaurar_anterior", data={"documentoId": doc, "pagina": "1"})
        carpeta = almacen / doc / "e1" / "p0001"
        assert not list(carpeta.glob("original_anterior.*")), "No debe quedar original_anterior tras restaurar"


# ---------------------------------------------------------------- insertar página


class TestInsertarPagina:
    def _preparar(self, http, paginas, documento="doc-insertar"):
        subir_escaneo(http, documento, [png(p) for p in paginas])
        return documento

    def test_insertar_devuelve_200_con_indice_nuevo(self, http, paginas):
        doc = self._preparar(http, paginas)
        nueva = cv2.flip(paginas[0], 1)
        resp = http.post(
            "/insertar",
            data={"documentoId": doc, "posicion": "2"},
            files=[("archivo", ("extra.png", png(nueva), "image/png"))],
        )
        assert resp.status_code == 200
        cuerpo = resp.json()
        assert "indiceNuevo" in cuerpo
        assert cuerpo["posicionSolicitada"] == 2

    def test_insertar_incrementa_total_paginas(self, http, paginas):
        doc = "doc-total"
        self._preparar(http, paginas, doc)
        total_antes = http.get(f"/escaneos/{doc}").json()["totalPaginas"]
        nueva = cv2.flip(paginas[0], 1)
        http.post(
            "/insertar",
            data={"documentoId": doc, "posicion": "1"},
            files=[("archivo", ("extra.png", png(nueva), "image/png"))],
        )
        total_despues = http.get(f"/escaneos/{doc}").json()["totalPaginas"]
        assert total_despues == total_antes + 1

    def test_indice_nuevo_es_total_mas_uno(self, http, paginas):
        doc = "doc-indice"
        self._preparar(http, paginas, doc)
        total = http.get(f"/escaneos/{doc}").json()["totalPaginas"]
        nueva = cv2.flip(paginas[0], 1)
        resp = http.post(
            "/insertar",
            data={"documentoId": doc, "posicion": "1"},
            files=[("archivo", ("extra.png", png(nueva), "image/png"))],
        )
        assert resp.json()["indiceNuevo"] == total + 1

    def test_posicion_fuera_de_rango_da_422(self, http, paginas):
        doc = "doc-rango"
        self._preparar(http, paginas, doc)
        total = http.get(f"/escaneos/{doc}").json()["totalPaginas"]
        nueva = cv2.flip(paginas[0], 1)
        resp = http.post(
            "/insertar",
            data={"documentoId": doc, "posicion": str(total + 10)},
            files=[("archivo", ("extra.png", png(nueva), "image/png"))],
        )
        assert resp.status_code == 422

    def test_pdf_de_mas_de_una_pagina_rechazado(self, http, paginas):
        doc = "doc-ins-multi"
        self._preparar(http, paginas, doc)
        resp = http.post(
            "/insertar",
            data={"documentoId": doc, "posicion": "1"},
            files=[("archivo", ("multi.pdf", pdf_dos_paginas(paginas[:2]), "application/pdf"))],
        )
        assert resp.status_code == 422
        assert "demasiadas_paginas" in resp.json().get("codigo", "")

    def test_pagina_insertada_queda_limpia(self, http, paginas, almacen):
        doc = "doc-limpia-ins"
        self._preparar(http, paginas, doc)
        nueva = cv2.flip(paginas[0], 1)
        resp = http.post(
            "/insertar",
            data={"documentoId": doc, "posicion": "1"},
            files=[("archivo", ("extra.png", png(nueva), "image/png"))],
        )
        indice = resp.json()["indiceNuevo"]
        carpeta = almacen / doc / "e1" / f"p{indice:04d}"
        assert (carpeta / "limpia.png").is_file(), "La página insertada debe quedar limpia"
