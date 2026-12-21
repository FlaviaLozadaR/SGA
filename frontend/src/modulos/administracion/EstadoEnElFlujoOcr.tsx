import { Box, Check, Layers, Lock, Package, UserRound } from 'lucide-react'
import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { DialogoDeCajaNueva } from './DialogoDeCajaNueva'
import { ETAPAS_DE_TRABAJO, TITULOS_DE_CAJA, type CajaYContenedor, type ClaveDeAnotacion, type DestinoDeArchivo } from '@/modelo'
import type { OpcionDeCaja } from './EstadoEnElFlujo'
import { ETAPAS_CON_CAJA_DE_TRABAJO, TITULOS_DE_ETAPA, type EtapaDelPanel } from '@/modelo/reglas/etapasDelFlujo'

interface Props {
  /** Las cajas ya creadas: la caja y el contenedor se eligen de aquí. */
  opcionesDeCaja: readonly OpcionDeCaja[]
  /** El Supervisor crea las cajas en el menú Caja. */
  puedeCrearCajas: boolean
  /** La gerencia de la solicitud: la caja nueva sale de ella. */
  gerenciaDeLaSolicitud?: string | null
  /** Se creó una caja desde la lista: hay que volver a leer las cajas. */
  alCrearCaja?: () => void
  /** Código de la solicitud de la que el documento hereda la etapa; `null` mientras no se elige una. */
  codigoSolicitud: string | null
  etapaActual: EtapaDelPanel | null
  fisico: boolean
  cajas: Partial<Record<ClaveDeAnotacion, CajaYContenedor>>
  alCambiarCaja: (clave: ClaveDeAnotacion, campo: keyof CajaYContenedor, valor: string) => void
  /** Las cajas que son obligatorias ahora (con su contenedor). */
  exigidas: readonly ClaveDeAnotacion[]
  /** Se intentó guardar: lo que falta se marca. */
  intentado: boolean
  /** A dónde fue el documento al llegar a Archivo, si ya llegó. */
  destinoDeArchivo?: DestinoDeArchivo | null
  responsable: string
  totalCampos: number | null
  /** El código de barras: el real si el documento ya está guardado o, si no, el que le tocaría. */
  codigoDeBarras: { valor: string; sugerido: boolean } | null
  /** Cuántos documentos tiene ya la solicitud, como ayuda para anotar el folio. */
  totalDocumentos: number
  /** El folio: las hojas de la solicitud, el mismo para todos sus documentos. */
  folio: string
  alCambiarFolio: (valor: string) => void
  /** Si el folio sale de las páginas de los PDF: cuántos documentos ya lo tienen. */
  pdfDelFolio?: { conPdf: number; total: number } | null
}

const NUEVA_CAJA = '__nueva_caja__'
const vacio = (valor: string | undefined) => (valor ?? '').trim() === ''

