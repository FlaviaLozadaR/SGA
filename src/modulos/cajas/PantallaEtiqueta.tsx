import JsBarcode from 'jsbarcode'
import { Printer, Tag } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { EsqueletoFilas } from '@/components/comunes/EsqueletoFilas'
import { SelectorCaja } from '@/components/comunes/SelectorCaja'
import { SelectorDocumento } from '@/components/comunes/SelectorDocumento'
import { SelectorSolicitud } from '@/components/comunes/SelectorSolicitud'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useConsulta } from '@/hooks/useConsulta'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { claveDeCocido, ETIQUETAS_ESTADO_CONTENEDOR, type VistaPreviaDeContenedor } from '@/modelo'
import type { CocidoPedido } from '@/servicios'
import { useActor } from '@/sesion/sesion'
import {
  etiquetasAImprimir,
  etiquetasDeLosDocumentos,
  familiaDelDocumento,
  impresionesDe,
  leerSeleccion,
  resumirEtiquetas,
  seleccionPorOmision,
  totalDeEtiquetas,
  type SeleccionDeEtiquetas,
} from '../documentos/etiquetasDeSolicitud'
import { PanelDeSeleccionDeEtiquetas } from '../documentos/SeleccionDeEtiquetas'
import { listarCocidos } from './cocidos'

type TipoEtiqueta = 'documento' | 'solicitud' | 'caja' | 'contenedor'

/** Las etiquetas de documento van en papel de 60 x 34 mm; la de caja es más grande. */
const TAMANO_POR_DEFECTO: Record<TipoEtiqueta, { ancho: number; alto: number }> = {
  documento: { ancho: 60, alto: 34 },
  solicitud: { ancho: 60, alto: 34 },
  caja: { ancho: 100, alto: 50 },
  contenedor: { ancho: 60, alto: 34 },
}

/** Medidas de papel de uso real; «Otro» deja escribirlas. */
const TAMANOS = [
  { id: '60x34', etiqueta: 'Documento o cocido · 60 × 34 mm', ancho: 60, alto: 34 },
  { id: '100x50', etiqueta: 'Caja · 100 × 50 mm', ancho: 100, alto: 50 },
] as const

const LIMITES = { anchoMin: 40, anchoMax: 200, altoMin: 25, altoMax: 150 }

/** Lo que se pide elegir, con su artículo, para decir qué falta. */
const QUE_ELEGIR: Record<TipoEtiqueta, string> = { documento: 'un documento', solicitud: 'una solicitud', caja: 'una caja', contenedor: 'una caja y su cocido' }

