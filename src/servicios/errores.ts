/**
 * Errores que la persona puede resolver sola (un archivo ilegible, una acción no permitida, un dato
 * inválido): el mensaje ya dice qué hacer, y pedirle que avise a soporte sería engañoso.
 */
export const CODIGOS_RESUELVE_LA_PERSONA: ReadonlySet<string> = new Set([
  'accion_no_permitida',
  'datos_invalidos',
  'no_encontrado',
  'formato_no_soportado',
  'archivo_muy_grande',
  'archivo_ilegible',
  'archivo_vacio',
  'demasiadas_paginas',
  'tipo_desconocido',
  'peticion_invalida',
  'servicio_no_disponible',
  'cancelado',
])

/** Error con mensaje en lenguaje claro y número de seguimiento para soporte. */
export class ErrorServicio extends Error {
  readonly numeroSeguimiento: string
  readonly codigo: string

  constructor(codigo: string, mensaje: string) {
    super(mensaje)
    this.name = 'ErrorServicio'
    this.codigo = codigo
    this.numeroSeguimiento = crearNumeroSeguimiento()
  }

  /** Si conviene ofrecer el número de seguimiento: solo cuando el problema no lo puede resolver la persona. */
  get requiereSoporte(): boolean {
    return !CODIGOS_RESUELVE_LA_PERSONA.has(this.codigo)
  }
}

export function crearNumeroSeguimiento(): string {
  return `ERR-${Date.now().toString(36).toUpperCase()}`
}
