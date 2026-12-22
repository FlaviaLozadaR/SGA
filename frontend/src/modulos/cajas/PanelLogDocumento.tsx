import { sinRepetidos } from '@/modelo/historial'
import { Building2, Check, Clock, FileText, ScrollText, User } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearFechaHora } from '@/lib/fechas'
import { rutaGerencia } from '@/lib/gerencias'
import type { Documento, EventoHistorial } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'

/** Lo que cambia de sitio se lee como «de dónde → a dónde». */
const CON_RECORRIDO = ['Movido de caja', 'Sacado de su caja', 'Despachó a Archivo Final']

/**
 * La trazabilidad completa de un documento, sin cortes: lo que pasó con su solicitud desde que se registró y todo lo que se hizo
 * con él, también después de salir de Digitalización y aunque la solicitud se haya repartido en varias cajas.
 */
export function PanelLogDocumento({ documento, solicitud, alCerrar }: { documento: Documento | null; solicitud: string; alCerrar: () => void }) {
  const { gerencias, tiposDocumentales } = useDatosComunes()
  const { eventos, cargando } = useHistorialDelDocumento(documento)
  const tipo = tiposDocumentales.find((t) => t.id === documento?.tipoDocumentalId)
  const nombreTipo = tipo?.grupo && tipo.subtipo ? `${tipo.grupo} · ${tipo.subtipo}` : tipo?.nombre ?? 'Sin tipo documental'
  const nombreGerencia = rutaGerencia(documento?.gerenciaId ?? '', gerencias).replace(/\s*\/\s*/g, '/')

  return (
    <Sheet open={documento !== null} onOpenChange={(abierto) => !abierto && alCerrar()}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-[460px]">
        {documento && (
          <>
            <div className="border-b bg-muted/30 px-5 pt-4 pb-3 pr-12">
              <p className="font-mono text-xs font-medium text-primary">
                {documento.codigoDocumento ?? documento.codigoBarras} · Solicitud {solicitud}
              </p>
              <SheetTitle className="mt-1 text-lg leading-6">{documento.titulo}</SheetTitle>
              <SheetDescription className="mt-1 text-xs">Código de barras {documento.codigoBarras}</SheetDescription>
            </div>
            <dl className="mx-5 my-3 divide-y rounded-lg border bg-card px-3 text-sm">
              <DatoLog etiqueta="Tipo Documental" icono={FileText}>{nombreTipo}</DatoLog>
              <DatoLog etiqueta="Gerencia" icono={Building2}>{nombreGerencia}</DatoLog>
              <DatoLog etiqueta="Origen" icono={User}>{documento.formato === 'fisico' ? 'Físico' : 'Digital'}</DatoLog>
            </dl>
            <section className="min-h-0 flex-1 overflow-y-auto border-t px-5 py-3">
              <h3 className="mb-3 text-sm font-semibold">Trazabilidad completa ({eventos.length})</h3>
              <LineaDeTiempoDelDocumento eventos={eventos} cargando={cargando} />
            </section>
            <div className="border-t p-2">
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

/** Todo lo que pasó con el documento y su solicitud, en orden. */
export function useHistorialDelDocumento(documento: Documento | null) {
  const historial = useConsulta(async () => {
    if (!documento) return [] as EventoHistorial[]
    const [deSolicitud, delDocumento] = await Promise.all([
      listarTodo(servicios.historial, { filtros: { entidad: 'solicitud', entidadId: documento.solicitudId } }),
      listarTodo(servicios.historial, { filtros: { entidad: 'documento', entidadId: documento.id } }),
    ])
    return sinRepetidos([...deSolicitud, ...delDocumento].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id)))
  }, `log-documento:${documento?.id ?? 'cerrado'}`)
  return { eventos: historial.datos ?? [], cargando: historial.cargando && !historial.datos }
}

export function LineaDeTiempoDelDocumento({ eventos, cargando }: { eventos: EventoHistorial[]; cargando: boolean }) {
  const { usuarios } = useDatosComunes()
  if (cargando) return <p className="text-sm text-muted-foreground">Cargando…</p>
  if (eventos.length === 0) return <p className="text-sm text-muted-foreground">Este documento todavía no tiene movimientos anotados.</p>
  return (
    <ol>
      {eventos.map((evento, indice) => (
        <li key={evento.id} className="relative pb-5 pl-11 last:pb-0">
          {indice < eventos.length - 1 && <span className="absolute top-7 bottom-0 left-[13px] w-0.5 bg-primary" aria-hidden />}
          <span className="absolute top-0 left-0 flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground" aria-hidden>
            <Check className="size-4" />
          </span>
          <p className="text-sm leading-5 font-semibold">{evento.accion}</p>
          <p className="mt-0.5 font-mono text-xs text-muted-foreground">
            {formatearFechaHora(evento.fecha)} · {usuarios.find((u) => u.id === evento.usuarioId)?.nombre ?? evento.usuarioId}
          </p>
          {CON_RECORRIDO.includes(evento.accion) && (
            <p className="mt-0.5 text-xs">
              {evento.valorAnterior ?? 'Sin caja'} → {evento.valorNuevo ?? 'Sin caja'}
            </p>
          )}
          {evento.detalle && <p className="mt-0.5 text-xs leading-5 whitespace-pre-line text-muted-foreground">{evento.detalle}</p>}
        </li>
      ))}
    </ol>
  )
}

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
const dos = (n: number) => String(n).padStart(2, '0')
const fechaCorta = (iso: string) => {
  const f = new Date(iso)
  return `${dos(f.getDate())} ${MESES[f.getMonth()]} ${f.getFullYear()}, ${dos(f.getHours())}:${dos(f.getMinutes())}`
}
const duracion = (desde: string, hasta: string) => {
  const minutos = Math.max(0, Math.round((new Date(hasta).getTime() - new Date(desde).getTime()) / 60000))
  const dias = Math.floor(minutos / 1440)
  const horas = Math.floor((minutos % 1440) / 60)
  return `${dias > 0 ? `${dias}d ` : ''}${horas}h ${minutos % 60}m`
}

/** La pestaña «Historial de Tratamiento» dentro del documento: sus datos de contexto y todo lo que se hizo con él. */
export function HistorialDeTratamiento({ documento, solicitud, etapa, colorEtapa, iconoEtapa: IconoEtapa, gerencia, solicitante, responsable, fechaIngreso, descripcion, colorOrigen }: {
  documento: Documento
  solicitud: string
  etapa: string
  colorEtapa: string
  iconoEtapa: typeof FileText
  gerencia: string
  solicitante: string
  responsable: string
  fechaIngreso: string
  descripcion: string
  colorOrigen: string
}) {
  const { usuarios } = useDatosComunes()
  const { eventos, cargando } = useHistorialDelDocumento(documento)
  const total = eventos.length > 1 ? duracion(eventos[0]!.fecha, eventos[eventos.length - 1]!.fecha) : '0h 0m'
  return (
    <section className="rounded-xl border bg-card p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
        <div>
          <p className="font-mono text-xs font-semibold text-primary">{solicitud}</p>
          <h2 className="mt-1 text-xl font-semibold">{documento.titulo}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
            <span className={`inline-flex items-center gap-1.5 font-medium ${colorEtapa}`}>
              <IconoEtapa className="size-4" aria-hidden />
              {etapa}
            </span>
            <span className={`rounded-md bg-muted px-2 py-0.5 text-xs font-medium ${colorOrigen}`}>{documento.formato === 'fisico' ? 'Físico' : 'Digital'}</span>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-xl border bg-muted/20 px-4 py-2">
          <Clock className="size-4 text-primary" aria-hidden />
          <div className="leading-tight">
            <p className="text-xs text-muted-foreground">Duración Total</p>
            <p className="font-mono text-sm font-semibold text-primary">{total}</p>
          </div>
        </div>
      </div>

      <dl className="mt-5 grid gap-x-6 gap-y-4 rounded-xl border bg-muted/20 p-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
        <Fila etiqueta="Fecha de Ingreso">{fechaIngreso}</Fila>
        <Fila etiqueta="Responsable Actual">{responsable}</Fila>
        <Fila etiqueta="Gerencia Propietaria">{gerencia}</Fila>
        <Fila etiqueta="Solicitante">{solicitante}</Fila>
      </dl>

      <div className="mt-5 rounded-xl border border-primary/30 bg-primary/5 p-4">
        <p className="text-xs font-semibold tracking-wide text-primary uppercase">Descripción de entrega documental (solicitante)</p>
        <p className="mt-1 text-sm">{descripcion}</p>
      </div>

      <h3 className="mt-6 mb-4 flex items-center gap-2 text-sm font-semibold">
        <ScrollText className="size-4 text-primary" aria-hidden />
        Historial Cronológico de Tratamiento ({eventos.length})
      </h3>
      {cargando ? (
        <p className="text-sm text-muted-foreground">Cargando…</p>
      ) : eventos.length === 0 ? (
        <p className="text-sm text-muted-foreground">Este documento todavía no tiene movimientos anotados.</p>
      ) : (
        <ol className="ml-1">
          {eventos.map((evento, indice) => (
            <li key={evento.id} className="relative pb-5 pl-6 last:pb-0">
              {indice < eventos.length - 1 && <span className="absolute top-3 bottom-0 left-[4px] w-px bg-border" aria-hidden />}
              <span className={`absolute top-1 left-0 size-2.5 rounded-full ${indice === eventos.length - 1 ? 'bg-primary' : 'bg-muted-foreground/40'}`} aria-hidden />
              <p className="font-mono text-xs text-muted-foreground">{fechaCorta(evento.fecha)}</p>
              <p className="mt-0.5 text-sm font-semibold">{evento.accion}</p>
              <p className="text-xs text-muted-foreground">
                Por: {usuarios.find((u) => u.id === evento.usuarioId)?.nombre ?? evento.usuarioId}
                {evento.detalle ? ` — ${evento.detalle}` : ''}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

function Fila({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="min-w-0 border-l-2 border-primary/40 pl-3">
      <dt className="text-xs text-muted-foreground">{etiqueta}</dt>
      <dd className="mt-0.5 font-semibold">{children}</dd>
    </div>
  )
}
