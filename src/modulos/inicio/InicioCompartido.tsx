import { FilePlus2, FileSearch, FileText, Inbox, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { formatearFecha } from '@/lib/fechas'
import { rutaGerencia } from '@/lib/gerencias'
import { formatearEntero } from '@/lib/numeros'
import { ETIQUETAS_ROL, motivoNoPuedeRegistrarEn, type Documento, type Solicitud } from '@/modelo'
import { puedeCrearSolicitud } from '@/modelo/permisos'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor, useSesion } from '@/sesion/sesion'
import { archivadosDelMes, ETAPAS, etapaDe, resumir } from './etapas'
import { BienvenidaDelInicio, EtapasDelFlujo, TarjetasDelFlujo } from './InicioFlujo'
import { crearContadoresDelFlujo } from './contadores'
import { BotonReemplazante } from './TarjetaReemplazos'

export function InicioCompartido() {
  const { usuario, rol } = useSesion()
  const { esReemplazo } = useActor()
  const actor = useActor()
  const { gerencias, tiposDocumentales, usuarios, configuracion } = useDatosComunes()
  const consulta = useConsulta(async () => {
    const [solicitudes, documentos, lotes] = await Promise.all([
      listarTodo(servicios.solicitudes, { orden: { campo: 'fechaRecepcion', direccion: 'desc' } }),
      listarTodo(servicios.documentos),
      listarTodo(servicios.lotes),
    ])
    return { solicitudes, documentos, lotes }
  }, `inicio-compartido:${rol}`)

  const descripcion =
    rol === 'administrador'
      ? 'Acceso total, parametrización de tipos documentales, roles y gerencias PEB.'
      : rol === 'colaborador'
        ? 'Supervisa las solicitudes y el avance del flujo documental.'
        : 'Apoya el registro y seguimiento de las solicitudes documentales.'
  const destinoBusqueda = 'busqueda-repositorio'
  // Acceso aparte a «Crear documento» (la pantalla con lectura OCR): se abre con la última solicitud en la que se puede registrar.
  const paraCrearDocumento = (consulta.datos?.solicitudes ?? []).find((s) => s.estado !== 'cancelada' && motivoNoPuedeRegistrarEn(s, actor) === null)
  const etiquetaEntrega = rol === 'administrador' || !puedeCrearSolicitud(rol, esReemplazo) ? 'Solicitudes generadas' : 'Registrar Entrega'

  return (
    <div className="space-y-5">
      <BienvenidaDelInicio
        nombre={usuario.nombre}
        rol={ETIQUETAS_ROL[rol]}
        descripcion={descripcion}
        etiquetaSuperior={rol === 'administrador' ? 'Sistema de Gestión de Archivo · Administrador' : 'SGA · Gestión Documental'}
        compacta
        conAccesosComunes={false}
        acciones={
          <>
            <Button asChild>
              <Link to={rutaDe({ pantallaId: 'entrega-documental' })}>
                <Inbox aria-hidden />
                {etiquetaEntrega}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={rutaDe({ pantallaId: destinoBusqueda })}>
                <Search aria-hidden />
                Buscar en Archivo
              </Link>
            </Button>
            <Button asChild variant="outline" className="border-amber-300 text-amber-900 hover:bg-amber-50">
              <Link to={rutaDe({ pantallaId: 'nuevo-documento' })}>
                <FilePlus2 aria-hidden />
                Catalogar Documento
              </Link>
            </Button>
            <Button
              asChild={Boolean(paraCrearDocumento)}
              variant="ghost"
              size="sm"
              disabled={!paraCrearDocumento}
              title={paraCrearDocumento ? 'Ver la pantalla Crear documento (con lectura OCR)' : 'No hay una solicitud en la que se pueda registrar ahora'}
            >
              {paraCrearDocumento ? (
                <Link to={rutaDe({ pantallaId: 'registro', filtros: { solicitud: paraCrearDocumento.codigoGenerico, nuevo: '1' } })}>
                  <FileSearch aria-hidden />
                  Crear documento (OCR)
                </Link>
              ) : (
                <>
                  <FileSearch aria-hidden />
                  Crear documento (OCR)
                </>
              )}
            </Button>
            {rol === 'colaborador' && <BotonReemplazante />}
          </>
        }
      />

      <EstadoBloque
        consulta={consulta}
        esqueleto={
          <div className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              {Array.from({ length: 4 }, (_, i) => (
                <Skeleton key={i} className="h-28 rounded-lg" />
              ))}
            </div>
            <Skeleton className="h-64 rounded-xl" />
            <Skeleton className="h-72 rounded-xl" />
          </div>
        }
      >
        {(datos) => {
          const resumen = resumir(datos.solicitudes, datos.documentos)
          const archivados = archivadosDelMes(datos.lotes, datos.documentos, configuracion.fechaReferencia)
          const contadores = crearContadoresDelFlujo(resumen, archivados)
          return (
            <>
              <section aria-label="Contadores">
                <TarjetasDelFlujo contadores={contadores} />
              </section>
              <EtapasDelFlujo resumen={resumen} compacta />
              <ActividadReciente
                solicitudes={datos.solicitudes}
                documentos={datos.documentos}
                gerencias={gerencias}
                tiposDocumentales={tiposDocumentales}
                usuarios={usuarios}
                enCalidad={resumen.enCalidad}
              />
            </>
          )
        }}
      </EstadoBloque>
    </div>
  )
}

