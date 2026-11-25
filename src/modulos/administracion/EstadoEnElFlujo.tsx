import { Box, Check, Layers, Lock, Package } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { TITULOS_DE_CAJA, type CajaYContenedor, type ClaveDeCaja, type DestinoDeArchivo } from '@/modelo'
import { ETAPAS_CON_CAJA_DE_TRABAJO, TITULOS_DE_ETAPA, type EtapaDelPanel } from './etapasDelFlujo'

/** Una caja creada por el Supervisor, con sus contenedores (cocidos). */
export interface OpcionDeCaja {
  numero: string
  tipo: 'temporal' | 'definitiva'
  contenedores: readonly string[]
}

interface Props {
  /** Las cajas ya creadas: la caja y el contenedor se eligen de aquí. */
  opcionesDeCaja: readonly OpcionDeCaja[]
  /** El Supervisor crea las cajas en el menú Caja. */
  puedeCrearCajas: boolean
  /** Código de la solicitud de la que el documento hereda la etapa; `null` mientras no se elige una. */
  codigoSolicitud: string | null
  etapaActual: EtapaDelPanel | null
  fisico: boolean
  cajas: Partial<Record<ClaveDeCaja, CajaYContenedor>>
  alCambiarCaja: (clave: ClaveDeCaja, campo: keyof CajaYContenedor, valor: string) => void
  /** Las cajas que son obligatorias ahora (con su contenedor). */
  exigidas: readonly ClaveDeCaja[]
  /** Se intentó guardar: lo que falta se marca. */
  intentado: boolean
  /** A dónde fue el documento al llegar a Archivo, si ya llegó. */
  destinoDeArchivo?: DestinoDeArchivo | null
  responsable: string
  totalCampos: number | null
  /** El código de barras: el real si el documento ya está guardado o, si no, el que le tocaría. */
  codigoDeBarras: { valor: string; sugerido: boolean } | null
  /** El folio: la cantidad de hojas físicas del documento. Lo anotan en Producción. */
  folio: string
  alCambiarFolio: (valor: string) => void
}

const vacio = (valor: string | undefined) => (valor ?? '').trim() === ''

