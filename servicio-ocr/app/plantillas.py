"""Carga las plantillas: un archivo YAML por tipo documental, en `plantillas/`."""

import re
from dataclasses import dataclass, field
from pathlib import Path

import yaml

from . import configuracion

CARPETA = Path(__file__).resolve().parent.parent / "plantillas"
TIPOS_CAMPO = {"texto", "codigo", "numero", "monto", "fecha", "lista"}


@dataclass(frozen=True)
class Zona:
    """Zona de la página donde se espera el campo, de 0 a 1 respecto al ancho y al alto."""

    x: float
    y: float
    ancho: float
    alto: float

    def contiene(self, cx: float, cy: float) -> bool:
        return self.x <= cx <= self.x + self.ancho and self.y <= cy <= self.y + self.alto


@dataclass(frozen=True)
class CampoPlantilla:
    campo: str
    etiqueta: str
    regex: re.Pattern
    tipo: str = "texto"
    zona: Zona | None = None
    pagina: int | None = None
    formato: re.Pattern | None = None
    opciones: tuple[str, ...] = ()
    # Tope de la confianza del campo, para los que el motor lee mal aunque diga estar seguro.
    confianza_maxima: float | None = None
    # Nombre de una lista de valores conocidos (la manda el cliente) para corregir lo leído.
    lista: str | None = None


@dataclass(frozen=True)
class Plantilla:
    id: str
    nombre: str
    deteccion: tuple[str, ...]
    campos: tuple[CampoPlantilla, ...]
    umbral_revision: float = configuracion.UMBRAL_REVISION
    origen: str = field(default="", compare=False)


class PlantillaInvalida(ValueError):
    pass


def _cargar_campo(datos: dict, origen: str) -> CampoPlantilla:
    nombre = datos.get("campo", "?")
    try:
        regex = re.compile(datos["regex"], re.IGNORECASE)
    except (KeyError, re.error) as error:
        raise PlantillaInvalida(f"{origen}, campo {nombre}: expresión regular inválida ({error})") from error
    if "valor" not in regex.groupindex:
        raise PlantillaInvalida(f"{origen}, campo {nombre}: la expresión debe tener el grupo (?P<valor>...)")
    tipo = datos.get("tipo", "texto")
    if tipo not in TIPOS_CAMPO:
        raise PlantillaInvalida(f"{origen}, campo {nombre}: tipo desconocido «{tipo}»")
    if "etiqueta" not in datos:
        raise PlantillaInvalida(f"{origen}, campo {nombre}: falta la etiqueta")
    zona = None
    if "zona" in datos:
        try:
            zona = Zona(**datos["zona"])
        except TypeError as error:
            raise PlantillaInvalida(f"{origen}, campo {nombre}: zona inválida ({error})") from error
    return CampoPlantilla(
        campo=datos["campo"],
        etiqueta=datos["etiqueta"],
        regex=regex,
        tipo=tipo,
        zona=zona,
        pagina=datos.get("pagina"),
        formato=re.compile(datos["formato"]) if "formato" in datos else None,
        opciones=tuple(datos.get("opciones", ())),
        confianza_maxima=float(datos["confianza_maxima"]) if "confianza_maxima" in datos else None,
        lista=str(datos["lista"]) if "lista" in datos else None,
    )


def cargar_plantillas(carpeta: Path = CARPETA) -> dict[str, Plantilla]:
    """Falla al arrancar si una plantilla está mal: es preferible a un campo que nunca se encuentra."""
    plantillas: dict[str, Plantilla] = {}
    for archivo in sorted(carpeta.glob("*.yaml")):
        datos = yaml.safe_load(archivo.read_text(encoding="utf-8"))
        try:
            plantilla = Plantilla(
                id=datos["id"],
                nombre=datos["nombre"],
                deteccion=tuple(datos.get("deteccion", ())),
                campos=tuple(_cargar_campo(campo, archivo.name) for campo in datos["campos"]),
                umbral_revision=float(datos.get("umbral_revision", configuracion.UMBRAL_REVISION)),
                origen=archivo.name,
            )
        except (KeyError, TypeError) as error:
            raise PlantillaInvalida(f"{archivo.name}: falta o sobra un dato ({error})") from error
        if plantilla.id in plantillas:
            raise PlantillaInvalida(f"{archivo.name}: id repetido «{plantilla.id}»")
        plantillas[plantilla.id] = plantilla
    return plantillas
