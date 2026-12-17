import { FolderOpen, FileText, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ESTADOS_CARPETA, ETIQUETAS_ESTADO_CARPETA, nombreDelTipoDeCarpeta, puedeGestionarCarpetas, type EstadoCarpeta } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useActor } from '@/sesion/sesion'
import { DetalleDeCarpeta } from './DetalleDeCarpeta'
import { FormularioDeCarpeta } from './FormularioDeCarpeta'
import { COLOR_ESTADO_CARPETA, documentosDeLaCarpeta, filtrarCarpetas } from './carpetas'

const SELECT = 'h-10 rounded-md border bg-background px-3 text-sm outline-none focus-visible:border-ring'

/**
 * «Carpetas de proceso»: agrupan por asunto (un contrato, una obra, una auditoría) los documentos que llegaron en distintas
 * solicitudes y están en distintas cajas. Solo agrupan: no mueven ni cambian el documento.
 */
export function PantallaCarpetas() {
  const actor = useActor()
  const puedeGestionar = puedeGestionarCarpetas(actor.rol)
  const [texto, setTexto] = useState('')
  const [tipo, setTipo] = useState('')
  const [estado, setEstado] = useState<EstadoCarpeta | ''>('')
  const [creando, setCreando] = useState(false)
  const [abiertaId, setAbiertaId] = useState<string | null>(null)

  const consulta = useConsulta(async () => {
    const [carpetas, tiposDeCarpeta, documentos, solicitudes, cajas] = await Promise.all([
      listarTodo(servicios.carpetas),
      listarTodo(servicios.tiposDeCarpeta),
      listarTodo(servicios.documentos),
      listarTodo(servicios.solicitudes),
      listarTodo(servicios.cajas),
    ])
    return { carpetas, tiposDeCarpeta, documentos, solicitudes, cajas }
  }, 'carpetas')

  const visibles = useMemo(() => filtrarCarpetas(consulta.datos?.carpetas ?? [], { texto, tipo, estado }, consulta.datos?.tiposDeCarpeta ?? []), [consulta.datos, texto, tipo, estado])
  const abierta = consulta.datos?.carpetas.find((c) => c.id === abiertaId) ?? null

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
            Carpetas de proceso
          </h1>
          <p className="text-sm text-muted-foreground">Agrupan por asunto los documentos de un mismo contrato, obra o auditoría, estén donde estén (cajas físicas o repositorio digital).</p>
        </div>
        {puedeGestionar && (
          <Button type="button" onClick={() => setCreando(true)}>
            <Plus aria-hidden />
            Nueva carpeta
          </Button>
        )}
      </div>

      <section className="grid gap-3 rounded-xl border bg-card p-4 md:grid-cols-[1fr_16rem_12rem]" aria-label="Filtros">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input type="search" aria-label="Buscar carpetas" placeholder="Buscar por nombre, código EXP-, n.º de proceso o descripción…" className="h-10 pl-9" value={texto} onChange={(e) => setTexto(e.target.value)} />
        </div>
        <select aria-label="Tipo de carpeta" className={SELECT} value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="">Todos los tipos de carpeta</option>
          {(consulta.datos?.tiposDeCarpeta ?? []).map((t) => (
            <option key={t.id} value={t.id}>
              {t.nombre}
            </option>
          ))}
        </select>
        <select aria-label="Estado de la carpeta" className={SELECT} value={estado} onChange={(e) => setEstado(e.target.value as EstadoCarpeta | '')}>
          <option value="">Todos los estados</option>
          {ESTADOS_CARPETA.map((e) => (
            <option key={e} value={e}>
              {ETIQUETAS_ESTADO_CARPETA[e]}
            </option>
          ))}
        </select>
      </section>

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-40 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {(datos) =>
          visibles.length === 0 ? (
            <p className="rounded-xl border bg-card px-4 py-12 text-center text-sm text-muted-foreground">
              <FolderOpen className="mx-auto mb-2 size-6" aria-hidden />
              {datos.carpetas.length === 0 ? 'Todavía no hay carpetas de proceso.' : 'Ninguna carpeta coincide con los filtros.'}
            </p>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visibles.map((c) => {
                const cantidad = documentosDeLaCarpeta(datos.documentos, c.id).length
                return (
                  <li key={c.id}>
                    <button type="button" onClick={() => setAbiertaId(c.id)} className="flex h-full w-full flex-col rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary/40 hover:bg-accent/30 focus-visible:border-ring focus-visible:outline-none">
                      <span className="flex items-start gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <FolderOpen className="size-4" aria-hidden />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-mono text-xs font-semibold text-primary">{c.codigo}</span>
                          <span className="block font-mono text-xs text-muted-foreground">N.º proc.: {c.numeroProceso}</span>
                        </span>
                        <span className={`rounded px-2 py-0.5 text-xs font-medium ${COLOR_ESTADO_CARPETA[c.estado]}`}>{ETIQUETAS_ESTADO_CARPETA[c.estado]}</span>
                      </span>
                      <span className="mt-3 block font-semibold">{c.nombre}</span>
                      {c.descripcion && <span className="mt-1 line-clamp-2 text-sm text-muted-foreground">{c.descripcion}</span>}
                      <span className="mt-auto block pt-3 text-xs text-muted-foreground">Tipo: {nombreDelTipoDeCarpeta(c.tipo, datos.tiposDeCarpeta)}</span>
                      <span className="mt-2 flex items-center justify-between border-t pt-2 text-sm">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <FileText className="size-4 text-primary" aria-hidden />
                          {cantidad} {cantidad === 1 ? 'documento vinculado' : 'documentos vinculados'}
                        </span>
                        <span className="text-xs font-medium text-primary">Ver detalle →</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )
        }
      </EstadoBloque>

      {creando && (
        <FormularioDeCarpeta
          alCerrar={() => setCreando(false)}
          alGuardar={(c) => {
            setCreando(false)
            consulta.reintentar()
            setAbiertaId(c.id)
          }}
        />
      )}
      {abierta && consulta.datos && <DetalleDeCarpeta carpeta={abierta} datos={consulta.datos} puedeGestionar={puedeGestionar} alCambiar={consulta.reintentar} alCerrar={() => setAbiertaId(null)} />}
    </div>
  )
}
