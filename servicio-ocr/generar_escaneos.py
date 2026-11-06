"""Genera páginas escaneadas con defectos conocidos, para probar y medir la limpieza.

Uso:
    python generar_escaneos.py --prueba          # conjunto de medición en escaneos_prueba/
    python generar_escaneos.py --ejemplo         # 5 documentos de ejemplo en escaneos_ejemplo/, uno por código de barras

Parte de páginas limpias de `generar_ejemplos.py` (datos inventados) y les aplica, en este orden: manchas,
grapas y motas sobre el papel; inclinación, fondo oscuro y bandas negras de escáner; sombra, ruido y poco
contraste. De cada página guarda lo que se le hizo (verdad conocida), para medir cuánto se deshizo.
Todo es reproducible: el azar usa una semilla.
"""

import argparse
import json
import random
from dataclasses import dataclass, field
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

import generar_ejemplos as ejemplos

RAIZ = Path(__file__).resolve().parent
CARPETA_PRUEBA = RAIZ / "escaneos_prueba"
CARPETA_EJEMPLO = RAIZ / "escaneos_ejemplo"
PPP = 200


@dataclass
class Defectos:
    """Qué se le hace a una página. Todo a 200 ppp; los grados son antihorarios."""

    nombre: str
    angulo: float = 0.0
    fondo_oscuro: bool = False  # El papel girado sobre el vidrio del escáner, con negro alrededor
    bandas: tuple[int, int, int, int] = (0, 0, 0, 0)  # Ancho en px de banda negra: arriba, abajo, izquierda, derecha
    sombra_izquierda: int = 0  # Ancho en px de una sombra degradada junto a un borde (el lomo)
    grapas: int = 0
    grapa_sobre_texto: bool = False
    motas: int = 0
    manchas: int = 0
    ruido: float = 3.0
    contraste: float = 1.0  # 1 = normal; menor es texto desteñido
    descripcion: str = ""


# La prueba: cada fila es un tipo de defecto, con ejemplos de distinta intensidad.
CONJUNTO_PRUEBA: list[Defectos] = (
    [Defectos(f"recta_{i}", descripcion="sin defectos (control)") for i in range(3)]
    + [Defectos(f"inclinada_{a:+.1f}", angulo=a, descripcion="papel girado, fondo blanco") for a in (-9, -6, -3, -1.5, 1.5, 3, 6, 9)]
    + [
        Defectos(f"fondo_{a:+.0f}", angulo=a, fondo_oscuro=True, descripcion="papel girado sobre fondo oscuro")
        for a in (-10, -5, -2, 2, 5, 10)
    ]
    + [
        Defectos("bordes_dos_lados", bandas=(0, 0, 70, 90), descripcion="bandas negras a izquierda y derecha"),
        Defectos("bordes_arriba_abajo", bandas=(60, 80, 0, 0), descripcion="bandas negras arriba y abajo"),
        Defectos("bordes_cuatro_lados", bandas=(40, 70, 55, 80), descripcion="marco negro"),
        Defectos("bordes_anchos", bandas=(0, 0, 95, 95), descripcion="bandas negras anchas (hasta el texto)"),
    ]
    + [Defectos(f"sombra_{n}", sombra_izquierda=n, descripcion="sombra del lomo") for n in (90, 160, 240)]
    + [Defectos(f"grapa_{n}", grapas=n, descripcion="grapas en las esquinas") for n in (1, 1, 2, 2)]
    + [Defectos(f"motas_{n}", motas=n, manchas=2, descripcion="motas y manchas grises") for n in (30, 90, 200)]
    + [
        Defectos("combinada_1", angulo=3, fondo_oscuro=True, grapas=1, motas=40, manchas=1, descripcion="giro, fondo, grapa y motas"),
        Defectos("combinada_2", angulo=-2, bandas=(40, 60, 70, 60), grapas=1, motas=60, sombra_izquierda=120, descripcion="bandas, sombra, grapa y motas"),
        Defectos("combinada_3", angulo=5, grapas=2, motas=80, manchas=2, descripcion="giro, grapas y manchas"),
    ]
    # Los difíciles: donde se espera que falle, o que avise.
    + [
        Defectos("dificil_angulo_13", angulo=13, descripcion="muy inclinada, fondo blanco"),
        Defectos("dificil_angulo_-14", angulo=-14, descripcion="muy inclinada, fondo blanco"),
        Defectos("dificil_grapa_sobre_texto", grapas=1, grapa_sobre_texto=True, descripcion="grapa encima del texto"),
        Defectos("dificil_poco_contraste", contraste=0.38, descripcion="texto desteñido"),
        Defectos("dificil_poco_contraste_y_motas", contraste=0.42, motas=80, manchas=1, descripcion="desteñido y con motas"),
    ]
)


