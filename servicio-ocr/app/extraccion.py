"""Busca los campos de una plantilla en el texto leído."""

import re
import unicodedata
from dataclasses import dataclass

from .motores.base import LineaTexto
from .plantillas import CampoPlantilla, Plantilla

# Se pierde algo de seguridad cuando el valor se encontró fuera de lo esperado.
FACTOR_FUERA_DE_ZONA = 0.85
FACTOR_CORREGIDO = 0.90
FACTOR_FORMATO_INVALIDO = 0.50

# Confusiones típicas del OCR dentro de un código. Conserva la longitud del texto.
CONFUSIONES = str.maketrans({"O": "0", "o": "0", "I": "1", "l": "1", "|": "1"})
CON_DOS_DIGITOS = re.compile(r"\S*\d\S*\d\S*")
FECHA = re.compile(r"^(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})$")


def normalizar(texto: str) -> str:
    """Quita tildes letra por letra, sin cambiar la longitud: las posiciones siguen valiendo."""
    salida = []
    for letra in texto:
        base = unicodedata.normalize("NFD", letra)[0]
        salida.append(base if len(base) == 1 else letra)
    return "".join(salida)


def corregir_confusiones(texto: str) -> str:
    return CON_DOS_DIGITOS.sub(lambda m: m.group(0).translate(CONFUSIONES), texto)


@dataclass(frozen=True)
class Fila:
    """Trozos de texto a la misma altura, de izquierda a derecha."""

    lineas: tuple[LineaTexto, ...]
    texto: str
    # (inicio, fin) de cada línea dentro de `texto`.
    tramos: tuple[tuple[int, int], ...]


def agrupar_filas(lineas: list[LineaTexto]) -> list[Fila]:
    grupos: list[list[LineaTexto]] = []
    for linea in sorted(lineas, key=lambda l: (l.y0 + l.y1) / 2):
        centro = (linea.y0 + linea.y1) / 2
        for grupo in grupos:
            referencia = grupo[0]
            if abs(centro - (referencia.y0 + referencia.y1) / 2) <= min(linea.alto, referencia.alto) * 0.5:
                grupo.append(linea)
                break
        else:
            grupos.append([linea])

    filas = []
    for grupo in grupos:
        ordenadas = sorted(grupo, key=lambda l: l.x0)
        partes, tramos, posicion = [], [], 0
        for linea in ordenadas:
            partes.append(linea.texto)
            tramos.append((posicion, posicion + len(linea.texto)))
            posicion += len(linea.texto) + 1
        filas.append(Fila(tuple(ordenadas), " ".join(partes), tuple(tramos)))
    return filas


