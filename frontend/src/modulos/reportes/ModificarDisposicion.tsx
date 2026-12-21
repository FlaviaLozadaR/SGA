import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsDown, ChevronsUp, RotateCcw, Save, Search } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { CATEGORIAS_DE_COLUMNA, COLUMNAS, COLUMNA_POR_ID, type ColumnaId, type Disposicion } from './reporte'

type Pestana = 'columnas' | 'orden'

interface Props {
  disposicion: Disposicion
  alAplicar: (disposicion: Disposicion) => void
  alGuardarComo: (disposicion: Disposicion) => void
  alRestablecer: () => void
  alCerrar: () => void
}

function Fila({ seleccionada, alElegir, alDobleClic, children }: { seleccionada: boolean; alElegir: () => void; alDobleClic: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={alElegir} onDoubleClick={alDobleClic} aria-pressed={seleccionada} className={`block w-full px-3 py-2 text-left text-xs select-none ${seleccionada ? 'bg-primary/10 font-semibold text-primary ring-1 ring-primary ring-inset' : 'hover:bg-muted/60'}`}>
      {children}
    </button>
  )
}

/** Elegir y ordenar las columnas del reporte, y guardarlas como un layout propio. */
export function ModificarDisposicion({ disposicion, alAplicar, alGuardarComo, alRestablecer, alCerrar }: Props) {
  const [pestana, setPestana] = useState<Pestana>('columnas')
  const [visibles, setVisibles] = useState<ColumnaId[]>(disposicion.columnas)
  const [elegidaVisible, setElegidaVisible] = useState<ColumnaId | null>(disposicion.columnas[0] ?? null)
  const [elegidaDisponible, setElegidaDisponible] = useState<ColumnaId | null>(null)
  const [buscarVisibles, setBuscarVisibles] = useState('')
  const [buscarDisponibles, setBuscarDisponibles] = useState('')
  const [categoria, setCategoria] = useState('Todas')
  const [ordenarPor, setOrdenarPor] = useState<ColumnaId>(disposicion.orden?.columna ?? disposicion.columnas[0] ?? ('documentCode' as ColumnaId))
  const [sentido, setSentido] = useState<'asc' | 'desc'>(disposicion.orden?.sentido ?? 'asc')
  const [guardando, setGuardando] = useState(false)
  const [nombre, setNombre] = useState(disposicion.delSistema ? '' : disposicion.nombre)
  const [descripcion, setDescripcion] = useState(disposicion.delSistema ? '' : disposicion.descripcion)
  const [porDefecto, setPorDefecto] = useState(disposicion.porDefecto)

  const coincide = (id: ColumnaId, texto: string) => {
    const t = texto.trim().toLowerCase()
    if (!t) return true
    const c = COLUMNA_POR_ID.get(id)
    return Boolean(c && (c.encabezado.toLowerCase().includes(t) || c.etiqueta.toLowerCase().includes(t)))
  }
  const disponibles = useMemo(() => COLUMNAS.filter((c) => !visibles.includes(c.id)).map((c) => c.id), [visibles])
  const visiblesFiltradas = visibles.filter((id) => coincide(id, buscarVisibles))
  const disponiblesFiltradas = disponibles.filter((id) => (categoria === 'Todas' || COLUMNA_POR_ID.get(id)?.categoria === categoria) && coincide(id, buscarDisponibles))
  // El orden debe ser por una columna que se vea.
  const columnaDeOrden = visibles.includes(ordenarPor) ? ordenarPor : (visibles[0] ?? 'documentCode')

  const mover = (haciaArriba: boolean) => {
    if (!elegidaVisible) return
    const i = visibles.indexOf(elegidaVisible)
    const j = haciaArriba ? i - 1 : i + 1
    if (i < 0 || j < 0 || j >= visibles.length) return
    const copia = [...visibles]
    copia.splice(j, 0, ...copia.splice(i, 1))
    setVisibles(copia)
  }
  const alExtremo = (alPrincipio: boolean) => {
    if (!elegidaVisible) return
    const resto = visibles.filter((id) => id !== elegidaVisible)
    setVisibles(alPrincipio ? [elegidaVisible, ...resto] : [...resto, elegidaVisible])
  }
  const agregar = () => {
    if (!elegidaDisponible) return
    const i = disponiblesFiltradas.indexOf(elegidaDisponible)
    setVisibles([...visibles, elegidaDisponible])
    setElegidaVisible(elegidaDisponible)
    setElegidaDisponible(disponiblesFiltradas[i + 1] ?? disponiblesFiltradas[i - 1] ?? null)
  }
  const quitar = () => {
    if (!elegidaVisible || visibles.length <= 1) return
    const i = visibles.indexOf(elegidaVisible)
    const resto = visibles.filter((id) => id !== elegidaVisible)
    setVisibles(resto)
    setElegidaDisponible(elegidaVisible)
    setElegidaVisible(resto[i] ?? resto[i - 1] ?? null)
  }

  const armada = (): Disposicion => ({ ...disposicion, columnas: visibles, orden: { columna: columnaDeOrden, sentido } })

  const guardar = (e: FormEvent) => {
    e.preventDefault()
    const limpio = nombre.trim() || 'Layout personalizado'
    alGuardarComo({ id: '', nombre: limpio, descripcion: descripcion.trim() || 'Layout personalizado', porDefecto, columnas: visibles, orden: { columna: columnaDeOrden, sentido }, delSistema: false })
  }

  return (
    <>
      <Dialog open={!guardando} onOpenChange={(abierto) => !abierto && alCerrar()}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Configurar columnas y layout</DialogTitle>
            <DialogDescription>
              Layout actual: <strong>{disposicion.nombre}</strong>
              {disposicion.porDefecto && ' (por defecto)'}
            </DialogDescription>
          </DialogHeader>

          <div role="tablist" className="flex gap-1 border-b text-sm">
            {(
              [
                ['columnas', `Columnas visibles (${visibles.length})`],
                ['orden', 'Ordenamiento'],
              ] as const
            ).map(([id, texto]) => (
              <button key={id} type="button" role="tab" aria-selected={pestana === id} onClick={() => setPestana(id)} className={`-mb-px border-b-2 px-4 py-2 font-medium ${pestana === id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
                {texto}
              </button>
            ))}
          </div>

          {pestana === 'columnas' && (
            <div className="grid items-stretch gap-3 md:grid-cols-12">
              <div className="flex flex-col overflow-hidden rounded-lg border md:col-span-5">
                <div className="flex items-center justify-between border-b bg-muted/40 p-2.5">
                  <span className="text-xs font-semibold">Columnas visualizadas ({visibles.length})</span>
                  <div className="flex gap-1">
                    <Button type="button" variant="outline" size="icon-sm" aria-label="Mover al principio" title="Mover al principio" onClick={() => alExtremo(true)}>
                      <ChevronsUp className="size-3.5" aria-hidden />
                    </Button>
                    <Button type="button" variant="outline" size="icon-sm" aria-label="Subir una posición" title="Subir una posición" onClick={() => mover(true)}>
                      <ArrowUp className="size-3.5" aria-hidden />
                    </Button>
                    <Button type="button" variant="outline" size="icon-sm" aria-label="Bajar una posición" title="Bajar una posición" onClick={() => mover(false)}>
                      <ArrowDown className="size-3.5" aria-hidden />
                    </Button>
                    <Button type="button" variant="outline" size="icon-sm" aria-label="Mover al final" title="Mover al final" onClick={() => alExtremo(false)}>
                      <ChevronsDown className="size-3.5" aria-hidden />
                    </Button>
                  </div>
                </div>
                <div className="relative border-b p-2">
                  <Search className="absolute top-4 left-4.5 size-3.5 text-muted-foreground" aria-hidden />
                  <Input value={buscarVisibles} onChange={(e) => setBuscarVisibles(e.target.value)} aria-label="Buscar en las columnas visualizadas" placeholder="Buscar en visualizadas…" className="h-7 pl-8 text-xs" />
                </div>
                <div className="max-h-[340px] min-h-[300px] flex-1 divide-y overflow-y-auto">
                  {visiblesFiltradas.map((id, i) => (
                    <Fila key={id} seleccionada={elegidaVisible === id} alElegir={() => setElegidaVisible(id)} alDobleClic={quitar}>
                      <span className="mr-2 font-mono text-[10px] text-muted-foreground">{i + 1}.</span>
                      {COLUMNA_POR_ID.get(id)?.etiqueta}
                    </Fila>
                  ))}
                  {visiblesFiltradas.length === 0 && <p className="p-4 text-center text-xs text-muted-foreground">No hay columnas que coincidan.</p>}
                </div>
              </div>

              <div className="flex flex-row items-center justify-center gap-2 py-2 md:col-span-2 md:flex-col">
                <Button type="button" size="sm" onClick={agregar} disabled={!elegidaDisponible} title="Incorporar la columna a la vista (o doble clic en la lista)">
                  <ChevronLeft className="hidden size-4 md:inline" aria-hidden /> Agregar
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={quitar} disabled={!elegidaVisible || visibles.length <= 1} title="Quitar la columna de la vista">
                  Quitar <ChevronRight className="hidden size-4 md:inline" aria-hidden />
                </Button>
              </div>

              <div className="flex flex-col overflow-hidden rounded-lg border md:col-span-5">
                <div className="flex items-center justify-between gap-2 border-b bg-muted/40 p-2.5">
                  <span className="text-xs font-semibold">Columnas disponibles ({disponibles.length})</span>
                  <Select value={categoria} onValueChange={setCategoria}>
                    <SelectTrigger aria-label="Categoría de columnas" className="h-7 w-44 text-[11px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {['Todas', ...CATEGORIAS_DE_COLUMNA].map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="relative border-b p-2">
                  <Search className="absolute top-4 left-4.5 size-3.5 text-muted-foreground" aria-hidden />
                  <Input value={buscarDisponibles} onChange={(e) => setBuscarDisponibles(e.target.value)} aria-label="Buscar en las columnas disponibles" placeholder="Buscar campo disponible…" className="h-7 pl-8 text-xs" />
                </div>
                <div className="max-h-[340px] min-h-[300px] flex-1 divide-y overflow-y-auto">
                  {disponiblesFiltradas.map((id) => {
                    const c = COLUMNA_POR_ID.get(id)
                    return (
                      <Fila key={id} seleccionada={elegidaDisponible === id} alElegir={() => setElegidaDisponible(id)} alDobleClic={agregar}>
                        <span className="block truncate font-medium">{c?.etiqueta}</span>
                        <span className="mt-0.5 block text-[10px] font-normal text-muted-foreground">{c?.categoria}</span>
                      </Fila>
                    )
                  })}
                  {disponiblesFiltradas.length === 0 && <p className="p-4 text-center text-xs text-muted-foreground">Todas las columnas de esta categoría ya están visualizadas.</p>}
                </div>
              </div>
            </div>
          )}

          {pestana === 'orden' && (
            <div className="mx-auto w-full max-w-md space-y-4 rounded-xl border bg-muted/30 p-4 text-sm">
              <p className="font-semibold">Clasificación principal de la tabla</p>
              <div className="space-y-1.5">
                <Label htmlFor="rep-orden-columna">Ordenar por columna</Label>
                <Select value={columnaDeOrden} onValueChange={(v) => setOrdenarPor(v as ColumnaId)}>
                  <SelectTrigger id="rep-orden-columna" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {visibles.map((id) => (
                      <SelectItem key={id} value={id}>
                        {COLUMNA_POR_ID.get(id)?.etiqueta}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Sentido</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Button type="button" variant={sentido === 'asc' ? 'default' : 'outline'} onClick={() => setSentido('asc')}>
                    Ascendente (A-Z, 0-9)
                  </Button>
                  <Button type="button" variant={sentido === 'desc' ? 'default' : 'outline'} onClick={() => setSentido('desc')}>
                    Descendente (Z-A, 9-0)
                  </Button>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="flex-wrap sm:justify-between">
            <div className="flex gap-2">
              <Button type="button" onClick={() => alAplicar(armada())}>
                Aplicar a la tabla
              </Button>
              <Button type="button" variant="outline" onClick={() => setGuardando(true)}>
                <Save className="size-4" aria-hidden /> Guardar como…
              </Button>
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={alRestablecer}>
                <RotateCcw className="size-4" aria-hidden /> Restablecer
              </Button>
              <Button type="button" variant="outline" onClick={alCerrar}>
                Cancelar
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={guardando} onOpenChange={(abierto) => !abierto && setGuardando(false)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Guardar layout</DialogTitle>
            <DialogDescription>Queda guardado en este navegador y lo puedes elegir cuando quieras.</DialogDescription>
          </DialogHeader>
          <form onSubmit={guardar} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rep-layout-nombre">Nombre del layout</Label>
              <Input id="rep-layout-nombre" required value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Mi vista de contratos y custodia" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rep-layout-descripcion">Descripción breve</Label>
              <Textarea id="rep-layout-descripcion" rows={2} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Para qué sirve este layout…" />
            </div>
            <label className="flex items-start gap-2 rounded-lg border bg-muted/30 p-3 text-sm">
              <Checkbox checked={porDefecto} onCheckedChange={(v) => setPorDefecto(v === true)} className="mt-0.5" />
              <span>
                <span className="font-medium">Definir como layout por defecto</span>
                <span className="block text-xs text-muted-foreground">Se carga solo cada vez que ejecutes el reporte.</span>
              </span>
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setGuardando(false)}>
                Cancelar
              </Button>
              <Button type="submit">Guardar layout</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