@dataclass
class Escaneo:
    """Una página degradada y lo que se sabe de ella."""

    imagen: np.ndarray  # BGR, tal como saldría del escáner
    verdad: dict
    # Máscaras en las coordenadas de la imagen escaneada.
    tinta: np.ndarray = field(repr=False, default=None)  # type: ignore[assignment]
    grapas: np.ndarray = field(repr=False, default=None)  # type: ignore[assignment]
    motas: np.ndarray = field(repr=False, default=None)  # type: ignore[assignment]


# ---------------------------------------------------------------- dibujo de defectos sobre el papel


def _libre_de_tinta(tinta: np.ndarray, x: int, y: int, radio: int) -> bool:
    alto, ancho = tinta.shape
    x0, x1, y0, y1 = max(0, x - radio), min(ancho, x + radio), max(0, y - radio), min(alto, y + radio)
    return not tinta[y0:y1, x0:x1].any()


def _grapa(papel: np.ndarray, centro: tuple[int, int], grados: float, azar: random.Random) -> np.ndarray:
    """Una grapa de acero: barra oscura con las dos puntas más marcadas y un halo de sombra."""
    alto, ancho = papel.shape[:2]
    largo, grosor = azar.randrange(86, 112), azar.randrange(8, 11)
    barra = np.zeros((alto, ancho), np.uint8)
    t = np.radians(grados)
    dx, dy = np.cos(t) * largo / 2, np.sin(t) * largo / 2
    p1 = (int(centro[0] - dx), int(centro[1] - dy))
    p2 = (int(centro[0] + dx), int(centro[1] + dy))
    cv2.line(barra, p1, p2, 255, grosor, cv2.LINE_AA)
    for punta in (p1, p2):
        cv2.circle(barra, punta, grosor // 2 + 2, 255, -1, cv2.LINE_AA)
    halo = cv2.GaussianBlur(barra, (0, 0), 9).astype(np.float32) / 255.0
    papel[:] = np.clip(papel.astype(np.float32) * (1 - 0.35 * halo[:, :, None]), 0, 255).astype(np.uint8)
    solida = barra > 140
    color = np.array([62, 60, 58], np.float32)
    suave = barra.astype(np.float32)[:, :, None] / 255.0
    papel[:] = np.clip(papel * (1 - suave) + color * suave, 0, 255).astype(np.uint8)
    return solida


def _mancha_gris(papel: np.ndarray, centro: tuple[int, int], radio: int, intensidad: float, azar: random.Random) -> np.ndarray:
    alto, ancho = papel.shape[:2]
    capa = np.zeros((alto, ancho), np.float32)
    cv2.ellipse(capa, centro, (radio, int(radio * azar.uniform(0.5, 1.0))), azar.randrange(180), 0, 360, 1.0, -1)
    capa = cv2.GaussianBlur(capa, (0, 0), radio / 4)
    papel[:] = np.clip(papel.astype(np.float32) * (1 - intensidad * capa[:, :, None]), 0, 255).astype(np.uint8)
    return capa > 0.4


def degradar(base: Image.Image, defectos: Defectos, semilla: int) -> Escaneo:
    azar = random.Random(semilla)
    generador = np.random.default_rng(semilla)
    limpio = cv2.cvtColor(np.array(base.convert("RGB")), cv2.COLOR_RGB2BGR)
    alto, ancho = limpio.shape[:2]
    tinta = (cv2.cvtColor(limpio, cv2.COLOR_BGR2GRAY) < 128) & (np.arange(alto)[:, None] < alto - 120)  # sin la nota al pie
    papel = limpio.copy()
    grapas = np.zeros((alto, ancho), bool)
    motas = np.zeros((alto, ancho), bool)

    # 1. Sobre el papel: viajan con él cuando se gira.
    for i in range(defectos.grapas):
        if defectos.grapa_sobre_texto:
            # Encima de un renglón de texto del cuerpo.
            y = azar.randrange(700, 1300)
            x = azar.randrange(300, 900)
            centro = (x, y)
        else:
            esquina = i % 2 == 0
            centro = (azar.randrange(34, 70), azar.randrange(26, 58)) if esquina else (ancho - azar.randrange(70, 100), azar.randrange(26, 58))
        grapas |= _grapa(papel, centro, azar.choice([-35, -30, 0, 30, 35]), azar)
    for _ in range(defectos.manchas):
        for _ in range(50):
            centro = (azar.randrange(80, ancho - 80), azar.randrange(80, alto - 160))
            radio = azar.randrange(48, 110)
            if _libre_de_tinta(tinta, centro[0], centro[1], radio + 40):
                motas |= _mancha_gris(papel, centro, radio, azar.uniform(0.18, 0.40), azar)
                break
    colocadas = 0
    while colocadas < defectos.motas:
        x, y = azar.randrange(20, ancho - 20), azar.randrange(20, alto - 140)
        if not _libre_de_tinta(tinta, x, y, 40):
            continue
        r = azar.randrange(1, 4)
        cv2.circle(papel, (x, y), r, (40, 40, 40), -1, cv2.LINE_AA)
        cv2.circle(motas.view(np.uint8), (x, y), r, 1, -1)
        colocadas += 1
    motas = motas.astype(bool)

    # 2. Geometría: giro del papel y, si se pide, un fondo oscuro alrededor.
    # El vidrio del escáner es más grande que la hoja: el papel girado cabe entero, con algo de fondo alrededor.
    t_giro = np.radians(abs(defectos.angulo))
    cabe_ancho = ancho * np.cos(t_giro) + alto * np.sin(t_giro)
    cabe_alto = ancho * np.sin(t_giro) + alto * np.cos(t_giro)
    if defectos.fondo_oscuro:
        extra = azar.randrange(40, 100)
        salida_ancho, salida_alto = int(cabe_ancho) + 2 * extra, int(cabe_alto) + 2 * extra
    else:
        salida_ancho, salida_alto = ancho, alto
    giro = cv2.getRotationMatrix2D((ancho / 2, alto / 2), defectos.angulo, 1.0)
    giro[0, 2] += (salida_ancho - ancho) / 2
    giro[1, 2] += (salida_alto - alto) / 2
    relleno = (22, 22, 22) if defectos.fondo_oscuro else (255, 255, 255)
    imagen = cv2.warpAffine(
        papel, giro, (salida_ancho, salida_alto), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=relleno
    )
    if defectos.fondo_oscuro:
        # El fondo del escáner no es negro puro: tiene grano.
        ruido_fondo = generador.normal(0, 6, imagen.shape)
        dentro = cv2.warpAffine(
            np.full((alto, ancho), 255, np.uint8), giro, (salida_ancho, salida_alto), flags=cv2.INTER_NEAREST, borderValue=0
        )
        imagen = np.where(dentro[:, :, None] > 0, imagen, np.clip(imagen.astype(np.float32) + ruido_fondo, 0, 255)).astype(np.uint8)

    # Lo que se sabe de la página, ya en las coordenadas de la imagen escaneada. Se descuenta lo que el propio
    # generador tapa o recorta (esquinas que salen del encuadre al girar, bandas negras): eso no se puede recuperar.
    def _a_escaneo(mascara: np.ndarray) -> np.ndarray:
        return cv2.warpAffine(mascara.astype(np.uint8), giro, (salida_ancho, salida_alto), flags=cv2.INTER_NEAREST, borderValue=0) > 0

    tinta_e, grapas_e, motas_e = _a_escaneo(tinta), _a_escaneo(grapas), _a_escaneo(motas)

    # 3. Bandas negras y sombra en los bordes de lo que sale del escáner.
    arriba, abajo, izquierda, derecha = defectos.bandas
    tapado = np.zeros((salida_alto, salida_ancho), bool)
    if arriba:
        tapado[:arriba] = True
    if abajo:
        tapado[-abajo:] = True
    if izquierda:
        tapado[:, :izquierda] = True
    if derecha:
        tapado[:, -derecha:] = True
    tinta_e &= ~tapado
    grapas_e &= ~tapado
    motas_e &= ~tapado
    tinta_e &= ~(cv2.dilate(grapas_e.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0)
    if arriba:
        imagen[:arriba] = (14, 14, 14)
    if abajo:
        imagen[-abajo:] = (14, 14, 14)
    if izquierda:
        imagen[:, :izquierda] = (14, 14, 14)
    if derecha:
        imagen[:, -derecha:] = (14, 14, 14)
    if defectos.sombra_izquierda:
        columnas = np.arange(salida_ancho, dtype=np.float32)
        sombra = 1.0 - 0.72 * np.exp(-columnas / (defectos.sombra_izquierda / 2.5))
        imagen = np.clip(imagen.astype(np.float32) * sombra[None, :, None], 0, 255).astype(np.uint8)

    # 4. Foto: contraste y ruido.
    if defectos.contraste != 1.0:
        imagen = np.clip(255 - (255 - imagen.astype(np.float32)) * defectos.contraste, 0, 255).astype(np.uint8)
    if defectos.ruido:
        imagen = np.clip(imagen.astype(np.float32) + generador.normal(0, defectos.ruido, imagen.shape), 0, 255).astype(np.uint8)

    a_degradada = np.vstack([giro, [0, 0, 1]])
    verdad = {
        "nombre": defectos.nombre,
        "descripcion": defectos.descripcion,
        "anguloAplicado": defectos.angulo,
        "fondoOscuro": defectos.fondo_oscuro,
        "bandas": list(defectos.bandas),
        "sombraIzquierda": defectos.sombra_izquierda,
        "grapas": defectos.grapas,
        "grapaSobreTexto": defectos.grapa_sobre_texto,
        "motas": defectos.motas,
        "manchas": defectos.manchas,
        "contraste": defectos.contraste,
        "aDegradada": a_degradada[:2].tolist(),
        "ancho": int(imagen.shape[1]),
        "alto": int(imagen.shape[0]),
    }
    return Escaneo(imagen=imagen, verdad=verdad, tinta=tinta_e, grapas=grapas_e, motas=motas_e)


# ---------------------------------------------------------------- páginas de partida


def paginas_base(cuantas: int, semilla: int = 11) -> list[Image.Image]:
    """Páginas limpias de los formularios de ejemplo, variadas."""
    azar = random.Random(semilla)
    fabricas = [ejemplos.boletin, ejemplos.pedido, ejemplos.contrato, ejemplos.factura]
    paginas: list[Image.Image] = []
    numero = 1
    while len(paginas) < cuantas:
        fabrica = fabricas[len(paginas) % len(fabricas)]
        paginas.extend(fabrica(azar, numero)[0])
        numero += 1
    return paginas[:cuantas]


def generar_conjunto_prueba(carpeta: Path = CARPETA_PRUEBA, semilla: int = 11) -> list[Path]:
    carpeta.mkdir(exist_ok=True)
    bases = paginas_base(len(CONJUNTO_PRUEBA), semilla)
    archivos = []
    for i, (defectos, base) in enumerate(zip(CONJUNTO_PRUEBA, bases)):
        escaneo = degradar(base, defectos, semilla * 1000 + i)
        ruta = carpeta / f"{i:02d}_{defectos.nombre}.png"
        cv2.imwrite(str(ruta), escaneo.imagen)
        cv2.imwrite(str(ruta.with_suffix(".tinta.png")), escaneo.tinta.astype(np.uint8) * 255)
        cv2.imwrite(str(ruta.with_suffix(".grapas.png")), escaneo.grapas.astype(np.uint8) * 255)
        cv2.imwrite(str(ruta.with_suffix(".motas.png")), escaneo.motas.astype(np.uint8) * 255)
        ruta.with_suffix(".json").write_text(json.dumps(escaneo.verdad, ensure_ascii=False, indent=1), encoding="utf-8")
        archivos.append(ruta)
    return archivos


# ---------------------------------------------------------------- documentos de ejemplo para probar la cola


def _pdf(paginas: list[np.ndarray], destino: Path) -> None:
    imagenes = [Image.fromarray(cv2.cvtColor(p, cv2.COLOR_BGR2RGB)) for p in paginas]
    imagenes[0].save(destino, "PDF", resolution=PPP, save_all=True, append_images=imagenes[1:])


# Cada documento de ejemplo: cuántas páginas y qué defectos lleva. Los códigos de barras son los de los
# documentos "por digitalizar" de los datos de ejemplo, para que el sistema los reconozca por el nombre.
DOCUMENTOS_EJEMPLO: list[tuple[str, list[Defectos]]] = [
    (
        "014230108",
        [
            Defectos("p1", angulo=2.5, grapas=1, motas=25),
            Defectos("p2", angulo=-1.5, bandas=(0, 0, 60, 80)),
            Defectos("p3", motas=60, manchas=1),
        ],
    ),
    (
        "014230105",
        [
            Defectos("p1", angulo=-3, fondo_oscuro=True, grapas=1),
            Defectos("p2", sombra_izquierda=140, angulo=1),
            Defectos("p3", angulo=4, motas=40, manchas=1),
            Defectos("p4", bandas=(40, 60, 0, 0)),
        ],
    ),
    (
        # El documento que Calidad devolvió por la imagen: 4 páginas, igual que su registro.
        "014230132",
        [
            Defectos("p1", angulo=6, grapas=2, motas=50),
            Defectos("p2", angulo=-4, fondo_oscuro=True),
            Defectos("p3", bandas=(40, 70, 55, 80), sombra_izquierda=120),
            Defectos("p4", angulo=2, motas=30, manchas=1),
        ],
    ),
    (
        "014230114",
        [
            Defectos("p1", angulo=1.5, motas=30),
            Defectos("p2", angulo=13, descripcion="muy inclinada: debería marcarse como dudosa"),
            Defectos("p3", contraste=0.4, descripcion="poco contraste: debería marcarse como dudosa"),
        ],
    ),
    ("014230115", [Defectos(f"p{i}", angulo=azar, motas=20 * (i % 3), grapas=1 if i == 1 else 0) for i, azar in enumerate((0.5, -2, 2, -0.8, 3, 1), 1)]),
]


def generar_ejemplo(carpeta: Path = CARPETA_EJEMPLO, semilla: int = 23) -> list[Path]:
    """Cinco documentos escaneados (PDF) con defectos, uno por código de barras, listos para subir a la cola."""
    carpeta.mkdir(exist_ok=True)
    total = sum(len(p) for _, p in DOCUMENTOS_EJEMPLO)
    bases = paginas_base(total, semilla)
    archivos, i = [], 0
    for codigo, paginas in DOCUMENTOS_EJEMPLO:
        escaneadas = []
        for defectos in paginas:
            escaneadas.append(degradar(bases[i], defectos, semilla * 100 + i).imagen)
            i += 1
        destino = carpeta / f"{codigo}.pdf"
        _pdf(escaneadas, destino)
        archivos.append(destino)
    return archivos


def principal() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--prueba", action="store_true", help="el conjunto con el que se mide la limpieza")
    parser.add_argument("--ejemplo", action="store_true", help="cinco documentos de ejemplo para probar la cola")
    parser.add_argument("--carpeta", type=Path)
    parser.add_argument("--semilla", type=int, default=11, help="otra semilla da otros textos y otros defectos aleatorios")
    args = parser.parse_args()
    if not (args.prueba or args.ejemplo):
        parser.error("Indica --prueba o --ejemplo.")
    if args.prueba:
        archivos = generar_conjunto_prueba(args.carpeta or CARPETA_PRUEBA, args.semilla)
        print(f"{len(archivos)} páginas en {args.carpeta or CARPETA_PRUEBA}")
    if args.ejemplo:
        archivos = generar_ejemplo(args.carpeta or CARPETA_EJEMPLO)
        print(f"{len(archivos)} documentos en {args.carpeta or CARPETA_EJEMPLO}:")
        for a in archivos:
            print("  ", a.name)


if __name__ == "__main__":
    principal()
