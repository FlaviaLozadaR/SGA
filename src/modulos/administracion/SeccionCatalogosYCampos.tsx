import { ArrowDown, ArrowUp, ArrowUpDown, Check, ListPlus, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { Fragment, useMemo, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { useConsulta } from '@/hooks/useConsulta'
import { CATALOGOS_DE_CAMPOS, NOMBRES_TIPO_DE_DATO, TIPOS_DE_DATO, type CampoAdministrado, type TipoDeDato } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useActor } from '@/sesion/sesion'
import {
  consultarCampos,
  motivoNoSePuedeCambiarElTipo,
  motivoNoSePuedeEliminar,
  OPCIONES_POR_PAGINA,
  problemasDelCampo,
  problemaDeLaLista,
  problemaDelNombre,
  textoDeOpciones,
  textoDeRango,
  textoDeUso,
  type ColumnaCampos,
} from './catalogosCampos'

const TODOS = '__todos'
const COLUMNAS: { id: ColumnaCampos; titulo: string; derecha?: boolean }[] = [
  { id: 'catalogo', titulo: 'Catálogo' },
  { id: 'nombre', titulo: 'Campo' },
  { id: 'tipoDato', titulo: 'Tipo de dato' },
  { id: 'tiposQueLoUsan', titulo: 'TipoDocs', derecha: true },
  { id: 'documentos', titulo: 'Documentos', derecha: true },
]

const nombreDelTipo = (tipo: TipoDeDato) => `${tipo} · ${NOMBRES_TIPO_DE_DATO[tipo]}`

export function SeccionCatalogosYCampos() {
  const actor = useActor()
  const consulta = useConsulta(() => listarTodo(servicios.camposAdministrados), 'admin:campos')
  const campos = useMemo(() => consulta.datos ?? [], [consulta.datos])

  const [texto, setTexto] = useState('')
  const [catalogo, setCatalogo] = useState(TODOS)
  const [orden, setOrden] = useState<{ columna: ColumnaCampos; direccion: 'asc' | 'desc' }>({ columna: 'catalogo', direccion: 'asc' })
  const [pagina, setPagina] = useState(1)
  const [porPagina, setPorPagina] = useState<number>(OPCIONES_POR_PAGINA[0])

  const [agregando, setAgregando] = useState(false)
  const [editandoLista, setEditandoLista] = useState<CampoAdministrado | null>(null)
  const [eliminando, setEliminando] = useState<CampoAdministrado | null>(null)
  const [enFila, setEnFila] = useState<{ id: string; nombre: string; tipoDato: TipoDeDato; lista: string } | null>(null)
  const [errorFila, setErrorFila] = useState<unknown>(null)
  const [guardandoFila, setGuardandoFila] = useState(false)

  const resultado = consultarCampos(campos, { texto, catalogo: catalogo === TODOS ? '' : catalogo, orden, pagina, porPagina })
  const hayFiltros = texto.trim() !== '' || catalogo !== TODOS

  function ordenarPor(columna: ColumnaCampos) {
    setOrden((actual) => ({ columna, direccion: actual.columna === columna && actual.direccion === 'asc' ? 'desc' : 'asc' }))
    setPagina(1)
  }

  function empezarEdicion(campo: CampoAdministrado) {
    setErrorFila(null)
    setEnFila({ id: campo.id, nombre: campo.nombre, tipoDato: campo.tipoDato, lista: '' })
  }

  async function guardarFila() {
    if (!enFila) return
    setGuardandoFila(true)
    setErrorFila(null)
    try {
      await servicios.camposAdministrados.actualizar(enFila.id, { nombre: enFila.nombre, tipoDato: enFila.tipoDato, lista: enFila.lista }, actor)
      toast.success('Campo actualizado.')
      setEnFila(null)
      consulta.reintentar()
    } catch (error) {
      setErrorFila(error)
    } finally {
      setGuardandoFila(false)
    }
  }

  if (consulta.error) {
    return (
      <MensajeError error={consulta.error}>
        <Button variant="outline" size="sm" onClick={consulta.reintentar}>
          Reintentar
        </Button>
      </MensajeError>
    )
  }

  return (
    <section className="space-y-4" aria-label="Catálogos y campos">
      <div className="rounded-lg border border-dashed bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
        <strong className="font-medium text-foreground">Datos de ejemplo.</strong> Un catálogo es un grupo de campos; un campo puede usarse en varios tipos
        documentales. Los campos propios ya se usan en Crear documento. Los datos fijos (pedido, proveedor, fechas…) todavía no se configuran aquí.
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="w-72 max-w-full">
          <Label htmlFor="filtro-catalogo" className="sr-only">
            Filtrar por catálogo
          </Label>
          <Select
            value={catalogo}
            onValueChange={(valor) => {
              setCatalogo(valor)
              setPagina(1)
            }}
          >
            <SelectTrigger id="filtro-catalogo" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Todos los catálogos</SelectItem>
              {CATALOGOS_DE_CAMPOS.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button onClick={() => setAgregando(true)}>
          <Plus aria-hidden /> Agregar campo
        </Button>
        <div className="ml-auto flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2 text-sm">
            <Label htmlFor="por-pagina" className="font-normal text-muted-foreground">
              Mostrar
            </Label>
            <Select
              value={String(porPagina)}
              onValueChange={(valor) => {
                setPorPagina(Number(valor))
                setPagina(1)
              }}
            >
              <SelectTrigger id="por-pagina" className="w-20">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {OPCIONES_POR_PAGINA.map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-muted-foreground">registros por página</span>
          </div>
          <div className="relative w-64 max-w-full">
            <Label htmlFor="buscar-campo" className="sr-only">
              Buscar campo
            </Label>
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
            <Input
              id="buscar-campo"
              className="pl-8"
              placeholder="Buscar"
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value)
                setPagina(1)
              }}
            />
          </div>
        </div>
      </div>

      {errorFila != null && <MensajeError error={errorFila} />}

      {consulta.cargando && !consulta.datos ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                {COLUMNAS.map((col) => {
                  const activa = orden.columna === col.id
                  const Icono = !activa ? ArrowUpDown : orden.direccion === 'asc' ? ArrowUp : ArrowDown
                  return (
                    <Fragment key={col.id}>
                    <TableHead
                      aria-sort={activa ? (orden.direccion === 'asc' ? 'ascending' : 'descending') : 'none'}
                      className={col.derecha ? 'text-right' : undefined}
                    >
                      <button type="button" onClick={() => ordenarPor(col.id)} className="inline-flex items-center gap-1 font-medium hover:text-foreground">
                        {col.titulo}
                        <Icono className={`size-3.5 ${activa ? '' : 'text-muted-foreground'}`} aria-hidden />
                      </button>
                    </TableHead>
                    {col.id === 'tipoDato' && (
                      <TableHead className="w-10 px-0">
                        <span className="sr-only">Editar lista</span>
                      </TableHead>
                    )}
                    </Fragment>
                  )
                })}
                <TableHead className="text-right">Opciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {resultado.filas.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={COLUMNAS.length + 2} className="py-10 text-center text-muted-foreground">
                    {campos.length === 0
                      ? 'Todavía no hay campos. Usa «Agregar campo» para crear el primero.'
                      : hayFiltros
                        ? 'Ningún campo coincide con la búsqueda o el filtro.'
                        : 'No hay campos para mostrar.'}
                    {hayFiltros && (
                      <div className="mt-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setTexto('')
                            setCatalogo(TODOS)
                            setPagina(1)
                          }}
                        >
                          Quitar búsqueda y filtro
                        </Button>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                resultado.filas.map((campo) => {
                  const editando = enFila?.id === campo.id ? enFila : null
                  const motivoEliminar = motivoNoSePuedeEliminar(campo)
                  const problemaNombre = editando ? problemaDelNombre(editando.nombre, campo.catalogo, campos, campo.id) : null
                  const necesitaLista = editando?.tipoDato === 'L' && campo.tipoDato !== 'L'
                  const problemaListaFila = necesitaLista && editando ? problemaDeLaLista(editando.lista) : null
                  return (
                    <TableRow key={campo.id}>
                      <TableCell>{campo.catalogo}</TableCell>
                      <TableCell className="font-medium">
                        {editando ? (
                          <div className="space-y-1">
                            <Input
                              aria-label={`Nombre del campo ${campo.nombre}`}
                              value={editando.nombre}
                              aria-invalid={!!problemaNombre}
                              onChange={(e) => setEnFila({ ...editando, nombre: e.target.value })}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !problemaNombre && !problemaListaFila) void guardarFila()
                                if (e.key === 'Escape') setEnFila(null)
                              }}
                            />
                            {problemaNombre && <p className="text-xs font-normal text-destructive">{problemaNombre}</p>}
                          </div>
                        ) : (
                          campo.nombre
                        )}
                      </TableCell>
                      <TableCell>
                        {editando ? (
                          <div className="space-y-1">
                            <Select
                              value={editando.tipoDato}
                              onValueChange={(valor) => setEnFila({ ...editando, tipoDato: valor as TipoDeDato })}
                              disabled={campo.documentos > 0}
                            >
                              <SelectTrigger aria-label={`Tipo de dato de ${campo.nombre}`} className="w-48">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {TIPOS_DE_DATO.map((t) => (
                                  <SelectItem key={t} value={t}>
                                    {nombreDelTipo(t)}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {campo.documentos > 0 && (
                              <p className="text-xs font-normal text-muted-foreground">
                                {motivoNoSePuedeCambiarElTipo(campo, campo.tipoDato === 'T' ? 'N' : 'T')}
                              </p>
                            )}
                            {necesitaLista && (
                              <div className="space-y-1">
                                <Input
                                  aria-label="Opciones de la lista"
                                  placeholder="Opciones separadas por punto y coma"
                                  value={editando.lista}
                                  onChange={(e) => setEnFila({ ...editando, lista: e.target.value })}
                                />
                                {problemaListaFila && <p className="text-xs font-normal text-destructive">{problemaListaFila}</p>}
                              </div>
                            )}
                          </div>
                        ) : (
                          nombreDelTipo(campo.tipoDato)
                        )}
                      </TableCell>
                      <TableCell className="w-10 px-0 text-center">
                        {campo.tipoDato === 'L' && (
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Editar lista de ${campo.nombre}`}
                            title="Editar lista"
                            disabled={!!editando}
                            onClick={() => setEditandoLista(campo)}
                          >
                            <ListPlus aria-hidden />
                          </Button>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{campo.tiposQueLoUsan}</TableCell>
                      <TableCell className="text-right tabular-nums">{campo.documentos}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          {editando ? (
                            <>
                              <Button
                                size="icon"
                                variant="ghost"
                                aria-label="Guardar cambios"
                                title="Guardar"
                                disabled={guardandoFila || !!problemaNombre || !!problemaListaFila}
                                onClick={() => void guardarFila()}
                              >
                                <Check aria-hidden />
                              </Button>
                              <Button size="icon" variant="ghost" aria-label="Cancelar edición" title="Cancelar" onClick={() => setEnFila(null)}>
                                <X aria-hidden />
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button size="icon" variant="ghost" aria-label={`Editar ${campo.nombre}`} title="Editar campo" onClick={() => empezarEdicion(campo)}>
                                <Pencil aria-hidden />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                aria-label={motivoEliminar ?? `Eliminar ${campo.nombre}`}
                                title={motivoEliminar ?? 'Eliminar campo'}
                                disabled={!!motivoEliminar}
                                onClick={() => setEliminando(campo)}
                              >
                                <Trash2 aria-hidden />
                              </Button>
                            </>
                          )}
                        </div>
                        {!editando && motivoEliminar && <span className="sr-only">{motivoEliminar}</span>}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t px-4 py-2 text-xs text-muted-foreground">
            <span>Leyenda:</span>
            <span className="inline-flex items-center gap-1">
              <ListPlus className="size-3.5" aria-hidden /> Editar lista
            </span>
            <span aria-hidden>|</span>
            <span className="inline-flex items-center gap-1">
              <Pencil className="size-3.5" aria-hidden /> Editar campo
            </span>
            <span aria-hidden>|</span>
            <span className="inline-flex items-center gap-1">
              <Trash2 className="size-3.5" aria-hidden /> Eliminar campo
            </span>
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p aria-live="polite" className="text-muted-foreground">
          {textoDeRango(resultado)}
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={resultado.pagina <= 1} onClick={() => setPagina(resultado.pagina - 1)}>
              Anterior
            </Button>
            <span className="tabular-nums text-muted-foreground">
              Página {resultado.pagina} de {resultado.totalPaginas}
            </span>
            <Button variant="outline" size="sm" disabled={resultado.pagina >= resultado.totalPaginas} onClick={() => setPagina(resultado.pagina + 1)}>
              Siguiente
            </Button>
          </div>
        </div>
      </div>

      {agregando && (
        <DialogoAgregar
          campos={campos}
          alCerrar={() => setAgregando(false)}
          alTerminar={() => {
            setAgregando(false)
            consulta.reintentar()
          }}
        />
      )}
      {editandoLista && (
        <DialogoLista
          campo={editandoLista}
          alCerrar={() => setEditandoLista(null)}
          alTerminar={() => {
            setEditandoLista(null)
            consulta.reintentar()
          }}
        />
      )}
      {eliminando && (
        <DialogoEliminar
          campo={eliminando}
          alCerrar={() => setEliminando(null)}
          alTerminar={() => {
            setEliminando(null)
            consulta.reintentar()
          }}
        />
      )}
    </section>
  )
}

interface PropsDialogo {
  alCerrar: () => void
  alTerminar: () => void
}

function DialogoAgregar({ campos, alCerrar, alTerminar }: PropsDialogo & { campos: readonly CampoAdministrado[] }) {
  const actor = useActor()
  const [catalogo, setCatalogo] = useState('')
  const [nombre, setNombre] = useState('')
  const [tipoDato, setTipoDato] = useState<TipoDeDato>('T')
  const [lista, setLista] = useState('')
  const [intentado, setIntentado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<unknown>(null)

  const problemas = problemasDelCampo({ catalogo, nombre, tipoDato, lista }, campos)
  const ver = (clave: keyof typeof problemas) => (intentado ? problemas[clave] : undefined)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setIntentado(true)
    if (Object.keys(problemas).length > 0) return
    setEnviando(true)
    setError(null)
    try {
      await servicios.camposAdministrados.crear({ catalogo, nombre, tipoDato, lista }, actor)
      toast.success(`Campo «${nombre.trim()}» agregado al catálogo «${catalogo}».`)
      alTerminar()
    } catch (e) {
      setError(e)
      setEnviando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && alCerrar()}>
      <DialogContent>
        <form onSubmit={enviar} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Agregar campo</DialogTitle>
            <DialogDescription>El campo se crea sin uso: ningún tipo documental ni documento lo usa todavía.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="nuevo-catalogo">Catálogo</Label>
            <Select value={catalogo} onValueChange={setCatalogo}>
              <SelectTrigger id="nuevo-catalogo" className="w-full" aria-invalid={!!ver('catalogo')}>
                <SelectValue placeholder="Elige un catálogo" />
              </SelectTrigger>
              <SelectContent>
                {CATALOGOS_DE_CAMPOS.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {ver('catalogo') && <p className="text-sm text-destructive">{ver('catalogo')}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nuevo-nombre">Campo</Label>
            <Input id="nuevo-nombre" value={nombre} aria-invalid={!!ver('nombre')} onChange={(e) => setNombre(e.target.value)} />
            {ver('nombre') && <p className="text-sm text-destructive">{ver('nombre')}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nuevo-tipo">Tipo de dato</Label>
            <Select value={tipoDato} onValueChange={(v) => setTipoDato(v as TipoDeDato)}>
              <SelectTrigger id="nuevo-tipo" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TIPOS_DE_DATO.map((t) => (
                  <SelectItem key={t} value={t}>
                    {nombreDelTipo(t)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {tipoDato === 'C' && <p className="text-xs text-muted-foreground">Casilla de sí/no: por confirmar con el cliente.</p>}
          </div>
          {tipoDato === 'L' && (
            <div className="space-y-1.5">
              <Label htmlFor="nuevo-lista">Lista</Label>
              <Textarea
                id="nuevo-lista"
                rows={3}
                placeholder="Opción 1; Opción 2; Opción 3"
                value={lista}
                aria-invalid={!!ver('lista')}
                onChange={(e) => setLista(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">Escribe las opciones separadas por punto y coma.</p>
              {ver('lista') && <p className="text-sm text-destructive">{ver('lista')}</p>}
            </div>
          )}
          {error != null && <MensajeError error={error} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={alCerrar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando}>
              Agregar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DialogoLista({ campo, alCerrar, alTerminar }: PropsDialogo & { campo: CampoAdministrado }) {
  const actor = useActor()
  const [lista, setLista] = useState(textoDeOpciones(campo.opciones ?? []))
  const [intentado, setIntentado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const problema = problemaDeLaLista(lista)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setIntentado(true)
    if (problema) return
    setEnviando(true)
    setError(null)
    try {
      await servicios.camposAdministrados.actualizarLista(campo.id, lista, actor)
      toast.success(`Lista de «${campo.nombre}» actualizada.`)
      alTerminar()
    } catch (e) {
      setError(e)
      setEnviando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && alCerrar()}>
      <DialogContent>
        <form onSubmit={enviar} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Modifique los valores de la lista</DialogTitle>
            <DialogDescription>
              Campo «{campo.nombre}» del catálogo «{campo.catalogo}». Separa las opciones con punto y coma.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="editar-lista">Opciones</Label>
            <Textarea id="editar-lista" rows={4} value={lista} aria-invalid={intentado && !!problema} onChange={(e) => setLista(e.target.value)} />
            {intentado && problema && <p className="text-sm text-destructive">{problema}</p>}
          </div>
          {error != null && <MensajeError error={error} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={alCerrar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando}>
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DialogoEliminar({ campo, alCerrar, alTerminar }: PropsDialogo & { campo: CampoAdministrado }) {
  const actor = useActor()
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<unknown>(null)

  async function eliminar() {
    setEnviando(true)
    setError(null)
    try {
      await servicios.camposAdministrados.eliminar(campo.id, actor)
      toast.success(`Campo «${campo.nombre}» eliminado.`)
      alTerminar()
    } catch (e) {
      setError(e)
      setEnviando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && alCerrar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¿Eliminar el campo «{campo.nombre}»?</DialogTitle>
          <DialogDescription>
            Del catálogo «{campo.catalogo}». No lo usa nadie ({textoDeUso(campo)}). Esta acción no se puede deshacer.
          </DialogDescription>
        </DialogHeader>
        {error != null && <MensajeError error={error} />}
        <DialogFooter>
          <Button variant="outline" onClick={alCerrar}>
            Cancelar
          </Button>
          <Button variant="destructive" disabled={enviando} onClick={() => void eliminar()}>
            Eliminar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
