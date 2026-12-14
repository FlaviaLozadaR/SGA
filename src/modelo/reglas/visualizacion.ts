import { idsConSubareas } from '@/lib/gerencias'
import type { Documento, Gerencia, Id, Permiso, Rol, Solicitud } from '@/modelo'
import { GERENCIAS_SOLO_DE_RRHH, permisoNuevo, type FilaDePermiso } from '@/modelo/reglas/usuarios'

/**
 * Quién puede ver los documentos de qué gerencias. El Usuario y el Gestor ven su gerencia principal y las adicionales que les dé
 * el administrador (el permiso «Buscar Doc.»); el equipo de archivo ve todo. En todas, una gerencia incluye sus subáreas.
 */
export const ROLES_CON_VISION_LIMITADA: readonly Rol[] = ['usuario', 'gestor']

export const veTodo = (rol: Rol): boolean => !ROLES_CON_VISION_LIMITADA.includes(rol)

/**
 * Lo que alcanza una gerencia adicional: ella y sus subáreas. Las restringidas (RR. HH.) no llegan de rebote al marcar una
 * gerencia superior: hay que marcarlas a ellas, y eso solo lo puede hacer un administrador de RR. HH.
 */
export function alcanceDeAdicional(gerenciaId: Id, gerencias: readonly Gerencia[]): Set<Id> {
  const alcance = idsConSubareas(gerenciaId, gerencias)
  for (const restringida of GERENCIAS_SOLO_DE_RRHH) {
    if (restringida === gerenciaId || !alcance.has(restringida)) continue
    for (const id of idsConSubareas(restringida, gerencias)) alcance.delete(id)
  }
  return alcance
}

/** Las gerencias cuyos documentos ve la persona con ese rol, o `null` si ve todas. `filas` son solo sus permisos. */
export function gerenciasVisibles(rol: Rol, filas: readonly Pick<Permiso, 'gerenciaId' | 'principal' | 'buscar'>[], gerencias: readonly Gerencia[]): Set<Id> | null {
  if (veTodo(rol)) return null
  const visibles = new Set<Id>()
  for (const fila of filas) {
    if (!fila.principal && !fila.buscar) continue
    const alcance = fila.principal ? idsConSubareas(fila.gerenciaId, gerencias) : alcanceDeAdicional(fila.gerenciaId, gerencias)
    for (const id of alcance) visibles.add(id)
  }
  return visibles
}

/** Las gerencias que se le sumaron a la principal. */
export const gerenciasAdicionales = (filas: readonly Pick<Permiso, 'gerenciaId' | 'principal' | 'buscar'>[]): Id[] =>
  filas.filter((f) => !f.principal && f.buscar).map((f) => f.gerenciaId)

/**
 * Las filas de permisos después de elegir las gerencias adicionales. La principal no cambia. Una gerencia nueva permite buscar y
 * ver la imagen; al quitarla, la fila solo se conserva si la persona además entrega o presta documentos de esa gerencia.
 */
export function conGerenciasAdicionales(filas: readonly FilaDePermiso[], adicionales: readonly Id[]): FilaDePermiso[] {
  const marcadas = new Set(adicionales)
  const resultado = filas.flatMap((fila): FilaDePermiso[] => {
    if (fila.principal) return [fila]
    if (marcadas.has(fila.gerenciaId)) return [{ ...fila, buscar: true }]
    if (!fila.buscar) return [fila]
    return fila.entregar || fila.prestar ? [{ ...fila, buscar: false, verImagen: false }] : []
  })
  const nuevas = [...marcadas].filter((id) => !filas.some((f) => f.gerenciaId === id))
  return [...resultado, ...nuevas.map((id) => permisoNuevo(id, false))]
}

/**
 * Si quien tiene la visión limitada puede abrir un documento por su dirección: lo de sus propias entregas (el Usuario) o de su
 * gerencia (el Gestor), igual que en Entrega documental, y además lo que le aparece en Búsqueda.
 */
export function puedeConsultarDocumento(
  documento: Pick<Documento, 'gerenciaId' | 'estado'>,
  solicitud: Pick<Solicitud, 'solicitanteId' | 'gerenciaId'>,
  persona: { rol: Rol; usuarioId: Id; filas: readonly Pick<Permiso, 'gerenciaId' | 'principal' | 'buscar'>[] },
  gerencias: readonly Gerencia[],
): boolean {
  const visibles = gerenciasVisibles(persona.rol, persona.filas, gerencias)
  if (visibles === null) return true
  if (persona.rol === 'usuario') {
    if (solicitud.solicitanteId === persona.usuarioId) return true
    return documento.estado === 'publicado' && visibles.has(documento.gerenciaId)
  }
  const principal = persona.filas.find((f) => f.principal)
  if (principal && idsConSubareas(principal.gerenciaId, gerencias).has(solicitud.gerenciaId)) return true
  return visibles.has(documento.gerenciaId)
}

/** Las gerencias (con sus subáreas) en las que estos permisos dan «Ver imagen». */
export const gerenciasConVerImagen = (permisos: readonly Pick<Permiso, 'gerenciaId' | 'verImagen'>[], gerencias: readonly Gerencia[]): Set<Id> =>
  new Set(permisos.filter((p) => p.verImagen).flatMap((p) => [...idsConSubareas(p.gerenciaId, gerencias)]))

/**
 * El texto en el que busca cada documento: el transcrito de su PDF o, si no tiene, el de ejemplo. La transcripción es tan
 * reservada como la imagen: sin «Ver imagen» en su gerencia no se busca en ella ni se muestra. `null`: puede ver todas.
 */
export function contenidosVisibles(
  contenidos: Readonly<Record<Id, string>>,
  documentos: readonly Pick<Documento, 'id' | 'gerenciaId' | 'pdf'>[],
  verImagen: ReadonlySet<Id> | null,
): Record<Id, string> {
  const resultado: Record<Id, string> = { ...contenidos }
  for (const d of documentos) {
    if (!d.pdf?.transcripcion) continue
    if (verImagen && !verImagen.has(d.gerenciaId)) delete resultado[d.id]
    else resultado[d.id] = d.pdf.transcripcion.paginas.join('\n')
  }
  return resultado
}
