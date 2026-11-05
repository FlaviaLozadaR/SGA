"""Errores con mensaje en lenguaje claro, que el frontend puede mostrar tal cual."""


class ErrorOcr(Exception):
    def __init__(self, codigo: str, mensaje: str, estado_http: int = 422):
        super().__init__(mensaje)
        self.codigo = codigo
        self.mensaje = mensaje
        self.estado_http = estado_http


def archivo_vacio() -> ErrorOcr:
    return ErrorOcr("archivo_vacio", "El archivo está vacío. Vuelve a subirlo.")


def archivo_ilegible(detalle: str = "No se pudo leer como PDF ni como imagen.") -> ErrorOcr:
    return ErrorOcr("archivo_ilegible", f"{detalle} Sube un PDF o una imagen PNG, JPG o TIFF.")


def archivo_muy_grande(limite_mb: int) -> ErrorOcr:
    return ErrorOcr("archivo_muy_grande", f"El archivo pesa más de {limite_mb} MB. Sube una versión más liviana.", 413)


def demasiadas_paginas(paginas: int, limite: int) -> ErrorOcr:
    return ErrorOcr(
        "demasiadas_paginas",
        f"El PDF tiene {paginas} páginas y este servicio lee hasta {limite}. Divídelo en partes.",
    )


def tipo_desconocido(tipo: str, disponibles: list[str]) -> ErrorOcr:
    return ErrorOcr(
        "tipo_desconocido",
        f"No hay plantilla para el tipo documental «{tipo}». Disponibles: {', '.join(disponibles)}.",
    )
