import { rutaGerencia } from '@/lib/gerencias'
import type { Documento, Gerencia, Id } from '@/modelo'

/** El árbol de gerencias como se lee en Configuración: PEB, PEB/CORP, PEB/CORP/CAS… */

export const NIVEL_MAXIMO_DE_GERENCIA = 4

/** La sigla completa, sin espacios: PEB/CORP/CAS. */
export const siglaCompleta = (id: Id, gerencias: readonly Gerencia[]): string => rutaGerencia(id, gerencias).replace(/\s*\/\s*/g, '/')

export interface FilaDeGerencia {
  id: Id
  sigla: string
  /** `null` en la raíz. */
  superior: string | null
  /** La raíz es el 0. */
  nivel: number
  /** Solo los suyos, sin los de sus subáreas. */
  archivados: number
}

export function filasDeGerencias(gerencias: readonly Gerencia[], documentos: readonly Pick<Documento, 'gerenciaId' | 'estado'>[]): FilaDeGerencia[] {
  return (
    gerencias
      .map((g) => ({
        id: g.id,
        sigla: siglaCompleta(g.id, gerencias),
        superior: g.padreId ? siglaCompleta(g.padreId, gerencias) : null,
        nivel: g.nivel - 1,
        archivados: documentos.filter((d) => d.gerenciaId === g.id && d.estado === 'publicado').length,
      }))
      // Ordenar por la sigla completa deja cada subárea debajo de su superior.
      .sort((a, b) => a.sigla.localeCompare(b.sigla, 'es'))
  )
}

export function problemaDeLaSigla(sigla: string, padreId: Id, gerencias: readonly Gerencia[]): string | null {
  const padre = gerencias.find((g) => g.id === padreId)
  if (!padre) return 'Elige la dependencia superior.'
  if (padre.nivel >= NIVEL_MAXIMO_DE_GERENCIA) return 'Esa dependencia ya está en el último nivel.'
  const limpia = sigla.trim().toUpperCase()
  if (!/^[A-ZÑ0-9]{1,10}$/.test(limpia)) return 'Escribe la sigla con letras o números, hasta 10, sin espacios ni «/».'
  if (gerencias.some((g) => g.padreId === padreId && g.codigo.toUpperCase() === limpia)) return `Ya existe «${siglaCompleta(padreId, gerencias)}/${limpia}».`
  return null
}
