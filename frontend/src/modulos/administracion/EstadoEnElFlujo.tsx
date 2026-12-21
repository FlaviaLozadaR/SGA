import { Box, Check, Layers, Lock, Package } from 'lucide-react'
import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { DialogoDeCajaNueva } from './DialogoDeCajaNueva'
import { ETAPAS_DE_TRABAJO, TITULOS_DE_CAJA, type CajaYContenedor, type ClaveDeAnotacion, type DestinoDeArchivo } from '@/modelo'
import { ETAPAS_CON_CAJA_DE_TRABAJO, TITULOS_DE_ETAPA, type EtapaDelPanel } from '@/modelo/reglas/etapasDelFlujo'

/** Una caja creada por el Supervisor, con sus contenedores (cosidos). */
export interface OpcionDeCaja {
  numero: string
  contenedores: readonly string[]
  /** Proceso y ubicación definidos en la caja. */
  detalle?: string
}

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
        {faltaCaja && <p className="text-xs text-destructive">Elige la caja donde está el documento.</p>}
        {elegida?.detalle && <p className="text-xs text-muted-foreground">{elegida.detalle}</p>}
      </div>
      <div className="space-y-1">
        <Label htmlFor={`contenedor-${clave}`} className="flex items-center gap-1.5 text-xs">
          <Package className="size-3.5 shrink-0 text-primary" aria-hidden />
          Contenedor{obligatoria && <span className="text-destructive"> *</span>}
        </Label>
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
        {faltaContenedor && <p className="text-xs text-destructive">Escribe el contenedor: el número de cosido.</p>}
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
 * El panel «Estado en el flujo»: cada etapa por separado. En lo físico, desde Producción cada una anota su caja, su contenedor
 * (número de cosido) y el folio; se habilita la de la etapa en que está la solicitud, y las anteriores muestran lo anotado.
 */
