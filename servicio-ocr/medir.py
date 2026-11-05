"""Mide la precisión real sobre los ejemplos, pasando por la API con el motor real.

Uso:
  python medir.py                      Mide `ejemplos/` y muestra el resultado.
  python medir.py --actualizar-readme  Además, escribe el resultado en el README.
  python medir.py --carpeta OTRA --titulo "Texto" --actualizar-readme --marca control

Solo compara y cuenta. No corrige nada ni descarta casos.
"""

import argparse
import json
import os
import platform
import statistics
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import crear_app

RAIZ = Path(__file__).resolve().parent
README = RAIZ / "README.md"


def sin_tildes(texto: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", texto) if unicodedata.category(c) != "Mn")


def sin_espacios(texto: str) -> str:
    return "".join(sin_tildes(texto).split())


def tiempo(ms: float) -> str:
    return f"{ms / 1000:.1f} s".replace(".", ",")


def porcentaje(a: int, b: int) -> str:
    return f"{a}/{b} ({round(100 * a / b)} %)" if b else "—"


CATALOGO_PROVEEDORES = RAIZ.parent / "src" / "datos" / "proveedores.json"


def listas_conocidas() -> dict[str, list[str]]:
    """El catálogo de proveedores de la aplicación, como lo mandaría el frontend."""
    proveedores = json.loads(CATALOGO_PROVEEDORES.read_text(encoding="utf-8"))
    return {"proveedores": [p["empresa"] for p in proveedores]}


def medir(carpeta: Path, con_listas: bool = True) -> dict:
    casos = []
    datos_extra = {"listas": json.dumps(listas_conocidas())} if con_listas else {}
    with TestClient(crear_app()) as cliente:
        motor = cliente.get("/salud").json()["motor"]
        for ruta in sorted(carpeta.glob("*.json")):
            verdad = json.loads(ruta.read_text(encoding="utf-8"))
            archivo = carpeta / verdad["archivo"]
            respuesta = cliente.post(
                "/ocr",
                files={"archivo": (archivo.name, archivo.read_bytes())},
                data={"tipoDocumentalId": verdad["tipoDocumentalId"], **datos_extra},
            )
            respuesta.raise_for_status()
            casos.append({"verdad": verdad, "resultado": respuesta.json()})
    return {"motor": motor, "casos": casos}


def analizar(medicion: dict) -> dict:
    por_campo: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    por_documento = []
    fallos = []
    tiempos_pagina = []
    codigos_ok = 0

    for caso in medicion["casos"]:
        verdad, resultado = caso["verdad"], caso["resultado"]
        hallados = {c["campo"]: c for c in resultado["campos"]}
        exactos = suaves = 0
        for campo, esperado in verdad["campos"].items():
            obtenido = hallados.get(campo, {"valor": "", "requiereRevision": True, "confianza": 0})
            valor, avisa = obtenido["valor"], obtenido["requiereRevision"]
            cuenta = por_campo[campo]
            exacto = valor == esperado
            suave = sin_tildes(valor) == sin_tildes(esperado)
            cuenta["total"] += 1
            cuenta["exacto"] += exacto
            cuenta["suave"] += suave
            cuenta["letras"] += sin_espacios(valor) == sin_espacios(esperado)
            cuenta["no_hallado"] += valor == ""
            if obtenido.get("valorLeido") is not None:
                cuenta["corregido"] += 1
                cuenta["corregido_bien"] += exacto
            # Un error sin aviso es lo peor: la persona no sabe que debe mirar ese campo.
            cuenta["mal_sin_aviso"] += (not exacto) and not avisa
            # Un aviso innecesario solo cuesta tiempo.
            cuenta["falsa_alarma"] += exacto and avisa
            exactos += exacto
            suaves += suave
            if not exacto:
                fallos.append(
                    {
                        "archivo": verdad["archivo"],
                        "campo": campo,
                        "esperado": esperado,
                        "obtenido": valor,
                        "confianza": obtenido["confianza"],
                        "avisa": avisa,
                    }
                )
        codigo = resultado["codigoBarras"]
        codigo_ok = bool(codigo) and codigo["codigo"] == verdad["codigoBarras"]
        codigos_ok += codigo_ok
        tiempos_pagina += [p["duracionMs"] for p in resultado["paginas"]]
        por_documento.append(
            {
                "archivo": verdad["archivo"],
                "variacion": verdad["variacion"],
                "campos": len(verdad["campos"]),
                "exactos": exactos,
                "suaves": suaves,
                "codigo": codigo_ok,
                "angulo": max((abs(p["anguloEnderezado"]) for p in resultado["paginas"]), default=0),
                "paginas": len(resultado["paginas"]),
                "ms": resultado["duracionMs"],
            }
        )
    return {
        "motor": medicion["motor"],
        "por_campo": por_campo,
        "por_documento": por_documento,
        "fallos": fallos,
        "tiempos_pagina": tiempos_pagina,
        "codigos_ok": codigos_ok,
        "documentos": len(por_documento),
    }


def a_markdown(a: dict) -> str:
    def suma(clave: str) -> int:
        return sum(c[clave] for c in a["por_campo"].values())

    total = suma("total")
    tiempos = a["tiempos_pagina"]
    procesador = f"{platform.processor() or platform.machine()}, {os.cpu_count()} hilos lógicos"
    salida = [
        f"Motor: {a['motor']}. Procesador: {procesador}.",
        "",
        "| Resultado | Valor |",
        "| --- | --- |",
        f"| Campos correctos, comparación exacta | {porcentaje(suma('exacto'), total)} |",
        f"| Correctos sin contar tildes ni «ñ» | {porcentaje(suma('suave'), total)} |",
        f"| Correctos sin contar tildes ni espacios | {porcentaje(suma('letras'), total)} |",
        f"| Errados **sin** aviso de «requiere revisión» | {suma('mal_sin_aviso')} |",
        f"| Correctos con aviso innecesario | {suma('falsa_alarma')} |",
        f"| Corregidos con listas conocidas (y de ellos, exactos) | {suma('corregido')} ({suma('corregido_bien')}) |",
        f"| Códigos de barras correctos | {porcentaje(a['codigos_ok'], a['documentos'])} |",
        f"| Tiempo por página (mediana) | {tiempo(statistics.median(tiempos))} |",
        f"| Tiempo por página (mínimo y máximo) | {tiempo(min(tiempos))} y {tiempo(max(tiempos))} |",
        "",
        "**Por campo**",
        "",
        "| Campo | Exacto | Sin tildes | Sin tildes ni espacios | No hallado | Errado sin aviso | Aviso innecesario |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    for campo, c in sorted(a["por_campo"].items()):
        salida.append(
            f"| `{campo}` | {porcentaje(c['exacto'], c['total'])} | {porcentaje(c['suave'], c['total'])} "
            f"| {porcentaje(c['letras'], c['total'])} | {c['no_hallado']} | {c['mal_sin_aviso']} | {c['falsa_alarma']} |"
        )
    salida += [
        "",
        "**Por documento**",
        "",
        "| Documento | Variación | Exacto | Sin tildes | Código | Ángulo corregido | Tiempo total |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    for d in a["por_documento"]:
        angulo = f"{d['angulo']:.2f}°".replace(".", ",")
        salida.append(
            f"| {d['archivo']} | {d['variacion']} | {d['exactos']}/{d['campos']} | {d['suaves']}/{d['campos']} "
            f"| {'sí' if d['codigo'] else '**no**'} | {angulo} | {tiempo(d['ms'])} ({d['paginas']} pág.) |"
        )
    salida += ["", "**Campos que no salieron exactos**", ""]
    if a["fallos"]:
        salida += ["| Documento | Campo | Esperado | Obtenido | Confianza | ¿Avisa? |", "| --- | --- | --- | --- | --- | --- |"]
        for f in a["fallos"]:
            salida.append(
                f"| {f['archivo']} | `{f['campo']}` | {f['esperado']} | {f['obtenido'] or '(vacío)'} "
                f"| {f['confianza']:.2f} | {'sí' if f['avisa'] else '**no**'} |"
            )
    else:
        salida.append("Ninguno.")
    return "\n".join(salida)


def actualizar_readme(markdown: str, marca: str) -> None:
    inicio, fin = f"<!-- medicion:{marca}:inicio -->", f"<!-- medicion:{marca}:fin -->"
    texto = README.read_text(encoding="utf-8")
    if inicio not in texto or fin not in texto:
        raise SystemExit(f"El README no tiene las marcas de la medición «{marca}».")
    antes, resto = texto.split(inicio, 1)
    _, despues = resto.split(fin, 1)
    README.write_text(f"{antes}{inicio}\n{markdown}\n{fin}{despues}", encoding="utf-8", newline="\n")


def principal() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--carpeta", type=Path, default=RAIZ / "ejemplos")
    parser.add_argument("--actualizar-readme", action="store_true")
    parser.add_argument("--marca", default="ajuste", help="qué bloque del README se reemplaza")
    parser.add_argument("--sin-listas", action="store_true", help="no manda listas conocidas (sin corrección)")
    args = parser.parse_args()
    markdown = a_markdown(analizar(medir(args.carpeta, con_listas=not args.sin_listas)))
    sys.stdout.reconfigure(encoding="utf-8")
    print(markdown)
    if args.actualizar_readme:
        actualizar_readme(markdown, args.marca)


if __name__ == "__main__":
    principal()
