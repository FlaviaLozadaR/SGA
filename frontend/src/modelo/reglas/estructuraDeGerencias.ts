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

export function problemaDeLaSigla(sigla: string, padreId: Id, gerencias: readonly Gerencia[], propiaId?: Id): string | null {
  const padre = gerencias.find((g) => g.id === padreId)
  if (!padre) return 'Elige la dependencia superior.'
  if (padre.nivel >= NIVEL_MAXIMO_DE_GERENCIA) return 'Esa dependencia ya está en el último nivel.'
  const limpia = sigla.trim().toUpperCase()
  if (!/^[A-ZÑ0-9]{1,10}$/.test(limpia)) return 'Escribe la sigla con letras o números, hasta 10, sin espacios ni «/».'
  if (gerencias.some((g) => g.id !== propiaId && g.padreId === padreId && g.codigo.toUpperCase() === limpia)) return `Ya existe «${siglaCompleta(padreId, gerencias)}/${limpia}».`
  return null
}

/** Lo que cuelga de una gerencia y por lo que no se puede eliminar. */
export interface UsoDeUnaGerencia {
  gerencias: readonly Pick<Gerencia, 'id' | 'padreId'>[]
  documentos: readonly { gerenciaId: Id }[]
  solicitudes: readonly { gerenciaId: Id }[]
  cajas: readonly { gerenciaId: Id }[]
  permisos: readonly { gerenciaId: Id }[]
  tipos: readonly { gerenciaIds: readonly Id[] }[]
}

const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/** Por qué no se puede eliminar la gerencia, o `null` si se puede. La raíz nunca se elimina. */
export function motivoNoSePuedeEliminarLaGerencia(id: Id, uso: UsoDeUnaGerencia): string | null {
  const actual = uso.gerencias.find((g) => g.id === id)
  if (!actual) return null
  if (actual.padreId === null) return 'La gerencia raíz no se elimina.'
  const usos: string[] = []
  const hijas = uso.gerencias.filter((g) => g.padreId === id).length
  if (hijas > 0) usos.push(cuantos(hijas, 'subárea', 'subáreas'))
  const documentos = uso.documentos.filter((d) => d.gerenciaId === id).length
  if (documentos > 0) usos.push(cuantos(documentos, 'documento', 'documentos'))
  const solicitudes = uso.solicitudes.filter((s) => s.gerenciaId === id).length
  if (solicitudes > 0) usos.push(cuantos(solicitudes, 'solicitud', 'solicitudes'))
  const cajas = uso.cajas.filter((c) => c.gerenciaId === id).length
  if (cajas > 0) usos.push(cuantos(cajas, 'caja', 'cajas'))
  const personas = uso.permisos.filter((p) => p.gerenciaId === id).length
  if (personas > 0) usos.push(cuantos(personas, 'permiso de usuario', 'permisos de usuarios'))
  const tipos = uso.tipos.filter((t) => t.gerenciaIds.includes(id)).length
  if (tipos > 0) usos.push(cuantos(tipos, 'tipo documental', 'tipos documentales'))
  return usos.length === 0 ? null : `No se puede eliminar: tiene ${usos.join(', ')}.`
}
