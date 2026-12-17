import { TriangleAlert } from 'lucide-react'
import { Controller, useFormContext } from 'react-hook-form'
import { Campo } from '@/components/comunes/Campo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ETIQUETAS_ESTADO_DOCUMENTO } from '@/lib/etiquetas'
import { MOTIVOS_DUPLICADO, valorDeClave, type ClaveCampo, type Documento, type Proveedor } from '@/modelo'
import type { DescriptorCampo } from './campos'
import type { ValoresFormulario } from './formulario'

interface Props {
  duplicados: readonly Documento[]
  identificadores: readonly DescriptorCampo[]
  /** Lo que se escribió ahora en cada campo identificador, ya en el formato de comparación. */
  actual: (clave: ClaveCampo) => string
  proveedores: readonly Proveedor[]
}

/**
 * Aviso de que ya existe un documento con los mismos datos identificadores. No bloquea: para registrar
 * igual hay que decir por qué (una copia, una versión…).
 */
export function AvisoDuplicado({ duplicados, identificadores, actual, proveedores }: Props) {
  const { control, formState } = useFormContext<ValoresFormulario>()
  const [primero] = duplicados
  if (!primero) return null
  const mostrar = (clave: ClaveCampo, valor: string) =>
    clave === 'proveedorId' ? (proveedores.find((p) => p.id === valor)?.empresa ?? valor) : valor || '—'

  return (
    <section aria-label="Posible duplicado" className="space-y-3 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
      <div role="alert" className="flex items-start gap-2">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        <div>
          <p className="font-medium">
            {duplicados.length === 1
              ? 'Posible duplicado: ya existe un documento con los mismos datos identificadores.'
              : `Posible duplicado: ya existen ${duplicados.length} documentos con los mismos datos identificadores.`}
          </p>
          <p className="text-xs">Puedes registrarlo igual si es una copia o una versión distinta; solo indica el motivo.</p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">Comparación con el documento existente</caption>
          <thead>
            <tr className="border-b border-amber-300">
              <th scope="col" className="py-1 pr-3 font-medium">
                Campo
              </th>
              <th scope="col" className="py-1 pr-3 font-medium">
                Este documento
              </th>
              <th scope="col" className="py-1 font-medium">
                Ya registrado ({primero.codigoBarras})
              </th>
            </tr>
          </thead>
          <tbody>
            {identificadores.map((campo) => (
              <tr key={campo.clave} className="border-b border-amber-200 last:border-0">
                <th scope="row" className="py-1 pr-3 font-normal">
                  {campo.etiqueta}
                </th>
                <td className="py-1 pr-3 font-medium">{mostrar(campo.clave, actual(campo.clave))}</td>
                <td className="py-1 font-medium">{mostrar(campo.clave, valorDeClave(primero, campo.clave))}</td>
              </tr>
            ))}
            <tr>
              <th scope="row" className="py-1 pr-3 font-normal">
                Título
              </th>
              <td className="py-1 pr-3" />
              <td className="py-1">{primero.titulo}</td>
            </tr>
            <tr>
              <th scope="row" className="py-1 pr-3 font-normal">
                Estado
              </th>
              <td className="py-1 pr-3" />
              <td className="py-1">{ETIQUETAS_ESTADO_DOCUMENTO[primero.estado]}</td>
            </tr>
          </tbody>
        </table>
      </div>
      {duplicados.length > 1 && (
        <p className="text-xs">
          Otros con los mismos datos: {duplicados.slice(1, 6).map((d) => d.codigoBarras).join(', ')}
          {duplicados.length > 6 ? '…' : ''}
        </p>
      )}

      <Controller
        control={control}
        name="motivoDuplicado"
        render={({ field }) => (
          <Campo etiqueta="Motivo para registrarlo igual" obligatorio error={formState.errors.motivoDuplicado?.message}>
            {(controlCampo) => (
              <div className="space-y-2">
                <Input {...controlCampo} {...field} data-clave="motivoDuplicado" autoComplete="off" className="bg-white" />
                <div className="flex flex-wrap gap-1.5">
                  {MOTIVOS_DUPLICADO.map((motivo) => (
                    <Button key={motivo} type="button" size="xs" variant="outline" className="bg-white" onClick={() => field.onChange(motivo)}>
                      {motivo}
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </Campo>
        )}
      />
    </section>
  )
}
