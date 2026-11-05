from pathlib import Path

import pytest

from app.plantillas import CARPETA, PlantillaInvalida, cargar_plantillas


def escribir(carpeta: Path, contenido: str) -> Path:
    (carpeta / "prueba.yaml").write_text(contenido, encoding="utf-8")
    return carpeta


def test_estan_las_cuatro_plantillas_pedidas_con_los_ids_del_frontend():
    assert set(cargar_plantillas()) == {"td-bm", "td-pedido", "td-contrato", "td-factura"}


def test_hay_un_archivo_por_tipo_y_cada_campo_esta_completo():
    assert len(list(CARPETA.glob("*.yaml"))) == 4
    for plantilla in cargar_plantillas().values():
        assert plantilla.deteccion
        assert plantilla.campos
        nombres = [c.campo for c in plantilla.campos]
        assert len(nombres) == len(set(nombres)), plantilla.id
        for campo in plantilla.campos:
            assert "valor" in campo.regex.groupindex


def test_el_texto_libre_siempre_pide_revision():
    for plantilla in cargar_plantillas().values():
        for campo in plantilla.campos:
            if campo.tipo == "texto":
                assert campo.confianza_maxima is not None and campo.confianza_maxima < plantilla.umbral_revision, campo.campo


def test_los_campos_de_empresa_se_corrigen_con_la_lista_de_proveedores():
    for plantilla in cargar_plantillas().values():
        empresas = [c for c in plantilla.campos if c.campo == "proveedorEmpresa"]
        assert len(empresas) == 1, plantilla.id
        assert empresas[0].lista == "proveedores", plantilla.id


@pytest.mark.parametrize(
    "contenido,mensaje",
    [
        ("id: x\nnombre: X\ncampos:\n  - {campo: a, etiqueta: A, regex: '(sin grupo)'}", "grupo"),
        ("id: x\nnombre: X\ncampos:\n  - {campo: a, etiqueta: A, regex: '(?P<valor>'}", "inválida"),
        ("id: x\nnombre: X\ncampos:\n  - {campo: a, etiqueta: A, tipo: raro, regex: '(?P<valor>a)'}", "tipo"),
        ("id: x\nnombre: X\ncampos:\n  - {campo: a, regex: '(?P<valor>a)'}", "etiqueta"),
        ("nombre: X\ncampos: []", "falta"),
        ("id: x\nnombre: X\ncampos:\n  - {campo: a, etiqueta: A, regex: '(?P<valor>a)', zona: {x: 0}}", "zona"),
    ],
)
def test_una_plantilla_mal_escrita_falla_al_arrancar_con_un_mensaje_claro(tmp_path, contenido, mensaje):
    with pytest.raises(PlantillaInvalida, match=mensaje):
        cargar_plantillas(escribir(tmp_path, contenido))
