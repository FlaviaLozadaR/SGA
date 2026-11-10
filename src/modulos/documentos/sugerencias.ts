import { formatearFecha, interpretarFecha } from '@/lib/fechas'
import { normalizarTexto } from '@/lib/texto'
import type { ClaveCampo, Proveedor } from '@/modelo'
import type { CampoPropuesto, PosicionOcr, ResultadoOcr } from '@/servicios'
import type { DescriptorCampo } from './campos'

/** alta: se puede aceptar en bloque. media: se aplica, pero conviene mirarla. revisar: hay que confirmarla. */
export type NivelConfianza = 'alta' | 'media' | 'revisar'

export const CONFIANZA_ALTA = 0.9

export interface Sugerencia {
  clave: ClaveCampo
  /** En el formato del formulario: las fechas como dd/mm/aaaa y el proveedor como su id. */
  valor: string
  /** Lo que se leyó del documento, solo si una lista conocida lo corrigió. */
  valorLeido: string | null
  /** Nombre de la lista con la que se corrigió o confirmó, por ejemplo `proveedores`. */
  lista: string | null
  confianza: number
  nivel: NivelConfianza
  posicion: PosicionOcr | null
}

export function nivelDeConfianza(campo: Pick<CampoPropuesto, 'confianza' | 'requiereRevision'>): NivelConfianza {
  if (campo.requiereRevision) return 'revisar'
  return campo.confianza >= CONFIANZA_ALTA ? 'alta' : 'media'
}

export const ETIQUETAS_NIVEL: Record<NivelConfianza, string> = {
  alta: 'Confianza alta',
  media: 'Confianza media',
  revisar: 'Revisar',
}

export interface ResultadoSugerencias {
  porClave: Partial<Record<ClaveCampo, Sugerencia>>
  /** Datos que el OCR leyó pero que no se pudieron aplicar, para decírselo a la persona. */
  sinAplicar: { etiqueta: string; leido: string; motivo: string }[]
}

function sugerenciaDeProveedor(campos: readonly CampoPropuesto[], proveedores: readonly Proveedor[]) {
  const porCodigo = campos.find((c) => c.campo === 'proveedor' && c.valor !== '')
  const porEmpresa = campos.find((c) => c.campo === 'proveedorEmpresa' && c.valor !== '')
  const encontradoPorCodigo = porCodigo && proveedores.find((p) => p.codigo === porCodigo.valor.trim())
  const encontradoPorEmpresa = porEmpresa && proveedores.find((p) => normalizarTexto(p.empresa) === normalizarTexto(porEmpresa.valor))
  const proveedor = encontradoPorCodigo || encontradoPorEmpresa
  const origen = encontradoPorCodigo ? porCodigo : porEmpresa
  return { proveedor, origen, porEmpresa, leidos: [porCodigo, porEmpresa].filter((c): c is CampoPropuesto => Boolean(c)) }
}

/**
 * Fechas que son LA fecha del documento: la de emisión, elaboración, suscripción… Las de vigencia, inicio o final de un
 * periodo no lo son. «Fecha:» a secas también vale.
 */
const FECHA_DEL_DOCUMENTO =
  /\bfecha(?:\s+del?)?\s*(?:emisi[oó]n|elaboraci[oó]n|suscripci[oó]n|recepci[oó]n|documento)?\s*[:\-]?\s*(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})\b/gi

/**
 * La fecha del documento escrita en su texto, en ISO, o `null` si no hay una clara. El servicio de OCR solo entrega
 * las fechas que su plantilla pide (por ejemplo, la de emisión como «inicio»), así que se busca aquí, en el texto leído.
 */
export function fechaDelDocumentoDeOcr(resultado: Pick<ResultadoOcr, 'paginas'>): string | null {
  for (const pagina of resultado.paginas) {
    // Una línea a la vez: «Fecha de inicio: … Fecha final: …» en la misma línea no es la fecha del documento.
    for (const linea of pagina.texto.split('\n')) {
      const sinAcentos = normalizarTexto(linea)
      for (const coincidencia of sinAcentos.matchAll(FECHA_DEL_DOCUMENTO)) {
        const antes = sinAcentos.slice(Math.max(0, (coincidencia.index ?? 0) - 12), coincidencia.index)
        if (/(inicio|final|vigencia|fin)\s*$/i.test(antes)) continue
        const iso = interpretarFecha(`${coincidencia[1]}/${coincidencia[2]}/${coincidencia[3]}`)
        if (iso) return iso
      }
    }
  }
  return null
}

