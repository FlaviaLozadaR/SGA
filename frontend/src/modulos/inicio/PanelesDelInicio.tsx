import { AlertTriangle, BarChart3, ClipboardCheck, FileText, Inbox, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { COLOR_ORIGEN, ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { rutaGerencia } from '@/lib/gerencias'
import { formatearEntero } from '@/lib/numeros'
import { prestamoEstaAbierto, type Documento, type Gerencia, type Prestamo, type Solicitud, type TipoDocumental, type Usuario } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'

/** Un recuadro con título, una línea de apoyo y un enlace a la derecha. */
function Panel({ titulo, ayuda, enlace, destino, Icono, tono, derecha, children }: { titulo: string; ayuda: string; enlace?: string; destino?: Parameters<typeof rutaDe>[0]; Icono: typeof Inbox; tono: string; derecha?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="overflow-hidden rounded-xl border bg-card">
      <div className="flex items-start justify-between gap-3 p-5 pb-3">
        <div className="flex min-w-0 items-start gap-3">
          <Icono className={`mt-1 size-5 shrink-0 ${tono}`} aria-hidden />
          <div className="min-w-0">
            <h2 className="text-lg leading-tight font-semibold">{titulo}</h2>
            <p className="text-xs text-muted-foreground">{ayuda}</p>
          </div>
        </div>
        {enlace && destino && (
          <Link to={rutaDe(destino)} className="shrink-0 text-sm font-medium text-primary hover:underline">
            {enlace}
          </Link>
        )}
        {derecha}
      </div>
      {children}
    </section>
  )
}

const VACIO = 'px-5 py-10 text-center text-sm text-muted-foreground'

/** Documentos que esperan revisión en Control de Calidad. */
export function ColaDeCalidad({ documentos, solicitudes, usuarios, gerencias }: { documentos: readonly Documento[]; solicitudes: readonly Solicitud[]; usuarios: readonly Usuario[]; gerencias: readonly Gerencia[] }) {
  const lista = documentos.filter((d) => d.estado === 'en_calidad')
  return (
    <Panel titulo="Cola de Control de Calidad" ayuda="Documentos pendientes de revisión y aprobación." enlace="Revisar cola" destino={{ pantallaId: 'operaciones', filtros: { etapa: 'calidad' } }} Icono={ClipboardCheck} tono="text-amber-600">
      {lista.length === 0 ? (
        <p className={VACIO}>No hay documentos esperando revisión.</p>
      ) : (
        <ul className="divide-y border-t">
          {lista.slice(0, 4).map((d) => {
            const solicitud = solicitudes.find((s) => s.id === d.solicitudId)
            const responsable = usuarios.find((u) => u.id === (d.responsableDeEtapaId ?? solicitud?.responsableId))?.nombre
            return (
              <li key={d.id}>
                <Link to={rutaDe({ pantallaId: 'operaciones', filtros: { etapa: 'calidad', solicitud: d.solicitudId } })} className="flex items-start justify-between gap-3 px-5 py-3 hover:bg-muted/30">
                  <div className="min-w-0">
                    <p className="text-xs">
                      <span className="font-mono font-semibold text-primary">{d.codigoBarras}</span> <span className="font-mono text-muted-foreground">{rutaGerencia(d.gerenciaId, gerencias)}</span>
                    </p>
                    <p className="truncate text-sm font-medium">{d.titulo}</p>
                    <p className="truncate text-xs text-muted-foreground">{responsable ? `Responsable: ${responsable}` : 'Lo revisa cualquier Supervisor'}</p>
                  </div>
                  {solicitud && (
                    <span className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${COLOR_ORIGEN[solicitud.formato]}`}>
                      <FileText className="size-3" aria-hidden />
                      {ETIQUETAS_FORMATO_SOLICITUD[solicitud.formato]}
                    </span>
                  )}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

const ETIQUETA_DE_PEDIDO: Record<string, { texto: string; clase: string }> = {
  por_atender: { texto: 'Solicitado', clase: 'border-amber-300 bg-amber-50 text-amber-900' },
  preparando: { texto: 'Preparando', clase: 'border-sky-300 bg-sky-50 text-sky-900' },
  entregado: { texto: 'Prestado', clase: 'border-emerald-300 bg-emerald-50 text-emerald-900' },
}

/** Pedidos de préstamo que siguen abiertos. */
export function AlertasDePrestamos({ prestamos, documentos, usuarios, gerencias }: { prestamos: readonly Prestamo[]; documentos: readonly Documento[]; usuarios: readonly Usuario[]; gerencias: readonly Gerencia[] }) {
  const abiertos = prestamos.filter(prestamoEstaAbierto).sort((a, b) => b.fechaPedido.localeCompare(a.fechaPedido))
  return (
    <Panel titulo="Control y Alertas de Préstamos" ayuda="Pedidos de préstamo que siguen abiertos, por atender o ya entregados." enlace="Gestionar Préstamos" destino={{ pantallaId: 'prestamos' }} Icono={AlertTriangle} tono="text-red-600">
      {abiertos.length === 0 ? (
        <p className={VACIO}>No hay préstamos abiertos.</p>
      ) : (
        <ul className="divide-y border-t">
          {abiertos.slice(0, 4).map((p) => {
            const primero = documentos.find((d) => d.id === p.items[0]?.documentoId)
            const quien = usuarios.find((u) => u.id === p.solicitanteId)
            const etiqueta = ETIQUETA_DE_PEDIDO[p.estado] ?? ETIQUETA_DE_PEDIDO.por_atender!
            return (
              <li key={p.id}>
                <Link to={rutaDe({ pantallaId: 'prestamos', filtros: { prestamo: p.id } })} className="flex items-start justify-between gap-3 px-5 py-3 hover:bg-muted/30">
                  <div className="min-w-0">
                    <p className="text-xs">
                      <span className="font-mono font-semibold">{p.codigo}</span> <span className="font-mono text-muted-foreground">{p.items.length === 1 ? '1 documento' : `${p.items.length} documentos`}</span>
                    </p>
                    <p className="truncate text-sm font-medium">{primero?.titulo ?? 'Documento'}{p.items.length > 1 ? ` (+${p.items.length - 1} más)` : ''}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {quien?.nombre ?? 'Solicitante'}
                      {primero ? ` (${rutaGerencia(primero.gerenciaId, gerencias)})` : ''}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${etiqueta.clase}`}>{etiqueta.texto}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

/** Solicitudes en curso por integrante del equipo de archivo. */
export function CargaDelEquipo({ solicitudes, usuarios }: { solicitudes: readonly Solicitud[]; usuarios: readonly Usuario[] }) {
  const equipo = usuarios.filter((u) => u.activo !== false && u.roles.some((r) => r === 'colaborador' || r === 'auxiliar' || r === 'administrador'))
  const abiertas = solicitudes.filter((s) => s.responsableId && !['completada', 'cancelada'].includes(s.estado))
  const filas = equipo
    .map((u) => ({ u, total: abiertas.filter((s) => s.responsableId === u.id).length }))
    .sort((a, b) => b.total - a.total || a.u.nombre.localeCompare(b.u.nombre, 'es'))
  const maximo = Math.max(1, ...filas.map((f) => f.total))
  const rol = (u: Usuario) => (u.roles.includes('administrador') ? 'Administrador' : u.roles.includes('colaborador') ? 'Supervisor' : 'Auxiliar')
  return (
    <Panel
      titulo="Carga Activa por Equipo de Archivo"
      ayuda="Expedientes en curso asignados por integrante."
      Icono={Users}
      tono="text-primary"
      derecha={<span className="shrink-0 font-mono text-xs text-muted-foreground">{filas.length} integrantes</span>}
    >
      {filas.length === 0 ? (
        <p className={VACIO}>No hay integrantes del equipo de archivo.</p>
      ) : (
        <ul className="space-y-3 border-t px-5 py-4">
          {filas.slice(0, 6).map(({ u, total }) => (
            <li key={u.id}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="truncate">
                  <span className="font-medium">{u.nombre}</span> <span className="text-xs text-muted-foreground">{rol(u)}</span>
                </span>
                <span className="font-mono font-semibold tabular-nums">{total}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-muted" aria-hidden>
                <div className="h-full rounded-full bg-primary" style={{ width: `${total === 0 ? 0 : Math.max(6, (total / maximo) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

/** Cuántos documentos hay en cada categoría documental. */
export function DistribucionPorCategoria({ documentos, tipos }: { documentos: readonly Documento[]; tipos: readonly TipoDocumental[] }) {
  const cuenta = new Map<string, number>()
  for (const d of documentos) {
    if (d.estado === 'anulado') continue
    const tipo = tipos.find((t) => t.id === d.tipoDocumentalId)
    const categoria = tipo?.grupo ?? tipo?.nombre ?? 'Sin clasificar'
    cuenta.set(categoria, (cuenta.get(categoria) ?? 0) + 1)
  }
  const filas = [...cuenta.entries()].sort((a, b) => b[1] - a[1])
  const maximo = Math.max(1, ...filas.map(([, n]) => n))
  return (
    <Panel titulo="Distribución por Categoría Documental" ayuda={`Documentos registrados según ${filas.length === 1 ? 'la categoría vigente' : `las ${filas.length} categorías vigentes`}.`} enlace="Ver en Reportes" destino={{ pantallaId: 'indicadores' }} Icono={BarChart3} tono="text-sky-700">
      {filas.length === 0 ? (
        <p className={VACIO}>Todavía no hay documentos registrados.</p>
      ) : (
        <ul className="space-y-3 border-t px-5 py-4">
          {filas.slice(0, 6).map(([categoria, n]) => (
            <li key={categoria}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="truncate font-medium">{categoria}</span>
                <span className="font-mono font-semibold tabular-nums">{formatearEntero(n)}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-muted" aria-hidden>
                <div className="h-full rounded-full bg-sky-700" style={{ width: `${Math.max(4, (n / maximo) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
