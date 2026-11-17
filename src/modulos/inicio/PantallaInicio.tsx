import { useMemo } from 'react'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { cn } from '@/lib/utils'
import { ETIQUETAS_ROL } from '@/modelo'
import { servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { puedeCrearSolicitud } from '@/modelo/permisos'
import { useActor, useSesion } from '@/sesion/sesion'
import { BienvenidaDelInicio, EtapasDelFlujo, TarjetasDelFlujo } from './InicioFlujo'
import { BloqueBandeja } from './BloqueBandeja'
import { BotonCrearRegistro } from './BotonCrearRegistro'
import { BotonReemplazante } from './TarjetaReemplazos'
import { cargarContadores } from './contadores'
import { InicioAdministrador } from './InicioAdministrador'
import { InicioUsuario } from './InicioUsuario'
import type { ContextoInicio } from './tipos'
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
  const { esReemplazo } = useActor()
  const vista = VISTAS[rol]

  if (rol === 'administrador') return <InicioAdministrador />
  if (rol === 'usuario') return <InicioUsuario />

  return (
    <div className="space-y-6">
      <BienvenidaDelInicio nombre={usuario.nombre} rol={ETIQUETAS_ROL[rol]} descripcion={vista.descripcion} acciones={<><BotonCrearRegistro />{rol === 'colaborador' && <BotonReemplazante />}</>} puedeCrear={puedeCrearSolicitud(rol, esReemplazo)} />

      <FilaContadores ctx={ctx} clave={clave} />
      <EtapasDelFlujo />
      <BloqueBandeja ctx={ctx} clave={clave} titulo={vista.tituloBandeja} mensajeVacio={vista.bandejaVacia} />

    </div>
  )
}

function FilaContadores({ ctx, clave }: { ctx: ContextoInicio; clave: string }) {
  const consulta = useConsulta(() => cargarContadores(ctx), `contadores:${clave}`)
  const columnas = 4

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
        {(contadores) => <TarjetasDelFlujo contadores={contadores} />}
      </EstadoBloque>
    </section>
  )
}