export function PantallaEtiqueta() {
  const { gerencias } = useDatosComunes()
  const actor = useActor()
  const [params] = useSearchParams()

  const paramDoc = params.get('documento')
  const paramSol = params.get('solicitud')
  const paramCaja = params.get('caja')
  const paramCocido = params.get('cocido')
  const paramEnCaja = params.get('enCaja')
  const paramFamilia = params.get('familia') === '1'

  const [tipo, setTipo] = useState<TipoEtiqueta>(() =>
    paramSol ? 'solicitud' : paramCocido ? 'contenedor' : paramCaja ? 'caja' : 'documento',
  )
  // El cocido que se imprime: la caja (id interno) y su texto, por ejemplo «Cocido 03».
  const [cajaDelCocido, setCajaDelCocido] = useState('')
  const [textoCocido, setTextoCocido] = useState(() => paramCocido ?? '')
  const [version, setVersion] = useState(0)
  // Qué se imprime de una solicitud: lo que la persona marque o, si no ha marcado nada, lo que trae la dirección o lo que falta.
  const [seleccionElegida, setSeleccionElegida] = useState<SeleccionDeEtiquetas | null>(null)
  // Un documento con adjuntos: imprimir también las etiquetas de su familia.
  const [conFamilia, setConFamilia] = useState(paramFamilia)
  const [codigo, setCodigo] = useState(() => paramDoc ?? paramCaja ?? '')
  const [codigoSolicitud, setCodigoSolicitud] = useState(() => paramSol ?? '')
  // Si la persona no cambia las medidas, se usan las del tipo de etiqueta.
  const [medidas, setMedidas] = useState<{ ancho: number; alto: number } | null>(null)
  const [otroTamano, setOtroTamano] = useState(false)
  // Después de abrir la impresión se pregunta si salió bien: solo entonces las etiquetas quedan como impresas.
  const [preguntando, setPreguntando] = useState(false)
  const [guardando, setGuardando] = useState(false)
  // Las etiquetas que la persona quitó de la impresión (por su clave: «documento:id», «cocido:clave», «caja:id»).
  const [desmarcadas, setDesmarcadas] = useState<ReadonlySet<string>>(new Set())
  const anchoMm = medidas?.ancho ?? TAMANO_POR_DEFECTO[tipo].ancho
  const altoMm = medidas?.alto ?? TAMANO_POR_DEFECTO[tipo].alto
  const tamanoElegido = otroTamano ? 'otro' : (TAMANOS.find((t) => t.ancho === anchoMm && t.alto === altoMm)?.id ?? 'otro')
  const medidasValidas = anchoMm >= LIMITES.anchoMin && anchoMm <= LIMITES.anchoMax && altoMm >= LIMITES.altoMin && altoMm <= LIMITES.altoMax

  const consultaDocs = useConsulta(() => listarTodo(servicios.documentos), 'docs-etiqueta')
  const consultaCajas = useConsulta(() => listarTodo(servicios.cajas), 'cajas-etiqueta')
  const consultaSolicitudes = useConsulta(() => listarTodo(servicios.solicitudes), 'solicitudes-etiqueta')
  const consultaCocidos = useConsulta(() => listarTodo(servicios.contenedores), `contenedores-etiqueta:${version}`)
  // Lo que ya se imprimió sale de la bitácora: los eventos «Imprimió etiqueta».
  const consultaImpresiones = useConsulta(
    async () => impresionesDe(await listarTodo(servicios.historial, { filtros: { accion: 'Imprimió etiqueta' } })),
    `impresiones-etiqueta:${version}`,
  )
  const impresiones = useMemo(() => consultaImpresiones.datos ?? new Map<string, string>(), [consultaImpresiones.datos])

  // Si se llegó con «cocido» y «enCaja» en la dirección (botón «Imprimir etiqueta del cocido»), se elige la caja por su número.
  useEffect(() => {
    if (paramEnCaja && !cajaDelCocido && consultaCajas.datos) {
      const caja = consultaCajas.datos.find((c) => c.numero === paramEnCaja)
      if (caja) setCajaDelCocido(caja.id)
    }
  }, [paramEnCaja, cajaDelCocido, consultaCajas.datos])

  const nombreGerencia = useMemo(() => {
    const m = new Map(gerencias.map((g) => [g.id, g.nombre]))
    return (id: string) => m.get(id) ?? id
  }, [gerencias])

  const documento = useMemo(
    () =>
      tipo === 'documento'
        ? (consultaDocs.datos ?? []).find((d) => d.codigoBarras === codigo || d.id === codigo)
        : undefined,
    [consultaDocs.datos, codigo, tipo],
  )

  const caja = useMemo(
    () =>
      tipo === 'caja'
        ? (consultaCajas.datos ?? []).find((c) => c.numero === codigo || c.id === codigo)
        : undefined,
    [consultaCajas.datos, codigo, tipo],
  )

  const solicitud = useMemo(
    () =>
      tipo === 'solicitud'
        ? (consultaSolicitudes.datos ?? []).find((s) => s.codigoGenerico === codigoSolicitud || s.id === codigoSolicitud)
        : undefined,
    [consultaSolicitudes.datos, codigoSolicitud, tipo],
  )

  // Todo lo que tiene una solicitud para etiquetar: sus documentos (cada adjunto después de su principal), su cocido y su caja.
  const etiquetasDeLaSolicitud = useMemo(
    () => etiquetasDeLosDocumentos(solicitud ? (consultaDocs.datos ?? []).filter((d) => d.solicitudId === solicitud.id) : []),
    [consultaDocs.datos, solicitud],
  )
  const registrosDeCocidos = useMemo(() => consultaCocidos.datos ?? [], [consultaCocidos.datos])
  const resumenDeLaSolicitud = useMemo(
    () => resumirEtiquetas(etiquetasDeLaSolicitud, registrosDeCocidos, impresiones),
    [etiquetasDeLaSolicitud, registrosDeCocidos, impresiones],
  )
  const seleccion = seleccionElegida ?? leerSeleccion(params) ?? seleccionPorOmision(resumenDeLaSolicitud)
  const aImprimir = useMemo(
    () => etiquetasAImprimir(etiquetasDeLaSolicitud, seleccion, registrosDeCocidos, impresiones),
    [etiquetasDeLaSolicitud, seleccion, registrosDeCocidos, impresiones],
  )
  const docsDeStolicitud = aImprimir.documentos
  const cajasDeLaSolicitud = useMemo(
    () => aImprimir.cajas.map((id) => (consultaCajas.datos ?? []).find((c) => c.id === id)).filter((c): c is NonNullable<typeof c> => c !== undefined),
    [aImprimir.cajas, consultaCajas.datos],
  )

  // Los cocidos que se imprimen: el elegido o, en una solicitud, los marcados.
  const pedidosDeCocidos = useMemo<CocidoPedido[]>(() => {
    if (tipo === 'contenedor') return cajaDelCocido && textoCocido ? [{ cajaId: cajaDelCocido, texto: textoCocido }] : []
    return tipo === 'solicitud' ? aImprimir.cocidos : []
  }, [tipo, cajaDelCocido, textoCocido, aImprimir.cocidos])

  // Un documento con adjuntos: ¿imprimir también a su familia (el principal y todos los adjuntos)?
  const familiaDelDoc = useMemo(
    () => (documento ? familiaDelDocumento(documento, consultaDocs.datos ?? []) : []),
    [documento, consultaDocs.datos],
  )
  const clavePedidos = pedidosDeCocidos.map((p) => claveDeCocido(p.cajaId, p.texto)).join(';')
  const consultaPrevias = useConsulta(
    () => (pedidosDeCocidos.length > 0 ? servicios.contenedores.previsualizar(pedidosDeCocidos) : Promise.resolve([])),
    `previas-cocidos:${clavePedidos}:${version}`,
  )
  const previas = consultaPrevias.datos ?? []
  const cocidosDeLaCaja = useMemo(
    () => listarCocidos(consultaCajas.datos ?? [], consultaDocs.datos ?? [], consultaCocidos.datos ?? []).filter((c) => c.cajaId === cajaDelCocido),
    [consultaCajas.datos, consultaDocs.datos, consultaCocidos.datos, cajaDelCocido],
  )

  const haySeleccion =
    tipo === 'documento'
      ? !!documento
      : tipo === 'solicitud'
        ? !!solicitud && totalDeEtiquetas(aImprimir) > 0
        : tipo === 'contenedor'
          ? previas.length > 0
          : !!caja

  const marcada = (clave: string) => !desmarcadas.has(clave)

  /** Abre la impresión. Las etiquetas no se dan por impresas todavía: puede que la persona la cancele. */
  function imprimir() {
    window.print()
    setPreguntando(true)
  }

  /** La persona confirmó que sí se imprimieron: se anotan en la bitácora y los cocidos reciben su código. */
  async function registrarImpresion() {
    setGuardando(true)
    try {
      await anotarImpresion()
      toast.success('Las etiquetas quedaron registradas como impresas.')
      setPreguntando(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo registrar la impresión.')
    } finally {
      setGuardando(false)
    }
  }

  async function anotarImpresion() {
    if (tipo === 'documento' && documento) {
      await Promise.all(documentosAImprimir.filter((d) => marcada(`documento:${d.id}`)).map((d) => servicios.documentos.imprimirEtiqueta(d.id, actor)))
    } else if (tipo === 'solicitud' && totalDeEtiquetas(aImprimir) > 0) {
      await Promise.all(docsDeStolicitud.filter((d) => marcada(`documento:${d.id}`)).map((d) => servicios.documentos.imprimirEtiqueta(d.id, actor)))
      // Los cocidos que todavía no tenían código lo reciben ahora, en el mismo orden en que se ve en la vista previa.
      const cocidosMarcados = pedidosDeCocidos.filter((p) => marcada(`cocido:${claveDeCocido(p.cajaId, p.texto)}`))
      if (cocidosMarcados.length > 0) await servicios.contenedores.imprimirEtiquetas(cocidosMarcados, actor)
      await Promise.all(cajasDeLaSolicitud.filter((c) => marcada(`caja:${c.id}`)).map((c) => servicios.cajas.imprimirEtiqueta(c.id, actor)))
    } else if (tipo === 'contenedor' && pedidosDeCocidos.length > 0) {
      await servicios.contenedores.imprimirEtiquetas(pedidosDeCocidos, actor)
    } else if (tipo === 'caja' && caja) {
      await servicios.cajas.imprimirEtiqueta(caja.id, actor)
    }
    setVersion((v) => v + 1)
  }

  const numeroDeCaja = (cajaId: string | null) => (cajaId ? (consultaCajas.datos ?? []).find((c) => c.id === cajaId)?.numero ?? '' : '')

  const documentosAImprimir =
    tipo === 'documento' ? (documento ? (conFamilia && familiaDelDoc.length > 1 ? familiaDelDoc : [documento]) : []) : tipo === 'solicitud' ? docsDeStolicitud : []
  const cajaPorId = (cajaId: string) => (consultaCajas.datos ?? []).find((c) => c.id === cajaId)
  // Cada etiqueta con su clave: en la vista previa se puede marcar cuáles se imprimen y cuáles no.
  const items: { clave: string; nodo: ReactNode }[] = [
    ...(tipo === 'caja' && caja ? [{ clave: `caja:${caja.id}`, nodo: <EtiquetaCaja caja={caja} gerencia={nombreGerencia(caja.gerenciaId)} anchoMm={anchoMm} altoMm={altoMm} /> }] : []),
    ...documentosAImprimir.map((d) => ({
      clave: `documento:${d.id}`,
      nodo: <EtiquetaDocumento documento={d} gerencia={nombreGerencia(d.gerenciaId)} caja={numeroDeCaja(d.cajaId)} anchoMm={anchoMm} altoMm={altoMm} />,
    })),
    ...(tipo === 'contenedor' || tipo === 'solicitud'
      ? previas.map((vista) => {
          const cajaDe = cajaPorId(vista.cajaId)
          return {
            clave: `cocido:${claveDeCocido(vista.cajaId, vista.texto)}`,
            nodo: <EtiquetaContenedor vista={vista} numeroCaja={cajaDe?.numero ?? ''} gerencia={cajaDe ? nombreGerencia(cajaDe.gerenciaId) : ''} anchoMm={anchoMm} altoMm={altoMm} />,
          }
        })
      : []),
    ...(tipo === 'solicitud'
      ? cajasDeLaSolicitud.map((c) => ({ clave: `caja:${c.id}`, nodo: <EtiquetaCajaChica caja={c} gerencia={nombreGerencia(c.gerenciaId)} anchoMm={anchoMm} altoMm={altoMm} /> }))
      : []),
  ]
  const marcadas = items.filter((i) => marcada(i.clave))
  const puedeImprimir = haySeleccion && medidasValidas && marcadas.length > 0
  const motivoSinImprimir = !haySeleccion
    ? `Elige ${QUE_ELEGIR[tipo]} para poder imprimir.`
    : !medidasValidas
      ? 'Las medidas del papel están fuera de lo permitido.'
      : marcadas.length === 0
        ? 'Marca al menos una etiqueta para imprimir.'
        : null

  // Si cambia lo elegido, vuelven a marcarse todas.
  useEffect(() => {
    setDesmarcadas(new Set())
  }, [tipo, codigo, codigoSolicitud, cajaDelCocido, textoCocido, seleccionElegida, conFamilia])

  function alternar(clave: string, marcar: boolean) {
    setDesmarcadas((actual) => {
      const nuevo = new Set(actual)
      if (marcar) nuevo.delete(clave)
      else nuevo.add(clave)
      return nuevo
    })
  }

  function cambiarTipo(nuevoTipo: TipoEtiqueta) {
    setTipo(nuevoTipo)
    setMedidas(null)
    setOtroTamano(false)
    setCodigo('')
    setCodigoSolicitud('')
    setCajaDelCocido('')
    setTextoCocido('')
    setSeleccionElegida(null)
    setConFamilia(false)
  }

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <EncabezadoPagina
          titulo="Etiqueta"
          descripcion="Vista previa e impresión de etiquetas con código de barras."
          acciones={
            <Button onClick={() => void imprimir()} disabled={!puedeImprimir} title={motivoSinImprimir ?? undefined}>
              <Printer className="size-4" aria-hidden />
              Imprimir
            </Button>
          }
        />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2 print:hidden">
        {/* Configuración */}
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Tag className="size-4" />
              Configuración
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="tipo-etiqueta">Tipo</Label>
              <Select value={tipo} onValueChange={(v) => cambiarTipo(v as TipoEtiqueta)}>
                <SelectTrigger id="tipo-etiqueta">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="documento">Documento</SelectItem>
                  <SelectItem value="solicitud">Solicitud completa</SelectItem>
                  <SelectItem value="caja">Caja</SelectItem>
                  <SelectItem value="contenedor">Contenedor (cocido)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {tipo === 'documento' && (
              <div className="space-y-1">
                <Label htmlFor="codigo-barras-buscar">Código de barras del documento</Label>
                {!consultaDocs.datos ? (
                  <EsqueletoFilas filas={1} />
                ) : (
                  <SelectorDocumento id="codigo-barras-buscar" documentos={consultaDocs.datos} valor={codigo} alCambiar={setCodigo} />
                )}
              </div>
            )}

            {tipo === 'documento' && documento && familiaDelDoc.length > 1 && (
              <label className="flex items-start gap-2 text-sm">
                <Checkbox checked={conFamilia} onCheckedChange={(v) => setConFamilia(v === true)} className="mt-0.5" />
                <span>
                  Imprimir también el principal y todos sus adjuntos
                  <span className="block text-xs text-muted-foreground">{familiaDelDoc.length} documentos en total.</span>
                </span>
              </label>
            )}

            {tipo === 'solicitud' && (
              <div className="space-y-1">
                <Label htmlFor="solicitud-buscar">Solicitud</Label>
                {!consultaSolicitudes.datos ? (
                  <EsqueletoFilas filas={1} />
                ) : (
                  <SelectorSolicitud
                    id="solicitud-buscar"
                    solicitudes={consultaSolicitudes.datos}
                    nombreGerencia={nombreGerencia}
                    valor={solicitud?.codigoGenerico ?? codigoSolicitud}
                    alCambiar={setCodigoSolicitud}
                  />
                )}
                {solicitud && (
                  <PanelDeSeleccionDeEtiquetas resumen={resumenDeLaSolicitud} seleccion={seleccion} alCambiar={setSeleccionElegida} aImprimir={aImprimir} />
                )}
              </div>
            )}

            {tipo === 'contenedor' && (
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label htmlFor="caja-del-cocido">Caja del cocido</Label>
                  {!consultaCajas.datos ? (
                    <EsqueletoFilas filas={1} />
                  ) : (
                    <SelectorCaja
                      id="caja-del-cocido"
                      cajas={consultaCajas.datos}
                      nombreGerencia={nombreGerencia}
                      valor={cajaDelCocido}
                      alCambiar={(id) => {
                        setCajaDelCocido(id)
                        setTextoCocido('')
                      }}
                    />
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="cocido-a-imprimir">Cocido</Label>
                  <Select value={textoCocido} onValueChange={setTextoCocido} disabled={!cajaDelCocido}>
                    <SelectTrigger id="cocido-a-imprimir">
                      <SelectValue placeholder={cajaDelCocido ? 'Elige el cocido' : 'Elige primero la caja'} />
                    </SelectTrigger>
                    <SelectContent>
                      {cocidosDeLaCaja.map((c) => (
                        <SelectItem key={c.clave} value={c.texto}>
                          {c.texto} · {c.codigo ?? 'sin código todavía'} · {c.documentos} {c.documentos === 1 ? 'documento' : 'documentos'}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {cajaDelCocido && cocidosDeLaCaja.length === 0 && <p className="text-xs text-muted-foreground">Esta caja todavía no tiene cocidos con documentos.</p>}
                  <p className="text-xs text-muted-foreground">El código del cocido lo asigna el sistema la primera vez que se imprime su etiqueta.</p>
                </div>
              </div>
            )}

            {tipo === 'caja' && (
              <div className="space-y-1">
                <Label htmlFor="numero-caja-buscar">Número de caja</Label>
                {!consultaCajas.datos ? (
                  <EsqueletoFilas filas={1} />
                ) : (
                  <SelectorCaja
                    id="numero-caja-buscar"
                    cajas={consultaCajas.datos}
                    nombreGerencia={nombreGerencia}
                    valor={caja?.id ?? ''}
                    alCambiar={setCodigo}
                  />
                )}
              </div>
            )}

            <div className="space-y-1">
              <Label htmlFor="tamano-etiqueta">Tamaño del papel</Label>
              <Select
                value={tamanoElegido}
                onValueChange={(v) => {
                  if (v === 'otro') {
                    setOtroTamano(true)
                    setMedidas({ ancho: anchoMm, alto: altoMm })
                    return
                  }
                  const t = TAMANOS.find((x) => x.id === v)
                  if (t) {
                    setOtroTamano(false)
                    setMedidas({ ancho: t.ancho, alto: t.alto })
                  }
                }}
              >
                <SelectTrigger id="tamano-etiqueta">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TAMANOS.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.etiqueta}
                    </SelectItem>
                  ))}
                  <SelectItem value="otro">Otro tamaño…</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {tamanoElegido === 'otro' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="ancho-mm">Ancho (mm)</Label>
                <Input
                  id="ancho-mm"
                  type="number"
                  min={40}
                  max={200}
                  value={anchoMm}
                  onChange={(e) => setMedidas({ ancho: Number(e.target.value), alto: altoMm })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="alto-mm">Alto (mm)</Label>
                <Input
                  id="alto-mm"
                  type="number"
                  min={25}
                  max={150}
                  value={altoMm}
                  onChange={(e) => setMedidas({ ancho: anchoMm, alto: Number(e.target.value) })}
                />
              </div>
              {!medidasValidas && (
                <p className="col-span-2 text-xs text-destructive" role="alert">
                  El ancho va de {LIMITES.anchoMin} a {LIMITES.anchoMax} mm y el alto de {LIMITES.altoMin} a {LIMITES.altoMax} mm.
                </p>
              )}
            </div>
            )}
          </CardContent>
        </Card>

        {/* Vista previa en pantalla */}
        <Card className="min-w-0">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-semibold">Vista previa</CardTitle>
              {items.length > 1 && (
                <p className="mt-1 text-xs text-muted-foreground" aria-live="polite">
                  {marcadas.length} de {items.length} etiquetas se imprimen.{' '}
                  <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => setDesmarcadas(new Set())}>
                    Marcar todas
                  </button>
                  {' · '}
                  <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => setDesmarcadas(new Set(items.map((i) => i.clave)))}>
                    Quitar todas
                  </button>
                </p>
              )}
            </div>
            {haySeleccion && (
              <Button onClick={() => void imprimir()} disabled={!puedeImprimir} title={motivoSinImprimir ?? undefined}>
                <Printer className="size-4" aria-hidden />
                Imprimir{items.length > 1 ? ` (${marcadas.length})` : ''}
              </Button>
            )}
          </CardHeader>
          <CardContent className="max-h-[70vh] min-h-32 overflow-y-auto">
            {!haySeleccion ? (
              <div className="flex w-full flex-col items-center gap-3 py-4">
                {/* Una etiqueta de ejemplo, en gris, con las proporciones del papel elegido. */}
                <div
                  className="flex w-full max-w-xs flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed bg-muted/30 p-3"
                  style={{ aspectRatio: `${anchoMm} / ${altoMm}` }}
                  aria-hidden
                >
                  <div className="h-3 w-3/4 rounded-sm bg-muted-foreground/25" />
                  <div className="h-8 w-full rounded-sm bg-muted-foreground/20" />
                  <div className="h-2 w-1/2 rounded-sm bg-muted-foreground/25" />
                </div>
                <p className="text-center text-sm text-muted-foreground">
                  Elige {QUE_ELEGIR[tipo]} para ver aquí su etiqueta. Papel de {anchoMm} × {altoMm} mm.
                </p>
              </div>
            ) : (
              <ul className="flex flex-col items-center gap-4">
                {items.map((i) => (
                  <li key={i.clave} className="flex flex-col items-center gap-1.5">
                    {items.length > 1 && (
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                        <Checkbox checked={marcada(i.clave)} onCheckedChange={(v) => alternar(i.clave, v === true)} />
                        Imprimir esta etiqueta
                      </label>
                    )}
                    <div className={marcada(i.clave) ? '' : 'opacity-40'}>{i.nodo}</div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={preguntando} onOpenChange={(abierto) => !abierto && !guardando && setPreguntando(false)}>
        <DialogContent className="print:hidden">
          <DialogHeader>
            <DialogTitle>¿Se imprimieron las etiquetas?</DialogTitle>
            <DialogDescription>
              Si las imprimiste, las dejo registradas como impresas. Si cancelaste la impresión o algo salió mal, no las marco y puedes imprimirlas de nuevo.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPreguntando(false)} disabled={guardando}>
              No, no se imprimieron
            </Button>
            <Button type="button" onClick={() => void registrarImpresion()} disabled={guardando}>
              Sí, se imprimieron
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Versión de impresión */}
      {puedeImprimir && (
        <div className="hidden print:block">
          {/* Una etiqueta por hoja, del tamaño del papel de la impresora de etiquetas. */}
          <style>{`@page { size: ${anchoMm}mm ${altoMm}mm; margin: 0; }`}</style>
          {marcadas.map((i) => (
            <Fragment key={i.clave}>{i.nodo}</Fragment>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------- Componentes de etiqueta ----------

interface PropsEtiquetaDoc {
  documento: { codigoBarras: string; titulo: string; gerenciaId: string; cajaId: string | null; contenedor: string | null }
  gerencia: string
  caja: string
  anchoMm: number
  altoMm: number
}

/** Medidas del diseño de referencia, en milímetros: todo lo demás se escala a partir de ellas. */
const BASE_ANCHO_MM = 60
const BASE_ALTO_MM = 34

/**
 * Etiqueta de documento. El diseño está pensado para 60 x 34 mm y se escala si el papel es de otra medida.
 * De arriba abajo van, por prioridad: gerencia, código de barras, número, caja y contenedor, y título. El
 * alto es fijo y lo que sobre abajo se corta, así que si algo no cabe es el título y luego la caja, nunca
 * el código ni el número.
 */
function EtiquetaDocumento({ documento, gerencia, caja, anchoMm, altoMm }: PropsEtiquetaDoc) {
  const svgRef = useRef<SVGSVGElement>(null)
  const escala = Math.min(anchoMm / BASE_ANCHO_MM, altoMm / BASE_ALTO_MM)
  const pt = (tamano: number) => `${(tamano * escala).toFixed(2)}pt`
  const mm = (tamano: number) => `${(tamano * escala).toFixed(2)}mm`

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    try {
      JsBarcode(svg, documento.codigoBarras, { format: 'CODE128', width: 2, height: 40, displayValue: false, margin: 0 })
      // Que las barras ocupen todo el ancho disponible y el alto que se les da, sea cual sea el tamaño.
      const ancho = svg.getAttribute('width')
      const alto = svg.getAttribute('height')
      if (ancho && alto) svg.setAttribute('viewBox', `0 0 ${parseFloat(ancho)} ${parseFloat(alto)}`)
      svg.removeAttribute('width')
      svg.removeAttribute('height')
      svg.setAttribute('preserveAspectRatio', 'none')
    } catch {
      // código inválido: no renderizar
    }
  }, [documento.codigoBarras])

  const ubicacion = caja ? `Caja ${caja}${documento.contenedor ? ` · ${documento.contenedor}` : ''}` : ''

  return (
    <div
      className="flex flex-col overflow-hidden border border-gray-800 bg-white font-mono text-black break-after-page last:break-after-auto"
      style={{ width: `${anchoMm}mm`, height: `${altoMm}mm`, padding: mm(1.5), gap: mm(0.5) }}
      role="img"
      aria-label={`Etiqueta de documento ${documento.codigoBarras}`}
    >
      <p className="flex-none truncate text-center font-semibold uppercase leading-none tracking-wider" style={{ fontSize: pt(7) }}>
        {gerencia}
      </p>
      {/* Margen en blanco a los lados: los lectores lo necesitan para reconocer dónde empieza el código. */}
      <svg ref={svgRef} className="block flex-none self-center" style={{ height: mm(13), width: `calc(100% - ${mm(6)})` }} aria-hidden />
      <p className="flex-none text-center font-bold leading-none tracking-wider" style={{ fontSize: pt(11) }}>
        {documento.codigoBarras}
      </p>
      {ubicacion && (
        <p className="flex-none truncate text-center leading-none" style={{ fontSize: pt(7) }}>
          {ubicacion}
        </p>
      )}
      <p className="flex-none truncate text-center leading-none text-gray-700" style={{ fontSize: pt(6) }}>
        {documento.titulo}
      </p>
    </div>
  )
}

interface PropsEtiquetaCaja {
  caja: { numero: string; tipo: string; ubicacion: string; gerenciaId: string }
  gerencia: string
  anchoMm: number
  altoMm: number
}

function EtiquetaCaja({ caja, gerencia, anchoMm, altoMm }: PropsEtiquetaCaja) {
  const svgRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (!svgRef.current) return
    try {
      JsBarcode(svgRef.current, caja.numero, {
        format: 'CODE128',
        width: 2,
        height: 50,
        displayValue: false,
        margin: 0,
      })
    } catch {
      // código inválido: no renderizar
    }
  }, [caja.numero])

  return (
    <div
      className="border border-gray-800 p-3 font-mono text-black bg-white"
      style={{ width: `${anchoMm}mm`, minHeight: `${altoMm}mm` }}
      role="img"
      aria-label={`Etiqueta de caja ${caja.numero}`}
    >
      <p className="text-[8pt] text-center font-semibold uppercase tracking-widest">{gerencia}</p>
      <div className="flex justify-center my-2">
        <svg ref={svgRef} />
      </div>
      <p className="text-[12pt] text-center font-bold tracking-wider">{caja.numero}</p>
      <p className="text-[7pt] text-center capitalize">{caja.tipo} · {caja.ubicacion}</p>
    </div>
  )
}

interface PropsEtiquetaContenedor {
  vista: VistaPreviaDeContenedor
  numeroCaja: string
  gerencia: string
  anchoMm: number
  altoMm: number
}

/**
 * Etiqueta de un cocido: la gerencia, el código de barras, el código, la caja con el cocido («Caja 013000642 · Cocido 03») y
 * cuántos documentos tiene con su estado. Mismo tamaño y escala que la de documento.
 */
function EtiquetaContenedor({ vista, numeroCaja, gerencia, anchoMm, altoMm }: PropsEtiquetaContenedor) {
  const svgRef = useRef<SVGSVGElement>(null)
  const escala = Math.min(anchoMm / BASE_ANCHO_MM, altoMm / BASE_ALTO_MM)
  const pt = (tamano: number) => `${(tamano * escala).toFixed(2)}pt`
  const mm = (tamano: number) => `${(tamano * escala).toFixed(2)}mm`

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    try {
      JsBarcode(svg, vista.codigo, { format: 'CODE128', width: 2, height: 40, displayValue: false, margin: 0 })
      const ancho = svg.getAttribute('width')
      const alto = svg.getAttribute('height')
      if (ancho && alto) svg.setAttribute('viewBox', `0 0 ${parseFloat(ancho)} ${parseFloat(alto)}`)
      svg.removeAttribute('width')
      svg.removeAttribute('height')
      svg.setAttribute('preserveAspectRatio', 'none')
    } catch {
      // código inválido: no renderizar
    }
  }, [vista.codigo])

  return (
    <div
      className="flex flex-col overflow-hidden border border-gray-800 bg-white font-mono text-black break-after-page last:break-after-auto"
      style={{ width: `${anchoMm}mm`, height: `${altoMm}mm`, padding: mm(1.5), gap: mm(0.5) }}
      role="img"
      aria-label={`Etiqueta del cocido ${vista.texto} de la caja ${numeroCaja}`}
    >
      <p className="flex-none truncate text-center font-semibold uppercase leading-none tracking-wider" style={{ fontSize: pt(7) }}>
        Cocido{gerencia ? ` · ${gerencia}` : ''}
      </p>
      <svg ref={svgRef} className="block flex-none self-center" style={{ height: mm(13), width: `calc(100% - ${mm(6)})` }} aria-hidden />
      <p className="flex-none text-center font-bold leading-none tracking-wider" style={{ fontSize: pt(11) }}>
        {vista.codigo}
      </p>
      <p className="flex-none truncate text-center leading-none" style={{ fontSize: pt(7) }}>
        Caja {numeroCaja} · {vista.texto}
      </p>
      <p className="flex-none truncate text-center leading-none text-gray-700" style={{ fontSize: pt(6) }}>
        {vista.documentos} {vista.documentos === 1 ? 'documento' : 'documentos'} · {ETIQUETAS_ESTADO_CONTENEDOR[vista.estado]}
      </p>
    </div>
  )
}

interface PropsEtiquetaCajaChica {
  caja: { numero: string; tipo: string; ubicacion: string; gerenciaId: string }
  gerencia: string
  anchoMm: number
  altoMm: number
}

/** La etiqueta de caja en el mismo papel que las de documento y cocido, para imprimirlas todas de una vez desde una solicitud. */
function EtiquetaCajaChica({ caja, gerencia, anchoMm, altoMm }: PropsEtiquetaCajaChica) {
  const svgRef = useRef<SVGSVGElement>(null)
  const escala = Math.min(anchoMm / BASE_ANCHO_MM, altoMm / BASE_ALTO_MM)
  const pt = (tamano: number) => `${(tamano * escala).toFixed(2)}pt`
  const mm = (tamano: number) => `${(tamano * escala).toFixed(2)}mm`

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    try {
      JsBarcode(svg, caja.numero, { format: 'CODE128', width: 2, height: 40, displayValue: false, margin: 0 })
      const ancho = svg.getAttribute('width')
      const alto = svg.getAttribute('height')
      if (ancho && alto) svg.setAttribute('viewBox', `0 0 ${parseFloat(ancho)} ${parseFloat(alto)}`)
      svg.removeAttribute('width')
      svg.removeAttribute('height')
      svg.setAttribute('preserveAspectRatio', 'none')
    } catch {
      // código inválido: no renderizar
    }
  }, [caja.numero])

  return (
    <div
      className="flex flex-col overflow-hidden border border-gray-800 bg-white font-mono text-black break-after-page last:break-after-auto"
      style={{ width: `${anchoMm}mm`, height: `${altoMm}mm`, padding: mm(1.5), gap: mm(0.5) }}
      role="img"
      aria-label={`Etiqueta de caja ${caja.numero}`}
    >
      <p className="flex-none truncate text-center font-semibold uppercase leading-none tracking-wider" style={{ fontSize: pt(7) }}>
        Caja{gerencia ? ` · ${gerencia}` : ''}
      </p>
      <svg ref={svgRef} className="block flex-none self-center" style={{ height: mm(13), width: `calc(100% - ${mm(6)})` }} aria-hidden />
      <p className="flex-none text-center font-bold leading-none tracking-wider" style={{ fontSize: pt(11) }}>
        {caja.numero}
      </p>
      <p className="flex-none truncate text-center leading-none capitalize" style={{ fontSize: pt(7) }}>
        {caja.tipo} · {caja.ubicacion}
      </p>
    </div>
  )
}
