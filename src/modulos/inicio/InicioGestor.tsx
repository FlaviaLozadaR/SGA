import { textoSinResponsable } from '@/modelo'
import { FileText, Plus, Search } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { COLOR_ORIGEN, ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { rutaGerencia } from '@/lib/gerencias'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'
import { contadoresDeGestor } from './contadores'
import { COLOR_ETAPA, ETAPAS, etapaDe, resumir } from './etapas'
import { cargarVistaDeLaGerencia } from './gerenciaDelGestor'
import { BienvenidaDelInicio, EtapasDelFlujo, TarjetasDelFlujo } from './InicioFlujo'

const MAXIMO_FILAS = 8

/**
 * Inicio del Gestor: el enlace de una Gerencia. Ve, de un vistazo, cómo van todas las entregas documentales de su Gerencia
 * (no solo las que pidió él), en qué etapa está cada una y quién es su responsable.
 */
export function InicioGestor() {
  const { usuario } = useSesion()
  const { usuarios, tiposDocumentales } = useDatosComunes()

  const consulta = useConsulta(async () => {
    const vista = await cargarVistaDeLaGerencia(servicios, usuario)
    const lotes = await listarTodo(servicios.lotes)
    const enCalidad = new Set(vista.documentos.filter((d) => d.estado === 'en_calidad').map((d) => d.solicitudId))
    return { vista, enCalidad, contadores: contadoresDeGestor(vista, lotes), resumen: resumir(vista.solicitudes, vista.documentos) }
  }, `inicio-gestor:${usuario.id}`)

  const etiquetaGerencia = useMemo(
    () => (consulta.datos?.vista.gerenciaId ? rutaGerencia(consulta.datos.vista.gerenciaId, consulta.datos.vista.gerencias) : null),
    [consulta.datos],
  )

  return (
    <div className="space-y-5">
      <BienvenidaDelInicio
        nombre={usuario.nombre}
        rol="Gestor"
        descripcion="Seguimiento consolidado de todas las entregas documentales de su Gerencia asignada."
        etiquetaSuperior="Sistema de Gestión de Archivo · Gestor"
        compacta
        conAccesosComunes={false}
        acciones={
          <>
            <Button asChild>
              <Link to={rutaDe({ pantallaId: 'nueva-solicitud' })}>
                <Plus aria-hidden />
                Registrar Entrega
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={rutaDe({ pantallaId: 'busqueda-repositorio' })}>
                <Search aria-hidden />
                Buscar en Archivo
              </Link>
            </Button>
          </>
        }
      />

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {({ vista, enCalidad, contadores, resumen }) => (
          <>
            <section aria-label="Números de mi Gerencia">
              <TarjetasDelFlujo contadores={contadores} />
            </section>
            <EtapasDelFlujo resumen={resumen} compacta />
            <section aria-label="Entregas de la Gerencia" className="rounded-xl border bg-card">
              <div className="flex flex-wrap items-start justify-between gap-2 p-5 pb-3">
                <div>
                  <h2 className="text-lg font-semibold">Entregas de la Gerencia {etiquetaGerencia ?? ''}</h2>
                  <p className="text-sm text-muted-foreground">Seguimiento por código de solicitud generado en el ingreso.</p>
                </div>
                <Link to={rutaDe({ pantallaId: 'entrega-documental' })} className="text-sm font-medium text-primary hover:underline">
                  Ver Entrega Documental
                </Link>
              </div>
              {vista.gerenciaId === null ? (
                <p className="border-t px-5 py-8 text-center text-sm text-muted-foreground">Tu usuario todavía no tiene una Gerencia asignada. Pide al administrador que la asigne.</p>
              ) : vista.solicitudes.length === 0 ? (
                <p className="border-t px-5 py-8 text-center text-sm text-muted-foreground">Tu Gerencia todavía no tiene entregas. Pulsa «Registrar Entrega» para empezar.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-y bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                        {['Código solicitud', 'Documento / descripción', 'Origen', 'Gerencia propietaria', 'Etapa', 'Responsable'].map((t) => (
                          <th key={t} scope="col" className="px-5 py-2.5">
                            {t}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {vista.solicitudes.slice(0, MAXIMO_FILAS).map((s) => {
                        const etapa = ETAPAS.find((e) => e.id === etapaDe(s, enCalidad))
                        const Icono = etapa?.icono
                        const tipos = s.tipoDocumentalIds.map((id) => tiposDocumentales.find((t) => t.id === id)?.nombre).filter(Boolean).join(', ')
                        return (
                          <tr key={s.id} className="border-b last:border-0">
                            <td className="px-5 py-3 font-mono text-xs font-semibold text-primary">{s.codigoGenerico}</td>
                            <td className="min-w-56 px-5 py-3">
                              <span className="block font-medium">{tipos || 'Sin tipo documental'}</span>
                              <span className="text-xs text-muted-foreground">{s.cantidadDocumentos} documentos</span>
                            </td>
                            <td className="px-5 py-3">
                              <span className={`inline-flex items-center gap-1.5 ${COLOR_ORIGEN[s.formato]}`}>
                                <FileText className="size-4" aria-hidden />
                                {ETIQUETAS_FORMATO_SOLICITUD[s.formato]}
                              </span>
                            </td>
                            <td className="px-5 py-3 font-mono text-xs">{rutaGerencia(s.gerenciaId, vista.gerencias)}</td>
                            <td className="px-5 py-3">
                              <span className={`inline-flex items-center gap-1.5 font-medium ${etapa ? COLOR_ETAPA[etapa.id] : 'text-muted-foreground'}`}>
                                {Icono && <Icono className="size-4" aria-hidden />}
                                {etapa ? etapa.titulo.slice(4) : 'Cancelada'}
                              </span>
                            </td>
                            <td className="px-5 py-3">{s.responsableId ? (usuarios.find((u) => u.id === s.responsableId)?.nombre ?? 'Usuario desconocido') : textoSinResponsable(s)}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </EstadoBloque>
    </div>
  )
}
