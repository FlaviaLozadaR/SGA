"""Forma de las respuestas. En JSON van en camelCase, como el resto del frontend."""

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


class Esquema(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class Posicion(Esquema):
    """Dónde está en la página original. Coordenadas de 0 a 1 respecto a su ancho y alto."""

    pagina: int
    poligono: list[list[float]]


class CoincidenciaRespuesta(Esquema):
    """El valor se comparó con una lista conocida y coincidió."""

    lista: str
    similitud: float


class CampoRespuesta(Esquema):
    campo: str
    etiqueta: str
    valor: str
    confianza: float
    requiere_revision: bool
    posicion: Posicion | None
    # Lo que se leyó, solo si la lista conocida lo corrigió. `valor` trae entonces lo corregido.
    valor_leido: str | None = None
    coincidencia: CoincidenciaRespuesta | None = None


class CodigoBarrasRespuesta(Esquema):
    codigo: str
    formato: str
    formato_valido: bool
    posicion: Posicion


class PaginaRespuesta(Esquema):
    numero: int
    ancho: int
    alto: int
    angulo_enderezado: float
    ruido_eliminado: bool
    texto: str
    duracion_ms: int
    # JPEG en data URL. Solo si se pidió con `incluir_imagenes`.
    imagen: str | None = None


class RespuestaOcr(Esquema):
    nombre_archivo: str
    tipo_documental_id: str | None
    tipo_detectado: bool
    motor: str
    simulado: bool = False
    campos: list[CampoRespuesta]
    codigo_barras: CodigoBarrasRespuesta | None
    paginas: list[PaginaRespuesta]
    duracion_ms: int


class TipoDisponible(Esquema):
    id: str
    nombre: str


class RespuestaSalud(Esquema):
    estado: str
    motor: str
    tipos_documentales: list[TipoDisponible]
    tamano_maximo_mb: int
    paginas_maximas: int


class RespuestaError(Esquema):
    codigo: str
    mensaje: str
