"""Limpieza automática de páginas escaneadas.

Solo técnicas clásicas (OpenCV y numpy), sin modelos: enderezar, quitar bordes negros y sombras de escáner,
quitar manchas de grapa y motas pequeñas sin tocar el texto, y mejorar el contraste y el fondo.

Cada paso mide lo que hizo. Con esas medidas se calcula un puntaje de confianza de 0 a 1 y, si es bajo, la
razón en palabras simples. El puntaje no es una probabilidad: resume cuánto hubo que intervenir y cuánto
riesgo queda de que el resultado no sea bueno. Cómo se calcula y qué tan bien funciona está en el README.

Las medidas de longitud están en pulgadas y se pasan a píxeles con la resolución estimada de la página,
para que valgan igual a 100 que a 300 ppp.
"""

from dataclasses import dataclass, field

import cv2
import numpy as np

from .preproceso import estimar_angulo

ANCHO_A4_PULGADAS = 8.27

# ---------- Cuándo se interviene ----------
ANGULO_MINIMO = 0.15  # Por debajo de esto, no se gira.
ANGULO_MAXIMO_PAPEL = 20.0  # Un papel más girado que esto sobre el fondo no se endereza solo con su borde.
ANGULO_MAXIMO_TEXTO = 15.0
# Fracción de los bordes de la imagen que debe ser oscura para decir que hay fondo o bandas de escáner.
BORDE_OSCURO_MINIMO = 0.25
UMBRAL_OSCURO = 100  # Gris por debajo del cual un borde se considera banda negra o sombra.

# ---------- Manchas ----------
TINTA_RELATIVA = 0.62  # Un píxel es tinta si es así de oscuro respecto al papel de alrededor.
MANCHA_TENUE_RELATIVA = 0.90
SATURACION_NEUTRA = 80  # Más color que esto es un sello, no una mancha: no se toca.
MOTA_MAXIMA_PULG2 = 0.0025
SOLIDA_MINIMA_PULG2 = 0.004
SOLIDEZ_MINIMA = 0.70
BARRA_LARGO_MINIMO = 0.35  # Pulgadas: una grapa mide cerca de media; una letra, mucho menos.
SOLIDA_LADO_MINIMO = 0.02
SOLIDA_ASPECTO_MAXIMO = 14.0
DISTANCIA_PATRON = 0.40  # Pulgadas: barras así de cerca unas de otras son un patrón, no una grapa.
BULTO_GRANDE_PULG2 = 0.05
GRUPO_MAXIMO_PULG = 1.2  # Un grupo más grande que esto es texto, una tabla o una línea, no una mancha.
COMPONENTES_DE_TEXTO = 4  # Un grupo con tantas piezas juntas es texto.
MANCHA_TENUE_MINIMA_PULG2 = 0.04

# ---------- Confianza ----------
UMBRAL_CONFIANZA = 0.70
CONTRASTE_BAJO = 0.50
TINTA_PERDIDA_ALTA = 0.06
RECORTE_ALTO = 0.30
# Si tras la limpieza el sistema todavía detecta esta cantidad de motas, hay ruido severo.
MOTAS_EN_LIMPIA_EXCESIVAS = 40
# Si se elimina más del 3 % del área como motas, puede que se haya quitado contenido real.
AREA_MOTAS_ALTA = 3.0

# ---------- Contenido cortado en el borde ----------
# Supuesto (no es regla del cliente): si más del 1.5 % de los píxeles en una franja de 0.05 pulgadas
# junto a un borde son tinta, es probable que el contenido llegue hasta —o más allá de— ese borde.
# Los valores son estimaciones conservadoras; ajustar si aparecen muchos falsos positivos en producción.
BORDE_TINTA_FRANJA_PULG = 0.05   # Ancho de la franja de borde que se examina
BORDE_TINTA_MINIMA = 0.015        # Fracción mínima de píxeles de tinta para avisar
BORDE_TINTA_MAXIMA = 0.50         # Por encima de este valor es fondo oscuro del escáner, no texto cortado


@dataclass
class ResultadoLimpieza:
    imagen: np.ndarray  # BGR
    angulo: float  # Grados que se giraron (positivo = antihorario)
    confianza: float
    razones: list[str]
    metricas: dict[str, float | int | list[str]]
    # Transformación afín 2x3 de la página original a la limpia.
    a_limpia: np.ndarray = field(default_factory=lambda: np.eye(3)[:2])

    @property
    def dudosa(self) -> bool:
        return self.confianza < UMBRAL_CONFIANZA


