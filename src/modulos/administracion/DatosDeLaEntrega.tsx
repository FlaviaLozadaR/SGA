import { Building2, CalendarDays, ClipboardCheck, FileText, Files, Flag, Inbox, MapPin, MessageSquareWarning, Package, Paperclip, ShieldCheck, Tags, Truck, User, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Avatar } from '@/components/comunes/Avatar'
import { COLOR_ORIGEN, ETIQUETAS_FORMATO_SOLICITUD, ETIQUETAS_PRIORIDAD, ETIQUETAS_SEGURIDAD } from '@/lib/etiquetas'
import { formatearFecha, formatearFechaHora } from '@/lib/fechas'
import { rutaGerencia } from '@/lib/gerencias'
import { textoSinResponsable, type Caja, type Documento, type Solicitud } from '@/modelo'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'
import { cajaActualDe } from '../cajas/contenidoDeCaja'

/** Un dato corto: la etiqueta a la izquierda y el valor a la derecha. */
function Dato({ icono: Icono, etiqueta, children }: { icono: LucideIcon; etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <dt className="flex shrink-0 items-center gap-2 text-muted-foreground">
        <Icono className="size-4" aria-hidden />
        {etiqueta}
      </dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  )
}

/** Un dato largo (una descripción, una lista): la etiqueta arriba y el valor debajo, a todo el ancho. */
function DatoLargo({ icono: Icono, etiqueta, children }: { icono: LucideIcon; etiqueta: string; children: ReactNode }) {
  return (
    <div className="space-y-1 px-4 py-3">
      <dt className="flex items-center gap-2 text-muted-foreground">
        <Icono className="size-4" aria-hidden />
        {etiqueta}
      </dt>
      <dd className="font-medium">{children}</dd>
    </div>
  )
}

interface Props {
  solicitud: Solicitud
  documentos: readonly Documento[]
  cajas: readonly Caja[]
}

/**
 * Los datos de una entrega, en el panel de detalle. Lo de Control de Calidad y las observaciones del procesamiento son solo
 * del equipo de archivo: quien la pidió y el Gestor no lo ven.
 */