function ActividadReciente({
  solicitudes,
  documentos,
  gerencias,
  tiposDocumentales,
  usuarios,
  enCalidad,
}: {
  solicitudes: readonly Solicitud[]
  documentos: readonly Documento[]
  gerencias: ReturnType<typeof useDatosComunes>['gerencias']
  tiposDocumentales: ReturnType<typeof useDatosComunes>['tiposDocumentales']
  usuarios: ReturnType<typeof useDatosComunes>['usuarios']
  enCalidad: ReadonlySet<string>
}) {
  const documentosPorSolicitud = new Map<string, Documento[]>()
  for (const documento of documentos) {
    const relacionados = documentosPorSolicitud.get(documento.solicitudId) ?? []
    relacionados.push(documento)
    documentosPorSolicitud.set(documento.solicitudId, relacionados)
  }

  return (
    <section aria-label="Actividad reciente" className="overflow-hidden rounded-xl border bg-card">
      <div className="p-5 pb-3">
        <h2 className="text-lg font-semibold">Actividad Reciente</h2>
        <p className="text-xs text-muted-foreground">Seguimiento de solicitudes, responsables y etapas del flujo.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
              {['Código solicitud', 'Documento / Descripción', 'Origen', 'Gerencia propietaria', 'Etapa', 'Responsable'].map((titulo) => (
                <th key={titulo} scope="col" className="whitespace-nowrap px-5 py-3">
                  {titulo}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {solicitudes.slice(0, 6).map((solicitud) => {
              const documento = documentosPorSolicitud.get(solicitud.id)?.find((d) => d.estado !== 'anulado')
              const etapa = ETAPAS.find((e) => e.id === etapaDe(solicitud, enCalidad))
              const responsable = solicitud.responsableId
                ? (usuarios.find((u) => u.id === solicitud.responsableId)?.nombre ?? 'Usuario desconocido')
                : 'Pendiente de asignar'
              const descripcionSolicitud =
                solicitud.tipoDocumentalIds
                  .map((id) => tiposDocumentales.find((tipo) => tipo.id === id)?.nombre)
                  .filter((nombre): nombre is string => Boolean(nombre))
                  .join(', ') || solicitud.solicitante
              return (
                <tr key={solicitud.id} className="border-b last:border-0 hover:bg-muted/20">
                  <td className="whitespace-nowrap px-5 py-4 font-mono text-xs font-semibold text-primary">{solicitud.codigoGenerico}</td>
                  <td className="min-w-52 px-5 py-4">
                    <span className="block max-w-72 truncate font-medium" title={documento?.titulo || descripcionSolicitud}>
                      {documento?.titulo || descripcionSolicitud}
                    </span>
                    <span className="block max-w-72 truncate text-xs text-muted-foreground">
                      {documento
                        ? `${documento.codigoBarras} · ${formatearFecha(documento.fechaRegistro)}`
                        : `${formatearEntero(solicitud.cantidadDocumentos)} documentos · ${formatearFecha(solicitud.fechaRecepcion)}`}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-5 py-4">
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <FileText className="size-4" aria-hidden />
                      {ETIQUETAS_FORMATO_SOLICITUD[solicitud.formato]}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-5 py-4 text-muted-foreground">{rutaGerencia(solicitud.gerenciaId, gerencias)}</td>
                  <td className="whitespace-nowrap px-5 py-4 font-medium text-primary">{etapa ? etapa.titulo.slice(4) : 'Cancelada'}</td>
                  <td className="whitespace-nowrap px-5 py-4">{responsable}</td>
                </tr>
              )
            })}
            {solicitudes.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-12 text-center text-sm text-muted-foreground">
                  Aún no hay solicitudes para mostrar.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}
