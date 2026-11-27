import { Package, PackageOpen } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { compartidoDeLaSolicitud, type Documento } from '@/modelo'

export interface CajaElegible {
  numero: string
  contenedores: readonly string[]
}

/** La caja y el contenedor de la etapa más avanzada que se anotó en esos documentos: lo último que se eligió. Queda puesto de entrada. */
export function ultimaCajaAnotada(documentos: readonly Documento[]): { caja: string; contenedor: string } | undefined {
  const { cajas } = compartidoDeLaSolicitud(documentos)
  return [cajas.custodia_externa, cajas.archivo_intermedio, cajas.trabajo].find((c) => c?.caja.trim())
}

interface Props {
  idCaja: string
  idContenedor: string
  etiquetaCaja: string
  opciones: readonly CajaElegible[]
  caja: string
  contenedor: string
  alCambiar: (caja: string, contenedor: string) => void
  intentado: boolean
  /** Lo último anotado: sale en la lista aunque su caja no esté entre las creadas, y se dice de dónde viene. */
  ultima?: { caja: string; contenedor: string } | undefined
}

/** Caja y contenedor para enviar al archivo: se eligen de las cajas creadas, no se escriben. */
export function SelectoresDeCaja({ idCaja, idContenedor, etiquetaCaja, opciones, caja, contenedor, alCambiar, intentado, ultima }: Props) {
  const numeros = [...new Set([...(ultima ? [ultima.caja] : []), ...opciones.map((o) => o.numero)])]
  const faltaCaja = intentado && caja === ''
  const faltaContenedor = intentado && contenedor === ''
  const clases = 'h-11 w-full rounded-md border bg-background px-3 font-mono text-sm disabled:cursor-not-allowed disabled:opacity-60'

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor={idCaja} className="flex items-center gap-1.5">
          <Package className="size-4 text-primary" aria-hidden />
          {etiquetaCaja} <span className="text-destructive">*</span>
        </Label>
        <select
          id={idCaja}
          value={caja}
          // Al cambiar de caja el contenedor se vuelve a escribir: el de antes no vale.
          onChange={(e) => alCambiar(e.target.value, ultima?.caja === e.target.value ? ultima.contenedor : '')}
          aria-invalid={faltaCaja || undefined}
          className={`${clases} ${faltaCaja ? 'border-destructive' : ''}`}
        >
          <option value="">{numeros.length === 0 ? 'No hay cajas' : 'Elige la caja…'}</option>
          {numeros.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        {faltaCaja && <p className="text-xs text-destructive">Elige la caja.</p>}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={idContenedor} className="flex items-center gap-1.5">
          <PackageOpen className="size-4 text-primary" aria-hidden />
          Contenedor <span className="text-destructive">*</span>
        </Label>
        <Input
          id={idContenedor}
          value={contenedor}
          onChange={(e) => alCambiar(caja, e.target.value)}
          disabled={caja === ''}
          maxLength={20}
          autoComplete="off"
          placeholder={caja === '' ? 'Primero la caja' : 'Número de cocido'}
          aria-invalid={faltaContenedor || undefined}
          className={`h-11 font-mono text-sm ${faltaContenedor ? 'border-destructive' : ''}`}
        />
        {faltaContenedor && <p className="text-xs text-destructive">Escribe el contenedor (número de cocido).</p>}
      </div>
      {numeros.length === 0 && <p className="text-xs text-muted-foreground sm:col-span-2">No hay cajas de esta gerencia. El Supervisor las crea en el menú «Caja».</p>}
    </div>
  )
}
