import { Lightbulb } from 'lucide-react'
import { Controller, useFormContext } from 'react-hook-form'
import { Campo } from '@/components/comunes/Campo'
import { SelectorGerencia } from '@/components/comunes/SelectorGerencia'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { DEFINICION_CAMPOS_BASE, type ClaveCampo, type Gerencia, type Proveedor, type TipoDocumental } from '@/modelo'
import type { DatosRecordados } from './ayudas'
import type { DescriptorCampo } from './campos'
import { CampoDelTipo } from './CampoDelTipo'
import type { ValoresFormulario } from './formulario'
import type { Sugerencia } from './sugerencias'

interface Props {
  gerencias: readonly Gerencia[]
  tiposDisponibles: readonly TipoDocumental[]
  descriptores: readonly DescriptorCampo[]
  proveedores: readonly Proveedor[]
  sugerencias: Partial<Record<ClaveCampo, Sugerencia>>
  confirmadas: ReadonlySet<ClaveCampo>
  recordado: DatosRecordados | null
  alUsarRecordado: () => void
  alConfirmar: (clave: ClaveCampo) => void
  alEnfocar: (clave: ClaveCampo) => void
  /** Cambiar la gerencia invalida la caja elegida, que es de otra. */
  alCambiarGerencia: () => void
}

/** Pestaña 1: los datos del documento y los campos propios de su tipo documental. */
export function PestanaDatos({
  gerencias,
  tiposDisponibles,
  descriptores,
  proveedores,
  sugerencias,
  confirmadas,
  recordado,
  alUsarRecordado,
  alConfirmar,
  alEnfocar,
  alCambiarGerencia,
}: Props) {
  const { register, control, formState } = useFormContext<ValoresFormulario>()
  const errores = formState.errors

  return (
    <div className="space-y-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <Campo etiqueta="Código del documento" ayuda="Opcional. El propio del documento, como un número de oficio." error={errores.codigoDocumento?.message}>
          {(c) => <Input {...c} data-clave="codigoDocumento" autoComplete="off" {...register('codigoDocumento')} />}
        </Campo>
        <Campo etiqueta="Fecha del documento" ayuda="Día/mes/año." error={errores.fechaDocumento?.message}>
          {(c) => <Input {...c} data-clave="fechaDocumento" inputMode="numeric" placeholder="dd/mm/aaaa" {...register('fechaDocumento')} />}
        </Campo>
        <div className="sm:col-span-2">
          <Campo etiqueta="Título" obligatorio error={errores.titulo?.message}>
            {(c) => <Input {...c} data-clave="titulo" autoComplete="off" {...register('titulo')} />}
          </Campo>
        </div>
        <Campo etiqueta="Folio" error={errores.folio?.message}>
          {(c) => <Input {...c} data-clave="folio" autoComplete="off" {...register('folio')} />}
        </Campo>
        <Campo etiqueta="Gerencia" obligatorio error={errores.gerenciaId?.message}>
          {(c) => (
            <Controller
              control={control}
              name="gerenciaId"
              render={({ field }) => (
                <SelectorGerencia
                  {...c}
                  gerencias={gerencias}
                  valor={field.value || null}
                  alCambiar={(id) => {
                    field.onChange(id ?? '')
                    alCambiarGerencia()
                  }}
                />
              )}
            />
          )}
        </Campo>
        <div className="sm:col-span-2">
          <Campo etiqueta="Observaciones" error={errores.observaciones?.message}>
            {(c) => <Textarea {...c} data-clave="observaciones" rows={2} {...register('observaciones')} />}
          </Campo>
        </div>
        <Campo etiqueta="Versión" obligatorio comoGrupo error={errores.version?.message}>
          {({ id }) => (
            <Controller
              control={control}
              name="version"
              render={({ field }) => (
                <RadioGroup aria-labelledby={id} value={field.value} onValueChange={field.onChange} className="flex gap-5">
                  <label className="flex items-center gap-2 text-sm">
                    <RadioGroupItem value="original" /> Original
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <RadioGroupItem value="copia" /> Copia
                  </label>
                </RadioGroup>
              )}
            />
          )}
        </Campo>
        <div className="grid grid-cols-2 gap-4">
          {(['seDigitaliza', 'seEscanea'] as const).map((nombre) => (
            <Campo key={nombre} etiqueta={nombre === 'seDigitaliza' ? 'Se digitaliza' : 'Se escanea'} obligatorio comoGrupo>
              {({ id }) => (
                <Controller
                  control={control}
                  name={nombre}
                  render={({ field }) => (
                    <RadioGroup aria-labelledby={id} value={field.value} onValueChange={field.onChange} className="flex gap-4">
                      <label className="flex items-center gap-2 text-sm">
                        <RadioGroupItem value="si" /> Sí
                      </label>
                      <label className="flex items-center gap-2 text-sm">
                        <RadioGroupItem value="no" /> No
                      </label>
                    </RadioGroup>
                  )}
                />
              )}
            </Campo>
          ))}
        </div>
        <div className="sm:col-span-2">
          <Campo etiqueta="Tipo documental" obligatorio error={errores.tipoDocumentalId?.message} ayuda="Al elegirlo aparecen los campos propios de ese tipo.">
            {(c) => (
              <Controller
                control={control}
                name="tipoDocumentalId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="w-full" {...c} data-clave="tipoDocumentalId">
                      <SelectValue placeholder="Elige un tipo documental" />
                    </SelectTrigger>
                    <SelectContent>
                      {tiposDisponibles.map((tipo) => (
                        <SelectItem key={tipo.id} value={tipo.id}>
                          {tipo.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            )}
          </Campo>
        </div>
      </div>

      <section aria-labelledby="campos-del-tipo" className="space-y-4 border-t pt-5">
        <h2 id="campos-del-tipo" className="text-sm font-semibold">
          Campos del tipo documental
        </h2>
        {descriptores.length === 0 ? (
          <p className="text-sm text-muted-foreground">Elige el tipo documental para ver los campos que pide.</p>
        ) : (
          <>
            {recordado && (
              <div className="flex flex-wrap items-center gap-3 rounded-md border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950">
                <Lightbulb className="size-4 shrink-0" aria-hidden />
                <p className="min-w-0 flex-1">
                  Este pedido ya tiene {recordado.documentos === 1 ? '1 documento registrado' : `${recordado.documentos} documentos registrados`}. Puedes completar{' '}
                  {Object.keys(recordado.datos)
                    .map((campo) => DEFINICION_CAMPOS_BASE[campo as keyof typeof DEFINICION_CAMPOS_BASE].etiqueta)
                    .join(', ')}{' '}
                  con sus datos.
                </p>
                <Button type="button" size="sm" variant="outline" className="bg-white" onClick={alUsarRecordado}>
                  Completar con esos datos
                </Button>
              </div>
            )}
            <div className="grid gap-5 sm:grid-cols-2">
              {descriptores.map((descriptor) => (
                <CampoDelTipo
                  key={descriptor.clave}
                  descriptor={descriptor}
                  sugerencia={sugerencias[descriptor.clave]}
                  confirmada={confirmadas.has(descriptor.clave)}
                  proveedores={proveedores}
                  alConfirmar={alConfirmar}
                  alEnfocar={alEnfocar}
                />
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  )
}
