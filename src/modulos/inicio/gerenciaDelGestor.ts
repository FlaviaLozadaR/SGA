import { idsConSubareas } from '@/lib/gerencias'
import type { Documento, Gerencia, Id, Solicitud, Usuario } from '@/modelo'
import { listarTodo, type Servicios } from '@/servicios'
import { gerenciasVisibles } from '../administracion/visualizacion'

/** Lo que ve un Gestor: las entregas y los documentos de su Gerencia (y de las áreas que dependen de ella). */
export interface VistaDeLaGerencia {
  /** `null`: la persona no tiene una gerencia asignada. */
  gerenciaId: Id | null
  gerencias: Gerencia[]
  solicitudes: Solicitud[]
  documentos: Documento[]
  /** Los archivados que le aparecen en Búsqueda: incluyen los de sus gerencias adicionales. */
  archivadosQueVe: number
}

export async function cargarVistaDeLaGerencia(servicios: Servicios, usuario: Pick<Usuario, 'id'>): Promise<VistaDeLaGerencia> {
  const [solicitudes, documentos, gerencias, ficha, permisos] = await Promise.all([
    listarTodo(servicios.solicitudes, { orden: { campo: 'fechaRecepcion', direccion: 'desc' } }),
    listarTodo(servicios.documentos),
    listarTodo(servicios.gerencias),
    servicios.usuariosAdministrados.obtener(usuario.id).catch(() => null),
    listarTodo(servicios.permisos, { filtros: { usuarioId: usuario.id } }),
  ])
  const visibles = gerenciasVisibles('gestor', permisos, gerencias)
  const gerenciaId = ficha?.gerenciaPrincipalId ?? null
  const propias = gerenciaId ? idsConSubareas(gerenciaId, gerencias) : new Set<Id>()
  return {
    gerenciaId,
    gerencias,
    solicitudes: solicitudes.filter((s) => propias.has(s.gerenciaId)),
    documentos: documentos.filter((d) => propias.has(d.gerenciaId)),
    archivadosQueVe: documentos.filter((d) => d.estado === 'publicado' && visibles?.has(d.gerenciaId)).length,
  }
}
