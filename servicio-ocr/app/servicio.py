"""El recorrido completo de un documento: páginas, preproceso, OCR, campos y código de barras."""

import base64
import time

import cv2
import numpy as np

from . import configuracion, errores
from .codigo_barras import CodigoLeido, leer_codigos
from .documentos import cargar_paginas
from .esquemas import CampoRespuesta, CodigoBarrasRespuesta, PaginaRespuesta, Posicion, RespuestaOcr
from .extraccion import PaginaLeida, agrupar_filas, detectar_plantilla, extraer_campos
from .motores import MotorOcr
from .plantillas import Plantilla
from .preproceso import PaginaProcesada, preprocesar


def _vista_previa(imagen_bgr: np.ndarray) -> str:
    lado = max(imagen_bgr.shape[:2])
    if lado > configuracion.LADO_VISTA_PREVIA:
        factor = configuracion.LADO_VISTA_PREVIA / lado
        imagen_bgr = cv2.resize(imagen_bgr, None, fx=factor, fy=factor, interpolation=cv2.INTER_AREA)
    ok, jpeg = cv2.imencode(".jpg", imagen_bgr, [cv2.IMWRITE_JPEG_QUALITY, 80])
    if not ok:
        return ""
    return "data:image/jpeg;base64," + base64.b64encode(jpeg.tobytes()).decode("ascii")


def _normalizar_poligono(puntos, ancho: int, alto: int) -> list[list[float]]:
    limitar = lambda valor: round(min(max(valor, 0.0), 1.0), 5)
    return [[limitar(x / ancho), limitar(y / alto)] for x, y in puntos]


def procesar_documento(
    contenido: bytes,
    nombre_archivo: str,
    tipo_documental: str | None,
    motor: MotorOcr,
    plantillas: dict[str, Plantilla],
    incluir_imagenes: bool = False,
) -> RespuestaOcr:
    if tipo_documental and tipo_documental not in plantillas:
        raise errores.tipo_desconocido(tipo_documental, sorted(plantillas))

    inicio_total = time.perf_counter()
    originales = cargar_paginas(contenido)

    leidas: list[PaginaLeida] = []
    procesadas: list[PaginaProcesada] = []
    respuestas: list[PaginaRespuesta] = []
    codigos: list[tuple[int, CodigoLeido]] = []

    for numero, original in enumerate(originales, start=1):
        inicio = time.perf_counter()
        procesada = preprocesar(original)
        lineas = motor.leer(procesada.imagen)
        filas = agrupar_filas(lineas)
        alto, ancho = procesada.imagen.shape[:2]
        leidas.append(PaginaLeida(numero=numero, ancho=ancho, alto=alto, filas=filas))
        procesadas.append(procesada)
        codigos.extend((numero, codigo) for codigo in leer_codigos(original))
        alto_o, ancho_o = original.shape[:2]
        respuestas.append(
            PaginaRespuesta(
                numero=numero,
                ancho=ancho_o,
                alto=alto_o,
                angulo_enderezado=procesada.angulo,
                ruido_eliminado=procesada.ruido_eliminado,
                texto="\n".join(fila.texto for fila in filas),
                duracion_ms=round((time.perf_counter() - inicio) * 1000),
                imagen=_vista_previa(original) if incluir_imagenes else None,
            )
        )

    texto_completo = "\n".join(pagina.texto for pagina in respuestas)
    detectado = False
    plantilla = plantillas.get(tipo_documental) if tipo_documental else None
    if plantilla is None:
        plantilla = detectar_plantilla(plantillas, texto_completo)
        detectado = plantilla is not None

    campos: list[CampoRespuesta] = []
    if plantilla:
        for hallado in extraer_campos(plantilla, leidas):
            posicion = None
            if hallado.poligono and hallado.pagina:
                procesada = procesadas[hallado.pagina - 1]
                alto_o, ancho_o = originales[hallado.pagina - 1].shape[:2]
                en_original = [procesada.punto_a_original(x, y) for x, y in hallado.poligono]
                posicion = Posicion(pagina=hallado.pagina, poligono=_normalizar_poligono(en_original, ancho_o, alto_o))
            campos.append(
                CampoRespuesta(
                    campo=hallado.campo.campo,
                    etiqueta=hallado.campo.etiqueta,
                    valor=hallado.valor,
                    confianza=hallado.confianza,
                    requiere_revision=hallado.requiere_revision,
                    posicion=posicion,
                )
            )

    codigo_barras = None
    if codigos:
        pagina, codigo = next(((n, c) for n, c in codigos if c.formato_valido), codigos[0])
        alto_o, ancho_o = originales[pagina - 1].shape[:2]
        codigo_barras = CodigoBarrasRespuesta(
            codigo=codigo.codigo,
            formato=codigo.formato,
            formato_valido=codigo.formato_valido,
            posicion=Posicion(pagina=pagina, poligono=_normalizar_poligono(codigo.poligono, ancho_o, alto_o)),
        )

    return RespuestaOcr(
        nombre_archivo=nombre_archivo,
        tipo_documental_id=plantilla.id if plantilla else None,
        tipo_detectado=detectado,
        motor=motor.nombre,
        campos=campos,
        codigo_barras=codigo_barras,
        paginas=respuestas,
        duracion_ms=round((time.perf_counter() - inicio_total) * 1000),
    )
