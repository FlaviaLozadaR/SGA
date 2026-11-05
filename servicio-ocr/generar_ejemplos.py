"""Genera documentos de ejemplo con datos 100 % inventados, y su respuesta correcta.

Uso: python generar_ejemplos.py

Las personas, empresas y números no existen. Sin logos ni marcas reales. Cada documento lo
indica al pie. El resultado es siempre el mismo, porque el azar usa una semilla fija.
"""

import argparse
import json
import random
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import zxingcpp
from PIL import Image, ImageDraw, ImageFilter, ImageFont

CARPETA = Path(__file__).resolve().parent / "ejemplos"
ANCHO, ALTO = 1654, 2339  # A4 a 200 ppp
NEGRO = (20, 20, 20)
GRIS = (110, 110, 110)
LINEA = (170, 170, 170)


def fuente(tamano: int, negrita: bool = False) -> ImageFont.FreeTypeFont:
    nombres = ["arialbd.ttf", "DejaVuSans-Bold.ttf"] if negrita else ["arial.ttf", "DejaVuSans.ttf"]
    for nombre in nombres:
        try:
            return ImageFont.truetype(nombre, tamano)
        except OSError:
            continue
    return ImageFont.load_default(tamano)


def codigo_barras(codigo: str) -> Image.Image:
    # zxing-cpp genera un módulo por barra: se amplía sin suavizar para que quede nítido.
    matriz = zxingcpp.create_barcode(codigo, zxingcpp.BarcodeFormat.Code128)
    imagen = np.array(zxingcpp.write_barcode_to_image(matriz, scale=4))
    return Image.fromarray(imagen).convert("RGB").resize((520, 120), Image.NEAREST)


class Hoja:
    def __init__(self, titulo: str, subtitulo: str, codigo: str | None) -> None:
        self.imagen = Image.new("RGB", (ANCHO, ALTO), "white")
        self.d = ImageDraw.Draw(self.imagen)
        self.y = 90
        self.d.text((100, self.y), "ARCHIVO DE EJEMPLO S.A.", font=fuente(26, True), fill=GRIS)
        self.d.text((100, self.y + 70), titulo, font=fuente(50, True), fill=NEGRO)
        self.d.text((100, self.y + 140), subtitulo, font=fuente(34), fill=NEGRO)
        if codigo:
            self.imagen.paste(codigo_barras(codigo), (1040, 80))
            self.d.text((1170, 205), codigo, font=fuente(30), fill=NEGRO)
        self.y = 330
        self.d.line((100, self.y - 20, ANCHO - 100, self.y - 20), fill=NEGRO, width=3)
        self.d.text(
            (100, ALTO - 90), "Documento de ejemplo con datos ficticios. No tiene validez.", font=fuente(24), fill=GRIS
        )

    def seccion(self, texto: str) -> None:
        self.y += 24
        self.d.text((100, self.y), texto, font=fuente(32, True), fill=NEGRO)
        self.y += 64

    def fila(self, etiqueta: str, valor: str) -> None:
        self.d.text((120, self.y), f"{etiqueta}:", font=fuente(30, True), fill=NEGRO)
        self.d.text((620, self.y), valor, font=fuente(30), fill=NEGRO)
        self.y += 42
        self.d.line((120, self.y + 8, ANCHO - 100, self.y + 8), fill=LINEA, width=1)
        self.y += 26

    def dos_columnas(self, a: tuple[str, str], b: tuple[str, str]) -> None:
        self.d.text((120, self.y), f"{a[0]}:", font=fuente(30, True), fill=NEGRO)
        self.d.text((420, self.y), a[1], font=fuente(30), fill=NEGRO)
        self.d.text((860, self.y), f"{b[0]}:", font=fuente(30, True), fill=NEGRO)
        self.d.text((1140, self.y), b[1], font=fuente(30), fill=NEGRO)
        self.y += 42
        self.d.line((120, self.y + 8, ANCHO - 100, self.y + 8), fill=LINEA, width=1)
        self.y += 26

    def parrafo(self, lineas: list[str]) -> None:
        for linea in lineas:
            self.d.text((120, self.y), linea, font=fuente(28), fill=NEGRO)
            self.y += 44
        self.y += 16

    def firmas(self, izquierda: str, derecha: str) -> None:
        self.y += 150
        for x, texto in ((180, izquierda), (960, derecha)):
            self.d.line((x, self.y, x + 500, self.y), fill=NEGRO, width=2)
            self.d.text((x, self.y + 14), texto, font=fuente(26), fill=NEGRO)
        self.y += 80


