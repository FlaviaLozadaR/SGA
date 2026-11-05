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
}

export function crearNumeroSeguimiento(): string {
  return `ERR-${Date.now().toString(36).toUpperCase()}`
}