/** Traduce lo que leyó el OCR a sugerencias para los campos del tipo documental elegido. */
export function sugerenciasDelOcr(
  resultado: Pick<ResultadoOcr, 'campos'>,
  descriptores: readonly DescriptorCampo[],
  proveedores: readonly Proveedor[],
): ResultadoSugerencias {
  const porClave: ResultadoSugerencias['porClave'] = {}
  const sinAplicar: ResultadoSugerencias['sinAplicar'] = []

  for (const descriptor of descriptores) {
    const candidatos = resultado.campos.filter((c) => descriptor.clavesOcr.includes(c.campo))
    if (descriptor.control === 'proveedor') {
      const { proveedor, origen, porEmpresa, leidos } = sugerenciaDeProveedor(candidatos, proveedores)
      if (proveedor && origen) {
        let nivel = nivelDeConfianza(origen)
        let leidoDeLaEmpresa: string | null = null
        if (porEmpresa) {
          if (normalizarTexto(porEmpresa.valor) === normalizarTexto(proveedor.empresa)) {
            // El nombre coincide con el catálogo: se muestra lo leído solo si era distinto (aunque sea una tilde).
            leidoDeLaEmpresa = porEmpresa.valorLeido ?? (porEmpresa.valor !== proveedor.empresa ? porEmpresa.valor : null)
          } else {
            // El código y el nombre apuntan a empresas distintas: no se puede dar por bueno, decide la persona.
            leidoDeLaEmpresa = porEmpresa.valorLeido ?? porEmpresa.valor
            nivel = 'revisar'
          }
        }
        porClave[descriptor.clave] = {
          clave: descriptor.clave,
          valor: proveedor.id,
          valorLeido: leidoDeLaEmpresa,
          lista: origen.coincidencia?.lista ?? 'proveedores',
          confianza: origen.confianza,
          nivel,
          posicion: origen.posicion,
        }
      } else if (leidos.length > 0) {
        sinAplicar.push({
          etiqueta: descriptor.etiqueta,
          leido: leidos.map((c) => c.valor).join(' · '),
          motivo: 'No está en el catálogo de proveedores. Elígelo a mano o créalo.',
        })
      }
      continue
    }

    const campo = candidatos.find((c) => c.valor !== '')
    if (!campo) continue
    let valor = campo.valor
    if (descriptor.control === 'fecha') {
      valor = /^\d{4}-\d{2}-\d{2}$/.test(valor) ? formatearFecha(valor) : valor
    }
    porClave[descriptor.clave] = {
      clave: descriptor.clave,
      valor,
      valorLeido: campo.valorLeido ?? null,
      lista: campo.coincidencia?.lista ?? null,
      confianza: campo.confianza,
      // Un valor que no encaja con las opciones de su lista no puede darse por bueno.
      nivel: descriptor.control === 'lista' && !descriptor.opciones.includes(valor) ? 'revisar' : nivelDeConfianza(campo),
      posicion: campo.posicion,
    }
  }
  return { porClave, sinAplicar }
}

export type EstadoSugerencia = 'pendiente' | 'confirmada' | 'corregida' | 'aceptada'

/**
 * Qué falta confirmar. Solo las de «revisar» bloquean el registro: hay que confirmarlas o corregirlas una
 * por una. Corregir un campo (cambiar su valor) cuenta como haberlo revisado.
 */
export function pendientesDeRevision(
  sugerencias: Partial<Record<ClaveCampo, Sugerencia>>,
  confirmadas: ReadonlySet<ClaveCampo>,
  valorActual: (clave: ClaveCampo) => string,
): Sugerencia[] {
  return Object.values(sugerencias).filter(
    (s): s is Sugerencia => Boolean(s) && s!.nivel === 'revisar' && !confirmadas.has(s!.clave) && valorActual(s!.clave).trim() === s!.valor.trim(),
  )
}

/** Las de confianza alta que todavía no se aceptaron, para el botón de aceptar en bloque. */
export function altasSinAceptar(sugerencias: Partial<Record<ClaveCampo, Sugerencia>>, confirmadas: ReadonlySet<ClaveCampo>): Sugerencia[] {
  return Object.values(sugerencias).filter((s): s is Sugerencia => Boolean(s) && s!.nivel === 'alta' && !confirmadas.has(s!.clave))
}
