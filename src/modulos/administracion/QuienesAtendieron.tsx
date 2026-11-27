import type { Id, Usuario } from '@/modelo'

interface Props {
  /** Los Supervisores activos. */
  supervisores: readonly Usuario[]
  elegidos: readonly Id[]
  alCambiar: (ids: Id[]) => void
  /** Se intentó continuar sin marcar a nadie. */
  falta: boolean
}

/**
 * «¿Quién atendió esta solicitud?»: en Control de Calidad no hay un responsable; varios Supervisores pueden revisarla y, al
 * terminar, se marca quién o quiénes fueron.
 */
export function QuienesAtendieron({ supervisores, elegidos, alCambiar, falta }: Props) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">
        ¿Quién atendió esta solicitud? <span className="text-destructive">*</span>
      </legend>
      <div className={`divide-y rounded-md border ${falta ? 'border-destructive' : ''}`}>
        {supervisores.map((u) => (
          <label key={u.id} className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={elegidos.includes(u.id)}
              onChange={(e) => alCambiar(e.target.checked ? [...elegidos, u.id] : elegidos.filter((id) => id !== u.id))}
            />
            {u.nombre}
          </label>
        ))}
      </div>
      {falta && <p className="text-xs text-destructive">Marca al menos a un Supervisor.</p>}
    </fieldset>
  )
}
