import { useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { CampoAdministrado } from '@/modelo'
import { FormularioDeCampo, SeccionCatalogosYCampos } from './SeccionCatalogosYCampos'

/** «Agregar campo»: crear uno nuevo o administrar los que ya existen (editar, opciones de las listas y eliminar). */
export function DialogoCatalogoDeCampos({ campos, alCerrar }: { campos: readonly CampoAdministrado[]; alCerrar: () => void }) {
  const [pestana, setPestana] = useState<'nuevo' | 'existentes'>('nuevo')
  // Cada alta vacía el formulario y se cuenta en la pestaña.
  const [altas, setAltas] = useState(0)

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && alCerrar()}>
      <DialogContent className={`max-h-[92vh] overflow-y-auto ${pestana === 'existentes' ? 'sm:max-w-5xl' : 'sm:max-w-xl'}`}>
        <DialogHeader>
          <DialogTitle>Catálogo de campos</DialogTitle>
          <DialogDescription>Crea campos que se pueden usar en varios tipos y administra las opciones de las listas.</DialogDescription>
        </DialogHeader>
        <div role="tablist" aria-label="Catálogo de campos" className="flex gap-4 border-b text-sm font-medium">
          {(['nuevo', 'existentes'] as const).map((id) => (
            <button key={id} type="button" role="tab" aria-selected={pestana === id} onClick={() => setPestana(id)} className={`-mb-px border-b-2 px-1 pb-2 ${pestana === id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`}>
              {id === 'nuevo' ? 'Nuevo campo' : `Catálogo existente (${campos.length + altas})`}
            </button>
          ))}
        </div>
        {pestana === 'nuevo' ? <FormularioDeCampo key={altas} campos={campos} alCerrar={alCerrar} alTerminar={() => setAltas(altas + 1)} /> : <SeccionCatalogosYCampos sinAgregar />}
      </DialogContent>
    </Dialog>
  )
}
