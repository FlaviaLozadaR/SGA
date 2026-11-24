import { useEffect, useMemo, useState } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { grupoDe, gruposVisiblesDeTipos, subtipoDe } from '@/lib/tiposDocumentales'
import type { TipoDocumental } from '@/modelo'

/**
 * Los dos desplegables con los que se elige un tipo documental: primero el Tipo y, dentro de él, el Subtipo. Los campos dependen del
 * subtipo. Al elegir un tipo se elige también su primer subtipo (si tiene uno solo, es ese). El valor que sale es el id del subtipo.
 */
export function useSelectoresDeTipo(tipos: readonly TipoDocumental[], valor: string, alCambiar: (id: string) => void) {
  const [grupoElegido, setGrupoElegido] = useState('')
  const actual = tipos.find((t) => t.id === valor)
  const grupos = useMemo(() => {
    const visibles = tipos.filter((tipo) => tipo.visibleEnSelector !== false)
    if (actual?.visibleEnSelector === false) visibles.push({ ...actual, visibleEnSelector: true })
    return gruposVisiblesDeTipos(visibles)
  }, [actual, tipos])
  // Sin valor se olvida el tipo elegido antes (el formulario se limpió o cambió de solicitud).
  useEffect(() => {
    if (valor === '') setGrupoElegido('')
  }, [valor])
  const grupo = actual ? grupoDe(actual) : grupoElegido
  const subtipos = grupos.find((g) => g.grupo === grupo)?.tipos ?? []

  return {
    grupos,
    grupo,
    subtipos,
    /** El id del subtipo elegido, o vacío. */
    valor: actual ? valor : '',
    elegirGrupo(nombre: string) {
      setGrupoElegido(nombre)
      const primero = grupos.find((g) => g.grupo === nombre)?.tipos[0]
      if (primero) alCambiar(primero.id)
    },
    elegirSubtipo: alCambiar,
  }
}

type Selectores = ReturnType<typeof useSelectoresDeTipo>

interface PropsComunes {
  selectores: Selectores
  /** Para el `id` del desplegable y su etiqueta. */
  id?: string
  className?: string
  deshabilitado?: boolean
  /** Lo que se lee mientras no hay nada elegido. */
  textoVacio?: string
  /** Para que un campo envuelto en `Controller` o en un `Campo` reciba sus atributos (aria, id…). */
  atributos?: object
}

/** El desplegable del Tipo documental. */
export function SelectorDeTipo({ selectores, id, className, deshabilitado, textoVacio = 'Elige el tipo', atributos }: PropsComunes) {
  return (
    <Select value={selectores.grupo} onValueChange={selectores.elegirGrupo} disabled={deshabilitado ?? false}>
      <SelectTrigger id={id} className={className ?? 'w-full'} {...atributos}>
        <SelectValue placeholder={textoVacio} />
      </SelectTrigger>
      <SelectContent>
        {selectores.grupos.map((g) => (
          <SelectItem key={g.grupo} value={g.grupo}>
            {g.grupo}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** El desplegable del Subtipo documental: solo se puede abrir cuando ya hay un tipo. */
export function SelectorDeSubtipo({ selectores, id, className, deshabilitado, textoVacio = 'Elige primero el tipo', atributos }: PropsComunes) {
  return (
    <Select value={selectores.valor} onValueChange={selectores.elegirSubtipo} disabled={(deshabilitado ?? false) || selectores.subtipos.length === 0}>
      <SelectTrigger id={id} className={className ?? 'w-full'} {...atributos}>
        <SelectValue placeholder={textoVacio} />
      </SelectTrigger>
      <SelectContent>
        {selectores.subtipos.map((t) => (
          <SelectItem key={t.id} value={t.id}>
            {subtipoDe(t)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
