import { Lightbulb } from 'lucide-react'
import { Controller, useFormContext, useWatch } from 'react-hook-form'
import { Campo } from '@/components/comunes/Campo'
import { CampoFechaTexto } from '@/components/comunes/CampoFecha'
import { SelectorGerencia } from '@/components/comunes/SelectorGerencia'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { GrupoOpciones } from '@/components/comunes/GrupoOpciones'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ETIQUETAS_SEGURIDAD } from '@/lib/etiquetas'
import { DEFINICION_CAMPOS_BASE, NIVELES_SEGURIDAD, type ClaveCampo, type Gerencia, type Proveedor, type TipoDocumental } from '@/modelo'
import type { DatosRecordados } from './ayudas'
import { SelectorDeSubtipo, SelectorDeTipo, useSelectoresDeTipo } from '@/components/comunes/SelectoresDeTipo'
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
  /** Elegir otro tipo reemplaza los campos; el editor avisa si había datos que se pierden. */
  alCambiarTipo: (tipoId: string) => void
  /** Lo que llena el sistema, en gris al pie: no se editan. */
  fechaRegistro: string
  gestor: string
}

const OPCIONES_VERSION = [
  { valor: 'original', etiqueta: 'Original' },
  { valor: 'copia', etiqueta: 'Copia' },
] as const

const OPCIONES_FORMATO = [
  { valor: 'fisico', etiqueta: 'Físico' },
  { valor: 'digital', etiqueta: 'Digital' },
] as const

const OPCIONES_SI_NO = [
  { valor: 'si', etiqueta: 'Sí' },
  { valor: 'no', etiqueta: 'No' },
] as const

/** Pestaña «Datos del documento»: la clasificación, los datos generales y los campos propios del tipo documental. */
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
  alCambiarTipo,
  fechaRegistro,
  gestor,
}: Props) {
  const { register, control, formState } = useFormContext<ValoresFormulario>()
  const errores = formState.errors
  const tipoActual = useWatch({ control, name: 'tipoDocumentalId' })
  const selectoresDeTipo = useSelectoresDeTipo(tiposDisponibles, tipoActual ?? '', alCambiarTipo)

  return (
    <div className="space-y-6">
      <section aria-labelledby="clasificacion" className="space-y-4">
        <h2 id="clasificacion" className="text-sm font-semibold">
          Clasificación
        </h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo etiqueta="Gerencia" obligatorio error={errores.gerenciaId?.message}>
            {(c) => (
              <Controller
                control={control}
                name="gerenciaId"
                render={({ field }) => (
                  <SelectorGerencia
                    // La gerencia es la de la solicitud: sus documentos y su caja no se mezclan con otra.
                    deshabilitado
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
          <Campo etiqueta="Formato" obligatorio comoGrupo error={errores.formato?.message}>
            {({ id }) => (
              <Controller
                control={control}
                name="formato"
                render={({ field }) => (
                  <GrupoOpciones aria-labelledby={id} opciones={OPCIONES_FORMATO} valor={field.value} alCambiar={field.onChange} className="flex gap-5" />
                )}
              />
            )}
          </Campo>
          <Campo etiqueta="Nivel de seguridad" obligatorio error={errores.nivelSeguridad?.message}>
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
        </div>
      </section>

      <section aria-labelledby="datos-generales" className="space-y-4 border-t pt-5">
        <h2 id="datos-generales" className="text-sm font-semibold">
          Datos del documento
        </h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo etiqueta="Código del documento" ayuda="Opcional. El propio del documento, como un número de oficio." error={errores.codigoDocumento?.message}>
            {(c) => <Input {...c} data-clave="codigoDocumento" autoComplete="off" {...register('codigoDocumento')} />}
          </Campo>
          <Campo etiqueta="Fecha del documento" ayuda="Día/mes/año." error={errores.fechaDocumento?.message}>
            {(c) => (
              <Controller
                control={control}
                name="fechaDocumento"
                render={({ field }) => <CampoFechaTexto {...c} data-clave="fechaDocumento" name={field.name} ref={field.ref} onBlur={field.onBlur} value={field.value} onChange={field.onChange} />}
              />
            )}
          </Campo>
          <div className="sm:col-span-2">
            <Campo etiqueta="Título" obligatorio error={errores.titulo?.message}>
              {(c) => <Input {...c} data-clave="titulo" autoComplete="off" {...register('titulo')} />}
            </Campo>
          </div>
          <Campo etiqueta="Folio" error={errores.folio?.message}>
            {(c) => <Input {...c} data-clave="folio" autoComplete="off" {...register('folio')} />}
          </Campo>
          <Campo
            etiqueta="Cantidad de páginas"
            obligatorio
            ayuda="Se llena al adjuntar el archivo. En papel, las páginas se cuentan a mano."
            error={errores.cantidadPaginas?.message}
          >
            {(c) => <Input {...c} data-clave="cantidadPaginas" inputMode="numeric" {...register('cantidadPaginas')} />}
          </Campo>
          <Campo etiqueta="Versión" obligatorio comoGrupo error={errores.version?.message}>
            {({ id }) => (
              <Controller
                control={control}
                name="version"
                render={({ field }) => (
                  <GrupoOpciones aria-labelledby={id} opciones={OPCIONES_VERSION} valor={field.value} alCambiar={field.onChange} className="flex gap-5" />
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
                      <GrupoOpciones aria-labelledby={id} opciones={OPCIONES_SI_NO} valor={field.value} alCambiar={field.onChange} className="flex gap-4" />
                    )}
                  />
                )}
              </Campo>
            ))}
          </div>
          <div className="sm:col-span-2">
            <Campo etiqueta="Tema" ayuda="Sirve para las búsquedas." error={errores.tema?.message}>
              {(c) => <Input {...c} data-clave="tema" autoComplete="off" {...register('tema')} />}
            </Campo>
          </div>
          <div className="sm:col-span-2">
            <Campo etiqueta="Observaciones" error={errores.observaciones?.message}>
              {(c) => <Textarea {...c} data-clave="observaciones" rows={2} {...register('observaciones')} />}
            </Campo>
          </div>
        </div>
      </section>

      <section aria-labelledby="campos-del-tipo" className="space-y-4 border-t pt-5">
        <h2 id="campos-del-tipo" className="text-sm font-semibold">
          Tipo documental y sus campos
        </h2>
        <p className="text-sm text-muted-foreground">Según el subtipo documental que elijas, aparecen sus campos propios.</p>
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo etiqueta="Tipo documental" obligatorio error={errores.tipoDocumentalId?.message}>
            {(c) => <SelectorDeTipo selectores={selectoresDeTipo} atributos={{ ...c, 'data-clave': 'tipoDocumentalId' }} textoVacio="Elige un tipo documental" />}
          </Campo>
          <Campo etiqueta="Subtipo documental" obligatorio>
            {(c) => <SelectorDeSubtipo selectores={selectoresDeTipo} atributos={c} />}
          </Campo>
        </div>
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

      <p className="border-t pt-4 text-xs text-muted-foreground">
        Registrado el {fechaRegistro} · Gestor: {gestor}. Los llena el sistema; no se escriben.
      </p>
    </div>
  )
}