def estimar_ppp(imagen: np.ndarray) -> float:
    """Resolución estimada suponiendo una hoja A4: lo que importa son las proporciones, no la cifra exacta."""
    return min(imagen.shape[:2]) / ANCHO_A4_PULGADAS


def _a_gris(imagen: np.ndarray) -> np.ndarray:
    return cv2.cvtColor(imagen, cv2.COLOR_BGR2GRAY)


def _reducir(gris: np.ndarray, lado: int = 1000) -> tuple[np.ndarray, float]:
    escala = min(1.0, lado / max(gris.shape))
    if escala == 1.0:
        return gris, 1.0
    return cv2.resize(gris, None, fx=escala, fy=escala, interpolation=cv2.INTER_AREA), escala


# ---------------------------------------------------------------- papel, giro y recorte


@dataclass(frozen=True)
class Papel:
    hay_fondo: bool
    contorno: np.ndarray | None  # En coordenadas de la imagen completa
    angulo: float  # Giro del papel respecto a los ejes, en [-45, 45]


def _angulo_del_rectangulo(contorno: np.ndarray) -> float:
    caja = cv2.boxPoints(cv2.minAreaRect(contorno))
    lados = [(caja[(i + 1) % 4] - caja[i]) for i in range(4)]
    largo = max(lados, key=lambda v: float(np.hypot(*v)))
    angulo = float(np.degrees(np.arctan2(largo[1], largo[0])))
    return ((angulo + 45.0) % 90.0) - 45.0


