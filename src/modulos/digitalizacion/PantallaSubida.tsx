/**
 * Subida a caja — vista por caja del estado de digitalización.
 *
 * Muestra las cajas que tienen documentos en curso de digitalización: cuántos están limpios, con avisos, con error o
 * pendientes, con una barra de progreso por caja. Las cajas con pendientes van primero. Desde cada caja se suben los
 * escaneos de una vez (el sistema los reparte por el código de barras del nombre del archivo) o de uno en uno.
 */
import { Box, CheckCircle2, ChevronDown, ChevronRight, Eye, Search, Upload, XCircle } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { EsqueletoFilas } from '@/components/comunes/EsqueletoFilas'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useConsulta } from '@/hooks/useConsulta'
import { normalizarTexto } from '@/lib/texto'
import { cn } from '@/lib/utils'
import {
  estadoDeCola,
  motivoNoPuedeSubirEscaneo,
  puedeEnviarseACalidad,
  puedeOperarDigitalizacion,
  resumirPaginas,
  type Documento,
  type EstadoCola,
  type Pagina,
} from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { colaGlobal, useProgresoCola } from './colaGlobal'
import { emparejarArchivos } from './emparejar'
import { InsigniaLimpieza } from './InsigniaLimpieza'

// ---------------------------------------------------------------- tipos locales

interface FilaDocumento {
  id: string
  codigoBarras: string
  titulo: string
  contenedor: string | null
  estadoCola: EstadoCola
  dudosas: number[]
  puedeEnviar: boolean
  documento: Documento
}

interface FilaCaja {
  id: string
  numero: string
  ubicacion: string
  gerencia: string
  documentos: FilaDocumento[]
  total: number
  listos: number
  conAvisos: number
  conError: number
  pendientes: number
}

type FiltroCajas = 'todas' | 'pendientes' | 'avisos' | 'error' | 'completas'

const OPCIONES_FILTRO: { valor: FiltroCajas; etiqueta: string }[] = [
  { valor: 'todas', etiqueta: 'Todas las cajas' },
  { valor: 'pendientes', etiqueta: 'Solo con pendientes' },
  { valor: 'avisos', etiqueta: 'Con avisos por revisar' },
  { valor: 'error', etiqueta: 'Con error' },
  { valor: 'completas', etiqueta: 'Completas' },
]

const esCompleta = (c: FilaCaja) => c.total > 0 && c.listos === c.total

function cumpleFiltro(c: FilaCaja, filtro: FiltroCajas): boolean {
  switch (filtro) {
    case 'pendientes':
      return c.pendientes > 0
    case 'avisos':
      return c.conAvisos > 0
    case 'error':
      return c.conError > 0
    case 'completas':
      return esCompleta(c)
    default:
      return true
  }
}

/** Con búsqueda: si lo escrito coincide con la caja, se ven todos sus documentos; si no, solo los que coinciden. */
function filtrarPorTexto(caja: FilaCaja, texto: string): FilaCaja | null {
  const palabras = normalizarTexto(texto).split(/\s+/).filter(Boolean)
  if (palabras.length === 0) return caja
  const coincide = (t: string) => {
    const n = normalizarTexto(t)
    return palabras.every((p) => n.includes(p))
  }
  if (coincide(`${caja.numero} ${caja.ubicacion} ${caja.gerencia}`)) return caja
  const docs = caja.documentos.filter((d) => coincide(`${d.codigoBarras} ${d.titulo} ${d.contenedor ?? ''}`))
  return docs.length > 0 ? { ...caja, documentos: docs } : null
}

// ---------------------------------------------------------------- pantalla

