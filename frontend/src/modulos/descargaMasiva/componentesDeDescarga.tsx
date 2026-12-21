import { Bookmark, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CAMPOS_DE_NOMBRE, SEPARADORES, type CampoDeNombre, type IdSeparador, type NivelDeCarpeta, type NodoDeArbol } from './descargaMasiva'

export const selectClase = 'h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'

export function Etiqueta({ texto, children }: { texto: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1 text-xs font-medium text-muted-foreground">
      {texto}
      <div className="text-sm font-normal text-foreground">{children}</div>
    </label>
  )
}

export function Arbol({ nodos, nivel }: { nodos: NodoDeArbol[]; nivel: number }) {
  return (
    <>
      {nodos.map((n, i) => (
        <div key={`${n.nombre}-${i}`}>
          <p className={n.esCarpeta ? 'text-amber-300' : ''} style={{ paddingLeft: `${nivel * 0.75}rem` }}>
            {n.esCarpeta ? `${n.nombre}/` : n.nombre}
          </p>
          {n.esCarpeta && <Arbol nodos={n.hijos} nivel={nivel + 1} />}
        </div>
      ))}
    </>
  )
}

export function BotonDePlantilla({ alGuardar }: { alGuardar: (nombre: string) => void }) {
  const [abierto, setAbierto] = useState(false)
  const [nombre, setNombre] = useState('')
  if (!abierto) {
    return (
      <Button type="button" variant="outline" size="sm" onClick={() => setAbierto(true)}>
        <Bookmark aria-hidden /> Guardar esta configuración como Plantilla
      </Button>
    )
  }
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (nombre.trim() === '') return
        alGuardar(nombre.trim())
        setNombre('')
        setAbierto(false)
      }}
    >
      <Input autoFocus className="h-8 w-56" placeholder="Nombre de la plantilla" value={nombre} onChange={(e) => setNombre(e.target.value)} />
      <Button type="submit" size="sm">
        Guardar
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => setAbierto(false)}>
        Cancelar
      </Button>
    </form>
  )
}

/** Un nivel de carpeta (o el nombre del archivo): piezas (dato del documento o texto fijo) y su separador. */
export function ConstructorDeNivel({ titulo, numero, nivel, alCambiar, alQuitar, columnas }: { titulo: string; numero?: number; nivel: NivelDeCarpeta; alCambiar: (n: NivelDeCarpeta) => void; alQuitar?: () => void; columnas?: string[] }) {
  const [campo, setCampo] = useState<CampoDeNombre>('codigo')
  const [columna, setColumna] = useState(columnas?.[0] ?? '')
  const [texto, setTexto] = useState('')
  return (
    <div className="space-y-2 rounded-xl border p-3">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-2 font-medium">
          {numero !== undefined && <span className="flex size-5 items-center justify-center rounded border text-[11px] text-muted-foreground">{numero}</span>}
          {titulo}
        </span>
        <span className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Separador:</span>
          <select aria-label="Separador" className="h-8 rounded-md border bg-background px-2 text-xs" value={nivel.separador} onChange={(e) => alCambiar({ ...nivel, separador: e.target.value as IdSeparador })}>
            {SEPARADORES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.etiqueta}
              </option>
            ))}
          </select>
          {alQuitar && (
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Quitar ${titulo}`} onClick={alQuitar}>
              <Trash2 className="size-4" aria-hidden />
            </Button>
          )}
        </span>
      </div>
      <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border bg-muted/30 p-2">
        {nivel.partes.length === 0 && <span className="text-xs text-muted-foreground">Agrega al menos un dato.</span>}
        {nivel.partes.map((p, i) => (
          <span key={i} className="inline-flex items-center gap-1 rounded-md border bg-white px-2 py-0.5 text-xs">
            <span className="text-[10px] font-semibold text-primary">{p.tipo === 'campo' ? 'SGA' : p.tipo === 'columna' ? 'XLS' : 'T'}</span>
            {p.tipo === 'campo' ? CAMPOS_DE_NOMBRE.find((c) => c.id === p.campo)?.etiqueta : p.tipo === 'columna' ? p.columna : p.texto}
            <button type="button" aria-label="Quitar" className="text-muted-foreground hover:text-foreground" onClick={() => alCambiar({ ...nivel, partes: nivel.partes.filter((_, j) => j !== i) })}>
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Dato del SGA" className="h-8 rounded-md border bg-background px-2 text-xs" value={campo} onChange={(e) => setCampo(e.target.value as CampoDeNombre)}>
          {CAMPOS_DE_NOMBRE.map((c) => (
            <option key={c.id} value={c.id}>
              SGA: {c.etiqueta}
            </option>
          ))}
        </select>
        <Button type="button" size="sm" className="bg-neutral-800 text-white hover:bg-neutral-700" onClick={() => alCambiar({ ...nivel, partes: [...nivel.partes, { tipo: 'campo', campo }] })}>
          + SGA
        </Button>
        {columnas && columnas.length > 0 && (
          <>
            <select aria-label="Columna del Excel" className="h-8 max-w-48 rounded-md border bg-background px-2 text-xs" value={columna} onChange={(e) => setColumna(e.target.value)}>
              {columnas.map((c) => (
                <option key={c} value={c}>
                  Excel: {c}
                </option>
              ))}
            </select>
            <Button type="button" size="sm" className="bg-emerald-700 text-white hover:bg-emerald-600" disabled={columna === ''} onClick={() => alCambiar({ ...nivel, partes: [...nivel.partes, { tipo: 'columna', columna }] })}>
              + Excel
            </Button>
          </>
        )}
        <Input aria-label="Texto fijo" className="h-8 w-40 text-xs" placeholder="Texto fijo (ej. OS)" value={texto} onChange={(e) => setTexto(e.target.value)} />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={texto.trim() === ''}
          onClick={() => {
            alCambiar({ ...nivel, partes: [...nivel.partes, { tipo: 'texto', texto: texto.trim() }] })
            setTexto('')
          }}
        >
          + Texto
        </Button>
      </div>
    </div>
  )
}
