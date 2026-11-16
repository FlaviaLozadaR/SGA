import { ArrowRight, Plus, Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useSesion } from '@/sesion/sesion'
import { dos, ETAPAS, resumir, type ResumenDeEtapas } from './etapas'
import type { Contador } from './tipos'

/**
 * Bienvenida del Inicio: una tarjeta con franja verde arriba, el nombre de la persona, su rol y los accesos más usados.
 * `acciones` trae el acceso propio de cada rol; los demás son comunes.
 */
export function BienvenidaDelInicio({ nombre, rol, descripcion, acciones, conAccesosComunes = true, puedeCrear = true }: { nombre: string; rol: string; descripcion: string; acciones: ReactNode; conAccesosComunes?: boolean; puedeCrear?: boolean }) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="h-1.5 bg-gradient-to-r from-primary via-primary to-amber-400" aria-hidden />
      <div className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">Archivo Digital · {rol}</p>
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
                Nuevo documento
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

/** Los cuatro contadores del flujo, con número grande y una línea de apoyo. Cada tarjeta lleva a su lista ya filtrada. */
export function TarjetasDelFlujo({ contadores }: { contadores: readonly Contador[] }) {
  return (
    <div className={`grid gap-4 sm:grid-cols-2 ${contadores.length === 3 ? 'xl:grid-cols-3' : 'xl:grid-cols-4'}`}>
      {contadores.map((c) => (
        <Link
          key={c.id}
          to={rutaDe(c.destino)}
          className="group rounded-xl border bg-card p-5 transition-colors hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <p className="text-sm text-muted-foreground">{c.etiqueta}</p>
          <p className="mt-2 font-mono text-4xl font-semibold tabular-nums">{c.valor === null ? '—' : dos(c.valor)}</p>
          <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">{c.ayuda}</p>
        </Link>
      ))}
    </div>
  )
}

/** La línea de tiempo de las cinco etapas, con cuántas solicitudes hay en cada una. La última etapa va destacada: es la meta. */
export function LineaDeEtapas({ resumen }: { resumen: ResumenDeEtapas }) {
  const total = Object.values(resumen.porEtapa).reduce((a, b) => a + b, 0) || 1
  return (
    <ol className="relative mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-5 lg:gap-4">
      <div className="absolute top-6 right-[10%] left-[10%] hidden border-t lg:block" aria-hidden />
      {ETAPAS.map(({ id, titulo, ayuda, icono: Icono, barra }, indice) => {
        const esMeta = indice === ETAPAS.length - 1
        return (
          <li key={id} className="relative flex flex-col items-center text-center">
            <span
              className={`flex size-12 items-center justify-center rounded-full border-2 ${esMeta ? 'border-primary bg-primary text-primary-foreground' : 'border-primary/30 bg-card text-primary'}`}
            >
              <Icono className="size-5" aria-hidden />
            </span>
            <p className="mt-4 text-xs font-medium tracking-widest text-amber-700 uppercase dark:text-amber-500">Etapa {dos(indice + 1)}</p>
            <p className="mt-1 font-semibold">{titulo.slice(4)}</p>
            <p className="mt-3 flex items-baseline gap-1.5">
              <span className="text-3xl font-semibold tabular-nums">{dos(resumen.porEtapa[id])}</span>
              <span className="text-xs text-muted-foreground">solicitudes</span>
            </p>
            <div className="mt-3 h-1.5 w-24 rounded-full bg-muted" aria-hidden>
              <div className={`h-full rounded-full ${barra}`} style={{ width: `${(resumen.porEtapa[id] / total) * 100}%` }} />
            </div>
            <p className="mt-3 max-w-44 text-xs text-muted-foreground">{ayuda}</p>
          </li>
        )
      })}
    </ol>
  )
}

/** «Trazabilidad · Etapas del flujo documental»: cuántas solicitudes hay en cada etapa, con sus datos de verdad. */
export function EtapasDelFlujo({ resumen }: { resumen?: ResumenDeEtapas }) {
  const { rol } = useSesion()
  // La lista de solicitudes de cada rol: el administrador la ve en «Operaciones», el Usuario en «Entrega documental».
  const destinoDeLaLista = rol === 'administrador' ? 'operaciones' : rol === 'usuario' ? 'entrega-documental' : 'solicitudes'
  const consulta = useConsulta(async () => {
    if (resumen) return resumen
    const [solicitudes, documentos] = await Promise.all([listarTodo(servicios.solicitudes), listarTodo(servicios.documentos)])
    return resumir(solicitudes, documentos)
  }, 'etapas-del-flujo')

  return (
    <section aria-label="Etapas del flujo documental" className="rounded-xl border bg-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium tracking-widest text-amber-700 uppercase dark:text-amber-500">Trazabilidad</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">Etapas del flujo documental</h2>
        </div>
        <Link to={rutaDe({ pantallaId: destinoDeLaLista })} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
          Ver solicitudes
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="mt-6 h-40 w-full rounded-lg" role="status" aria-label="Cargando" />}>
        {(datos) => <LineaDeEtapas resumen={datos} />}
      </EstadoBloque>
    </section>
  )
}
