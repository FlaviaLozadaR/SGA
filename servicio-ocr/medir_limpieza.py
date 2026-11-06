"""Mide qué tan bien limpia el servicio, contra páginas con defectos conocidos.

Uso:
    python medir_limpieza.py                      # genera el conjunto si falta y lo mide
    python medir_limpieza.py --actualizar-readme  # además reemplaza el bloque de resultados del README
    python medir_limpieza.py --carpeta escaneos_control --marca control --actualizar-readme

Para cada página compara la limpieza con la verdad que dejó el generador: dónde estaba el texto, dónde las
grapas y motas, cuánto se giró el papel. Solo cuenta: no descarta casos ni ajusta nada al medir.
"""

import argparse
import json
import platform
import statistics
import sys
import time
from collections import defaultdict
from pathlib import Path

import cv2
import numpy as np

from app.limpieza import UMBRAL_CONFIANZA, limpiar_imagen
from generar_escaneos import CARPETA_PRUEBA, generar_conjunto_prueba

MASCARAS = (".tinta", ".grapas", ".motas")
README = Path(__file__).resolve().parent / "README.md"

# Qué se considera una limpieza bien hecha. Son umbrales de esta medición, no reglas del cliente.
TINTA_MINIMA = 0.985
ANGULO_MAXIMO = 0.5
GRAPA_MINIMA = 0.80
MOTAS_MINIMAS = 0.85
BORDES_OSCUROS_MAXIMOS = 0.002


def _mascara(ruta: Path) -> np.ndarray:
    imagen = cv2.imread(str(ruta), cv2.IMREAD_GRAYSCALE)
    return (imagen > 127).astype(np.uint8)


def _llevar(mascara: np.ndarray, m: np.ndarray, tamano: tuple[int, int]) -> np.ndarray:
    return cv2.warpAffine(mascara, m[:2], tamano, flags=cv2.INTER_NEAREST, borderValue=0)


def evaluar(ruta: Path) -> dict:
    original = cv2.imread(str(ruta))
    verdad = json.loads(ruta.with_suffix(".json").read_text(encoding="utf-8"))
    inicio = time.perf_counter()
    resultado = limpiar_imagen(original)
    duracion = time.perf_counter() - inicio

    alto, ancho = resultado.imagen.shape[:2]
    papel_a_degradada = np.vstack([verdad["aDegradada"], [0, 0, 1]])
    papel_a_limpia = np.vstack([resultado.a_limpia, [0, 0, 1]]) @ papel_a_degradada
    escaneo_a_limpia = np.vstack([resultado.a_limpia, [0, 0, 1]])
    gris = cv2.cvtColor(resultado.imagen, cv2.COLOR_BGR2GRAY)

    tinta = _mascara(ruta.with_suffix(".tinta.png"))
    grapas = _mascara(ruta.with_suffix(".grapas.png"))
    motas = _mascara(ruta.with_suffix(".motas.png"))

    oscuro = cv2.dilate((gris < 140).astype(np.uint8), np.ones((5, 5), np.uint8))
    tinta_limpia = _llevar(tinta, escaneo_a_limpia, (ancho, alto))
    conservada = float(np.count_nonzero(tinta_limpia & oscuro)) / max(int(tinta.sum()), 1)

    grapas_limpia = _llevar(cv2.dilate(grapas, np.ones((3, 3), np.uint8)), escaneo_a_limpia, (ancho, alto))
    quedan_grapas = float(np.count_nonzero(grapas_limpia & (gris < 140)))
    grapa_quitada = 1.0 - min(1.0, quedan_grapas / max(int(grapas.sum()), 1)) if grapas.any() else None

    motas_limpia = _llevar(cv2.dilate(motas, np.ones((3, 3), np.uint8)), escaneo_a_limpia, (ancho, alto))
    quedan_motas = float(np.count_nonzero(motas_limpia & (gris < 200)))
    motas_quitadas = 1.0 - min(1.0, quedan_motas / max(int(motas_limpia.sum()), 1)) if motas.any() else None

    franja = max(2, int(0.015 * min(alto, ancho)))
    anillo = np.zeros((alto, ancho), bool)
    anillo[:franja] = anillo[-franja:] = True
    anillo[:, :franja] = anillo[:, -franja:] = True
    # En el borde puede haber texto de verdad (cuando la banda negra llegaba hasta él): eso no es borde negro.
    sin_texto = anillo & ~(cv2.dilate(tinta_limpia, np.ones((9, 9), np.uint8)) > 0)
    bordes_oscuros = float(np.count_nonzero((gris < 80) & sin_texto)) / np.count_nonzero(anillo)

    residuo = float(np.degrees(np.arctan2(papel_a_limpia[1, 0], papel_a_limpia[0, 0])))
    bien = (
        conservada >= TINTA_MINIMA
        and abs(residuo) <= ANGULO_MAXIMO
        and (grapa_quitada is None or grapa_quitada >= GRAPA_MINIMA)
        and (motas_quitadas is None or motas_quitadas >= MOTAS_MINIMAS)
        and bordes_oscuros <= BORDES_OSCUROS_MAXIMOS
    )
    fallas = []
    if conservada < TINTA_MINIMA:
        fallas.append(f"texto conservado {conservada * 100:.1f} %")
    if abs(residuo) > ANGULO_MAXIMO:
        fallas.append(f"quedó girada {residuo:+.1f}°")
    if grapa_quitada is not None and grapa_quitada < GRAPA_MINIMA:
        fallas.append(f"grapa quitada {grapa_quitada * 100:.0f} %")
    if motas_quitadas is not None and motas_quitadas < MOTAS_MINIMAS:
        fallas.append(f"motas quitadas {motas_quitadas * 100:.0f} %")
    if bordes_oscuros > BORDES_OSCUROS_MAXIMOS:
        fallas.append(f"queda borde negro ({bordes_oscuros * 100:.1f} %)")
    return {
        "nombre": verdad["nombre"],
        "descripcion": verdad["descripcion"],
        "conservada": conservada,
        "residuo": residuo,
        "grapa_quitada": grapa_quitada,
        "motas_quitadas": motas_quitadas,
        "bordes_oscuros": bordes_oscuros,
        "confianza": resultado.confianza,
        "dudosa": resultado.dudosa,
        "razones": resultado.razones,
        "bien": bien,
        "fallas": fallas,
        "segundos": duracion,
        "metricas": resultado.metricas,
    }