/** La caja y el contenedor (número de cocido) de un lugar: se eligen de las cajas que el Supervisor ya creó. */
function CajaYContenedorDe({
  clave,
  cajas,
  alCambiarCaja,
  obligatoria,
  intentado,
  opcionesDeCaja,
  puedeCrearCajas,
}: Pick<Props, 'cajas' | 'alCambiarCaja' | 'intentado' | 'opcionesDeCaja' | 'puedeCrearCajas'> & { clave: ClaveDeCaja; obligatoria: boolean }) {
  const caja = cajas[clave]?.caja ?? ''
  const contenedor = cajas[clave]?.contenedor ?? ''
  const elegida = opcionesDeCaja.find((o) => o.numero === caja)
  // Lo escrito antes de que existieran las cajas creadas se conserva como una opción más.
  const numeros = [...opcionesDeCaja.map((o) => o.numero), ...(caja !== '' && !elegida ? [caja] : [])]
  const delaCaja = elegida?.contenedores ?? []
  const contenedores = contenedor !== '' && !delaCaja.includes(contenedor) ? [...delaCaja, contenedor] : delaCaja
  const faltaCaja = obligatoria && intentado && vacio(caja)
  const faltaContenedor = obligatoria && intentado && vacio(contenedor)
  const clases = 'h-9 w-full rounded-md border bg-background px-2 font-mono text-xs disabled:cursor-not-allowed disabled:opacity-60'

  return (
    <div className="space-y-2 border-t bg-background/60 px-3 py-2.5">
      <div>
        <div className="flex items-center gap-2">
          <Box className="size-4 shrink-0 text-primary" aria-hidden />
          <Label htmlFor={`caja-${clave}`} className="w-20 shrink-0 text-xs">
            Caja{obligatoria && <span className="text-destructive"> *</span>}
          </Label>
          <select
            id={`caja-${clave}`}
            value={caja}
            onChange={(e) => {
              alCambiarCaja(clave, 'caja', e.target.value)
              // Otra caja, otros contenedores: el de antes ya no vale.
              alCambiarCaja(clave, 'contenedor', '')
            }}
            aria-invalid={faltaCaja || undefined}
            className={cn(clases, faltaCaja && 'border-destructive')}
          >
            <option value="">{numeros.length === 0 ? 'No hay cajas creadas' : 'Elige la caja…'}</option>
            {numeros.map((n) => {
              const opcion = opcionesDeCaja.find((o) => o.numero === n)
              return (
                <option key={n} value={n}>
                  {n}
                  {opcion ? ` · ${opcion.tipo === 'definitiva' ? 'definitiva' : 'temporal'}` : ''}
                </option>
              )
            })}
          </select>
        </div>
        {faltaCaja && <p className="mt-1 pl-[7.5rem] text-xs text-destructive">Elige la caja donde está el documento.</p>}
      </div>
      <div>
        <div className="flex items-center gap-2">
          <Package className="size-4 shrink-0 text-primary" aria-hidden />
          <Label htmlFor={`contenedor-${clave}`} className="w-20 shrink-0 text-xs">
            Contenedor{obligatoria && <span className="text-destructive"> *</span>}
          </Label>
          <select
            id={`contenedor-${clave}`}
            value={contenedor}
            onChange={(e) => alCambiarCaja(clave, 'contenedor', e.target.value)}
            disabled={caja === ''}
            aria-invalid={faltaContenedor || undefined}
            className={cn(clases, faltaContenedor && 'border-destructive')}
          >
            <option value="">{caja === '' ? 'Elige primero la caja' : contenedores.length === 0 ? 'La caja no tiene contenedores' : 'Elige el contenedor…'}</option>
            {contenedores.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        {faltaContenedor && <p className="mt-1 pl-[7.5rem] text-xs text-destructive">Elige el contenedor: el número de cocido.</p>}
      </div>
      {numeros.length === 0 && <p className="text-xs text-muted-foreground">{puedeCrearCajas ? 'Crea la caja en el menú «Caja».' : 'Pídele al Supervisor que cree la caja en el menú «Caja».'}</p>}
      {elegida && elegida.contenedores.length === 0 && (
        <p className="text-xs text-muted-foreground">{puedeCrearCajas ? 'Agrégale un contenedor en el menú «Caja».' : 'Pídele al Supervisor que agregue un contenedor a esta caja.'}</p>
      )}
    </div>
  )
}

/**
 * El panel «Estado en el flujo»: la etapa heredada de la solicitud y, en lo físico, la caja y el contenedor (número de cocido).
 * Una misma caja y contenedor sirven a Producción, Control de Calidad y Digitalización; Archivo Intermedio y Custodia Externa
 * tienen cada uno los suyos.
 */
export function EstadoEnElFlujo({ codigoSolicitud, etapaActual, fisico, cajas, alCambiarCaja, exigidas, intentado, destinoDeArchivo, responsable, totalCampos, codigoDeBarras, folio, alCambiarFolio, opcionesDeCaja, puedeCrearCajas }: Props) {
  const conCajas = fisico && codigoSolicitud !== null
  const enElGrupo = etapaActual !== null && ETAPAS_CON_CAJA_DE_TRABAJO.includes(etapaActual)
  const trabajo = cajas.trabajo
  const folioObligatorio = exigidas.includes('trabajo')
  const folioFalta = folioObligatorio && intentado && !/^[1-9]\d*$/.test(folio.trim())

  const fila = (etapa: EtapaDelPanel) => {
    const actual = etapa === etapaActual
    return (
      <div key={etapa} aria-current={actual ? 'step' : undefined} className={cn('flex items-center justify-between px-3 py-2.5 text-sm', actual ? 'bg-primary/10 font-medium text-primary' : 'text-foreground/80')}>
        {TITULOS_DE_ETAPA[etapa]}
        {actual && (
          <span className="inline-flex items-center gap-1 text-xs font-medium">
            Etapa actual <Check className="size-3.5" aria-hidden />
          </span>
        )}
      </div>
    )
  }
  const tarjeta = (actual: boolean) => cn('overflow-hidden rounded-md border text-sm', actual ? 'border-primary bg-primary/5' : 'bg-muted/30')
  const archivoActual = etapaActual === 'archivo'

  return (
    <aside className="h-fit space-y-5 rounded-xl border bg-card p-6" aria-label="Estado en el flujo">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">4. Estado en el flujo</h2>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Lock className="size-3" aria-hidden /> Heredado
          </span>
        </div>
        {codigoSolicitud && etapaActual ? (
          <p className="text-xs text-muted-foreground">
            Los documentos heredan la etapa de la solicitud <span className="font-mono font-semibold text-primary">{codigoSolicitud}</span> (
            <strong className="text-foreground">{TITULOS_DE_ETAPA[etapaActual]}</strong>). Los cambios de etapa se realizan a nivel de Solicitud.
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">Elige una solicitud: el documento hereda su etapa. Los cambios de etapa se realizan a nivel de Solicitud.</p>
        )}
        {conCajas && (
          <p className="text-xs">
            Documento físico: se utiliza una caja compartida para Producción / Control de Calidad / Digitalización (donde se asigna el Contenedor, que es el número de cocido), una para Archivo
            Intermedio y una para Custodia Externa.
          </p>
        )}
      </div>

      <div className="space-y-2">
        {fisico && <div className={tarjeta(etapaActual === 'recoleccion')}>{fila('recoleccion')}</div>}
        <div className={tarjeta(etapaActual === 'ingreso')}>{fila('ingreso')}</div>

        <div className={tarjeta(enElGrupo)}>
          <div className="divide-y">{ETAPAS_CON_CAJA_DE_TRABAJO.map(fila)}</div>
          {conCajas && <CajaYContenedorDe clave="trabajo" cajas={cajas} alCambiarCaja={alCambiarCaja} obligatoria={exigidas.includes('trabajo')} intentado={intentado} opcionesDeCaja={opcionesDeCaja} puedeCrearCajas={puedeCrearCajas} />}
          {conCajas && (
            <div className="border-t bg-background/60 px-3 pb-2.5">
              <div className="flex items-center gap-2 pt-2.5">
                <Layers className="size-4 shrink-0 text-primary" aria-hidden />
                <Label htmlFor="folio-hojas" className="w-20 shrink-0 text-xs">
                  Folio{folioObligatorio && <span className="text-destructive"> *</span>}
                </Label>
                <Input
                  id="folio-hojas"
                  inputMode="numeric"
                  value={folio}
                  onChange={(e) => alCambiarFolio(e.target.value)}
                  maxLength={6}
                  placeholder="Nro. hojas"
                  aria-invalid={folioFalta || undefined}
                  className={cn('h-9 font-mono text-xs', folioFalta && 'border-destructive')}
                />
                <span className="text-xs text-muted-foreground">hojas</span>
              </div>
              {folioFalta && <p className="mt-1 pl-[7.5rem] text-xs text-destructive">Indica cuántas hojas físicas tiene el documento (un número).</p>}
            </div>
          )}
        </div>

        {fisico ? (
          (['archivo_intermedio', 'custodia_externa'] as const).map((clave) => {
            const esteDestino = archivoActual && (destinoDeArchivo === (clave === 'archivo_intermedio' ? 'AI' : 'CE') || !destinoDeArchivo)
            return (
              <div key={clave} className={tarjeta(esteDestino)}>
                <div className={cn('flex items-center justify-between px-3 py-2.5 text-sm', esteDestino ? 'font-medium text-primary' : 'text-foreground/80')}>
                  {TITULOS_DE_CAJA[clave]}
                  {esteDestino && destinoDeArchivo && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium">
                      Etapa actual <Check className="size-3.5" aria-hidden />
                    </span>
                  )}
                </div>
                {conCajas && <CajaYContenedorDe clave={clave} cajas={cajas} alCambiarCaja={alCambiarCaja} obligatoria={exigidas.includes(clave)} intentado={intentado} opcionesDeCaja={opcionesDeCaja} puedeCrearCajas={puedeCrearCajas} />}
              </div>
            )
          })
        ) : (
          <div className={tarjeta(archivoActual)}>{fila('archivo')}</div>
        )}
      </div>

      <div className="space-y-1.5 border-t pt-5">
        <Label>Responsable asignado</Label>
        <div className="flex h-11 items-center rounded-md border bg-muted/40 px-3 text-sm">{responsable}</div>
        <p className="text-xs text-muted-foreground">Es el responsable de la solicitud. Lo asigna el Supervisor.</p>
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
        {fisico && (
          <>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Caja (Proc. / CC / Dig.)</dt>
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
