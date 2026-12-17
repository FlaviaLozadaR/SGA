import { ArrowRight, Plus, Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { rutaDe } from '@/navegacion/destinos'
import type { Destino } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useSesion } from '@/sesion/sesion'
import { esSolicitante, type Rol } from '@/modelo'
import { dos, ETAPAS, resumir, type Etapa, type ResumenDeEtapas } from './etapas'
import type { Contador } from './tipos'

/**
 * Bienvenida del Inicio: una tarjeta con franja verde arriba, el nombre de la persona, su rol y los accesos más usados.
 * `acciones` trae el acceso propio de cada rol; los demás son comunes.
 */
export function BienvenidaDelInicio({
  nombre,
  rol,
  descripcion,
  acciones,
  etiquetaSuperior,
  compacta = false,
  conAccesosComunes = true,
  puedeCrear = true,
  accionesAbajo = false,
}: {
  nombre: string
  rol: string
  descripcion: string
  acciones: ReactNode
  etiquetaSuperior?: string
  compacta?: boolean
  conAccesosComunes?: boolean
  puedeCrear?: boolean
  /** Los botones van debajo del saludo, en vez de a su derecha. */
  accionesAbajo?: boolean
}) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className={`${compacta ? 'h-1' : 'h-1.5'} bg-gradient-to-r from-primary via-primary to-amber-400`} aria-hidden />
      <div className={accionesAbajo ? 'flex flex-col gap-4 p-5' : 'flex flex-wrap items-center justify-between gap-4 p-5'}>
        <div className="min-w-0">
          <p className={`${compacta ? 'text-xs' : 'text-sm'} text-muted-foreground`}>{etiquetaSuperior ?? `Archivo Digital · ${rol}`}</p>
          <h1 tabIndex={-1} className="mt-1 text-2xl font-semibold tracking-tight outline-none">
            Bienvenido, {nombre}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{descripcion}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {acciones}
          {conAccesosComunes && (
            <>
              {puedeCrear && (
                <Button asChild variant="outline">
                  <Link to={rutaDe({ pantallaId: 'nueva-solicitud' })}>
                    <Plus aria-hidden />
                    Nueva entrega
                  </Link>
                </Button>
              )}
              <Button asChild variant="outline">
                <Link to={rutaDe({ pantallaId: 'busqueda' })}>
                  <Search aria-hidden />
                  Buscar en archivo
                </Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </section>
  )
}

/** Los cuatro contadores del flujo, con número grande y una línea de apoyo. Cada tarjeta lleva a su lista. */
export function TarjetasDelFlujo({ contadores }: { contadores: readonly Contador[] }) {
  const tarjeta = 'group rounded-xl border bg-card p-5 transition-colors hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
  return (
    <div className={`grid gap-5 sm:grid-cols-2 ${contadores.length === 3 ? 'xl:grid-cols-3' : 'xl:grid-cols-4'}`}>
      {contadores.map((c) => (
        <Link
          key={c.id}
          to={rutaDe(c.destino)}
          className={tarjeta}
        >
          <p className="text-sm text-muted-foreground">{c.etiqueta}</p>
          <p className="mt-2 font-mono text-4xl font-semibold tabular-nums">{c.valor === null ? '—' : c.formato === 'dias' ? `${c.valor.toFixed(1).replace('.', ',')} d` : dos(c.valor)}</p>
          <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">{c.ayuda}</p>
        </Link>
      ))}
    </div>
  )
}

