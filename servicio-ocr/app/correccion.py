"""Corrige un texto leído comparándolo con una lista de valores conocidos (por ejemplo, los proveedores).

Solo corrige cuando la coincidencia es muy alta; si no, deja lo leído como está. Una corrección que
cambia letras (no solo tildes, espacios o puntuación) siempre pide revisión, porque podría ser otra
empresa parecida.
"""

import re
import unicodedata
from dataclasses import dataclass
from difflib import SequenceMatcher

# Por debajo de esto no se corrige nada. Se eligió alto a propósito: corregir de más es peor que no corregir.
SIMILITUD_MINIMA = 0.90
# Si el segundo mejor candidato queda así de cerca, hay duda y no se corrige.
MARGEN_ENTRE_CANDIDATOS = 0.03

MAXIMO_CANDIDATOS_POR_LISTA = 2000
MAXIMO_LARGO_CANDIDATO = 200


def clave(texto: str) -> str:
    """Sin tildes, en minúsculas y solo letras y números: `Ingeniería S.R.L.` y `ingenieriaSRL` coinciden."""
    base = unicodedata.normalize("NFD", texto)
    sin_marcas = "".join(c for c in base if unicodedata.category(c) != "Mn")
    return re.sub(r"[^0-9a-z]", "", sin_marcas.lower())


@dataclass(frozen=True)
class Coincidencia:
    valor: str  # El texto conocido, tal como está en la lista
    similitud: float  # De 0 a 1; 1 = igual salvo tildes, espacios y puntuación
    cambia_letras: bool

    @property
    def exacta(self) -> bool:
        return self.similitud >= 1.0


def buscar(leido: str, candidatos: list[str]) -> Coincidencia | None:
    """La mejor coincidencia de la lista, o `None` si ninguna es lo bastante clara."""
    clave_leida = clave(leido)
    if not clave_leida:
        return None
    puntajes: list[tuple[float, str]] = []
    for candidato in candidatos:
        clave_candidato = clave(candidato)
        if not clave_candidato:
            continue
        if clave_candidato == clave_leida:
            puntaje = 1.0
        else:
            puntaje = SequenceMatcher(None, clave_leida, clave_candidato, autojunk=False).ratio()
        puntajes.append((puntaje, candidato))
    if not puntajes:
        return None
    puntajes.sort(key=lambda p: -p[0])
    mejor, valor = puntajes[0]
    if mejor < SIMILITUD_MINIMA:
        return None
    # Dos candidatos casi iguales de verdad (con igual clave) no son una duda: es el mismo texto.
    if len(puntajes) > 1 and puntajes[1][0] >= mejor - MARGEN_ENTRE_CANDIDATOS and clave(puntajes[1][1]) != clave(valor):
        return None
    return Coincidencia(valor=valor, similitud=round(mejor, 4), cambia_letras=mejor < 1.0)


def limpiar_listas(crudo: object) -> dict[str, list[str]]:
    """Valida lo que llega del cliente. Lanza `ValueError` con un mensaje claro si no sirve."""
    if not isinstance(crudo, dict):
        raise ValueError("Las listas conocidas deben ser un objeto con una lista de textos por nombre.")
    listas: dict[str, list[str]] = {}
    for nombre, valores in crudo.items():
        if not isinstance(nombre, str) or not isinstance(valores, list) or not all(isinstance(v, str) for v in valores):
            raise ValueError(f"La lista «{nombre}» debe ser una lista de textos.")
        if len(valores) > MAXIMO_CANDIDATOS_POR_LISTA:
            raise ValueError(f"La lista «{nombre}» tiene más de {MAXIMO_CANDIDATOS_POR_LISTA} elementos.")
        listas[nombre] = [v[:MAXIMO_LARGO_CANDIDATO] for v in valores if v.strip()]
    return listas