# ---------- Variaciones ----------


def rotar(imagen: Image.Image, grados: float) -> Image.Image:
    return imagen.rotate(grados, resample=Image.BICUBIC, expand=False, fillcolor="white")


def ruido(imagen: Image.Image, azar: random.Random, sigma: float, motas: int) -> Image.Image:
    generador = np.random.default_rng(azar.randrange(2**32))
    datos = np.array(imagen).astype(np.float32)
    datos += generador.normal(0, sigma, datos.shape)
    salida = Image.fromarray(np.clip(datos, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(salida)
    for _ in range(motas):
        x, y, r = azar.randrange(ANCHO), azar.randrange(ALTO), azar.randrange(1, 3)
        d.ellipse((x - r, y - r, x + r, y + r), fill=(40, 40, 40))
    return salida


def sello(imagen: Image.Image, texto: str, centro: tuple[int, int], color: tuple[int, int, int]) -> Image.Image:
    capa = Image.new("RGBA", (440, 440), (0, 0, 0, 0))
    d = ImageDraw.Draw(capa)
    tinta = (*color, 170)
    d.ellipse((10, 10, 430, 430), outline=tinta, width=8)
    d.ellipse((34, 34, 406, 406), outline=tinta, width=3)
    d.text((80, 150), "RECIBIDO", font=fuente(56, True), fill=tinta)
    d.text((105, 230), texto, font=fuente(40), fill=tinta)
    capa = capa.rotate(-14, resample=Image.BICUBIC)
    salida = imagen.convert("RGBA")
    salida.alpha_composite(capa, (centro[0] - 220, centro[1] - 220))
    return salida.convert("RGB")


def baja_calidad(imagen: Image.Image, azar: random.Random) -> Image.Image:
    """Como un escaneo viejo: poca resolución, borroso, gris, con ruido y un fondo sucio."""
    gris = rotar(imagen, 1.1).convert("L").filter(ImageFilter.GaussianBlur(1.1))
    chica = gris.resize((ANCHO // 2, ALTO // 2), Image.BILINEAR)
    datos = np.array(chica).astype(np.float32) * 0.86 + 12
    datos += np.random.default_rng(azar.randrange(2**32)).normal(0, 7, datos.shape)
    return Image.fromarray(np.clip(datos, 0, 255).astype(np.uint8)).convert("RGB")


# ---------- Datos inventados ----------

FISCALIZADORES = ["Rodrigo Saavedra", "Verónica Ibáñez", "Ángel Terrazas", "María Peñaranda"]
EMPRESAS = [
    ("100234", "Servicios Andinos de Ingeniería S.R.L."),
    ("100587", "Transportes del Oriente S.A."),
    ("101142", "Montajes Chaco Ltda."),
    ("101963", "Inspecciones Técnicas Sucre S.R.L."),
    ("102310", "Suministros Industriales Tarija S.A."),
]
DETALLES = [
    "Mantenimiento de líneas de recolección",
    "Inspección de ductos en planta",
    "Transporte de personal a campo",
    "Montaje de soportes metálicos",
    "Fiscalización de obras civiles",
]
LUGARES = ["Planta Norte", "Campo Sur", "Oficina central", "Almacén Yacuiba"]


@dataclass
class Comunes:
    codigo: str
    pedido: str
    ges: str
    marco: str
    proveedor: str
    empresa: str
    moneda: str


def comunes(azar: random.Random, numero: int) -> Comunes:
    proveedor, empresa = azar.choice(EMPRESAS)
    return Comunes(
        codigo=f"{14230000 + numero * 137:09d}",
        pedido=f"45{azar.randrange(10**8):08d}",
        ges=f"GES-2026-{azar.randrange(100, 999)}",
        marco=f"CM-{azar.choice([2024, 2025, 2026])}-{azar.randrange(1, 40):03d}",
        proveedor=proveedor,
        empresa=empresa,
        moneda=azar.choice(["BOB", "USD"]),
    )


def monto_texto(azar: random.Random) -> tuple[str, str]:
    """Devuelve el monto como se escribe en el papel y como debe devolverlo el OCR."""
    entero = azar.randrange(12, 480) * 1000 + azar.randrange(0, 999)
    decimales = azar.choice([0, 0, 50, 25, 75])
    miles = f"{entero:,}".replace(",", ".")
    return f"{miles},{decimales:02d}", (f"{entero}.{decimales:02d}" if decimales else str(entero))


def fecha_iso(azar: random.Random, mes_desde: int = 1, mes_hasta: int = 9) -> str:
    return f"2026-{azar.randrange(mes_desde, mes_hasta + 1):02d}-{azar.randrange(1, 28):02d}"


def papel(iso: str) -> str:
    anio, mes, dia = iso.split("-")
    return f"{dia}/{mes}/{anio}"


# ---------- Formularios ----------


def boletin(azar: random.Random, numero: int) -> tuple[list[Image.Image], dict]:
    c = comunes(azar, numero)
    numero_boletin = f"BM-{azar.randrange(1000, 9999)}"
    inicio = fecha_iso(azar)
    final = f"{inicio[:8]}28"
    monto, monto_ok = monto_texto(azar)
    detalle = azar.choice(DETALLES)
    fiscalizador = azar.choice(FISCALIZADORES)
    h = Hoja("Boletín de medición", f"Boletín N° {numero_boletin}", c.codigo)
    h.seccion("Datos generales")
    h.fila("Número de pedido", c.pedido)
    h.fila("Detalle", detalle)
    h.fila("GES", c.ges)
    h.fila("Contrato marco", c.marco)
    h.seccion("Proveedor")
    h.fila("Código de proveedor", c.proveedor)
    h.fila("Empresa", c.empresa)
    h.seccion("Periodo y medición")
    h.dos_columnas(("Fecha de inicio", papel(inicio)), ("Fecha final", papel(final)))
    h.fila("Periodo medido", inicio[:7])
    h.fila("Fiscalizador", fiscalizador)
    h.fila("Monto medido", monto)
    h.fila("Moneda", c.moneda)
    h.parrafo(["", "Se certifica que los trabajos se ejecutaron conforme al contrato señalado."])
    h.firmas("Fiscalizador", "Representante del proveedor")
    return [h.imagen], {
        "tipoDocumentalId": "td-bm",
        "codigoBarras": c.codigo,
        "campos": {
            "numeroBoletin": numero_boletin,
            "numeroPedido": c.pedido,
            "detalleBoletin": detalle,
            "ges": c.ges,
            "contratoMarco": c.marco,
            "proveedor": c.proveedor,
            "proveedorEmpresa": c.empresa,
            "fechaInicio": inicio,
            "fechaFinal": final,
            "c-periodo": inicio[:7],
            "c-fiscalizador": fiscalizador,
            "c-monto": monto_ok,
            "c-moneda": c.moneda,
        },
    }


def pedido(azar: random.Random, numero: int) -> tuple[list[Image.Image], dict]:
    c = comunes(azar, numero)
    emision = fecha_iso(azar)
    monto, monto_ok = monto_texto(azar)
    lugar = azar.choice(LUGARES)
    h = Hoja("Pedido de compra", f"Pedido N° {c.pedido}", c.codigo)
    h.seccion("Datos del pedido")
    h.fila("Fecha de emisión", papel(emision))
    h.fila("GES", c.ges)
    h.fila("Contrato marco", c.marco)
    h.fila("Lugar de entrega", lugar)
    h.seccion("Proveedor")
    h.fila("Código de proveedor", c.proveedor)
    h.fila("Empresa", c.empresa)
    h.seccion("Importe")
    h.fila("Monto total", monto)
    h.fila("Moneda", c.moneda)
    h.parrafo(["", "Entregar con factura y guía de remisión, indicando el número de este pedido."])
    h.firmas("Solicitado por", "Autorizado por")
    return [h.imagen], {
        "tipoDocumentalId": "td-pedido",
        "codigoBarras": c.codigo,
        "campos": {
            "numeroPedido": c.pedido,
            "fechaInicio": emision,
            "ges": c.ges,
            "contratoMarco": c.marco,
            "c-lugar": lugar,
            "proveedor": c.proveedor,
            "proveedorEmpresa": c.empresa,
            "c-monto": monto_ok,
            "c-moneda": c.moneda,
        },
    }


def contrato(azar: random.Random, numero: int, varias_paginas: bool = False) -> tuple[list[Image.Image], dict]:
    c = comunes(azar, numero)
    desde = fecha_iso(azar, 1, 3)
    hasta = f"2027-{desde[5:7]}-{desde[8:10]}"
    monto, monto_ok = monto_texto(azar)
    objeto = azar.choice(DETALLES)
    if varias_paginas:
        # A propósito: un objeto largo ocupa dos renglones, como pasa en la realidad.
        objeto_visible = [f"{objeto} y provisión de materiales,", "repuestos y mano de obra calificada"]
        objeto_correcto = f"{objeto} y provisión de materiales, repuestos y mano de obra calificada"
    else:
        objeto_visible = [objeto]
        objeto_correcto = objeto

    h = Hoja("Contrato de servicios", f"Contrato marco {c.marco}", c.codigo)
    h.seccion("Partes")
    h.fila("Empresa contratista", c.empresa)
    h.fila("Código de proveedor", c.proveedor)
    h.seccion("Objeto")
    h.fila("Objeto del contrato", objeto_visible[0])
    if len(objeto_visible) > 1:
        h.y -= 26
        h.fila(" ", objeto_visible[1])
    h.fila("GES", c.ges)
    paginas = [h]

    def condiciones(hoja: Hoja) -> None:
        hoja.seccion("Vigencia y monto")
        hoja.dos_columnas(("Vigencia desde", papel(desde)), ("Vigencia hasta", papel(hasta)))
        hoja.fila("Monto del contrato", monto)
        hoja.fila("Moneda", c.moneda)

    def clausulas(hoja: Hoja) -> None:
        hoja.seccion("Cláusulas")
        hoja.parrafo(
            [
                "Primera. El contratista ejecutará el servicio con personal propio.",
                "Segunda. Los pagos se harán contra boletín de medición aprobado.",
                "Tercera. Toda modificación constará en una adenda firmada el 15/06/2025.",
                "Cuarta. Las partes se someten a la normativa vigente.",
            ]
        )

    if varias_paginas:
        p2 = Hoja("Contrato de servicios", "Página 2 de 3", None)
        condiciones(p2)
        clausulas(p2)
        p3 = Hoja("Contrato de servicios", "Página 3 de 3", None)
        p3.seccion("Firmas")
        p3.parrafo(["En señal de conformidad, firman las partes al pie."])
        p3.firmas("Por la contratante", "Por la contratista")
        paginas += [p2, p3]
    else:
        condiciones(h)
        clausulas(h)
        h.firmas("Por la contratante", "Por la contratista")

    return [p.imagen for p in paginas], {
        "tipoDocumentalId": "td-contrato",
        "codigoBarras": c.codigo,
        "campos": {
            "contratoMarco": c.marco,
            "ges": c.ges,
            "proveedor": c.proveedor,
            "proveedorEmpresa": c.empresa,
            "c-objeto": objeto_correcto,
            "fechaInicio": desde,
            "fechaFinal": hasta,
            "c-monto": monto_ok,
            "c-moneda": c.moneda,
        },
    }


def factura(azar: random.Random, numero: int) -> tuple[list[Image.Image], dict]:
    c = comunes(azar, numero)
    numero_factura = f"{azar.randrange(10000, 99999)}"
    emision = fecha_iso(azar)
    monto, monto_ok = monto_texto(azar)
    h = Hoja("Factura", f"Factura N° {numero_factura}", c.codigo)
    h.seccion("Emisor")
    h.fila("Empresa", c.empresa)
    h.fila("Código de proveedor", c.proveedor)
    h.fila("Fecha de emisión", papel(emision))
    h.seccion("Referencia")
    h.fila("Número de pedido", c.pedido)
    h.seccion("Detalle")
    h.parrafo([f"{azar.choice(DETALLES)}.", "Servicio prestado según contrato vigente."])
    h.fila("Total a pagar", monto)
    h.fila("Moneda", c.moneda)
    return [h.imagen], {
        "tipoDocumentalId": "td-factura",
        "codigoBarras": c.codigo,
        "campos": {
            "c-factura": numero_factura,
            "proveedorEmpresa": c.empresa,
            "proveedor": c.proveedor,
            "fechaInicio": emision,
            "numeroPedido": c.pedido,
            "c-monto": monto_ok,
            "c-moneda": c.moneda,
        },
    }


# ---------- Ejemplos ----------


def guardar(
    nombre: str, paginas: list[Image.Image], verdad: dict, extension: str, variacion: str, calidad: int = 80
) -> None:
    archivo = CARPETA / f"{nombre}{extension}"
    if extension == ".pdf":
        paginas[0].save(archivo, "PDF", save_all=True, append_images=paginas[1:], resolution=200, quality=70)
    elif extension == ".jpg":
        paginas[0].save(archivo, "JPEG", quality=calidad)
    else:
        paginas[0].save(archivo, "PNG", optimize=True)
    verdad = {"archivo": archivo.name, "variacion": variacion, "paginas": len(paginas), **verdad}
    (CARPETA / f"{nombre}.json").write_text(json.dumps(verdad, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"  {archivo.name}: {variacion}")


def principal() -> None:
    global CARPETA
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--semilla", type=int, default=20261105, help="otra semilla da otros datos, con el mismo formato")
    parser.add_argument("--carpeta", type=Path, default=CARPETA)
    args = parser.parse_args()
    CARPETA = args.carpeta

    CARPETA.mkdir(parents=True, exist_ok=True)
    for viejo in CARPETA.iterdir():
        if viejo.suffix in {".png", ".jpg", ".pdf", ".json"}:
            viejo.unlink()

    def ejemplo(semilla: int) -> random.Random:
        return random.Random(args.semilla + semilla)

    print("Generando ejemplos en", CARPETA)

    az = ejemplo(1)
    p, v = boletin(az, 1)
    guardar("01_boletin_limpio", p, v, ".png", "limpio")

    az = ejemplo(2)
    p, v = boletin(az, 2)
    guardar("02_boletin_rotado", [rotar(p[0], 2.5)], v, ".png", "rotado 2,5 grados")

    az = ejemplo(3)
    p, v = boletin(az, 3)
    guardar("03_boletin_ruido", [ruido(p[0], az, 16, 1500)], v, ".jpg", "con ruido y motas")

    az = ejemplo(4)
    p, v = pedido(az, 4)
    guardar("04_pedido_limpio", p, v, ".png", "limpio")

    az = ejemplo(5)
    p, v = pedido(az, 5)
    con_sello = sello(p[0], "12/10/2026", (980, 640), (190, 30, 40))
    guardar("05_pedido_sello", [con_sello], v, ".png", "sello rojo encima de los datos")

    az = ejemplo(6)
    p, v = contrato(az, 6)
    guardar("06_contrato_limpio", p, v, ".png", "limpio")

    az = ejemplo(7)
    p, v = contrato(az, 7)
    guardar("07_contrato_baja_calidad", [baja_calidad(p[0], az)], v, ".jpg", "escaneo de baja calidad", calidad=30)

    az = ejemplo(8)
    p, v = factura(az, 8)
    guardar("08_factura_limpia", p, v, ".png", "limpia")

    az = ejemplo(9)
    p, v = factura(az, 9)
    girada = ruido(rotar(p[0], -1.8), az, 10, 500)
    guardar("09_factura_rotada_ruido", [sello(girada, "03/11/2026", (1180, 1260), (30, 60, 170))], v, ".jpg",
            "rotada, con ruido y sello azul")

    az = ejemplo(10)
    p, v = contrato(az, 10, varias_paginas=True)
    guardar("10_contrato_varias_paginas", p, v, ".pdf", "PDF de 3 páginas, objeto en dos renglones")


if __name__ == "__main__":
    principal()