export function DatosDeLaEntrega({ solicitud, documentos, cajas }: Props) {
  const { gerencias, tiposDocumentales, usuarios } = useDatosComunes()
  const { rol } = useSesion()
  const interno = rol !== 'usuario' && rol !== 'gestor'
  const nombre = (id: string | null | undefined) => (id ? (usuarios.find((u) => u.id === id)?.nombre ?? id) : '')
  const digital = solicitud.formato === 'digital'

  const vigentes = documentos.filter((d) => d.estado !== 'anulado')
  const tipos = solicitud.tipoDocumentalIds.map((id) => tiposDocumentales.find((t) => t.id === id)?.nombre).filter(Boolean)
  const ubicaciones = [
    ...new Set(
      vigentes.flatMap((d) => {
        const actual = cajaActualDe(d, cajas)
        return actual ? [`Caja ${actual.caja.numero}${actual.contenedor ? ` · ${actual.contenedor}` : ''}`] : []
      }),
    ),
  ]
  const responsable = nombre(solicitud.responsableId)
  const atendieron = (solicitud.atendidaEnCalidadPorIds ?? []).map(nombre)
  const incidencias = solicitud.incidencias ?? []

  return (
    <dl className="divide-y rounded-lg border text-sm">
      <Dato icono={digital ? Inbox : FileText} etiqueta="Origen">
        <span className={COLOR_ORIGEN[solicitud.formato]}>{ETIQUETAS_FORMATO_SOLICITUD[solicitud.formato]}</span>
      </Dato>
      <Dato icono={Flag} etiqueta="Prioridad">
        {ETIQUETAS_PRIORIDAD[solicitud.prioridad ?? 'estandar']}
      </Dato>
      {!digital && (
        <Dato icono={MapPin} etiqueta="Estación de recolección">
          {solicitud.ubicacionTemporal ?? 'Sin dato'}
        </Dato>
      )}
      {!digital && solicitud.recoleccion && (
        <DatoLargo icono={Truck} etiqueta="Recolección">
          <span className="block font-mono text-xs">
            {formatearFechaHora(solicitud.recoleccion.fechaHora)} · {nombre(solicitud.recoleccion.recolectadoPorId)}
          </span>
          {solicitud.recoleccion.observacion && <span className="block text-xs font-normal text-muted-foreground">{solicitud.recoleccion.observacion}</span>}
        </DatoLargo>
      )}
      <Dato icono={Building2} etiqueta="Gerencia propietaria">
        <span className="font-mono text-xs">{rutaGerencia(solicitud.gerenciaId, gerencias)}</span>
      </Dato>
      <Dato icono={User} etiqueta="Responsable tratante">
        {responsable ? (
          <span className="inline-flex items-center gap-2">
            <Avatar nombre={responsable} className="size-6 text-xs" />
            {responsable}
          </span>
        ) : (
          <span className="text-muted-foreground">{textoSinResponsable(solicitud)}</span>
        )}
      </Dato>
      <Dato icono={CalendarDays} etiqueta="Fecha de registro">
        <span className="font-mono text-xs">{formatearFecha(solicitud.fechaRecepcion)}</span>
      </Dato>
      <Dato icono={ShieldCheck} etiqueta="Nivel de seguridad">
        {ETIQUETAS_SEGURIDAD[solicitud.nivelSeguridad]}
      </Dato>
      {tipos.length > 0 && (
        <DatoLargo icono={Tags} etiqueta="Tipos documentales">
          {tipos.join(', ')}
        </DatoLargo>
      )}
      <Dato icono={Files} etiqueta="Documentos">
        {vigentes.length} {vigentes.length === 1 ? 'registrado' : 'registrados'}
        {solicitud.cantidadDocumentos > 0 ? ` de ${solicitud.cantidadDocumentos} ${solicitud.cantidadDocumentos === 1 ? 'esperado' : 'esperados'}` : ''}
      </Dato>
      {!digital && ubicaciones.length > 0 && (
        <DatoLargo icono={Package} etiqueta="Caja y cosido">
          <ul className="space-y-0.5 font-mono text-xs">
            {ubicaciones.map((u) => (
              <li key={u}>{u}</li>
            ))}
          </ul>
          {solicitud.organizada && <span className="mt-1 block text-xs font-normal text-muted-foreground">Organizada el {formatearFecha(solicitud.organizada.fecha.slice(0, 10))}.</span>}
        </DatoLargo>
      )}
      {digital && (solicitud.archivosEntregados ?? []).length > 0 && (
        <DatoLargo icono={Paperclip} etiqueta="Archivos entregados">
          <ul className="space-y-0.5 text-xs">
            {(solicitud.archivosEntregados ?? []).map((a) => (
              <li key={a} className="truncate font-mono">
                {a}
              </li>
            ))}
          </ul>
        </DatoLargo>
      )}
      {interno && (solicitud.verificacionDeCalidad || atendieron.length > 0) && (
        <DatoLargo icono={ClipboardCheck} etiqueta="Control de Calidad">
          {solicitud.verificacionDeCalidad && (
            <span className="block text-xs">
              Verificada por {nombre(solicitud.verificacionDeCalidad.porId)} · <span className="font-mono">{formatearFechaHora(solicitud.verificacionDeCalidad.fecha)}</span>
            </span>
          )}
          {atendieron.length > 0 && <span className="block text-xs font-normal text-muted-foreground">Atendida por: {atendieron.join(', ')}</span>}
        </DatoLargo>
      )}
      {interno && incidencias.length > 0 && (
        <DatoLargo icono={MessageSquareWarning} etiqueta={`Observaciones del procesamiento (${incidencias.length})`}>
          <ul className="space-y-2">
            {incidencias.map((i) => (
              <li key={i.id} className="text-xs">
                <span className="block font-semibold">
                  {i.etapa} · {i.motivo}
                </span>
                <span className="block font-normal">{i.texto}</span>
                <span className="block font-mono font-normal text-muted-foreground">
                  {formatearFechaHora(i.fecha)} · {nombre(i.porId)}
                </span>
              </li>
            ))}
          </ul>
        </DatoLargo>
      )}
    </dl>
  )
}