export function EstadoEnElFlujo({ codigoSolicitud, etapaActual, fisico, cajas, alCambiarCaja, exigidas, intentado, destinoDeArchivo, responsable, totalCampos, codigoDeBarras, folio, alCambiarFolio, pdfDelFolio, opcionesDeCaja, puedeCrearCajas, gerenciaDeLaSolicitud, alCrearCaja, totalDocumentos }: Props) {
  const conCajas = fisico && codigoSolicitud !== null
  const concluido = etapaActual === 'archivo'
  const trabajo = cajas.trabajo
  const etapas: readonly EtapaDelPanel[] = fisico ? ['recoleccion', 'ingreso', ...ETAPAS_CON_CAJA_DE_TRABAJO] : ['ingreso', ...ETAPAS_CON_CAJA_DE_TRABAJO, 'archivo']
  const folioFalta = intentado && ETAPAS_DE_TRABAJO.some((e) => e === etapaActual) && !/^[1-9]\d*$/.test(folio.trim())

  const titulo = (texto: string, actual: boolean) => (
    <div className={cn('flex items-center justify-between px-3 py-2.5 text-sm', actual ? 'bg-primary/10 font-medium text-primary' : 'text-foreground/80')}>
      {texto}
      {actual && (
        <span className="inline-flex items-center gap-1 text-xs font-medium">
          Etapa actual <Check className="size-3.5" aria-hidden />
        </span>
      )}
    </div>
  )
  const tarjeta = (actual: boolean) => cn('overflow-hidden rounded-md border text-sm', actual ? 'border-primary bg-primary/5' : 'bg-muted/30')
  /** Lo que quedó anotado en una etapa que no es la actual: solo se lee. */
  const anotado = (clave: ClaveDeAnotacion) =>
    conCajas && cajas[clave]?.caja ? (
      <p className="border-t px-3 py-2 font-mono text-xs text-muted-foreground">
        Caja {cajas[clave]!.caja}
        {cajas[clave]!.contenedor ? ` · ${cajas[clave]!.contenedor}` : ''}
      </p>
    ) : null

  return (
    <aside className="space-y-5 rounded-xl border bg-card p-6" aria-label="Estado en el flujo">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">4. Estado en el flujo</h2>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Lock className="size-3" aria-hidden /> Heredado
          </span>
        </div>
        {!(codigoSolicitud && etapaActual) && <p className="text-xs text-muted-foreground">Elige una solicitud: el documento hereda su etapa.</p>}
      </div>

      <div className="space-y-2">
        {etapas.map((etapa) => {
          const actual = etapa === etapaActual
          const clave = ETAPAS_DE_TRABAJO.find((e) => e === etapa)
          return (
            <div key={etapa} aria-current={actual ? 'step' : undefined} className={tarjeta(actual)}>
              {titulo(TITULOS_DE_ETAPA[etapa], actual)}
              {clave && !actual && anotado(clave)}
              {clave && actual && codigoSolicitud !== null && (fisico || clave === 'produccion') && (
                <>
                  {fisico && <CajaYContenedorDe clave={clave} cajas={cajas} alCambiarCaja={alCambiarCaja} obligatoria={exigidas.includes(clave)} intentado={intentado} opcionesDeCaja={opcionesDeCaja} puedeCrearCajas={puedeCrearCajas} gerenciaDeLaSolicitud={gerenciaDeLaSolicitud} alCrearCaja={alCrearCaja} />}
                  <div className="border-t bg-background/60 px-3 pb-2.5">
                    <div className="flex items-center gap-2 pt-2.5">
                      <Layers className="size-4 shrink-0 text-primary" aria-hidden />
                      <Label htmlFor="folio-hojas" className="w-20 shrink-0 text-xs">
                        Folio{fisico && <span className="text-destructive"> *</span>}
                      </Label>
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
                    {folioFalta && <p className="mt-1 pl-[7.5rem] text-xs text-destructive">{fisico ? 'Indica cuántas hojas tiene la solicitud (un número).' : 'Indica el número de hojas (un número).'}</p>}
                    <p className={cn('mt-1.5 text-xs text-muted-foreground', fisico || pdfDelFolio ? 'pl-[7.5rem]' : 'whitespace-nowrap')}>
                      {pdfDelFolio
                        ? `Suma de las páginas de los PDF (${pdfDelFolio.conPdf} de ${pdfDelFolio.total} cargados).`
                        : !fisico
                          ? `El número de documentos es ${totalDocumentos}.`
                          : 'Se pide al pasar de etapa. En Digitalización se suma solo de los PDF.'}
                    </p>
                  </div>
                </>
              )}
            </div>
          )
        })}

        {/* Las cajas de Archivo se eligen en la ventana de «Enviar al Archivo»; aquí se leen. */}
        {fisico &&
          (['archivo_intermedio', 'custodia_externa'] as const).map((clave) => {
            const esteDestino = concluido && (destinoDeArchivo === (clave === 'archivo_intermedio' ? 'AI' : 'CE') || !destinoDeArchivo)
            return (
              <div key={clave} className={tarjeta(esteDestino)}>
                {titulo(TITULOS_DE_CAJA[clave], esteDestino && Boolean(destinoDeArchivo))}
                {anotado(clave)}
              </div>
            )
          })}
      </div>

      <div className="space-y-1.5 border-t pt-5">
        <Label>Responsable asignado</Label>
        <div className="flex h-11 items-center rounded-md border bg-muted/40 px-3 text-sm">{responsable}</div>
        {etapaActual !== 'calidad' && <p className="text-xs text-muted-foreground">Es el responsable de la solicitud. Lo asigna el Supervisor.</p>}
      </div>

      <dl className="space-y-1.5 border-t pt-5 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Total campos configurados</dt>
          <dd className="font-medium tabular-nums">{totalCampos ?? '—'}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">{codigoDeBarras && !codigoDeBarras.sugerido ? 'Código de barras' : 'Código sugerido'}</dt>
          <dd className="font-mono text-xs text-primary">{codigoDeBarras?.valor ?? 'Se asigna al guardar'}</dd>
        </div>
        {conCajas && (
          <>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Caja actual</dt>
              <dd className="font-mono text-xs font-medium">{vacio(trabajo?.caja) ? 'Sin asignar' : trabajo?.caja}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Contenedor</dt>
              <dd className="font-mono text-xs font-medium">{vacio(trabajo?.contenedor) ? 'Sin asignar' : trabajo?.contenedor}</dd>
            </div>
          </>
        )}
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Folio</dt>
          <dd className="font-mono text-xs font-medium">{folio.trim() !== '' ? folio.trim() : 'Sin asignar'}</dd>
        </div>
      </dl>
    </aside>
  )
}
