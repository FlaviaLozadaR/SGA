import { ArrowLeft, Check, FileText, Link2, LockKeyhole, UserRound } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearFecha } from '@/lib/fechas'
import { COLOR_ORIGEN, ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { textoSinResponsable, valorDeClave, type Documento } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { rutaDe } from '@/navegacion/destinos'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'
import { descriptoresDelTipo, type ControlCampo } from '../documentos/campos'
import { rutaDeCodigos } from '../documentos/entrega'
import { etapasDelPanel, etapaDeLaSolicitud, TITULOS_DE_ETAPA, type EtapaDelPanel } from '@/modelo/reglas/etapasDelFlujo'
import { puedeConsultarDocumento } from '@/modelo/reglas/visualizacion'

const ETIQUETAS_CONTROL: Record<ControlCampo, string> = {
  texto: 'Texto',
  numero: 'Número',
  casilla: 'Casilla',
  lista: 'Lista',
  fecha: 'Fecha',
  proveedor: 'Proveedor',
}

export function PantallaDocumentoEntrega() {
  const { documentoId = '' } = useParams()
  const navegar = useNavigate()
  const { campos, gerencias, proveedores, tiposDocumentales, usuarios } = useDatosComunes()
  const { usuario, rol } = useSesion()
  const consulta = useConsulta(async () => {
    const [documentos, solicitudes, permisos] = await Promise.all([listarTodo(servicios.documentos), listarTodo(servicios.solicitudes), listarTodo(servicios.permisos, { filtros: { usuarioId: usuario.id } })])
    return { documentos, solicitudes, permisos }
  }, `detalle-documento-entrega:${documentoId}:${rol}:${usuario.id}`)

  return (
    <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-[34rem] w-full rounded-xl" role="status" aria-label="Cargando documento" />}>
      {({ documentos, solicitudes, permisos }) => {
        const documento = documentos.find((item) => item.id === documentoId)
        if (!documento) {
          return (
            <section role="alert" className="space-y-4 rounded-xl border bg-card p-5">
              <h1 className="text-base font-semibold">No encontramos este documento</h1>
              <p className="text-sm text-muted-foreground">Puede que el enlace esté mal escrito o que el documento ya no exista.</p>
              <Button asChild variant="outline">
                <Link to={rutaDe({ pantallaId: 'entrega-documental' })}>Volver a Solicitudes</Link>
              </Button>
            </section>
          )
        }

        const solicitud = solicitudes.find((item) => item.id === documento.solicitudId)
        if (!solicitud) {
          return (
            <section role="alert" className="space-y-4 rounded-xl border bg-card p-5">
              <h1 className="text-base font-semibold">No encontramos la solicitud del documento</h1>
              <p className="text-sm text-muted-foreground">El documento no tiene una solicitud vinculada disponible.</p>
              <Button asChild variant="outline">
                <Link to={rutaDe({ pantallaId: 'entrega-documental' })}>Volver a Solicitudes</Link>
              </Button>
            </section>
          )
        }

        const persona = { rol, usuarioId: usuario.id, filas: permisos }
        if (!puedeConsultarDocumento(documento, solicitud, persona, gerencias)) {
          return (
            <section role="alert" className="space-y-4 rounded-xl border bg-card p-5">
              <h1 className="text-base font-semibold">No tienes permiso para ver este documento</h1>
              <p className="text-sm text-muted-foreground">Es de una gerencia que no puedes consultar. Si lo necesitas, pide el permiso al administrador.</p>
              <Button asChild variant="outline">
                <Link to={rutaDe({ pantallaId: 'entrega-documental' })}>Volver a Solicitudes</Link>
              </Button>
            </section>
          )
        }

        const tipo = tiposDocumentales.find((item) => item.id === documento.tipoDocumentalId)
        const documentosSolicitud = documentos.filter((item) => item.solicitudId === solicitud.id && puedeConsultarDocumento(item, solicitud, persona, gerencias))
        const descriptores = descriptoresDelTipo(tipo, campos)
        const codigoDocumento = documento.codigoDocumento ?? documento.codigoBarras
        const codigoSolicitud = solicitud.codigoGenerico.replace(/^SOL-/, '')
        const responsable = solicitud.responsableId
          ? (usuarios.find((item) => item.id === solicitud.responsableId)?.nombre ?? solicitud.responsableId)
          : textoSinResponsable(solicitud)
        const etapa = etapaDeLaSolicitud(
          solicitud,
          new Set(documentos.filter((item) => item.estado === 'en_calidad').map((item) => item.solicitudId)),
        )
        const etapas = etapasDelPanel(solicitud.formato !== 'digital')

        return (
          <div className="space-y-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <Link
                  to={rutaDe({ pantallaId: 'entrega-documental' })}
                  className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700 hover:underline"
                >
                  <ArrowLeft className="size-4" aria-hidden />
                  Volver a Solicitudes
                </Link>
                <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
                  Documento <span className="font-mono">{codigoDocumento}</span>
                  <span className="inline-flex items-center gap-1 text-xs font-normal text-muted-foreground">
                    <LockKeyhole className="size-3" aria-hidden />
                    Solo lectura
                  </span>
                </h1>
                <p className="text-sm text-muted-foreground">
                  Solicitud <span className="font-mono text-primary">{codigoSolicitud}</span> · {documento.titulo}
                </p>
              </div>
              <span className="pt-1 text-sm text-muted-foreground">
                {rutaDeCodigos(documento.gerenciaId, gerencias)}
              </span>
            </header>

            <div role="note" className="flex items-start gap-2 rounded-lg border bg-card px-3 py-2 text-sm text-muted-foreground">
              <LockKeyhole className="mt-0.5 size-4 shrink-0" aria-hidden />
              <p>
                Vista de consulta en modo <strong className="text-foreground">solo lectura</strong>. Únicamente el equipo de Archivo puede modificar los campos del documento.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
              <section className="min-w-0 rounded-xl border bg-card p-6">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-sm font-semibold">
                      <Link2 className="size-4 text-emerald-700" aria-hidden />
                      1. Trazabilidad — Código de Solicitud de Ingreso
                    </h2>
                    <span className="text-xs text-muted-foreground">
                      Relación 1 solicitud : {documentosSolicitud.length}{' '}
                      {documentosSolicitud.length === 1 ? 'documento' : 'documentos'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <Select
                      value={documento.id}
                      onValueChange={(id) => navegar(rutaDe({ pantallaId: 'detalle-documento-entrega', parametros: { documentoId: id } }))}
                    >
                      <SelectTrigger aria-label="Documento de la solicitud" className="h-11! w-full min-w-0 bg-muted/30 text-sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {documentosSolicitud.map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {codigoSolicitud} — {item.titulo}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <div className="flex h-11 min-w-0 items-center gap-2 rounded-md border bg-muted/30 px-3 text-sm text-muted-foreground">
                      <FileText className="size-4 shrink-0 text-primary" aria-hidden />
                      <span className={`font-medium ${COLOR_ORIGEN[solicitud.formato]}`}>{ETIQUETAS_FORMATO_SOLICITUD[solicitud.formato]}</span>
                      <span aria-hidden>·</span>
                      <span className="truncate">Solicita: {solicitud.solicitante}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/20 px-3 py-2 text-sm">
                    <span className="text-muted-foreground">
                      Documentos ya vinculados a <strong className="font-mono text-foreground">{codigoSolicitud}</strong>:{' '}
                      <strong className="text-foreground">{documentosSolicitud.length}</strong>
                    </span>
                    <span className="font-mono font-semibold text-primary">{codigoDocumento}</span>
                  </div>
                </div>

                <div className="my-6 border-t" />

                <section aria-labelledby="datos-generales-documento">
                  <h2 id="datos-generales-documento" className="mb-3 text-sm font-semibold">
                    2. Tipo Documental
                  </h2>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <DatoGeneral etiqueta="Tipo Documental" valor={tipo?.grupo ?? tipo?.nombre ?? 'Sin tipo documental'} />
                    <DatoGeneral etiqueta="Subtipo Documental" valor={tipo?.subtipo ?? tipo?.nombre ?? 'Sin subtipo'} />
                    <DatoGeneral etiqueta="Gerencia Propietaria" valor={rutaDeCodigos(documento.gerenciaId, gerencias)} />
                  </div>
                </section>

                <div className="my-6 border-t" />

                <section aria-labelledby="campos-busqueda-documento">
                  <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                    <h2 id="campos-busqueda-documento" className="text-sm font-semibold">
                      3. Campos de Búsqueda — {tipo?.subtipo ?? tipo?.nombre ?? documento.tipoDocumentalId} ({descriptores.length})
                    </h2>
                    <span className="text-xs text-muted-foreground">Los campos con <span className="text-destructive">*</span> son obligatorios</span>
                  </div>
                  {descriptores.length > 0 ? (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {descriptores.map((descriptor) => (
                        <label key={descriptor.clave} className="min-w-0 space-y-1.5">
                          <span className="flex items-baseline justify-between gap-2 text-sm">
                            <span className="truncate font-medium">
                              {descriptor.etiqueta}
                              {descriptor.obligatorio && <span className="ml-0.5 text-destructive">*</span>}
                            </span>
                            <span className="shrink-0 text-xs text-muted-foreground">{ETIQUETAS_CONTROL[descriptor.control]}</span>
                          </span>
                          <Input
                            aria-label={descriptor.etiqueta}
                            readOnly
                            value={valorDelCampo(documento, descriptor, proveedores)}
                            className="h-11 bg-muted/30 text-sm"
                          />
                        </label>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-md border bg-muted/20 p-3 text-sm text-muted-foreground">
                      Este tipo documental no tiene campos de búsqueda configurados.
                    </p>
                  )}
                </section>

                <div className="mt-6 flex justify-end border-t pt-4">
                  <Button asChild>
                    <Link to={rutaDe({ pantallaId: 'entrega-documental' })}>
                      Volver a Solicitudes
                      <ArrowLeft className="size-3.5" aria-hidden />
                    </Link>
                  </Button>
                </div>
              </section>

              <aside className="h-fit rounded-xl border bg-card p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">4. Estado en el Flujo</h2>
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <LockKeyhole className="size-3" aria-hidden />
                    Heredado
                  </span>
                </div>
                <ol className="mt-3 space-y-1.5" aria-label="Etapas del flujo">
                  {etapas.map((id: EtapaDelPanel) => {
                    const actual = id === etapa
                    return (
                      <li
                        key={id}
                        aria-current={actual ? 'step' : undefined}
                        className={`flex items-center justify-between rounded-md border px-3 py-2.5 text-sm ${
                          actual ? 'border-emerald-600 bg-emerald-50 font-semibold text-emerald-800' : 'bg-muted/20 text-muted-foreground'
                        }`}
                      >
                        <span>{TITULOS_DE_ETAPA[id]}</span>
                        {actual && (
                          <span className="inline-flex items-center gap-1">
                            Etapa actual
                            <Check className="size-3.5" aria-hidden />
                          </span>
                        )}
                      </li>
                    )
                  })}
                </ol>

                <div className="my-6 border-t" />

                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-medium">Responsable Asignado</span>
                  <span className="text-xs text-muted-foreground">De la solicitud</span>
                </div>
                <div className="mt-1.5 flex h-11 items-center gap-2 rounded-md border bg-muted/20 px-3 text-sm">
                  <UserRound className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="truncate">{responsable}</span>
                </div>

                <div className="my-6 border-t" />

                <dl className="space-y-1.5 text-sm">
                  <DatoResumen etiqueta="Total campos configurados" valor={String(descriptores.length)} />
                  <DatoResumen etiqueta="Código de documento" valor={codigoDocumento} codigo />
                </dl>
              </aside>
            </div>
          </div>
        )
      }}
    </EstadoBloque>
  )
}

function DatoGeneral({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <p className="text-sm font-medium">{etiqueta}</p>
      <div className="flex h-11 items-center truncate rounded-md border bg-muted/30 px-3 text-sm" title={valor}>
        {valor}
      </div>
    </div>
  )
}

function DatoResumen({ etiqueta, valor, codigo = false }: { etiqueta: string; valor: string; codigo?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-muted-foreground">{etiqueta}</dt>
      <dd className={`truncate text-right font-medium ${codigo ? 'font-mono text-emerald-700' : ''}`}>{valor}</dd>
    </div>
  )
}

function valorDelCampo(
  documento: Documento,
  descriptor: ReturnType<typeof descriptoresDelTipo>[number],
  proveedores: ReturnType<typeof useDatosComunes>['proveedores'],
): string {
  const valor = valorDeClave(documento, descriptor.clave)
  if (!valor) return '—'
  if (descriptor.control === 'fecha') return formatearFecha(valor)
  if (descriptor.control === 'casilla') return valor === 'true' ? 'Sí' : valor === 'false' ? 'No' : valor
  if (descriptor.control === 'proveedor') {
    const proveedor = proveedores.find((item) => item.id === valor)
    return proveedor?.empresa ?? proveedor?.nombre ?? valor
  }
  return valor
}
