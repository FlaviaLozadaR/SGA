import { Building2, CalendarDays, ChevronDown, ChevronRight, ChevronUp, Eye, Search, FileText, Files, Hash, MapPin, Package, QrCode, Quote, ScrollText, UserRound, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Avatar } from '@/components/comunes/Avatar'
import { Button } from '@/components/ui/button'
import { SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { COLOR_ORIGEN, ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { formatearFecha } from '@/lib/fechas'
import { rutaGerencia } from '@/lib/gerencias'
import { ETIQUETAS_PROCESO_DE_CAJA, hesDelDocumento, textoSinResponsable, type Caja, type Documento, type Id, type Prestamo, type Solicitud } from '@/modelo'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { cajaActualDe } from '../cajas/contenidoDeCaja'
import { nombreDeEtapa } from './motorDeBusqueda'
import type { Etapa } from '../inicio/etapas'
import { anioDeGestion } from './busqueda'
import { empresaDe } from './motorDeBusqueda'
import { PrestamoDelDocumento } from './PrestamoDelDocumento'
import { Resaltado } from './Resaltado'
import { COLOR_ETAPA } from '../inicio/etapas'

interface Props {
  documento: Documento
  solicitud: Solicitud | undefined
  etapa: Etapa
  cajas: readonly Caja[]
  /** Lo que dice el documento por dentro, si se tiene. */
  contenido: string | undefined
  relacionados: readonly Documento[]
  palabras: readonly string[]
  /** El tipo documental como se muestra («Grupo · Subtipo»). */
  tipo: (id: Id) => string
  codigo: (d: Documento) => string
  alAbrirRelacionado: (id: Id) => void
  /** Cuántos otros documentos tienen el mismo contrato marco, y cómo ver la lista (en la búsqueda, no aquí). */
  delContrato: number
  alVerContrato: (numero: string) => void
  /** Si la persona puede ver la imagen del documento. */
  alVerDocumento: (() => void) | undefined
  /** Los pedidos de préstamo, para el botón «Solicitar préstamo» y su estado; al pedir se vuelve a consultar. */
  prestamos: readonly Prestamo[]
  alCambiarPrestamos: () => void
  /** Si se pasan, el botón de préstamo arma el pedido de la lista en lugar de enviarlo solo. */
  marcadoParaPrestamo?: boolean
  alAlternarPrestamo?: () => void
  alCerrar: () => void
}

/** Una sección del detalle: un título con su ícono y, debajo, lo que corresponde. */
function Seccion({ icono: Icono, titulo, children }: { icono: LucideIcon; titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-2.5">
      <h3 className="flex items-center gap-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
        <Icono className="size-3.5 text-primary" aria-hidden />
        {titulo}
      </h3>
      {children}
    </section>
  )
}

/** Un dato: lo que es, arriba y chico; el valor, debajo. */
function Dato({ etiqueta, children, mono = false }: { etiqueta: string; children: ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0 rounded-lg border bg-card px-3 py-2">
      <dt className="text-[11px] text-muted-foreground">{etiqueta}</dt>
      <dd className={`mt-0.5 text-sm leading-snug font-medium break-words ${mono ? 'font-mono text-[13px]' : ''}`}>{children}</dd>
    </div>
  )
}

/** El detalle de un documento: quién es, cómo se clasifica, de qué contrato, dónde está y con qué se relaciona. */
export function DetalleDelDocumento({ documento, solicitud, etapa, cajas, contenido, relacionados, palabras, tipo, codigo, alAbrirRelacionado, delContrato, alVerContrato, alVerDocumento, prestamos, alCambiarPrestamos, marcadoParaPrestamo, alAlternarPrestamo, alCerrar }: Props) {
  const { gerencias, proveedores, usuarios } = useDatosComunes()
  const nombre = (id: Id | null | undefined) => (id ? usuarios.find((u) => u.id === id)?.nombre : undefined)
  const responsableId = solicitud?.estado === 'en_calidad' ? solicitud.responsableId : (solicitud?.responsableId ?? documento.gestorId)
  const responsable = nombre(responsableId)
  const solicitante = solicitud?.solicitante
  const actual = cajaActualDe(documento, cajas)
  const empresa = empresaDe(documento, proveedores)
  const contratos = [documento.contratoMarco, documento.numeroPedido, documento.valoresCampos['c-no-ajur']].filter((x): x is string => Boolean(x))
  const hes = hesDelDocumento(documento)

  return (
    <>
      <header className="border-b px-5 pt-5 pr-12 pb-4">
        <span className="inline-block rounded-md bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary">{codigo(documento)}</span>
        <SheetTitle className="mt-2 text-lg leading-snug">{documento.titulo}</SheetTitle>
        <SheetDescription className="sr-only">Detalle del documento</SheetDescription>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className={`text-xs font-semibold ${COLOR_ETAPA[etapa]}`}>{nombreDeEtapa(etapa)}</span>
          <span className={`inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium ${COLOR_ORIGEN[documento.formato]}`}>
            <FileText className="size-3" aria-hidden />
            {ETIQUETAS_FORMATO_SOLICITUD[documento.formato]}
          </span>
          <span className="text-xs text-muted-foreground">{tipo(documento.tipoDocumentalId)}</span>
        </div>
      </header>

      <div className="flex-1 space-y-6 overflow-y-auto bg-neutral-50 px-5 py-5">
        <Seccion icono={QrCode} titulo="Identificación">
          <dl className="grid grid-cols-2 gap-2">
            <Dato etiqueta="Código SGA" mono>
              {codigo(documento)}
            </Dato>
            <Dato etiqueta="Código de barras" mono>
              {documento.codigoBarras}
            </Dato>
            <Dato etiqueta="Solicitud" mono>
              {solicitud?.codigoGenerico ?? '—'}
            </Dato>
            <Dato etiqueta="Año de gestión">{anioDeGestion(documento)}</Dato>
          </dl>
        </Seccion>

        <Seccion icono={Building2} titulo="Clasificación">
          <dl className="grid grid-cols-2 gap-2">
            <div className="col-span-2">
              <Dato etiqueta="Tipo documental">{tipo(documento.tipoDocumentalId)}</Dato>
            </div>
            <Dato etiqueta="Gerencia" mono>
              {rutaGerencia(documento.gerenciaId, gerencias)}
            </Dato>
            <Dato etiqueta="Fecha del documento">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="size-3.5 text-muted-foreground" aria-hidden />
                {documento.fechaDocumento ? formatearFecha(documento.fechaDocumento) : 'Sin fecha'}
              </span>
            </Dato>
          </dl>
        </Seccion>

        {(empresa || contratos.length > 0 || hes) && (
          <Seccion icono={Hash} titulo="Empresa y contrato">
            <dl className="grid grid-cols-2 gap-2">
              {empresa && (
                <div className="col-span-2">
                  <Dato etiqueta="Empresa">{empresa}</Dato>
                </div>
              )}
              {contratos.length > 0 && (
                <div className={`min-w-0 rounded-lg border bg-card px-3 py-2 ${hes ? '' : 'col-span-2'}`}>
                  <dt className="text-[11px] text-muted-foreground">Contrato / pedido</dt>
                  <dd className="mt-1 flex flex-wrap gap-1.5">
                    {contratos.map((c) => (
                      <span key={c} className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-medium">
                        {c}
                      </span>
                    ))}
                  </dd>
                </div>
              )}
              {hes && (
                <div className={contratos.length > 0 ? '' : 'col-span-2'}>
                  <Dato etiqueta="HES" mono>
                    {hes}
                  </Dato>
                </div>
              )}
            </dl>
          </Seccion>
        )}

        <Seccion icono={MapPin} titulo="Dónde está">
          {actual ? (
            <div className="rounded-xl border bg-white p-3">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <Package className="size-4 text-primary" aria-hidden />
                {ETIQUETAS_PROCESO_DE_CAJA[actual.caja.proceso]}
              </p>
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                <div>
                  <dt className="text-[11px] text-muted-foreground">Caja</dt>
                  <dd className="font-mono font-medium">{actual.caja.numero}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-muted-foreground">Cosido</dt>
                  <dd className="font-medium">{actual.contenedor || '—'}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[11px] text-muted-foreground">Lugar</dt>
                  <dd className="font-medium">{actual.caja.ubicacion || 'Sin ubicación'}</dd>
                </div>
              </dl>
            </div>
          ) : (
            <p className="rounded-xl border border-dashed bg-card px-3 py-3 text-sm text-muted-foreground">
              {documento.formato === 'digital' ? 'Está en el repositorio digital: no tiene original en papel.' : 'Todavía no tiene caja asignada.'}
            </p>
          )}
          <PrestamoDelDocumento documento={documento} prestamos={prestamos} alCambiar={alCambiarPrestamos} codigo={codigo(documento)} marcado={marcadoParaPrestamo} alAlternar={alAlternarPrestamo} yaPuedeVer={alVerDocumento !== undefined || !alAlternarPrestamo} />
        </Seccion>

        <Seccion icono={UserRound} titulo="Personas">
          <ul className="divide-y rounded-lg border bg-card">
            {[
              ['Responsable', responsable ?? (solicitud ? textoSinResponsable(solicitud) : 'Pendiente de asignar'), Boolean(responsable)],
              ['Solicitante', solicitante ?? '—', Boolean(solicitante)],
            ].map(([rotulo, valor, conNombre]) => (
              <li key={rotulo as string} className="flex items-center gap-3 px-3 py-2.5">
                {conNombre ? <Avatar nombre={valor as string} className="size-8 text-xs" /> : <span className="grid size-8 place-items-center rounded-full bg-muted text-muted-foreground"><UserRound className="size-4" aria-hidden /></span>}
                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground">{rotulo}</p>
                  <p className={`truncate text-sm font-medium ${conNombre ? '' : 'text-muted-foreground'}`}>{valor}</p>
                </div>
              </li>
            ))}
          </ul>
        </Seccion>

        {contenido && (
          <Seccion icono={ScrollText} titulo="Contenido">
            <figure className="rounded-lg border-l-4 border-primary bg-card px-4 py-3 shadow-sm">
              <Quote className="mb-1 size-4 text-primary/40" aria-hidden />
              <blockquote className="text-sm leading-relaxed">
                <Resaltado texto={contenido} palabras={palabras} />
              </blockquote>
              <figcaption className="mt-2 text-[11px] text-muted-foreground">Texto de ejemplo: en producción saldrá del OCR del documento.</figcaption>
            </figure>
          </Seccion>
        )}

        <Relacionados relacionados={relacionados} tipo={tipo} codigo={codigo} alAbrir={alAbrirRelacionado} />

        {documento.contratoMarco && delContrato > 0 && (
          <Button type="button" variant="outline" className="h-auto w-full justify-start gap-2 py-2.5 text-left whitespace-normal" onClick={() => alVerContrato(documento.contratoMarco!)}>
            <Search className="size-4 shrink-0 text-primary" aria-hidden />
            <span>
              Ver los {delContrato} {delContrato === 1 ? 'otro documento' : 'otros documentos'} del contrato <span className="font-mono">{documento.contratoMarco}</span>
            </span>
          </Button>
        )}
      </div>

      <footer className="flex gap-2 border-t bg-background p-4">
        {alVerDocumento && (
          <Button type="button" variant="outline" className="flex-1" onClick={alVerDocumento}>
            <Eye aria-hidden />
            Ver documento
          </Button>
        )}
        <Button type="button" className="flex-1" onClick={alCerrar}>
          Cerrar
        </Button>
      </footer>
    </>
  )
}

/** Los documentos del mismo contrato o pedido. Empiezan resumidos: la flecha los muestra o los esconde. */
function Relacionados({ relacionados, tipo, codigo, alAbrir }: { relacionados: readonly Documento[]; tipo: (id: Id) => string; codigo: (d: Documento) => string; alAbrir: (id: Id) => void }) {
  const [abierto, setAbierto] = useState(false)
  const Flecha = abierto ? ChevronUp : ChevronDown
  return (
    <section className="space-y-2.5">
      <button
        type="button"
        aria-expanded={abierto}
        disabled={relacionados.length === 0}
        onClick={() => setAbierto(!abierto)}
        className="flex w-full items-center gap-2 rounded-md text-left text-[11px] font-semibold tracking-wider text-muted-foreground uppercase focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none enabled:hover:text-foreground"
      >
        <Files className="size-3.5 text-primary" aria-hidden />
        <span className="flex-1">Principal y adjuntos ({relacionados.length})</span>
        {relacionados.length > 0 && <Flecha className="size-4" aria-hidden />}
      </button>
      {relacionados.length === 0 && <p className="rounded-lg border border-dashed bg-card px-3 py-3 text-sm text-muted-foreground">No tiene documento principal ni adjuntos.</p>}
      {abierto && relacionados.length > 0 && (
        <ul className="space-y-1.5">
          {relacionados.slice(0, 8).map((d) => (
            <li key={d.id}>
              <button
                type="button"
                onClick={() => alAbrir(d.id)}
                className="group flex w-full items-center gap-3 rounded-lg border bg-card px-3 py-2 text-left transition hover:border-primary/40 hover:bg-primary/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <FileText className="size-4 shrink-0 text-primary" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{d.titulo}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    <span className="font-mono">{codigo(d)}</span> · {tipo(d.tipoDocumentalId)}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden />
              </button>
            </li>
          ))}
          {relacionados.length > 8 && <li className="px-1 pt-1 text-xs text-muted-foreground">Y {relacionados.length - 8} más.</li>}
        </ul>
      )}
    </section>
  )
}
