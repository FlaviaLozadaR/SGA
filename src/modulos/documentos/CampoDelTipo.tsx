import { CheckCircle2 } from 'lucide-react'
import { Controller, get, useFormContext, type Path } from 'react-hook-form'
import { Campo } from '@/components/comunes/Campo'
import { CampoFechaTexto } from '@/components/comunes/CampoFecha'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import { SelectorProveedor } from '@/components/comunes/SelectorProveedor'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { ClaveCampo, Proveedor } from '@/modelo'
import type { DescriptorCampo } from './campos'
import type { ValoresFormulario } from './formulario'
import { ETIQUETAS_NIVEL, type Sugerencia } from './sugerencias'

const TONO_NIVEL = { alta: 'exito', media: 'info', revisar: 'atencion' } as const

interface Props {
  descriptor: DescriptorCampo
  sugerencia: Sugerencia | undefined
  /** La persona ya revisó la sugerencia: la confirmó o cambió el valor. */
  confirmada: boolean
  proveedores: readonly Proveedor[]
  alConfirmar: (clave: ClaveCampo) => void
  alEnfocar: (clave: ClaveCampo) => void
}

/** Un campo que depende del tipo documental, con la insignia de confianza si el OCR lo sugirió. */
export function CampoDelTipo({ descriptor, sugerencia, confirmada, proveedores, alConfirmar, alEnfocar }: Props) {
  const { register, control, formState } = useFormContext<ValoresFormulario>()
  const { clave } = descriptor
  // Las claves son rutas válidas del formulario: un campo base o `valoresCampos.<id>`.
  const nombre = clave as Path<ValoresFormulario>
  const mensaje = (get(formState.errors, clave) as { message?: string } | undefined)?.message

  const pideConfirmar = sugerencia?.nivel === 'revisar' && !confirmada

  return (
    <div onFocusCapture={() => alEnfocar(clave)} data-campo-tipo={clave} data-obligatorio={descriptor.obligatorio || undefined}>
      <Campo
        etiqueta={descriptor.etiqueta}
        obligatorio={descriptor.obligatorio}
        ayuda={descriptor.ejemplo && !sugerencia ? `Por ejemplo: ${descriptor.ejemplo}` : undefined}
        error={mensaje}
        comoGrupo={descriptor.control === 'casilla'}
      >
        {(controlCampo) => {
          const comunes = { ...controlCampo, 'data-clave': clave }
          switch (descriptor.control) {
            case 'proveedor':
              return (
                <Controller
                  control={control}
                  name="proveedorId"
                  render={({ field }) => (
                    <SelectorProveedor {...comunes} proveedores={proveedores} valor={field.value || null} alCambiar={(id) => field.onChange(id ?? '')} />
                  )}
                />
              )
            case 'lista':
              return (
                <Controller
                  control={control}
                  name={nombre}
                  render={({ field }) => (
                    <Select value={(field.value as string) || ''} onValueChange={field.onChange}>
                      <SelectTrigger className="w-full" {...comunes}>
                        <SelectValue placeholder="Elige una opción" />
                      </SelectTrigger>
                      <SelectContent>
                        {descriptor.opciones.map((opcion) => (
                          <SelectItem key={opcion} value={opcion}>
                            {opcion}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              )
            case 'casilla':
              return (
                <Controller
                  control={control}
                  name={nombre}
                  render={({ field }) => (
                    <label className="flex items-center gap-2 text-sm">
                      <Checkbox
                        data-clave={clave}
                        checked={field.value === 'true'}
                        onCheckedChange={(marcada) => field.onChange(marcada === true ? 'true' : 'false')}
                      />
                      Sí
                    </label>
                  )}
                />
              )
            case 'fecha':
              return (
                <Controller
                  control={control}
                  name={nombre}
                  render={({ field }) => <CampoFechaTexto {...comunes} name={field.name} ref={field.ref} onBlur={field.onBlur} value={String(field.value ?? '')} onChange={field.onChange} />}
                />
              )
            case 'numero':
              return <Input {...comunes} inputMode="decimal" {...register(nombre)} />
            default:
              return <Input {...comunes} autoComplete="off" {...register(nombre)} />
          }
        }}
      </Campo>

      {sugerencia && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <EstadoBadge etiqueta={`Sugerido · ${ETIQUETAS_NIVEL[sugerencia.nivel]}`} tono={TONO_NIVEL[sugerencia.nivel]} />
          {sugerencia.valorLeido && (
            <span className="text-muted-foreground">
              Leído: «{sugerencia.valorLeido}»
              {sugerencia.lista && <span> · corregido con la lista de {sugerencia.lista}</span>}
            </span>
          )}
          {!sugerencia.valorLeido && sugerencia.lista && sugerencia.nivel !== 'revisar' && (
            <span className="text-muted-foreground">Coincide con la lista de {sugerencia.lista}</span>
          )}
          {pideConfirmar && (
            <Button type="button" size="xs" variant="outline" onClick={() => alConfirmar(clave)}>
              Confirmar {descriptor.etiqueta.toLowerCase()}
            </Button>
          )}
          {sugerencia.nivel === 'revisar' && confirmada && (
            <span className="inline-flex items-center gap-1 text-emerald-800">
              <CheckCircle2 className="size-3.5" aria-hidden />
              Revisado
            </span>
          )}
        </div>
      )}
    </div>
  )
}