def detectar_papel(gris: np.ndarray) -> Papel:
    """Busca la hoja de papel (la zona clara más grande) y dice si hay fondo oscuro a su alrededor."""
    chica, escala = _reducir(gris)
    suave = cv2.GaussianBlur(chica, (0, 0), 2.0)
    umbral, _ = cv2.threshold(suave, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    umbral = float(np.clip(umbral, 70, 140))
    oscuro = suave < umbral
    alto, ancho = oscuro.shape
    franja = max(2, int(0.03 * min(alto, ancho)))
    lados = (oscuro[:franja].mean(), oscuro[-franja:].mean(), oscuro[:, :franja].mean(), oscuro[:, -franja:].mean())
    if max(lados) < BORDE_OSCURO_MINIMO:
        return Papel(False, None, 0.0)

    claro = (~oscuro).astype(np.uint8)
    claro = cv2.morphologyEx(claro, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    claro = cv2.morphologyEx(claro, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
    contornos, _ = cv2.findContours(claro, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contornos:
        return Papel(True, None, 0.0)
    mayor = max(contornos, key=cv2.contourArea)
    if cv2.contourArea(mayor) < 0.25 * alto * ancho:
        return Papel(True, None, 0.0)
    contorno = (mayor.astype(np.float32) / escala).astype(np.float32)
    return Papel(True, contorno, _angulo_del_rectangulo(mayor))


def _girar(imagen: np.ndarray, angulo: float, relleno: tuple[int, int, int]) -> tuple[np.ndarray, np.ndarray]:
    """Gira sin cortar las esquinas. Devuelve la imagen y la matriz 3x3 de la original a la girada."""
    alto, ancho = imagen.shape[:2]
    centro = (ancho / 2, alto / 2)
    m = cv2.getRotationMatrix2D(centro, angulo, 1.0)
    cos, sen = abs(m[0, 0]), abs(m[0, 1])
    nuevo_ancho, nuevo_alto = int(alto * sen + ancho * cos), int(alto * cos + ancho * sen)
    m[0, 2] += nuevo_ancho / 2 - centro[0]
    m[1, 2] += nuevo_alto / 2 - centro[1]
    girada = cv2.warpAffine(
        imagen, m, (nuevo_ancho, nuevo_alto), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=relleno
    )
    return girada, np.vstack([m, [0, 0, 1]])


def _signo_que_endereza(gris: np.ndarray, angulo: float) -> float:
    """Prueba los dos sentidos sobre una copia pequeña y se queda con el que deja el papel más recto."""

    def residuo(a: float) -> float:
        chica, _ = _reducir(gris, 500)
        girada, _ = _girar(chica, a, (0, 0, 0)) if chica.ndim == 3 else _girar(chica[:, :, None].repeat(3, 2), a, (0, 0, 0))
        papel = detectar_papel(_a_gris(girada))
        return abs(papel.angulo) if papel.contorno is not None else 99.0

    return angulo if residuo(angulo) <= residuo(-angulo) else -angulo


def _recortar_a_papel(imagen: np.ndarray, contorno: np.ndarray) -> tuple[np.ndarray, int, int]:
    """Recorta al rectángulo del papel, dejando un margen mínimo para no arrastrar su borde irregular."""
    x, y, ancho, alto = cv2.boundingRect(contorno.astype(np.int32))
    margen = max(4, int(0.004 * max(imagen.shape[:2])))
    x0, y0 = x + margen, y + margen
    x1, y1 = x + ancho - margen, y + alto - margen
    if x1 - x0 < 50 or y1 - y0 < 50:
        return imagen, 0, 0
    return imagen[y0:y1, x0:x1], x0, y0


def _recortar_bordes_oscuros(imagen: np.ndarray) -> tuple[np.ndarray, int, int]:
    """Quita las filas y columnas del borde que son casi todas negras: bandas del escáner y sombras fuertes."""
    gris, _ = _reducir(_a_gris(imagen), 1200)
    escala = gris.shape[0] / imagen.shape[0]
    suave = cv2.GaussianBlur(gris, (0, 0), 1.5)
    oscuro = suave < UMBRAL_OSCURO
    alto, ancho = oscuro.shape
    filas, columnas = oscuro.mean(axis=1), oscuro.mean(axis=0)
    maximo_v, maximo_h = int(alto * 0.25), int(ancho * 0.25)

    def contar(perfil: np.ndarray, maximo: int) -> int:
        n = 0
        while n < maximo and perfil[n] > 0.5:
            n += 1
        return n

    arriba, abajo = contar(filas, maximo_v), contar(filas[::-1], maximo_v)
    izquierda, derecha = contar(columnas, maximo_h), contar(columnas[::-1], maximo_h)
    if arriba + abajo + izquierda + derecha == 0:
        return imagen, 0, 0
    # Un par de píxeles más, para no dejar el borde suavizado.
    holgura = 3
    y0 = int((arriba) / escala) + (holgura if arriba else 0)
    y1 = imagen.shape[0] - (int(abajo / escala) + (holgura if abajo else 0))
    x0 = int(izquierda / escala) + (holgura if izquierda else 0)
    x1 = imagen.shape[1] - (int(derecha / escala) + (holgura if derecha else 0))
    if y1 - y0 < 50 or x1 - x0 < 50:
        return imagen, 0, 0
    return imagen[y0:y1, x0:x1], x0, y0


# ---------------------------------------------------------------- fondo y manchas


def _umbral_tinta(relativo: np.ndarray) -> float:
    """Qué tan oscuro, respecto al papel, tiene que ser un píxel para contar como tinta.

    En una página normal es un valor fijo. En una desteñida, donde ni lo más oscuro llega a ser negro, se sube
    para que el texto pálido también cuente como texto y no se tome por una mancha tenue.
    """
    nucleo = float(np.percentile(relativo, 0.3))
    return float(np.clip(nucleo + 0.18, TINTA_RELATIVA, 0.88))


def _fondo(imagen: np.ndarray, ppp: float, pulgadas: float) -> np.ndarray:
    """Estima el papel de cada zona: el valor más claro de los alrededores, suavizado. Trabaja en pequeño."""
    factor = max(1, int(round(ppp / 50)))
    chica = cv2.resize(imagen, None, fx=1 / factor, fy=1 / factor, interpolation=cv2.INTER_AREA) if factor > 1 else imagen
    lado = max(3, int(pulgadas * ppp / factor) | 1)
    maximo = cv2.dilate(chica, np.ones((lado, lado), np.uint8))
    suave = cv2.GaussianBlur(maximo, (0, 0), max(1.0, lado / 4))
    if factor > 1:
        suave = cv2.resize(suave, (imagen.shape[1], imagen.shape[0]), interpolation=cv2.INTER_LINEAR)
    return suave


@dataclass
class Manchas:
    quitadas: int = 0
    motas: int = 0
    area_pct: float = 0.0
    # Cosas con forma de grapa o mancha que se vieron pero no se quitaron porque tocan el texto.
    sin_resolver: int = 0


@dataclass(frozen=True)
class Forma:
    """Una pieza con forma de grapa o de mancha sólida."""

    area: float
    largo: float
    corto: float
    en_diagonal: bool  # Una barra ladeada: los renglones de texto no tienen eso


def _forma_de_grapa(roi: np.ndarray, ppp: float) -> Forma | None:
    """¿Es una barra larga y maciza (una grapa) o un bulto grande y macizo (una mancha)?

    Se mide con el área real de píxeles: una «O» o un «8» tienen el contorno lleno pero son huecos, y no cuentan.
    Un bulto pequeño y compacto (un punto, un cuadro de casilla rellenado) tampoco: se parece demasiado a contenido.
    """
    contornos, _ = cv2.findContours(roi, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contornos:
        return None
    contorno = max(contornos, key=cv2.contourArea)
    area = float(np.count_nonzero(roi))
    envolvente = cv2.contourArea(cv2.convexHull(contorno))
    (_, _), (rw, rh), angulo = cv2.minAreaRect(contorno)
    corto, largo = min(rw, rh), max(rw, rh)
    if envolvente <= 0 or corto <= 0 or area / envolvente < SOLIDEZ_MINIMA or corto < SOLIDA_LADO_MINIMO * ppp:
        return None
    aspecto = largo / corto
    barra = aspecto >= 4 and aspecto <= SOLIDA_ASPECTO_MAXIMO and largo >= BARRA_LARGO_MINIMO * ppp and area / (rw * rh) >= 0.5
    bulto = aspecto < 4 and area >= BULTO_GRANDE_PULG2 * ppp * ppp
    if not (barra or bulto):
        return None
    inclinacion = angulo % 90.0
    return Forma(area, largo, corto, barra and 10.0 <= inclinacion <= 80.0)


def _quitar_manchas(imagen: np.ndarray, ppp: float) -> tuple[np.ndarray, Manchas]:
    """Quita lo que parece grapa, mancha o mota: oscuro, neutro, y que no se confunde con el texto.

    Una mota es una pieza diminuta sin nada cerca. Una grapa o mancha sólida es una pieza compacta y maciza
    que no toca ninguna otra. Si toca el texto no se quita (se podría llevar letras) y se cuenta como no resuelta.
    """
    alto, ancho = imagen.shape[:2]
    gris = _a_gris(imagen)
    saturacion = cv2.cvtColor(imagen, cv2.COLOR_BGR2HSV)[:, :, 1]
    fondo = _fondo(imagen, ppp, 0.8)
    relativo = gris.astype(np.float32) / np.maximum(_a_gris(fondo), 1)
    neutro = (saturacion < SATURACION_NEUTRA) | (gris < 70)
    umbral = _umbral_tinta(relativo)
    tinta = ((relativo < umbral) & neutro).astype(np.uint8)
    if not tinta.any():
        return imagen, Manchas()

    # Las letras se juntan en palabras y renglones: lo que queda aislado de todo no es texto.
    union = cv2.dilate(tinta, np.ones((max(3, int(0.06 * ppp)), max(3, int(0.28 * ppp))), np.uint8))
    n_union, etiquetas_union, est_union, _ = cv2.connectedComponentsWithStats(union, connectivity=8)
    n_piezas, etiquetas, est, _ = cv2.connectedComponentsWithStats(tinta, connectivity=8)

    indices = np.flatnonzero(tinta.ravel())
    pieza_de = etiquetas.ravel()[indices]
    union_de = etiquetas_union.ravel()[indices]
    _, primeros = np.unique(pieza_de, return_index=True)
    grupo_de_pieza = np.zeros(n_piezas, dtype=np.int64)
    grupo_de_pieza[pieza_de[primeros]] = union_de[primeros]
    piezas_por_grupo = np.bincount(grupo_de_pieza[1:], minlength=n_union)

    pulg2 = ppp * ppp
    areas = est[:, cv2.CC_STAT_AREA]
    mayor_lado = np.maximum(est[:, cv2.CC_STAT_WIDTH], est[:, cv2.CC_STAT_HEIGHT])
    grupo_ancho = np.maximum(est_union[grupo_de_pieza, cv2.CC_STAT_WIDTH], est_union[grupo_de_pieza, cv2.CC_STAT_HEIGHT])
    aislada = (piezas_por_grupo[grupo_de_pieza] < COMPONENTES_DE_TEXTO) & (grupo_ancho <= GRUPO_MAXIMO_PULG * ppp)

    quitar = np.zeros(n_piezas, dtype=bool)
    diminuta = areas <= MOTA_MAXIMA_PULG2 * pulg2
    mayor_del_grupo = np.zeros(n_union, dtype=areas.dtype)
    np.maximum.at(mayor_del_grupo, grupo_de_pieza[1:], areas[1:])
    # «Solo polvo» solo cuando el grupo tiene POCAS piezas: muchas piezas pequeñas juntas
    # forman texto fino (tabla de números pequeños, notas al pie), no polvo.
    solo_polvo = (mayor_del_grupo[grupo_de_pieza] <= MOTA_MAXIMA_PULG2 * pulg2) & (piezas_por_grupo[grupo_de_pieza] < COMPONENTES_DE_TEXTO)
    es_mota = diminuta & (aislada | solo_polvo)
    es_mota[0] = False
    quitar |= es_mota

    # Las candidatas a grapa o mancha sólida: se miran una por una, que son pocas.
    candidatas = [
        int(p)
        for p in np.flatnonzero((areas >= SOLIDA_MINIMA_PULG2 * pulg2) & (mayor_lado <= GRUPO_MAXIMO_PULG * ppp))
        if p != 0
    ]
    radio_contacto = max(2, int(0.04 * ppp))
    formas: dict[int, tuple[np.ndarray, int, int, int, int, Forma]] = {}
    for pieza in candidatas:
        x, y = int(est[pieza, cv2.CC_STAT_LEFT]), int(est[pieza, cv2.CC_STAT_TOP])
        w, h = int(est[pieza, cv2.CC_STAT_WIDTH]), int(est[pieza, cv2.CC_STAT_HEIGHT])
        y0, y1 = max(0, y - radio_contacto), min(alto, y + h + radio_contacto)
        x0, x1 = max(0, x - radio_contacto), min(ancho, x + w + radio_contacto)
        zona = etiquetas[y0:y1, x0:x1]
        propia = (zona == pieza).astype(np.uint8)
        forma = _forma_de_grapa(propia[y - y0 : y - y0 + h, x - x0 : x - x0 + w], ppp)
        if forma is not None:
            formas[pieza] = (propia, y0, y1, x0, x1, forma)

    # Una barra rodeada de otras parecidas y alineadas es un patrón (un código de barras, el borde de una tabla),
    # no una grapa. «Parecidas» es que tengan un largo similar, aunque sean más finas.
    izquierdas, arribas = est[:, cv2.CC_STAT_LEFT].astype(np.float64), est[:, cv2.CC_STAT_TOP].astype(np.float64)
    anchos, altos = est[:, cv2.CC_STAT_WIDTH].astype(np.float64), est[:, cv2.CC_STAT_HEIGHT].astype(np.float64)
    centros_x, centros_y = izquierdas + anchos / 2, arribas + altos / 2
    alcance = DISTANCIA_PATRON * ppp
    en_patron: set[int] = set()
    for p in formas:
        vertical = altos[p] >= anchos[p]
        largo_p = altos[p] if vertical else anchos[p]
        if vertical:
            hermanas = (altos >= 0.6 * largo_p) & (np.abs(centros_x - centros_x[p]) <= alcance) & (np.abs(centros_y - centros_y[p]) <= 0.3 * largo_p)
        else:
            hermanas = (anchos >= 0.6 * largo_p) & (np.abs(centros_y - centros_y[p]) <= alcance) & (np.abs(centros_x - centros_x[p]) <= 0.3 * largo_p)
        hermanas[p] = False
        hermanas[0] = False
        if hermanas.any():
            en_patron.add(p)

    sin_resolver = 0
    for pieza, (propia, y0, y1, x0, x1, forma) in formas.items():
        if pieza in en_patron:
            continue
        zona = etiquetas[y0:y1, x0:x1]
        cerca = cv2.dilate(propia, np.ones((2 * radio_contacto + 1,) * 2, np.uint8)) > 0
        vecinas = np.unique(zona[cerca & (zona != pieza) & (zona > 0)])
        # El polvo y el halo que rodean a una grapa no cuentan como «tocar el texto».
        vecinas = vecinas[areas[vecinas] > MOTA_MAXIMA_PULG2 * pulg2]
        if len(vecinas) == 0:
            quitar[pieza] = True
        else:
            # Toca letras: quitarla se podría llevar texto. Se deja y se avisa. Solo cuenta lo que no puede ser una
            # letra: una barra larga y maciza, o un bulto mucho más grande que cualquier carácter.
            sin_resolver += 1

    mascara = quitar[etiquetas]
    cuantas_manchas = int(np.count_nonzero(quitar & ~es_mota))
    cuantas_motas = int(np.count_nonzero(es_mota))

    # Las manchas pálidas (sombras locales, dedos, café) no pasan el umbral de tinta pero se notan.
    tenue = ((relativo < max(MANCHA_TENUE_RELATIVA, umbral + 0.05)) & neutro & (relativo >= umbral)).astype(np.uint8)
    tenue = cv2.morphologyEx(tenue, cv2.MORPH_OPEN, np.ones((max(3, int(0.02 * ppp)),) * 2, np.uint8))
    if tenue.any():
        es_texto = ((piezas_por_grupo[etiquetas_union] >= COMPONENTES_DE_TEXTO) & (union > 0)).astype(np.uint8)
        texto_cerca = cv2.dilate(es_texto, np.ones((9, 9), np.uint8))
        n_t, etiq_t, est_t, _ = cv2.connectedComponentsWithStats(tenue, connectivity=8)
        for t in range(1, n_t):
            if est_t[t, cv2.CC_STAT_AREA] < MANCHA_TENUE_MINIMA_PULG2 * pulg2:
                continue
            zona = etiq_t == t
            if texto_cerca[zona].any() or tinta[zona].mean() > 0.15:
                continue
            mascara |= zona
            cuantas_manchas += 1

    if not mascara.any():
        return imagen, Manchas(sin_resolver=sin_resolver)
    # Un poco más grande que la mancha, para llevarse también su halo y su sombra.
    radio = max(2, int(0.03 * ppp))
    grande = cv2.dilate(mascara.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * radio + 1,) * 2)).astype(bool)
    limpia = imagen.copy()
    limpia[grande] = fondo[grande]
    return limpia, Manchas(cuantas_manchas, cuantas_motas, 100.0 * float(np.count_nonzero(grande)) / (alto * ancho), sin_resolver)


def _normalizar(imagen: np.ndarray, ppp: float) -> np.ndarray:
    """Aclara el papel hasta el blanco (también donde hay sombra) y estira el contraste del texto."""
    fondo = _fondo(imagen, ppp, 0.4).astype(np.float32)
    plano = np.clip(imagen.astype(np.float32) * 255.0 / np.maximum(fondo, 1.0), 0, 255)
    gris = plano.mean(axis=2)
    # El negro se toma del propio trazo (no de la página entera), para que el texto desteñido también llegue a negro.
    trazo = gris < 215
    negro = float(min(np.percentile(gris[trazo], 1), 190)) if np.count_nonzero(trazo) >= 0.0005 * gris.size else 0.0
    blanco = 235.0
    estirada = np.clip((plano - negro) * 255.0 / max(blanco - negro, 1.0), 0, 255)
    return estirada.astype(np.uint8)


def _contraste(imagen: np.ndarray) -> float:
    """Diferencia entre el papel y el trazo, de 0 a 1. Una página casi vacía no tiene de qué medirse: cuenta como buena."""
    gris = _a_gris(imagen)
    papel = float(np.median(gris))
    tinta = gris < papel - 40
    if np.count_nonzero(tinta) < 0.0005 * gris.size:
        return 1.0
    return float(papel - np.percentile(gris[tinta], 10)) / 255.0


# ---------------------------------------------------------------- contenido cortado en el borde


def _detectar_borde_cortado(imagen: np.ndarray, ppp: float) -> list[str]:
    """Detecta si hay tinta de texto pegada al borde exterior de la imagen original.

    Se examina la franja más exterior antes de la limpieza (el pipeline puede rotar/recortar
    el texto cortado haciendo que desaparezca del borde). Se comprueban los cuatro lados.

    Solo se avisa si la fracción de tinta está entre BORDE_TINTA_MINIMA y BORDE_TINTA_MAXIMA:
    valores por encima del máximo indican fondo oscuro del escáner (página negra, tapa), no texto.
    """
    gris = _a_gris(imagen)
    tinta = gris < 128
    alto, ancho = tinta.shape
    franja_px = max(3, int(BORDE_TINTA_FRANJA_PULG * ppp))

    nombres: list[str] = []
    for nombre, franja in (
        ("superior", tinta[:franja_px, :]),
        ("inferior", tinta[-franja_px:, :]),
        ("izquierdo", tinta[:, :franja_px]),
        ("derecho", tinta[:, -franja_px:]),
    ):
        if franja.size > 0:
            densidad = float(franja.sum()) / franja.size
            if BORDE_TINTA_MINIMA < densidad < BORDE_TINTA_MAXIMA:
                nombres.append(nombre)
    return nombres


# ---------------------------------------------------------------- confianza


def calcular_confianza(
    *,
    angulo: float,
    manchas_que_quedan: int,
    tinta_perdida: float,
    recorte: float,
    contraste: float,
    grapas_restantes: int = 0,
    motas_restantes: int = 0,
    bordes_cortados: list[str] | None = None,
    area_motas_pct: float = 0.0,
) -> tuple[float, list[str]]:
    """Resume en un puntaje de 0 a 1 el riesgo de que la limpieza no haya quedado bien, y por qué.

    Parte de 1 y resta por cada señal. Las razones están en palabras simples para la persona que revisa.
    """
    puntaje = 1.0
    razones: list[str] = []

    giro = abs(angulo)
    if giro > 10:
        puntaje -= 0.45
        razones.append(f"El ángulo que se corrigió es grande ({giro:.0f}°): conviene revisar que el texto haya quedado derecho.")
    elif giro > 6:
        puntaje -= 0.25
        razones.append(f"Se enderezó una página bastante inclinada ({giro:.0f}°).")
    elif giro > 3:
        puntaje -= 0.08

    if manchas_que_quedan > 0:
        puntaje -= min(0.45, 0.30 * manchas_que_quedan)
        razones.append(
            "Quedó una mancha oscura que no se pudo quitar sin arriesgar el texto."
            if manchas_que_quedan == 1
            else f"Quedaron {manchas_que_quedan} manchas oscuras que no se pudieron quitar sin arriesgar el texto."
        )

    if tinta_perdida > TINTA_PERDIDA_ALTA:
        puntaje -= min(0.5, 0.3 + (tinta_perdida - TINTA_PERDIDA_ALTA) * 3)
        razones.append(f"Cambió demasiado: se perdió cerca de un {tinta_perdida * 100:.0f} % del trazo. Compara con el original.")

    if recorte > RECORTE_ALTO:
        puntaje -= 0.25
        razones.append(f"Se recortó mucho de la página ({recorte * 100:.0f} %). Revisa que no falte contenido.")

    if contraste < CONTRASTE_BAJO:
        puntaje -= 0.35
        razones.append("El original tiene muy poco contraste (texto pálido): se reforzó, pero conviene comprobar que se lee bien.")

    if grapas_restantes > 0:
        puntaje -= min(0.40, 0.25 * grapas_restantes)
        razones.append(
            "Puede quedar una grapa o mancha visible en la imagen limpia: compara con el original."
            if grapas_restantes == 1
            else f"Pueden quedar {grapas_restantes} grapas o manchas visibles en la imagen limpia."
        )

    if motas_restantes > MOTAS_EN_LIMPIA_EXCESIVAS:
        puntaje -= min(0.25, 0.005 * motas_restantes)
        razones.append(f"Quedaron muchas motas pequeñas tras la limpieza ({motas_restantes}): el escaneo puede tener ruido severo.")

    if bordes_cortados:
        puntaje -= 0.30
        if len(bordes_cortados) == 1:
            razones.append(
                f"Puede faltar contenido en el borde {bordes_cortados[0]}: conviene volver a escanear esta hoja."
            )
        elif len(bordes_cortados) == 2:
            razones.append(
                f"Puede faltar contenido en los bordes {bordes_cortados[0]} y {bordes_cortados[1]}: conviene volver a escanear esta hoja."
            )
        else:
            lista = ", ".join(bordes_cortados[:-1]) + " y " + bordes_cortados[-1]
            razones.append(f"Puede faltar contenido en los bordes {lista}: conviene volver a escanear esta hoja.")

    if area_motas_pct > AREA_MOTAS_ALTA:
        puntaje -= min(0.40, 0.08 * (area_motas_pct - AREA_MOTAS_ALTA))
        razones.append(
            f"Se eliminó un área inusualmente grande como motas ({area_motas_pct:.0f} % de la página): "
            "compara con el original para verificar que no falta contenido."
        )

    return float(np.clip(puntaje, 0.0, 1.0)), razones


# ---------------------------------------------------------------- recorrido completo


def limpiar_imagen(original: np.ndarray) -> ResultadoLimpieza:
    """Limpia una página (BGR). No modifica `original`."""
    alto0, ancho0 = original.shape[:2]
    ppp = estimar_ppp(original)
    ppp_original = ppp  # se guarda antes del recorte para la detección de borde cortado
    transformacion = np.eye(3)
    imagen = original

    papel = detectar_papel(_a_gris(imagen))
    relleno = (0, 0, 0) if papel.hay_fondo else (255, 255, 255)
    angulo_total = 0.0

    # 1. Giro con el borde del papel, si se ve sobre un fondo oscuro.
    if papel.hay_fondo and papel.contorno is not None and ANGULO_MINIMO <= abs(papel.angulo) <= ANGULO_MAXIMO_PAPEL:
        grados = _signo_que_endereza(_a_gris(imagen), papel.angulo)
        imagen, giro = _girar(imagen, grados, relleno)
        transformacion = giro @ transformacion
        angulo_total += grados

    # 2. Recorte de lo que no es papel: fondo, bandas negras y sombras de escáner.
    claro_antes = int(np.count_nonzero(_a_gris(imagen) > 150))
    if papel.hay_fondo:
        papel2 = detectar_papel(_a_gris(imagen))
        if papel2.contorno is not None:
            imagen, x0, y0 = _recortar_a_papel(imagen, papel2.contorno)
            transformacion = np.array([[1, 0, -x0], [0, 1, -y0], [0, 0, 1]], dtype=np.float64) @ transformacion
    imagen, x0, y0 = _recortar_bordes_oscuros(imagen)
    if x0 or y0:
        transformacion = np.array([[1, 0, -x0], [0, 1, -y0], [0, 0, 1]], dtype=np.float64) @ transformacion
    # Lo que cuenta como recorte es papel que se perdió (lo claro), no el fondo negro que se quitó a propósito.
    claro_despues = int(np.count_nonzero(_a_gris(imagen) > 150))
    recorte = max(0.0, 1.0 - claro_despues / claro_antes) if claro_antes else 0.0
    # La resolución se estima ahora, con solo el papel: con fondo oscuro la imagen completa es más grande que la hoja.
    ppp = estimar_ppp(imagen)

    # 3. Ajuste fino con las líneas de texto. Si ya se giró por el borde, solo se afina un par de grados.
    maximo_texto = 2.5 if abs(angulo_total) > 0 else ANGULO_MAXIMO_TEXTO
    gris_corte = _a_gris(imagen)
    fino = estimar_angulo(gris_corte, maximo=maximo_texto)
    if abs(fino) >= ANGULO_MINIMO:
        alto_c, ancho_c = imagen.shape[:2]
        m = cv2.getRotationMatrix2D((ancho_c / 2, alto_c / 2), fino, 1.0)
        imagen = cv2.warpAffine(
            imagen, m, (ancho_c, alto_c), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=(255, 255, 255)
        )
        transformacion = np.vstack([m, [0, 0, 1]]) @ transformacion
        angulo_total += fino

    # 4. Manchas y motas.
    sin_manchas, manchas = _quitar_manchas(imagen, ppp)

    # 5. Fondo y contraste.
    contraste_antes = _contraste(imagen)
    limpia = _normalizar(sin_manchas, ppp)
    contraste_despues = _contraste(limpia)

    # Cuánto trazo se perdió de verdad: tinta que había (sin contar lo que se quitó a propósito) y ya no hay.
    gris_antes = _a_gris(sin_manchas)
    fondo_antes = _a_gris(_fondo(sin_manchas, ppp, 0.4))
    relativo_antes = gris_antes.astype(np.float32) / np.maximum(fondo_antes, 1)
    tinta_antes = relativo_antes < _umbral_tinta(relativo_antes)
    # Se perdió lo que quedó casi blanco: el trazo que solo se aclaró (por el estirado del contraste) no cuenta.
    tinta_despues = _a_gris(limpia) < 190
    total_tinta = int(np.count_nonzero(tinta_antes))
    perdida = float(np.count_nonzero(tinta_antes & ~tinta_despues)) / total_tinta if total_tinta else 0.0

    quedan = manchas.sin_resolver
    bordes_cortados = _detectar_borde_cortado(original, ppp_original)
    confianza, razones = calcular_confianza(
        angulo=angulo_total,
        manchas_que_quedan=quedan,
        tinta_perdida=perdida,
        recorte=recorte,
        contraste=contraste_antes,
        bordes_cortados=bordes_cortados,
        area_motas_pct=manchas.area_pct,
    )
    metricas: dict[str, float | int | list[str]] = {
        "anguloCorregido": round(angulo_total, 2),
        "recortePct": round(recorte * 100, 1),
        "manchasQuitadas": manchas.quitadas,
        "motasQuitadas": manchas.motas,
        "areaQuitadaPct": round(manchas.area_pct, 2),
        "manchasQueQuedan": quedan,
        "tintaPerdidaPct": round(perdida * 100, 2),
        "contrasteAntes": round(contraste_antes, 3),
        "contrasteDespues": round(contraste_despues, 3),
        "ancho": int(limpia.shape[1]),
        "alto": int(limpia.shape[0]),
        "bordeCortado": bordes_cortados,
    }
    return ResultadoLimpieza(
        imagen=limpia,
        angulo=round(angulo_total, 2),
        confianza=round(confianza, 3),
        razones=razones,
        metricas=metricas,
        a_limpia=transformacion[:2],
    )

