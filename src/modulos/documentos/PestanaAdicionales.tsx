import { Controller, useFormContext } from 'react-hook-form'
import { Campo } from '@/components/comunes/Campo'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ETIQUETAS_SEGURIDAD } from '@/lib/etiquetas'
import { NIVELES_SEGURIDAD } from '@/modelo'
import type { ValoresFormulario } from './formulario'

interface Props {
  /** `null` mientras no se haya guardado: el código lo genera el sistema al guardar. */
  codigoBarras: string | null
  fechaRegistro: string
  gestor: string
}

/** Un dato que llena el sistema: se ve en gris y no se edita. */
function DatoDelSistema({ etiqueta, valor, ayuda }: { etiqueta: string; valor: string; ayuda?: string }) {
  return (
    <Campo etiqueta={etiqueta} ayuda={ayuda}>
      {(c) => <Input {...c} value={valor} disabled readOnly className="bg-muted text-muted-foreground tabular-nums" />}
    </Campo>
  )
}

/** Pestaña 2: lo que el sistema llena solo, más el tema, el formato y la seguridad. */
export function PestanaAdicionales({ codigoBarras, fechaRegistro, gestor }: Props) {
  const { register, control, watch, formState } = useFormContext<ValoresFormulario>()
  const contenedor = [watch('tipoContenedor'), watch('numeroContenedor')].filter((p) => p.trim() !== '').join(' ')

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <DatoDelSistema
        etiqueta="Código de barras"
        valor={codigoBarras ?? 'Se genera al guardar'}
        ayuda="Lo asigna el sistema, de 9 dígitos y único. Nunca se escribe a mano."
      />
      <DatoDelSistema etiqueta="Referencia de contenedor" valor={contenedor || 'Se llena con la caja y el contenedor'} ayuda="Sale de la sección Caja y contenedor." />
      <DatoDelSistema etiqueta="Fecha de registro" valor={fechaRegistro} />
      <DatoDelSistema etiqueta="Gestor" valor={gestor} />

      <div className="sm:col-span-2">
        <Campo etiqueta="Tema" ayuda="Sirve para las búsquedas." error={formState.errors.tema?.message}>
          {(c) => <Input {...c} data-clave="tema" autoComplete="off" {...register('tema')} />}
        </Campo>
      </div>
      <Campo etiqueta="Formato" obligatorio comoGrupo error={formState.errors.formato?.message}>
        {({ id }) => (
          <Controller
            control={control}
            name="formato"
            render={({ field }) => (
              <RadioGroup aria-labelledby={id} value={field.value} onValueChange={field.onChange} className="flex gap-5">
                <label className="flex items-center gap-2 text-sm">
                  <RadioGroupItem value="fisico" /> Físico
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <RadioGroupItem value="digital" /> Digital
                </label>
              </RadioGroup>
            )}
          />
        )}
      </Campo>
      <Campo etiqueta="Nivel de seguridad" obligatorio error={formState.errors.nivelSeguridad?.message}>
        {(c) => (
          <Controller
            control={control}
            name="nivelSeguridad"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger className="w-full" {...c} data-clave="nivelSeguridad">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {NIVELES_SEGURIDAD.map((nivel) => (
                    <SelectItem key={nivel} value={nivel}>
                      {ETIQUETAS_SEGURIDAD[nivel]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        )}
      </Campo>
      <Campo
        etiqueta="Cantidad de páginas"
        obligatorio
        ayuda="Se llena al adjuntar el archivo. En papel, las páginas se cuentan a mano."
        error={formState.errors.cantidadPaginas?.message}
      >
        {(c) => <Input {...c} data-clave="cantidadPaginas" inputMode="numeric" {...register('cantidadPaginas')} />}
      </Campo>
    </div>
  )
}
