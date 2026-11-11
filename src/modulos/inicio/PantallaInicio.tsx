import { Plus, Search } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { EstadoBloque, TarjetaBloque } from '@/components/comunes/Bloque'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { StatCard } from '@/components/comunes/StatCard'
import { Timeline } from '@/components/comunes/Timeline'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearFecha } from '@/lib/fechas'
import { formatearDecimal, formatearEntero } from '@/lib/numeros'
import { cn } from '@/lib/utils'
import { rutaDe } from '@/navegacion/destinos'
import { servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'
import { cargarActividad } from './actividad'
import { BloqueBandeja } from './BloqueBandeja'
import { BotonCrearRegistro } from './BotonCrearRegistro'
import { BloqueGrafico } from './BloqueGrafico'
import { cargarContadores } from './contadores'
import { tieneGrafico } from './grafico'
import { misVinculos } from './pendientes'
import type { Contador, ContextoInicio } from './tipos'
import { VISTAS } from './vistas'

const COLUMNAS_CONTADORES: Record<number, string> = {
  3: 'sm:grid-cols-3',
  4: 'sm:grid-cols-2 xl:grid-cols-4',
}

export function PantallaInicio() {
  const { usuario, rol } = useSesion()
  const { usuarios, configuracion } = useDatosComunes()
  const ctx = useMemo<ContextoInicio>(
    () => ({ servicios, usuario, rol, usuarios, configuracion }),
    [usuario, rol, usuarios, configuracion],
  )
  const clave = `${usuario.id}:${rol}`
  const vista = VISTAS[rol]

  return (
    <div className="space-y-6">
      {rol === 'usuario_final' ? (
        <BuscadorInicio titulo={vista.titulo} descripcion={vista.descripcion} />
      ) : (
        <EncabezadoPagina
          titulo={vista.titulo}
          descripcion={vista.descripcion}
          acciones={
            rol === 'produccion' ? (
              <BotonCrearRegistro />
            ) : (
              vista.accionPrincipal && (
              <Button asChild>
                <Link to={rutaDe(vista.accionPrincipal.destino)}>
                  <Plus aria-hidden />
                  {vista.accionPrincipal.etiqueta}
                </Link>
              </Button>
              )
            )
          }
        />
      )}

      <FilaContadores ctx={ctx} clave={clave} />
      <BloqueBandeja ctx={ctx} clave={clave} titulo={vista.tituloBandeja} mensajeVacio={vista.bandejaVacia} />

      <div className="grid gap-6 lg:grid-cols-2">
        {tieneGrafico(rol) && <BloqueGrafico ctx={ctx} clave={clave} />}
        {rol === 'usuario_final' && <BloqueVinculos ctx={ctx} clave={clave} />}
        <BloqueActividad
          ctx={ctx}
          clave={clave}
          titulo={vista.tituloActividad}
          className={rol === 'administrador' ? 'lg:col-span-2' : undefined}
        />
      </div>
    </div>
  )
}

function BuscadorInicio({ titulo, descripcion }: { titulo: string; descripcion: string }) {
  const [texto, setTexto] = useState('')
  const navegar = useNavigate()

  function buscar(evento: FormEvent) {
    evento.preventDefault()
    const q = texto.trim()
    navegar(rutaDe({ pantallaId: 'busqueda', filtros: q ? { q } : {} }))
  }

  return (
    <section className="py-6 text-center sm:py-10">
      <h1 className="text-3xl font-semibold tracking-tight">{titulo}</h1>
      <p className="mt-2 text-muted-foreground">{descripcion}</p>
      <form role="search" onSubmit={buscar} className="mx-auto mt-6 flex max-w-2xl gap-2">
        <div className="relative flex-1">
          <Search className="absolute top-3.5 left-3.5 size-5 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={texto}
            onChange={(evento) => setTexto(evento.target.value)}
            aria-label="Buscar documentos"
            placeholder="Ej.: boletín de medición de líneas"
            className="h-12 bg-card pl-11 text-base md:text-base"
          />
        </div>
        <Button type="submit" className="h-12 px-6">
          Buscar
        </Button>
      </form>
      <p className="mt-4 text-sm text-muted-foreground">
        ¿Tienes documentos para entregar?{' '}
        <Link to={rutaDe({ pantallaId: 'nueva-solicitud' })} className="font-medium text-primary underline underline-offset-2">
          Crear una nueva solicitud
        </Link>
      </p>
    </section>
  )
}

function formatearContador({ valor, formato }: Contador): string {
  if (valor === null) return '—'
  return formato === 'dias' ? `${formatearDecimal(valor)} días` : formatearEntero(valor)
}

function FilaContadores({ ctx, clave }: { ctx: ContextoInicio; clave: string }) {
  const consulta = useConsulta(() => cargarContadores(ctx), `contadores:${clave}`)
  const columnas = ctx.rol === 'archivo_central' || ctx.rol === 'administrador' ? 4 : 3

  return (
    <section aria-label="Contadores">
      <EstadoBloque
        consulta={consulta}
        esqueleto={
          <div className={cn('grid gap-4', COLUMNAS_CONTADORES[columnas])}>
            {Array.from({ length: columnas }, (_, i) => (
              <Skeleton key={i} className="h-28 rounded-lg" />
            ))}
          </div>
        }
      >
        {(contadores) => (
          <div className={cn('grid gap-4', COLUMNAS_CONTADORES[contadores.length])}>
            {contadores.map((contador) => (
              <StatCard
                key={contador.id}
                etiqueta={contador.etiqueta}
                valor={formatearContador(contador)}
                ayuda={contador.ayuda}
                ruta={rutaDe(contador.destino)}
              />
            ))}
          </div>
        )}
      </EstadoBloque>
    </section>
  )
}

interface PropsActividad {
  ctx: ContextoInicio
  clave: string
  titulo: string
  className?: string
}

function BloqueActividad({ ctx, clave, titulo, className }: PropsActividad) {
  const consulta = useConsulta(() => cargarActividad(ctx), `actividad:${clave}`)
  return (
    <TarjetaBloque titulo={titulo} className={className}>
      <EstadoBloque
        consulta={consulta}
        esqueleto={
          <div className="space-y-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        }
        esVacio={(eventos) => eventos.length === 0}
        mensajeVacio="Todavía no hay actividad registrada."
      >
        {(eventos) => (
          <Timeline
            entradas={eventos.map((evento) => ({
              id: evento.id,
              titulo: evento.accion,
              referencia: evento.referencia,
              autor: evento.usuario,
              fecha: evento.fecha,
            }))}
          />
        )}
      </EstadoBloque>
    </TarjetaBloque>
  )
}

const LIMITE_VINCULOS = 5

function BloqueVinculos({ ctx, clave }: { ctx: ContextoInicio; clave: string }) {
  const consulta = useConsulta(() => misVinculos(ctx), `vinculos:${clave}`)
  return (
    <TarjetaBloque titulo="Mis vínculos recientes">
      <EstadoBloque
        consulta={consulta}
        esqueleto={<Skeleton className="h-32 w-full" />}
        esVacio={(vinculos) => vinculos.length === 0}
        mensajeVacio="Todavía no tienes vínculos. Puedes crearlos desde la búsqueda."
      >
        {(vinculos) => (
          <ul className="divide-y">
            {vinculos.slice(0, LIMITE_VINCULOS).map((vinculo) => (
              <li key={vinculo.id} className="py-3 first:pt-0 last:pb-0">
                <Link
                  to={rutaDe({ pantallaId: 'vinculos', filtros: { vinculo: vinculo.nombre } })}
                  className="font-medium hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {vinculo.nombre}
                </Link>
                <p className="text-sm text-muted-foreground">{vinculo.descripcion}</p>
                <p className="text-xs text-muted-foreground">
                  {vinculo.documentoIds.length} documentos · Actualizado el {formatearFecha(vinculo.fechaActualizacion)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </EstadoBloque>
    </TarjetaBloque>
  )
}