/** La caja y el contenedor (número de cosido) de un lugar: se eligen de las cajas que el Supervisor ya creó. */
function CajaYContenedorDe({
  clave,
  cajas,
  alCambiarCaja,
  obligatoria,
  intentado,
  opcionesDeCaja,
  puedeCrearCajas,
  gerenciaDeLaSolicitud = null,
  alCrearCaja,
}: Pick<Props, 'cajas' | 'alCambiarCaja' | 'intentado' | 'opcionesDeCaja' | 'puedeCrearCajas' | 'gerenciaDeLaSolicitud' | 'alCrearCaja'> & { clave: ClaveDeAnotacion; obligatoria: boolean }) {
  const [creando, setCreando] = useState(false)
  const caja = cajas[clave]?.caja ?? ''
  const contenedor = cajas[clave]?.contenedor ?? ''
  const elegida = opcionesDeCaja.find((o) => o.numero === caja)
  // Lo escrito antes de que existieran las cajas creadas se conserva como una opción más.
  const numeros = [...opcionesDeCaja.map((o) => o.numero), ...(caja !== '' && !elegida ? [caja] : [])]
  const faltaCaja = obligatoria && intentado && vacio(caja)
  const faltaContenedor = obligatoria && intentado && vacio(contenedor)
  const clases = 'h-9 w-full min-w-0 rounded-md border bg-background px-2 font-mono text-xs disabled:cursor-not-allowed disabled:opacity-60'

  return (
    <div className="space-y-3 border-t bg-background/60 px-3 py-3">
      <div className="space-y-1">
        <Label htmlFor={`caja-${clave}`} className="flex items-center gap-1.5 text-xs">
          <Box className="size-3.5 shrink-0 text-primary" aria-hidden />
          Caja{obligatoria && <span className="text-destructive"> *</span>}
        </Label>
        <div>
          <select
            id={`caja-${clave}`}
            value={caja}
            onChange={(e) => {
              if (e.target.value === NUEVA_CAJA) {
                setCreando(true)
                return
              }
              alCambiarCaja(clave, 'caja', e.target.value)
              // Otra caja, otros contenedores: el de antes ya no vale.
              alCambiarCaja(clave, 'contenedor', '')
            }}
            aria-invalid={faltaCaja || undefined}
            className={cn(clases, faltaCaja && 'border-destructive')}
          >
            <option value="">{numeros.length === 0 ? 'No hay cajas de esta gerencia' : 'Elige la caja…'}</option>
            {numeros.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
            {puedeCrearCajas && <option value={NUEVA_CAJA}>+ Nueva caja</option>}
          </select>
        </div>
        {faltaCaja && <p className="mt-1 text-xs text-destructive">Elige la caja donde está el documento.</p>}
        {elegida?.detalle && <p className="mt-1 text-xs text-muted-foreground">{elegida.detalle}</p>}
      </div>
      <div className="space-y-1">
        <Label htmlFor={`contenedor-${clave}`} className="flex items-center gap-1.5 text-xs">
          <Package className="size-3.5 shrink-0 text-primary" aria-hidden />
          Contenedor{obligatoria && <span className="text-destructive"> *</span>}
        </Label>
        <div>
          <Input
            id={`contenedor-${clave}`}
            value={contenedor}
            onChange={(e) => alCambiarCaja(clave, 'contenedor', e.target.value)}
            disabled={caja === ''}
            maxLength={20}
            autoComplete="off"
            placeholder={caja === '' ? 'Primero la caja' : 'Número de cosido'}
            aria-invalid={faltaContenedor || undefined}
            className={cn('h-9 font-mono text-xs', faltaContenedor && 'border-destructive')}
          />
        </div>
        {faltaContenedor && <p className="mt-1 text-xs text-destructive">Escribe el contenedor: el número de cosido.</p>}
      </div>
      {numeros.length === 0 && <p className="text-xs text-muted-foreground">{puedeCrearCajas ? 'Elige «+ Nueva caja» en la lista para crearla.' : 'Pídele al Supervisor que cree la caja en el menú «Caja».'}</p>}
      {creando && (
        <DialogoDeCajaNueva
          gerenciaId={gerenciaDeLaSolicitud}
          alCerrar={() => setCreando(false)}
          alCrear={(creada) => {
            setCreando(false)
            alCambiarCaja(clave, 'caja', creada.numero)
            alCambiarCaja(clave, 'contenedor', '')
            alCrearCaja?.()
          }}
        />
      )}
    </div>
  )
}

/**
 * «Estado en el flujo» con el diseño compacto del modo OCR (recorrido vertical y datos al lado). Hace lo mismo que
 * `EstadoEnElFlujo`, que es el que se ve cuando el OCR no está activado. Cada etapa por separado. En lo físico, desde Producción cada una anota su caja, su contenedor
 * (número de cosido) y el folio; se habilita la de la etapa en que está la solicitud, y las anteriores muestran lo anotado.
 */
export function EstadoEnElFlujoOcr({ codigoSolicitud, etapaActual, fisico, cajas, alCambiarCaja, exigidas, intentado, destinoDeArchivo, responsable, totalCampos, codigoDeBarras, folio, alCambiarFolio, pdfDelFolio, opcionesDeCaja, puedeCrearCajas, gerenciaDeLaSolicitud, alCrearCaja, totalDocumentos }: Props) {
  const conCajas = fisico && codigoSolicitud !== null
  const concluido = etapaActual === 'archivo'
  const trabajo = cajas.trabajo
  const etapas: readonly EtapaDelPanel[] = fisico ? ['recoleccion', 'ingreso', ...ETAPAS_CON_CAJA_DE_TRABAJO] : ['ingreso', ...ETAPAS_CON_CAJA_DE_TRABAJO, 'archivo']
  const folioFalta = intentado && ETAPAS_DE_TRABAJO.some((e) => e === etapaActual) && !/^[1-9]\d*$/.test(folio.trim())

  const indiceActual = etapas.findIndex((e) => e === etapaActual)
  /** Cada paso del recorrido: ya pasó, es el actual o todavía falta. */
  const pasos = [
    ...etapas.map((etapa, i) => ({
      id: etapa as string,
      titulo: TITULOS_DE_ETAPA[etapa],
      clave: ETAPAS_DE_TRABAJO.find((e) => e === etapa),
      estado: (etapa === etapaActual ? 'actual' : concluido || (indiceActual >= 0 && i < indiceActual) ? 'hecha' : 'pendiente') as 'hecha' | 'actual' | 'pendiente',
    })),
    // Las cajas de Archivo se eligen en la ventana de «Enviar al Archivo»; aquí se leen.
    ...(fisico
      ? (['archivo_intermedio', 'custodia_externa'] as const).map((clave) => {
          const esteDestino = concluido && (destinoDeArchivo === (clave === 'archivo_intermedio' ? 'AI' : 'CE') || !destinoDeArchivo)
          return { id: clave as string, titulo: TITULOS_DE_CAJA[clave], clave: undefined, cajaDeArchivo: clave, estado: (esteDestino && Boolean(destinoDeArchivo) ? 'actual' : 'pendiente') as 'hecha' | 'actual' | 'pendiente' }
        })
      : []),
  ] as { id: string; titulo: string; clave: ClaveDeAnotacion | undefined; cajaDeArchivo?: ClaveDeAnotacion; estado: 'hecha' | 'actual' | 'pendiente' }[]

  /** Lo que quedó anotado en una etapa que no es la actual: solo se lee. */
  const anotado = (clave: ClaveDeAnotacion | undefined) =>
    conCajas && clave && cajas[clave]?.caja ? (
      <p className="mt-0.5 font-mono text-xs text-muted-foreground">
        Caja {cajas[clave]!.caja}
        {cajas[clave]!.contenedor ? ` · ${cajas[clave]!.contenedor}` : ''}
      </p>
    ) : null

  const dato = (nombre: string, valor: React.ReactNode, mono = false) => (
    <div className="flex items-center justify-between gap-3 px-3 py-2">
      <dt className="text-muted-foreground">{nombre}</dt>
      <dd className={cn('text-right font-medium', mono && 'font-mono text-xs')}>{valor}</dd>
    </div>
  )

  return (
    // Con espacio (la pantalla dividida del OCR) el recorrido va a un lado y los datos al otro; en una columna angosta, uno sobre otro.
    <aside className="@container rounded-xl border bg-card p-5" aria-label="Estado en el flujo">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">4. Estado en el flujo</h2>
        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          <Lock className="size-3" aria-hidden /> Heredado
        </span>
      </div>
      {!(codigoSolicitud && etapaActual) && <p className="mt-1.5 text-xs text-muted-foreground">Elige una solicitud: el documento hereda su etapa.</p>}

      <div className="mt-4 grid gap-6 @lg:grid-cols-2 @lg:items-start">
        <ol className="min-w-0" aria-label="Etapas">
          {pasos.map((paso, i) => {
            const { estado } = paso
            const ultimo = i === pasos.length - 1
            const detalle = paso.clave && estado === 'actual' && codigoSolicitud !== null && (fisico || paso.clave === 'produccion')
            return (
              <li key={paso.id} aria-current={estado === 'actual' ? 'step' : undefined} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <span
                    className={cn(
                      'grid size-6 shrink-0 place-items-center rounded-full border-2 text-[11px] font-semibold',
                      estado === 'hecha' && 'border-primary bg-primary text-primary-foreground',
                      estado === 'actual' && 'border-primary bg-background text-primary ring-4 ring-primary/15',
                      estado === 'pendiente' && 'border-border bg-muted text-muted-foreground',
                    )}
                  >
                    {estado === 'hecha' ? <Check className="size-3.5" aria-hidden /> : i + 1}
                  </span>
                  {!ultimo && <span className={cn('my-1 w-0.5 flex-1', estado === 'hecha' ? 'bg-primary' : 'bg-border')} aria-hidden />}
                </div>
                <div className={cn('min-w-0 flex-1', ultimo ? 'pb-0' : 'pb-4')}>
                  <p className={cn('flex flex-wrap items-center gap-2 text-sm leading-6', estado === 'actual' ? 'font-semibold text-primary' : estado === 'hecha' ? 'text-foreground' : 'text-muted-foreground')}>
                    {paso.titulo}
                    {estado === 'actual' && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium">Etapa actual</span>}
                  </p>
                  {estado !== 'actual' && anotado(paso.clave ?? paso.cajaDeArchivo)}
                  {paso.cajaDeArchivo && estado === 'actual' && anotado(paso.cajaDeArchivo)}
                  {detalle && paso.clave && (
                    <div className="mt-2 overflow-hidden rounded-lg border bg-card shadow-sm [&>:first-child]:border-t-0">
                      {fisico && (
                        <CajaYContenedorDe clave={paso.clave} cajas={cajas} alCambiarCaja={alCambiarCaja} obligatoria={exigidas.includes(paso.clave)} intentado={intentado} opcionesDeCaja={opcionesDeCaja} puedeCrearCajas={puedeCrearCajas} gerenciaDeLaSolicitud={gerenciaDeLaSolicitud} alCrearCaja={alCrearCaja} />
                      )}
                      <div className={cn('space-y-1 bg-background/60 px-3 py-3', fisico && 'border-t')}>
                        <Label htmlFor="folio-hojas" className="flex items-center gap-1.5 text-xs">
                          <Layers className="size-3.5 shrink-0 text-primary" aria-hidden />
                          Folio{fisico && <span className="text-destructive"> *</span>}
                        </Label>
                        <div>
                          <Input
                            id="folio-hojas"
                            inputMode="numeric"
                            readOnly={fisico && Boolean(pdfDelFolio)}
                            value={folio}
                            onChange={(e) => alCambiarFolio(e.target.value)}
                            maxLength={6}
                            placeholder="Cantidad"
                            aria-invalid={folioFalta || undefined}
                            className={cn('h-9 font-mono text-xs', folioFalta && 'border-destructive')}
                          />
                        </div>
                        {folioFalta && <p className="mt-1 text-xs text-destructive">{fisico ? 'Indica cuántas hojas tiene la solicitud (un número).' : 'Indica el número de hojas (un número).'}</p>}
                        <p className="text-xs text-muted-foreground">
                          {pdfDelFolio
                            ? `Suma de las páginas de los PDF (${pdfDelFolio.conPdf} de ${pdfDelFolio.total} cargados).`
                            : !fisico
                              ? `El número de documentos es ${totalDocumentos}.`
                              : 'Se pide al pasar de etapa. En Digitalización se suma solo de los PDF.'}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ol>

        <div className="min-w-0 space-y-4">
          <div className="space-y-1.5">
            <Label>Responsable asignado</Label>
            <div className="flex items-center gap-3 rounded-lg border bg-muted/40 px-3 py-2.5 text-sm">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                <UserRound className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 truncate font-medium">{responsable}</span>
            </div>
            {etapaActual !== 'calidad' && <p className="text-xs text-muted-foreground">Es el responsable de la solicitud. Lo asigna el Supervisor.</p>}
          </div>

          <dl className="divide-y rounded-lg border bg-muted/20 text-sm">
            {dato('Total campos configurados', <span className="tabular-nums">{totalCampos ?? '—'}</span>)}
            {dato(codigoDeBarras && !codigoDeBarras.sugerido ? 'Código de barras' : 'Código sugerido', <span className="text-primary">{codigoDeBarras?.valor ?? 'Se asigna al guardar'}</span>, true)}
            {conCajas && dato('Caja actual', vacio(trabajo?.caja) ? <span className="text-muted-foreground">Sin asignar</span> : trabajo?.caja, true)}
            {conCajas && dato('Contenedor', vacio(trabajo?.contenedor) ? <span className="text-muted-foreground">Sin asignar</span> : trabajo?.contenedor, true)}
            {dato('Folio', folio.trim() !== '' ? folio.trim() : <span className="text-muted-foreground">Sin asignar</span>, true)}
          </dl>
        </div>
      </div>
    </aside>
  )
}