export function PantallaSubida() {
  const actor = useActor()
  const { gerencias } = useDatosComunes()
  const puedeOperar = puedeOperarDigitalizacion(actor)
  const [texto, setTexto] = useState('')
  const [filtro, setFiltro] = useState<FiltroCajas>('todas')

  const consultaDocs = useConsulta(
    () => listarTodo(servicios.documentos, { filtros: { estado: ['por_digitalizar', 'en_digitalizacion', 'en_calidad'] } }),
    'subida-docs',
  )
  const consultaCajas = useConsulta(() => listarTodo(servicios.cajas), 'subida-cajas')
  const consultaPaginas = useConsulta(() => listarTodo(servicios.paginas), 'subida-paginas')

  // Mientras la limpieza avanza en segundo plano, la pantalla se actualiza sola.
  const progreso = useProgresoCola()
  const primera = useRef(true)
  useEffect(() => {
    if (primera.current) {
      primera.current = false
      return
    }
    const t = setTimeout(() => {
      consultaDocs.reintentar()
      consultaPaginas.reintentar()
    }, 800)
    return () => clearTimeout(t)
  }, [progreso]) // eslint-disable-line react-hooks/exhaustive-deps

  const nombreGerencia = useMemo(() => {
    const m = new Map(gerencias.map((g) => [g.id, g.nombre]))
    return (id: string) => m.get(id) ?? id
  }, [gerencias])

  const filasCaja = useMemo((): FilaCaja[] => {
    if (!consultaDocs.datos || !consultaCajas.datos || !consultaPaginas.datos) return []

    const pagsPorDoc = new Map<string, Pagina[]>()
    for (const p of consultaPaginas.datos) {
      const lista = pagsPorDoc.get(p.documentoId) ?? []
      lista.push(p)
      pagsPorDoc.set(p.documentoId, lista)
    }

    const docsPorCaja = new Map<string, FilaDocumento[]>()
    for (const doc of consultaDocs.datos) {
      const cola = estadoDeCola(doc)
      if (!cola || !doc.cajaId) continue

      const paginas = pagsPorDoc.get(doc.id) ?? []
      const resumen = resumirPaginas(paginas)

      const fila: FilaDocumento = {
        id: doc.id,
        codigoBarras: doc.codigoBarras,
        titulo: doc.titulo,
        contenedor: doc.contenedor,
        estadoCola: cola,
        dudosas: resumen.dudosas.map((p) => p.numero),
        puedeEnviar: puedeEnviarseACalidad(doc),
        documento: doc,
      }

      const lista = docsPorCaja.get(doc.cajaId) ?? []
      lista.push(fila)
      docsPorCaja.set(doc.cajaId, lista)
    }

    return consultaCajas.datos
      .filter((c) => docsPorCaja.has(c.id))
      .map((c) => {
        const docs = docsPorCaja.get(c.id) ?? []
        return {
          id: c.id,
          numero: c.numero,
          ubicacion: c.ubicacion,
          gerencia: nombreGerencia(c.gerenciaId),
          documentos: docs,
          total: docs.length,
          listos: docs.filter((d) => d.estadoCola === 'limpio' || d.estadoCola === 'corregido_a_mano').length,
          conAvisos: docs.filter((d) => d.estadoCola === 'limpio_con_avisos').length,
          conError: docs.filter((d) => d.estadoCola === 'con_error').length,
          pendientes: docs.filter((d) => d.estadoCola === 'por_digitalizar' || d.estadoCola === 'limpiando').length,
        }
      })
      // Primero las que todavía tienen trabajo; las completas, al final.
      .sort((a, b) => Number(esCompleta(a)) - Number(esCompleta(b)) || a.numero.localeCompare(b.numero))
  }, [consultaDocs.datos, consultaCajas.datos, consultaPaginas.datos, nombreGerencia])

  const visibles = useMemo(
    () => filasCaja.filter((c) => cumpleFiltro(c, filtro)).map((c) => filtrarPorTexto(c, texto)).filter((c): c is FilaCaja => c !== null),
    [filasCaja, filtro, texto],
  )

  const error = consultaDocs.error ?? consultaCajas.error ?? consultaPaginas.error

  if (error) return <MensajeError error={error} />

  const cargando = !consultaDocs.datos || !consultaCajas.datos || !consultaPaginas.datos
  const completas = filasCaja.filter(esCompleta).length
  const conPendientes = filasCaja.filter((c) => c.pendientes > 0).length
  const conError = filasCaja.filter((c) => c.conError > 0).length
  const hayFiltros = texto.trim() !== '' || filtro !== 'todas'

  return (
    <div className="space-y-5">
      <EncabezadoPagina
        titulo="Subida a caja"
        descripcion="Las cajas con documentos en digitalización. Sube los escaneos de cada caja y mira cuánto falta."
      />

      {cargando ? (
        <EsqueletoFilas filas={4} />
      ) : filasCaja.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay cajas con documentos en digitalización.</p>
      ) : (
        <>
          {/* Resumen */}
          <div className="grid gap-3 sm:grid-cols-4">
            <Resumen valor={filasCaja.length} etiqueta="cajas en total" />
            <Resumen valor={conPendientes} etiqueta="con pendientes" tono="gris" />
            <Resumen valor={completas} etiqueta="completas" tono="verde" />
            <Resumen valor={conError} etiqueta="con error" tono="rojo" />
          </div>

          {/* Buscar y filtrar */}
          <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
            <div className="min-w-60 flex-1 space-y-1.5">
              <label htmlFor="subida-buscar" className="text-sm font-medium">
                Buscar
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
                <Input id="subida-buscar" type="search" className="pl-8" placeholder="Caja, código de barras, título o contenedor…" value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="off" />
              </div>
            </div>
            <div className="w-56 space-y-1.5">
              <label htmlFor="subida-filtro" className="text-sm font-medium">
                Mostrar
              </label>
              <Select value={filtro} onValueChange={(v) => setFiltro(v as FiltroCajas)}>
                <SelectTrigger id="subida-filtro" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {OPCIONES_FILTRO.map((o) => (
                    <SelectItem key={o.valor} value={o.valor}>
                      {o.etiqueta}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {hayFiltros && (
              <Button
                variant="ghost"
                onClick={() => {
                  setTexto('')
                  setFiltro('todas')
                }}
              >
                Limpiar
              </Button>
            )}
          </div>

          {visibles.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Ninguna caja coincide con la búsqueda o el filtro.</p>
          ) : (
            <div className="space-y-3">
              {visibles.map((caja) => (
                <TarjetaCaja
                  key={caja.id}
                  caja={caja}
                  abiertaDeEntrada={!esCompleta(caja) || texto.trim() !== ''}
                  puedeOperar={puedeOperar}
                  actor={actor}
                  onEnviado={() => {
                    void consultaDocs.reintentar()
                    toast.success('Documento enviado a Calidad.')
                  }}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Resumen({ valor, etiqueta, tono }: { valor: number; etiqueta: string; tono?: 'verde' | 'rojo' | 'gris' }) {
  return (
    <div className="rounded-xl border bg-card px-4 py-3">
      <p className={cn('text-2xl font-semibold tabular-nums', tono === 'verde' && 'text-green-700', tono === 'rojo' && valor > 0 && 'text-destructive')}>{valor}</p>
      <p className="text-sm text-muted-foreground">{etiqueta}</p>
    </div>
  )
}

// ---------------------------------------------------------------- tarjeta por caja

function TarjetaCaja({
  caja,
  abiertaDeEntrada,
  puedeOperar,
  actor,
  onEnviado,
}: {
  caja: FilaCaja
  abiertaDeEntrada: boolean
  puedeOperar: boolean
  actor: ReturnType<typeof useActor>
  onEnviado: () => void
}) {
  const [abierta, setAbierta] = useState(abiertaDeEntrada)
  // Si cambia la búsqueda, la tarjeta se abre o se cierra según corresponda.
  useEffect(() => setAbierta(abiertaDeEntrada), [abiertaDeEntrada])
  const completa = esCompleta(caja)
  const hayError = caja.conError > 0
  const hechos = caja.listos + caja.conAvisos
  const porcentaje = (n: number) => `${caja.total === 0 ? 0 : (n / caja.total) * 100}%`
  const inputVarios = useRef<HTMLInputElement>(null)
  const inputUno = useRef<HTMLInputElement>(null)
  const filaElegida = useRef<FilaDocumento | null>(null)

  function subirVarios(archivos: File[]) {
    if (archivos.length === 0) return
    const { aceptados, rechazados } = emparejarArchivos(archivos, caja.documentos.map((d) => d.documento), actor)
    for (const { documento, archivos: delDocumento } of aceptados) colaGlobal.encolarEscaneo(documento.id, delDocumento, actor)
    if (aceptados.length > 0) toast.success(`${aceptados.length} ${aceptados.length === 1 ? 'documento en cola' : 'documentos en cola'}. Se limpian solos.`)
    if (rechazados.length > 0) {
      const primero = rechazados[0]
      toast.warning(`${rechazados.length} ${rechazados.length === 1 ? 'archivo no se pudo asignar' : 'archivos no se pudieron asignar'}${primero ? `: ${primero.nombre} — ${primero.motivo}` : ''}`)
    }
  }

  function subirUno(archivos: File[]) {
    const fila = filaElegida.current
    if (!fila || archivos.length === 0) return
    const motivo = motivoNoPuedeSubirEscaneo(fila.documento, actor)
    if (motivo) return toast.error(motivo)
    const hayPdf = archivos.some((a) => /\.pdf$/i.test(a.name) || a.type === 'application/pdf')
    if (hayPdf && archivos.length > 1) return toast.error('Sube un solo PDF, o varias imágenes, no las dos cosas.')
    colaGlobal.encolarEscaneo(fila.id, archivos, actor)
    toast.success(`${fila.codigoBarras}: en cola. Se limpia solo.`)
  }

  // Los documentos de la caja agrupados por contenedor, en el orden en que aparecen.
  const grupos = useMemo(() => {
    const m = new Map<string, FilaDocumento[]>()
    for (const d of caja.documentos) {
      const clave = d.contenedor ?? 'Sin contenedor'
      m.set(clave, [...(m.get(clave) ?? []), d])
    }
    return [...m.entries()]
  }, [caja.documentos])

  return (
    <section className="rounded-xl border bg-card" aria-label={`Caja ${caja.numero}`}>
      <div className="flex flex-wrap items-center gap-3 p-4">
        <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-expanded={abierta} onClick={() => setAbierta((a) => !a)}>
          {abierta ? <ChevronDown className="size-4 shrink-0" aria-hidden /> : <ChevronRight className="size-4 shrink-0" aria-hidden />}
          <Box className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0">
            <span className="font-semibold">Caja {caja.numero}</span>
            <span className="ml-2 text-sm text-muted-foreground">
              {caja.ubicacion} · {caja.gerencia}
            </span>
          </span>
        </button>

        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1 text-sm">
            {completa ? (
              <span className="flex items-center gap-1 font-medium text-green-700">
                <CheckCircle2 className="size-4" aria-hidden />
                Completa
              </span>
            ) : hayError ? (
              <span className="flex items-center gap-1 font-medium text-destructive">
                <XCircle className="size-4" aria-hidden />
                Con error
              </span>
            ) : (
              <span className="text-muted-foreground tabular-nums">
                {hechos} de {caja.total} listos
              </span>
            )}
          </span>
          {puedeOperar && caja.pendientes > 0 && (
            <>
              <Button size="sm" onClick={() => inputVarios.current?.click()}>
                <Upload aria-hidden />
                Subir escaneos de esta caja
              </Button>
              <input
                ref={inputVarios}
                type="file"
                multiple
                accept="application/pdf,image/png,image/jpeg,image/tiff,.pdf,.png,.jpg,.jpeg,.tif,.tiff"
                className="sr-only"
                tabIndex={-1}
                aria-label={`Elegir los escaneos de la caja ${caja.numero}`}
                onChange={(e) => {
                  subirVarios([...(e.target.files ?? [])])
                  e.target.value = ''
                }}
              />
            </>
          )}
        </div>
      </div>

      {/* Barra de progreso: verde = limpio, amarillo = revisar, rojo = con error, gris = pendiente. */}
      <div className="px-4 pb-4">
        <div
          role="img"
          aria-label={`${caja.listos} limpios, ${caja.conAvisos} con avisos, ${caja.conError} con error y ${caja.pendientes} pendientes, de ${caja.total}`}
          className="flex h-2 overflow-hidden rounded-full bg-muted"
        >
          <span className="bg-green-600" style={{ width: porcentaje(caja.listos) }} />
          <span className="bg-amber-400" style={{ width: porcentaje(caja.conAvisos) }} />
          <span className="bg-red-600" style={{ width: porcentaje(caja.conError) }} />
        </div>
        <div className="mt-1.5 flex flex-wrap gap-x-4 text-xs text-muted-foreground">
          <span className="font-medium text-green-700">{caja.listos} limpios</span>
          {caja.conAvisos > 0 && <span className="font-medium text-amber-700">{caja.conAvisos} con avisos</span>}
          {caja.conError > 0 && <span className="font-medium text-destructive">{caja.conError} con error</span>}
          {caja.pendientes > 0 && <span className="font-medium">{caja.pendientes} pendientes</span>}
        </div>
      </div>

      {abierta && (
        <div className="border-t">
          <input
            ref={inputUno}
            type="file"
            multiple
            accept="application/pdf,image/png,image/jpeg,image/tiff,.pdf,.png,.jpg,.jpeg,.tif,.tiff"
            className="sr-only"
            tabIndex={-1}
            aria-label="Elegir el escaneo del documento"
            onChange={(e) => {
              subirUno([...(e.target.files ?? [])])
              e.target.value = ''
            }}
          />
          {grupos.map(([contenedor, docs]) => (
            <div key={contenedor}>
              <p className="bg-muted/40 px-4 py-1.5 text-xs font-medium text-muted-foreground">
                {contenedor} · {docs.length} {docs.length === 1 ? 'documento' : 'documentos'}
              </p>
              <ul>
                {docs.map((fila) => (
                  <li key={fila.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-4 py-2 text-sm first:border-t-0">
                    <span className="w-24 shrink-0 font-medium tabular-nums">{fila.codigoBarras}</span>
                    <span className="min-w-0 flex-1 truncate" title={fila.titulo}>
                      {fila.titulo}
                    </span>
                    <InsigniaLimpieza estado={fila.estadoCola} dudosas={fila.dudosas} />
                    <FilaAcciones
                      fila={fila}
                      puedeOperar={puedeOperar}
                      actor={actor}
                      onEnviado={onEnviado}
                      alSubir={() => {
                        filaElegida.current = fila
                        inputUno.current?.click()
                      }}
                    />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function FilaAcciones({
  fila,
  puedeOperar,
  actor,
  onEnviado,
  alSubir,
}: {
  fila: FilaDocumento
  puedeOperar: boolean
  actor: ReturnType<typeof useActor>
  onEnviado: () => void
  alSubir: () => void
}) {
  const hayPaginas = fila.estadoCola !== 'por_digitalizar'

  async function enviar() {
    try {
      await servicios.digitalizacion.enviarACalidad(fila.id, actor)
      onEnviado()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo enviar a Calidad.')
    }
  }

  return (
    <div className="flex min-w-36 items-center justify-end gap-2">
      {hayPaginas && (
        <Button asChild variant="ghost" size="sm">
          <Link to={rutaDe({ pantallaId: 'limpieza', filtros: { documento: fila.id } })}>
            <Eye aria-hidden />
            Ver
          </Link>
        </Button>
      )}
      {puedeOperar && fila.puedeEnviar && (
        <Button size="sm" onClick={() => void enviar()}>
          Enviar a Calidad
        </Button>
      )}
      {!hayPaginas && puedeOperar && (
        <Button variant="outline" size="sm" onClick={alSubir}>
          <Upload aria-hidden />
          Subir escaneo
        </Button>
      )}
    </div>
  )
}
