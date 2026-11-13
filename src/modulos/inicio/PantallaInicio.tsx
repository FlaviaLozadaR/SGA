import { esOperativo } from '@/modelo/permisos'
import { Plus } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { EstadoBloque, TarjetaBloque } from '@/components/comunes/Bloque'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { StatCard } from '@/components/comunes/StatCard'
import { Timeline } from '@/components/comunes/Timeline'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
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
import { InicioAdministrador } from './InicioAdministrador'
import type { Contador, ContextoInicio } from './tipos'
import { VISTAS } from './vistas'

const COLUMNAS_CONTADORES: Record<number, string> = {
  3: 'sm:grid-cols-3',
  4: 'sm:grid-cols-2 xl:grid-cols-4',
  5: 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5',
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

  if (rol === 'administrador') return <InicioAdministrador />

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo={vista.titulo}
        descripcion={vista.descripcion}
        acciones={
          esOperativo(rol) ? (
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

      <FilaContadores ctx={ctx} clave={clave} />
      <BloqueBandeja ctx={ctx} clave={clave} titulo={vista.tituloBandeja} mensajeVacio={vista.bandejaVacia} />

      <div className="grid gap-6 lg:grid-cols-2">
        {tieneGrafico(rol) && <BloqueGrafico ctx={ctx} clave={clave} />}
        <BloqueActividad ctx={ctx} clave={clave} titulo={vista.tituloActividad} />
      </div>
    </div>
  )
}

function formatearContador({ valor, formato }: Contador): string {
  if (valor === null) return '—'
  return formato === 'dias' ? `${formatearDecimal(valor)} días` : formatearEntero(valor)
}

function FilaContadores({ ctx, clave }: { ctx: ContextoInicio; clave: string }) {
  const consulta = useConsulta(() => cargarContadores(ctx), `contadores:${clave}`)
  const columnas = ctx.rol === 'administrador' ? 4 : 5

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