def poligono_de_tramo(fila: Fila, inicio: int, fin: int) -> tuple[list[tuple[float, float]], float]:
    """Polígono y confianza del texto entre dos posiciones de la fila."""
    puntos_sup: list[tuple[float, float]] = []
    puntos_inf: list[tuple[float, float]] = []
    confianzas = []
    for linea, (desde, hasta) in zip(fila.lineas, fila.tramos):
        if hasta <= inicio or desde >= fin:
            continue
        confianzas.append(linea.confianza)
        largo = max(hasta - desde, 1)
        # Una línea puede traer etiqueta y valor juntos: se reparte a lo ancho, en proporción a las letras.
        a = (max(inicio, desde) - desde) / largo
        b = (min(fin, hasta) - desde) / largo
        sup_izq, sup_der, inf_der, inf_izq = linea.poligono
        mezcla = lambda p, q, t: (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
        puntos_sup += [mezcla(sup_izq, sup_der, a), mezcla(sup_izq, sup_der, b)]
        puntos_inf += [mezcla(inf_izq, inf_der, a), mezcla(inf_izq, inf_der, b)]
    if not puntos_sup:
        return [], 0.0
    poligono = [puntos_sup[0], puntos_sup[-1], puntos_inf[-1], puntos_inf[0]]
    return poligono, sum(confianzas) / len(confianzas)


def normalizar_valor(crudo: str, campo: CampoPlantilla) -> tuple[str, bool]:
    """Lleva lo leído al formato del sistema. Devuelve el valor y si quedó válido."""
    # El punto final no se quita: es parte de "S.A." o "Ltda.".
    texto = " ".join(crudo.split()).strip(" :;,-") if campo.tipo != "monto" else crudo.strip()
    valido = True
    if campo.tipo == "codigo":
        texto = re.sub(r"\s*-\s*", "-", texto).replace(" ", "").upper()
    elif campo.tipo == "numero":
        texto = re.sub(r"\s", "", texto)
    elif campo.tipo == "monto":
        texto, valido = _normalizar_monto(texto)
    elif campo.tipo == "fecha":
        texto, valido = _normalizar_fecha(texto)
    elif campo.tipo == "lista":
        opcion = next((o for o in campo.opciones if normalizar(o).lower() == normalizar(texto).lower()), None)
        valido = opcion is not None
        texto = opcion or texto
    if campo.formato and not campo.formato.match(texto):
        valido = False
    return texto, valido


def _normalizar_fecha(texto: str) -> tuple[str, bool]:
    coincidencia = FECHA.match(texto.strip())
    if not coincidencia:
        return texto, False
    dia, mes, anio = (int(g) for g in coincidencia.groups())
    if not (1 <= mes <= 12 and 1 <= dia <= 31):
        return texto, False
    return f"{anio:04d}-{mes:02d}-{dia:02d}", True


def _normalizar_monto(texto: str) -> tuple[str, bool]:
    """`128.000,50` pasa a `128000.50`. Sin decimales, queda el entero."""
    limpio = re.sub(r"\s", "", texto)
    coincidencia = re.match(r"^(\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,](\d{1,2}))?$", limpio)
    if not coincidencia:
        return texto, False
    entero = re.sub(r"[.,]", "", coincidencia.group(1))
    decimales = coincidencia.group(2)
    if decimales and int(decimales) != 0:
        return f"{entero}.{decimales.ljust(2, '0')}", True
    return entero, True


@dataclass(frozen=True)
class CampoHallado:
    campo: CampoPlantilla
    valor: str
    confianza: float
    requiere_revision: bool
    pagina: int | None
    # Polígono en píxeles de la imagen procesada.
    poligono: list[tuple[float, float]] | None
    # La confianza antes del tope de la plantilla: se usa si el valor se confirma con una lista conocida.
    confianza_sin_tope: float = 0.0


@dataclass(frozen=True)
class PaginaLeida:
    numero: int
    ancho: int
    alto: int
    filas: list[Fila]


def _dentro_de_zona(fila: Fila, campo: CampoPlantilla, pagina: PaginaLeida) -> bool:
    if campo.zona is None:
        return True
    y0 = min(l.y0 for l in fila.lineas)
    y1 = max(l.y1 for l in fila.lineas)
    # Las filas ocupan todo el ancho: se compara solo la altura.
    return campo.zona.y <= ((y0 + y1) / 2) / pagina.alto <= campo.zona.y + campo.zona.alto


def _buscar_en_fila(fila: Fila, campo: CampoPlantilla) -> tuple[re.Match, bool] | None:
    base = normalizar(fila.texto)
    coincidencia = campo.regex.search(base)
    if coincidencia:
        return coincidencia, False
    if campo.tipo in {"codigo", "numero", "monto", "fecha"}:
        coincidencia = campo.regex.search(corregir_confusiones(base))
        if coincidencia:
            return coincidencia, True
    return None


def extraer_campo(campo: CampoPlantilla, paginas: list[PaginaLeida], umbral: float) -> CampoHallado:
    """Busca primero en la zona esperada y, si no está, en el resto. Nunca inventa: si no lo halla, lo dice."""
    candidatas = [p for p in paginas if campo.pagina is None or p.numero == campo.pagina]

    for solo_en_zona in (True, False):
        if not solo_en_zona and campo.zona is None:
            break
        for pagina in candidatas:
            for fila in pagina.filas:
                if solo_en_zona and not _dentro_de_zona(fila, campo, pagina):
                    continue
                hallado = _buscar_en_fila(fila, campo)
                if hallado is None:
                    continue
                coincidencia, corregido = hallado
                inicio, fin = coincidencia.span("valor")
                poligono, confianza = poligono_de_tramo(fila, inicio, fin)
                # El valor sale del texto ya corregido cuando hizo falta, y conserva las tildes si las hay.
                fuente = corregir_confusiones(fila.texto) if corregido else fila.texto
                valor, valido = normalizar_valor(fuente[inicio:fin], campo)
                if corregido:
                    confianza *= FACTOR_CORREGIDO
                if not valido:
                    confianza *= FACTOR_FORMATO_INVALIDO
                if not solo_en_zona:
                    confianza *= FACTOR_FUERA_DE_ZONA
                sin_tope = confianza
                if campo.confianza_maxima is not None:
                    confianza = min(confianza, campo.confianza_maxima)
                return CampoHallado(
                    campo=campo,
                    valor=valor,
                    confianza=round(confianza, 3),
                    requiere_revision=confianza < umbral,
                    pagina=pagina.numero,
                    poligono=poligono or None,
                    confianza_sin_tope=round(sin_tope, 3),
                )
    return CampoHallado(campo, "", 0.0, True, None, None)


def extraer_campos(plantilla: Plantilla, paginas: list[PaginaLeida]) -> list[CampoHallado]:
    return [extraer_campo(campo, paginas, plantilla.umbral_revision) for campo in plantilla.campos]


def detectar_plantilla(plantillas: dict[str, Plantilla], texto: str) -> Plantilla | None:
    """Elige la plantilla cuyas palabras clave aparecen más veces. `None` si no aparece ninguna."""
    normal = normalizar(texto).lower().replace(" ", "")
    puntajes = {
        plantilla.id: sum(normal.count(normalizar(palabra).lower().replace(" ", "")) for palabra in plantilla.deteccion)
        for plantilla in plantillas.values()
    }
    mejor = max(puntajes, key=lambda clave: puntajes[clave], default=None)
    return plantillas[mejor] if mejor is not None and puntajes[mejor] > 0 else None