def _tipo(nombre: str) -> str:
    for prefijo in ("recta", "inclinada", "fondo", "bordes", "sombra", "grapa", "motas", "combinada", "dificil"):
        if nombre.startswith(prefijo):
            return prefijo
    return nombre


def _pct(x: float | None) -> str:
    return "—" if x is None else f"{x * 100:.1f} %"


def a_markdown(filas: list[dict]) -> str:
    n = len(filas)
    bien = [f for f in filas if f["bien"]]
    mal = [f for f in filas if not f["bien"]]
    dudosas = [f for f in filas if f["dudosa"]]
    segundos = [f["segundos"] for f in filas]
    normales = [f for f in filas if not f["nombre"].startswith("dificil")]
    grapas = [f["grapa_quitada"] for f in normales if f["grapa_quitada"] is not None]
    motas = [f["motas_quitadas"] for f in normales if f["motas_quitadas"] is not None]

    marcadas_mal = [f for f in mal if f["dudosa"]]
    sin_aviso = [f for f in mal if not f["dudosa"]]
    falsas_alarmas = [f for f in bien if f["dudosa"]]
    salida = [
        f"Procesador: {platform.processor() or platform.machine()}. {n} páginas generadas, 200 ppp, tamaño A4.",
        "",
        "| Resultado | Valor |",
        "| --- | --- |",
        f"| Páginas bien limpias según los criterios de abajo | {len(bien)}/{n} ({len(bien) * 100 // n} %) |",
        f"| Sin contar las 5 difíciles a propósito | {len([f for f in normales if f['bien']])}/{len(normales)} |",
        f"| Texto conservado (promedio; mínimo) | {_pct(statistics.mean(f['conservada'] for f in filas))}; {_pct(min(f['conservada'] for f in filas))} |",
        f"| Giro que queda (promedio de |valor|; máximo) | {statistics.mean(abs(f['residuo']) for f in filas):.2f}°; {max(abs(f['residuo']) for f in filas):.2f}° |",
        f"| Grapas quitadas, sin las difíciles (promedio) | {_pct(statistics.mean(grapas)) if grapas else '—'} |",
        f"| Motas y manchas quitadas, sin las difíciles (promedio) | {_pct(statistics.mean(motas)) if motas else '—'} |",
        f"| Mal limpiadas **sin** aviso (confianza alta) | {len(sin_aviso)} de {len(mal)} |",
        f"| Marcadas como dudosas (confianza menor que {UMBRAL_CONFIANZA:.2f}) | {len(dudosas)} de {n} |",
        f"| Marcadas como dudosas estando bien (falsa alarma) | {len(falsas_alarmas)} de {len(bien)} |",
        f"| Confianza promedio: páginas bien limpias / mal limpiadas | {statistics.mean(f['confianza'] for f in bien):.2f} / {statistics.mean(f['confianza'] for f in mal):.2f} |"
        if bien and mal
        else "| Confianza promedio | — |",
        f"| Tiempo por página (mediana; mínimo y máximo) | {statistics.median(segundos):.1f} s; {min(segundos):.1f} s y {max(segundos):.1f} s |",
        "",
        "**Por tipo de defecto**",
        "",
        "| Tipo | Páginas | Bien | Texto conservado (mín.) | Giro que queda (máx.) | Confianza (mín. – máx.) | Dudosas |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    grupos: dict[str, list[dict]] = defaultdict(list)
    for f in filas:
        grupos[_tipo(f["nombre"])].append(f)
    for tipo, lista in grupos.items():
        salida.append(
            f"| {tipo} | {len(lista)} | {len([f for f in lista if f['bien']])} | {_pct(min(f['conservada'] for f in lista))} "
            f"| {max(abs(f['residuo']) for f in lista):.2f}° | {min(f['confianza'] for f in lista):.2f} – {max(f['confianza'] for f in lista):.2f} "
            f"| {len([f for f in lista if f['dudosa']])} |"
        )
    salida += ["", "**Páginas que no salieron bien**", ""]
    if mal:
        salida += ["| Página | Qué falló | Confianza | ¿Avisó? | Razón que dio el sistema |", "| --- | --- | --- | --- | --- |"]
        for f in mal:
            salida.append(
                f"| {f['nombre']} | {'; '.join(f['fallas'])} | {f['confianza']:.2f} | {'sí' if f['dudosa'] else '**no**'} "
                f"| {' '.join(f['razones']) or '—'} |"
            )
    else:
        salida.append("Ninguna.")
    if falsas_alarmas:
        salida += ["", "**Falsas alarmas (bien limpias, pero marcadas como dudosas)**", ""]
        salida += ["| Página | Confianza | Razón |", "| --- | --- | --- |"]
        for f in falsas_alarmas:
            salida.append(f"| {f['nombre']} | {f['confianza']:.2f} | {' '.join(f['razones'])} |")
    salida += [
        "",
        "Criterios de «bien limpia»: texto conservado ≥ "
        f"{TINTA_MINIMA * 100:.1f} %, giro que queda ≤ {ANGULO_MAXIMO}°, grapas quitadas ≥ {GRAPA_MINIMA * 100:.0f} %, "
        f"motas y manchas quitadas ≥ {MOTAS_MINIMAS * 100:.0f} %, y borde negro restante ≤ {BORDES_OSCUROS_MAXIMOS * 100:.1f} % del contorno.",
    ]
    return "\n".join(salida)


def actualizar_readme(markdown: str, marca: str) -> None:
    inicio, fin = f"<!-- limpieza:{marca}:inicio -->", f"<!-- limpieza:{marca}:fin -->"
    texto = README.read_text(encoding="utf-8")
    if inicio not in texto or fin not in texto:
        raise SystemExit(f"El README no tiene las marcas de la medición de limpieza «{marca}».")
    antes, resto = texto.split(inicio, 1)
    _, despues = resto.split(fin, 1)
    README.write_text(f"{antes}{inicio}\n{markdown}\n{fin}{despues}", encoding="utf-8", newline="\n")


def principal() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--carpeta", type=Path, default=CARPETA_PRUEBA)
    parser.add_argument("--actualizar-readme", action="store_true")
    parser.add_argument("--marca", default="ajuste", help="qué bloque del README se reemplaza: ajuste o control")
    args = parser.parse_args()
    if not list(args.carpeta.glob("*.json")):
        print("Generando el conjunto de prueba…", file=sys.stderr)
        generar_conjunto_prueba(args.carpeta)
    paginas = [r for r in sorted(args.carpeta.glob("*.png")) if r.with_suffix(".json").exists() and not r.stem.endswith(MASCARAS)]
    filas = [evaluar(ruta) for ruta in paginas]
    sys.stdout.reconfigure(encoding="utf-8")
    markdown = a_markdown(filas)
    print(markdown)
    if args.actualizar_readme:
        actualizar_readme(markdown, args.marca)


if __name__ == "__main__":
    principal()
