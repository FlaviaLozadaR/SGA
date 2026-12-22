import { sinRepetidos } from '@/modelo/historial'
import { textoSinResponsable } from '@/modelo'
import { Building2, FileText, ScrollText, Inbox, User } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { EsqueletoFilas } from '@/components/comunes/EsqueletoFilas'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { useConsulta } from '@/hooks/useConsulta'
import { COLOR_ORIGEN, ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { formatearFechaHora } from '@/lib/fechas'
import { rutaGerencia } from '@/lib/gerencias'
import type { Documento, Solicitud } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { colorDeEtapaPorNombre } from '../inicio/etapas'

interface Props {
  solicitud: Solicitud | null
  documento: Documento | null
  etapa: string
  alCerrar: () => void
}

const codigoVisible = (codigo: string) => codigo.replace(/^SOL-/, '')

export function PanelLogEntrega({ solicitud, documento, etapa, alCerrar }: Props) {
  const { gerencias, tiposDocumentales, usuarios } = useDatosComunes()
  const historial = useConsulta(
    () => (documento ? listarTodo(servicios.historial, { filtros: { entidad: 'documento', entidadId: documento.id } }) : Promise.resolve([])),
    `log-entrega:${documento?.id ?? 'cerrado'}`,
  )
  const nombreUsuario = useMemo(() => {
    const nombres = new Map(usuarios.map((usuario) => [usuario.id, usuario.nombre]))
    return (usuarioId: string) => nombres.get(usuarioId) ?? usuarioId
  }, [usuarios])
  const eventos = useMemo(
    () => sinRepetidos([...(historial.datos ?? [])].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id))),
    [historial.datos],
  )

  const abierto = solicitud !== null && documento !== null
  const tipo = tiposDocumentales.find((item) => item.id === documento?.tipoDocumentalId)
  const nombreTipo = tipo?.grupo && tipo.subtipo ? `${tipo.grupo} · ${tipo.subtipo}` : tipo?.nombre ?? documento?.tipoDocumentalId ?? 'Sin tipo documental'
  const responsableId = solicitud?.estado === 'en_calidad' ? solicitud.responsableId : (solicitud?.responsableId ?? documento?.gestorId)
  const responsable = responsableId ? nombreUsuario(responsableId) : solicitud ? textoSinResponsable(solicitud) : 'Pendiente de asignar'
  const gerencia = solicitud ? rutaGerencia(solicitud.gerenciaId, gerencias).replace(/\s*\/\s*/g, '/') : ''

  return (
    <Sheet open={abierto} onOpenChange={(open) => !open && alCerrar()}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-[440px]">
        {abierto && (
          <>
            <div className="border-b bg-muted/30 px-5 pt-4 pb-3 pr-12">
              <p className="font-mono text-xs font-semibold text-primary">
                {codigoVisible(solicitud.codigoGenerico)} <span className="px-1 text-muted-foreground">·</span> {documento.codigoDocumento ?? documento.codigoBarras}
              </p>
              <SheetTitle className="mt-1 text-lg leading-6">{documento.titulo}</SheetTitle>
              <SheetDescription asChild>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <span className={`inline-flex items-center gap-1 ${colorDeEtapaPorNombre(etapa)}`}>
                    <Inbox className="size-4" aria-hidden />
                    {etapa}
                  </span>
                  <span className={`inline-flex items-center gap-1 ${COLOR_ORIGEN[documento.formato]}`}>
                    <FileText className="size-4" aria-hidden />
                    {ETIQUETAS_FORMATO_SOLICITUD[documento.formato]}
                  </span>
                </div>
              </SheetDescription>
            </div>

            <dl className="mx-5 my-3 divide-y rounded-lg border bg-card px-3 text-sm">
              <DatoLog etiqueta="Tipo Documental" icono={FileText}>
                {nombreTipo}
              </DatoLog>
              <DatoLog etiqueta="Gerencia" icono={Building2}>
                {gerencia}
              </DatoLog>
              <DatoLog etiqueta="Responsable Actual" icono={User}>
                {responsable}
              </DatoLog>
            </dl>

            <section className="min-h-0 flex-1 overflow-y-auto border-t px-5 py-3">
              <h3 className="mb-3 text-sm font-semibold">
                Historial del Proceso ({eventos.length})
              </h3>
              <EstadoBloque
                consulta={historial}
                esqueleto={<EsqueletoFilas filas={2} />}
                esVacio={(filas) => filas.length === 0}
                mensajeVacio="Este documento todavía no tiene eventos."
              >
                {(filas) => (
                  <ol className="space-y-0">
                    {filas.map((evento, indice) => (
                      <li key={evento.id} className="relative pb-5 pl-7 last:pb-0">
                        {indice < filas.length - 1 && <span className="absolute top-4 -bottom-1 left-[5px] w-0.5 rounded-full bg-gradient-to-b from-primary/40 to-border" aria-hidden />}
                        <span
                          className={`absolute top-1 left-0 size-3 rounded-full ring-4 ring-background ${indice === filas.length - 1 ? 'bg-primary shadow-[0_0_0_3px_rgba(0,133,66,0.18)]' : 'border-2 border-primary/60 bg-background'}`}
                          aria-hidden
                        />
                        <div>
                          <p className="font-mono text-xs text-muted-foreground">{formatearFechaHora(evento.fecha)}</p>
                          <p className="mt-0.5 text-sm leading-5 font-semibold">{evento.accion}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">Por: {nombreUsuario(evento.usuarioId)}</p>
                          {evento.detalle && <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{evento.detalle}</p>}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </EstadoBloque>
            </section>

            <div className="border-t p-3">
              <Button className="h-9 w-full text-sm" onClick={alCerrar}>
                <ScrollText className="size-3.5" aria-hidden />
                Cerrar Log
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function DatoLog({ etiqueta, icono: Icono, children }: { etiqueta: string; icono: typeof FileText; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <dt className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
        <Icono className="size-4" aria-hidden />
        {etiqueta}
      </dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  )
}