/** Tarjetas de las etapas del flujo, con el número de solicitudes en cada una. */
export function LineaDeEtapas({ resumen, compacta = false }: { resumen: ResumenDeEtapas; compacta?: boolean }) {
  const { rol } = useSesion()
  const total = Object.values(resumen.porEtapa).reduce((a, b) => a + b, 0) || 1
  const maximo = Math.max(1, ...Object.values(resumen.porEtapa))
  if (compacta) {
    return (
      <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {ETAPAS.map(({ id, titulo, ayuda, icono: Icono, barra }, indice) => {
          const tono = ['text-orange-600', 'text-sky-700', 'text-teal-600', 'text-amber-600', 'text-sky-600', 'text-primary'][indice]
          const cantidad = resumen.porEtapa[id]
          const destino = destinoDeEtapa(id, rol)
          return (
            <li key={id} className="min-w-0">
              <Link
                to={rutaDe(destino)}
                aria-label={`Ver ${titulo.slice(4)}: ${dos(cantidad)} solicitudes`}
                className="block h-full min-h-32 rounded-lg border bg-card p-4 transition-colors hover:border-primary/60 hover:bg-muted/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <div className={`flex items-center gap-2 text-xs font-semibold ${tono}`}>
                  <Icono className="size-4 shrink-0" aria-hidden />
                  <span className="truncate">{titulo}</span>
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="font-mono text-2xl font-semibold tabular-nums">{dos(cantidad)}</span>
                  <span className="ml-auto text-xs text-muted-foreground">solicitudes</span>
                </div>
                <div className="mt-3 h-1.5 rounded-full bg-muted" aria-hidden>
                  <div className={`h-full rounded-full ${barra}`} style={{ width: `${cantidad === 0 ? 0 : Math.max(12, (cantidad / maximo) * 100)}%` }} />
                </div>
                <p className="mt-3 text-xs leading-snug text-muted-foreground">{ayuda}</p>
              </Link>
            </li>
          )
        })}
      </ol>
    )
  }

  return (
    <ol className="relative mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-6 lg:gap-4">
      <div className="absolute top-6 right-[10%] left-[10%] hidden border-t lg:block" aria-hidden />
      {ETAPAS.map(({ id, titulo, ayuda, icono: Icono, barra }, indice) => {
        const esMeta = indice === ETAPAS.length - 1
        const cantidad = resumen.porEtapa[id]
        const destino = destinoDeEtapa(id, rol)
        return (
          <li key={id} className="relative flex flex-col items-center text-center">
            <Link
              to={rutaDe(destino)}
              aria-label={`Ver ${titulo.slice(4)}: ${dos(cantidad)} solicitudes`}
              className="flex h-full w-full flex-col items-center rounded-lg border bg-card px-3 py-4 transition-colors hover:border-primary/60 hover:bg-muted/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className={`flex size-12 items-center justify-center rounded-full border-2 ${esMeta ? 'border-primary bg-primary text-primary-foreground' : 'border-primary/30 bg-card text-primary'}`}>
                <Icono className="size-5" aria-hidden />
              </span>
              <p className="mt-4 text-xs font-medium tracking-widest text-amber-700 uppercase dark:text-amber-500">Etapa {dos(indice + 1)}</p>
              <p className="mt-1 font-semibold">{titulo.slice(4)}</p>
              <p className="mt-3 flex items-baseline gap-1.5">
                <span className="text-3xl font-semibold tabular-nums">{dos(cantidad)}</span>
                <span className="text-xs text-muted-foreground">solicitudes</span>
              </p>
              <div className="mt-3 h-1.5 w-24 rounded-full bg-muted" aria-hidden>
                <div className={`h-full rounded-full ${barra}`} style={{ width: `${(cantidad / total) * 100}%` }} />
              </div>
              <p className="mt-3 max-w-44 text-xs text-muted-foreground">{ayuda}</p>
            </Link>
          </li>
        )
      })}
    </ol>
  )
}

/** Etapas del flujo con sus datos reales. */
export function EtapasDelFlujo({ resumen, compacta = false }: { resumen?: ResumenDeEtapas; compacta?: boolean }) {
  const { rol } = useSesion()
  const destinoDeLaLista = esSolicitante(rol) ? 'entrega-documental' : 'operaciones'
  const claveResumen = resumen ? `etapas-del-flujo:${ETAPAS.map(({ id }) => resumen.porEtapa[id]).join(':')}` : 'etapas-del-flujo'
  const consulta = useConsulta(async () => {
    if (resumen) return resumen
    const [solicitudes, documentos] = await Promise.all([listarTodo(servicios.solicitudes), listarTodo(servicios.documentos)])
    return resumir(solicitudes, documentos)
  }, claveResumen)

  return (
    <section aria-label="Etapas del flujo documental" className={`rounded-xl border bg-card ${compacta ? 'p-5' : 'p-6'}`}>
      <div className={`flex flex-wrap items-start justify-between gap-2 ${compacta ? 'mb-4' : ''}`}>
        <div>
          {compacta ? (
            <>
              <h2 className="text-lg font-semibold">Etapas del Flujo Documental</h2>
              <p className="text-xs text-muted-foreground">Trazabilidad continua desde la recolección o entrega digital hasta su archivo definitivo.</p>
            </>
          ) : (
            <>
              <p className="text-xs font-medium tracking-widest text-amber-700 uppercase dark:text-amber-500">Trazabilidad</p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight">Etapas del flujo documental</h2>
            </>
          )}
        </div>
        <Link to={rutaDe({ pantallaId: destinoDeLaLista })} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
          {compacta ? (rol === 'gestor' ? 'Ver Entrega Documental' : rol === 'usuario' ? 'Ver mis solicitudes' : 'Ver lista de operaciones') : 'Ver solicitudes'}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="mt-6 h-40 w-full rounded-lg" role="status" aria-label="Cargando" />}>
        {(datos) => <LineaDeEtapas resumen={datos} compacta={compacta} />}
      </EstadoBloque>
    </section>
  )
}

export function destinoDeEtapa(etapa: Etapa, rol: Rol): Destino {
  return esSolicitante(rol)
    ? { pantallaId: 'entrega-documental', filtros: { etapa } }
    : { pantallaId: 'operaciones', filtros: { etapa } }
}
