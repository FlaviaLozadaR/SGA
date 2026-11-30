import { ArrowDown, ArrowUp, ArrowUpDown, Building2, ChevronDown, ChevronRight, FilePlus2, Image, ImageOff, ListChecks, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { Fragment, useMemo, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { normalizarTexto } from '@/lib/texto'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { useConsulta } from '@/hooks/useConsulta'
import { CATALOGOS_DE_CAMPOS, type CampoAdministrado, type Gerencia, type Id, type TipoAdministrado } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useRecargarDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { OPCIONES_POR_PAGINA, textoDeRango } from './catalogosCampos'
import { DialogoCatalogoDeCampos } from './DialogoCatalogoDeCampos'
import {
  agruparTipos,
  consultarTipos,
  filasDelTipo,
  moverFila,
  motivoNoSePuedeEliminarElTipo,
  problemaDeLasGerencias,
  problemaDeLosCampos,
  problemasDelTipo,
  resumenDeRetencion,
  type ColumnaTipos,
  type FilaDeCampos,
} from './tiposDocumentales'

const TODAS = '__todas'
const COLUMNAS: { id: ColumnaTipos; titulo: string; derecha?: boolean }[] = [
  { id: 'nombre', titulo: 'Tipo documental' },
  { id: 'ingreso', titulo: 'Ingreso', derecha: true },
  { id: 'produccion', titulo: 'Producción', derecha: true },
  { id: 'calidad', titulo: 'C. Calidad', derecha: true },
  { id: 'digitalizacion', titulo: 'Digitalización', derecha: true },
  { id: 'cantidadCampos', titulo: 'Campos', derecha: true },
  { id: 'documentos', titulo: 'Docs', derecha: true },
]

interface Cargados {
  tipos: TipoAdministrado[]
  campos: CampoAdministrado[]
  gerencias: Gerencia[]
}

export function SeccionTiposDocumentales() {
  const consulta = useConsulta<Cargados>(async () => {
    const [tipos, campos, gerencias] = await Promise.all([
      listarTodo(servicios.tiposAdministrados),
      listarTodo(servicios.camposAdministrados),
      listarTodo(servicios.gerencias),
    ])
    return { tipos, campos, gerencias }
  }, 'admin:tipos')
  const recargarComunes = useRecargarDatosComunes()
  // Cada cambio llega también a las demás pantallas (los formularios leen los tipos y campos de los catálogos comunes).
  const refrescar = () => {
    consulta.reintentar()
    recargarComunes()
  }
  const tipos = useMemo(() => consulta.datos?.tipos ?? [], [consulta.datos])
  const campos = useMemo(() => consulta.datos?.campos ?? [], [consulta.datos])
  const gerencias = useMemo(() => consulta.datos?.gerencias ?? [], [consulta.datos])

  const [texto, setTexto] = useState('')
  const [gerencia, setGerencia] = useState(TODAS)
  const [orden, setOrden] = useState<{ columna: ColumnaTipos; direccion: 'asc' | 'desc' }>({ columna: 'nombre', direccion: 'asc' })
  const [pagina, setPagina] = useState(1)
  const [porPagina, setPorPagina] = useState<number>(OPCIONES_POR_PAGINA[0])

  const [agregando, setAgregando] = useState(false)
  const [editandoCampos, setEditandoCampos] = useState<TipoAdministrado | null>(null)
  const [editandoGerencias, setEditandoGerencias] = useState<TipoAdministrado | null>(null)
  const [editandoTipo, setEditandoTipo] = useState<TipoAdministrado | null>(null)
  const [eliminando, setEliminando] = useState<TipoAdministrado | null>(null)

  const [abiertos, setAbiertos] = useState<ReadonlySet<string>>(new Set())
  const [enCatalogo, setEnCatalogo] = useState(false)
  // Se pagina por tipo, con sus subtipos adentro.
  const filtrados = consultarTipos(tipos, { texto, gerenciaId: gerencia === TODAS ? '' : gerencia, orden, porPagina: Math.max(1, tipos.length) }).filas
  const grupos = agruparTipos(filtrados)
  const totalPaginas = Math.max(1, Math.ceil(grupos.length / porPagina))
  const actual = Math.min(pagina, totalPaginas)
  const inicio = (actual - 1) * porPagina
  const deLaPagina = grupos.slice(inicio, inicio + porPagina)
  const resultado = { total: grupos.length, pagina: actual, totalPaginas, desde: deLaPagina.length === 0 ? 0 : inicio + 1, hasta: inicio + deLaPagina.length }
  const hayFiltros = texto.trim() !== '' || gerencia !== TODAS
  const codigoDe = (id: Id) => gerencias.find((g) => g.id === id)?.codigo ?? id

  function ordenarPor(columna: ColumnaTipos) {
    setOrden((actual) => ({ columna, direccion: actual.columna === columna && actual.direccion === 'asc' ? 'desc' : 'asc' }))
    setPagina(1)
  }

  const cerrar = (poner: (valor: null) => void) => () => poner(null)
  const terminar = (poner: (valor: null) => void) => () => {
    poner(null)
    refrescar()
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
    <section className="space-y-4" aria-label="Tipos documentales">
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-72 max-w-full">
          <Label htmlFor="filtro-gerencia" className="sr-only">
            Filtrar por gerencia
          </Label>
          <Select
            value={gerencia}
            onValueChange={(valor) => {
              setGerencia(valor)
              setPagina(1)
            }}
          >
            <SelectTrigger id="filtro-gerencia" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODAS}>Todas las gerencias</SelectItem>
              {gerencias.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.codigo} · {g.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button variant="outline" onClick={() => setEnCatalogo(true)}>
          <FilePlus2 aria-hidden /> Agregar campo
        </Button>
        <Button onClick={() => setAgregando(true)}>
          <Plus aria-hidden /> Agregar tipo documental
        </Button>
        <div className="ml-auto flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2 text-sm">
            <Label htmlFor="por-pagina-tipos" className="font-normal text-muted-foreground">
              Mostrar
            </Label>
            <Select
              value={String(porPagina)}
              onValueChange={(valor) => {
                setPorPagina(Number(valor))
                setPagina(1)
              }}
            >
              <SelectTrigger id="por-pagina-tipos" className="w-20">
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
            <Label htmlFor="buscar-tipo" className="sr-only">
              Buscar tipo documental
            </Label>
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
            <Input
              id="buscar-tipo"
              className="pl-8"
              placeholder="Buscar por nombre"
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value)
                setPagina(1)
              }}
            />
          </div>
        </div>
      </div>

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
                    <TableHead
                      key={col.id}
                      aria-sort={activa ? (orden.direccion === 'asc' ? 'ascending' : 'descending') : 'none'}
                      className={col.derecha ? 'text-right' : undefined}
                    >
                      <button type="button" onClick={() => ordenarPor(col.id)} className="inline-flex items-center gap-1 font-medium hover:text-foreground">
                        {col.titulo}
                        <Icono className={`size-3.5 ${activa ? '' : 'text-muted-foreground'}`} aria-hidden />
                      </button>
                    </TableHead>
                  )
                })}
                <TableHead className="text-center">Imagen</TableHead>
                <TableHead className="text-right">Opciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {deLaPagina.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={COLUMNAS.length + 2} className="py-10 text-center text-muted-foreground">
                    {tipos.length === 0
                      ? 'Todavía no hay tipos documentales. Usa «Agregar tipo documental» para crear el primero.'
                      : hayFiltros
                        ? 'Ningún tipo documental coincide con la búsqueda o el filtro.'
                        : 'No hay tipos documentales para mostrar.'}
                    {hayFiltros && (
                      <div className="mt-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setTexto('')
                            setGerencia(TODAS)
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
                deLaPagina.map((grupo) => {
                  // Al buscar, los subtipos salen a la vista.
                  const abierto = texto.trim() !== '' || abiertos.has(grupo.nombre)
                  const miembros = [...(grupo.propio ? [grupo.propio] : []), ...grupo.subtipos]
                  const suma = (de: (t: TipoAdministrado) => number) => miembros.reduce((n, t) => n + de(t), 0)
                  const filaDe = (tipo: TipoAdministrado | null, nombre: string, esSubtipo: boolean) => {
                    const motivoEliminar = tipo ? motivoNoSePuedeEliminarElTipo(tipo) : null
                    const conSubtipos = !esSubtipo && grupo.subtipos.length > 0
                    const valor = (de: (t: TipoAdministrado) => number) => (conSubtipos ? suma(de) : tipo ? de(tipo) : 0)
                    const conImagen = conSubtipos ? miembros.some((t) => t.requiereDigitalizacion) : Boolean(tipo?.requiereDigitalizacion)
                    return (
                      <TableRow key={tipo?.id ?? grupo.nombre} className={esSubtipo ? 'bg-muted/30' : ''}>
                        <TableCell className={`font-medium ${esSubtipo ? 'pl-9' : ''}`}>
                          <span className="flex items-center gap-1.5">
                            {conSubtipos && (
                              <button
                                type="button"
                                aria-expanded={abierto}
                                aria-label={`${abierto ? 'Ocultar' : 'Ver'} los subtipos de ${grupo.nombre}`}
                                className="text-muted-foreground hover:text-foreground"
                                onClick={() => {
                                  const siguiente = new Set(abiertos)
                                  if (!siguiente.delete(grupo.nombre)) siguiente.add(grupo.nombre)
                                  setAbiertos(siguiente)
                                }}
                              >
                                {abierto ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                              </button>
                            )}
                            {nombre}
                          </span>
                          <span className="block text-xs font-normal text-muted-foreground">
                            {tipo ? tipo.gerenciaIds.map(codigoDe).join(', ') : ''}
                            {conSubtipos ? `${tipo ? ' · ' : ''}${grupo.subtipos.length} ${grupo.subtipos.length === 1 ? 'subtipo' : 'subtipos'}` : ''}
                          </span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{valor((t) => t.enEtapa.ingreso)}</TableCell>
                        <TableCell className="text-right tabular-nums">{valor((t) => t.enEtapa.produccion)}</TableCell>
                        <TableCell className="text-right tabular-nums">{valor((t) => t.enEtapa.calidad)}</TableCell>
                        <TableCell className="text-right tabular-nums">{conImagen ? valor((t) => t.enEtapa.digitalizacion) : '—'}</TableCell>
                        <TableCell className="text-right tabular-nums">{tipo ? tipo.cantidadCampos : '—'}</TableCell>
                        <TableCell className="text-right tabular-nums">{valor((t) => t.documentos)}</TableCell>
                        <TableCell className="text-center">
                          <span className="inline-flex" title={conImagen ? 'Requiere digitalización' : 'No requiere digitalización'}>
                            {conImagen ? <Image className="size-4 text-primary" aria-label="Requiere digitalización" /> : <ImageOff className="size-4 text-muted-foreground" aria-label="No requiere digitalización" />}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          {tipo && (
                            <div className="flex items-center justify-end gap-1">
                              <Button size="icon" variant="ghost" aria-label={`Editar campos de ${tipo.nombre}`} title="Editar campos" onClick={() => setEditandoCampos(tipo)}>
                                <ListChecks aria-hidden />
                              </Button>
                              <Button size="icon" variant="ghost" aria-label={`Editar gerencias de ${tipo.nombre}`} title="Editar gerencias" onClick={() => setEditandoGerencias(tipo)}>
                                <Building2 aria-hidden />
                              </Button>
                              <Button size="icon" variant="ghost" aria-label={`Editar tipo ${tipo.nombre}`} title="Editar tipo" onClick={() => setEditandoTipo(tipo)}>
                                <Pencil aria-hidden />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                aria-label={motivoEliminar ?? `Eliminar ${tipo.nombre}`}
                                title={motivoEliminar ?? 'Eliminar tipo documental'}
                                disabled={!!motivoEliminar}
                                onClick={() => setEliminando(tipo)}
                              >
                                <Trash2 aria-hidden />
                              </Button>
                            </div>
                          )}
                          {motivoEliminar && <span className="sr-only">{motivoEliminar}</span>}
                        </TableCell>
                      </TableRow>
                    )
                  }
                  return (
                    <Fragment key={grupo.nombre}>
                      {filaDe(grupo.propio, grupo.nombre, false)}
                      {abierto && grupo.subtipos.map((t) => filaDe(t, t.nombre.split(' › ').slice(1).join(' › '), true))}
                    </Fragment>
                  )
                })
              )}
            </TableBody>
          </Table>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t px-4 py-2 text-xs text-muted-foreground">
            <span>Leyenda:</span>
            <span className="inline-flex items-center gap-1">
              <ListChecks className="size-3.5" aria-hidden /> Editar campos
            </span>
            <span aria-hidden>|</span>
            <span className="inline-flex items-center gap-1">
              <Building2 className="size-3.5" aria-hidden /> Editar gerencias
            </span>
            <span aria-hidden>|</span>
            <span className="inline-flex items-center gap-1">
              <Pencil className="size-3.5" aria-hidden /> Editar tipo
            </span>
            <span aria-hidden>|</span>
            <span className="inline-flex items-center gap-1">
              <Trash2 className="size-3.5" aria-hidden /> Eliminar tipo documental
            </span>
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p aria-live="polite" className="text-muted-foreground">
          {textoDeRango(resultado)}
        </p>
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

      {enCatalogo && (
        <DialogoCatalogoDeCampos
          campos={campos}
          alCerrar={() => {
            setEnCatalogo(false)
            refrescar()
          }}
        />
      )}
      {agregando && <DialogoTipo tipos={tipos} gerencias={gerencias} alCerrar={() => setAgregando(false)} alTerminar={() => { setAgregando(false); refrescar() }} />}
      {editandoTipo && <DialogoTipo tipo={editandoTipo} tipos={tipos} gerencias={gerencias} alCerrar={cerrar(setEditandoTipo)} alTerminar={terminar(setEditandoTipo)} />}
      {editandoGerencias && <DialogoGerencias tipo={editandoGerencias} gerencias={gerencias} alCerrar={cerrar(setEditandoGerencias)} alTerminar={terminar(setEditandoGerencias)} />}
      {editandoCampos && <DialogoCampos tipo={editandoCampos} campos={campos} alCerrar={cerrar(setEditandoCampos)} alTerminar={terminar(setEditandoCampos)} alGuardar={refrescar} />}
      {eliminando && <DialogoEliminar tipo={eliminando} alCerrar={cerrar(setEliminando)} alTerminar={terminar(setEliminando)} />}
    </section>
  )
}

interface PropsDialogo {
  alCerrar: () => void
  alTerminar: () => void
}

/** Agregar un tipo (con nombre, gerencias y tiempos) o, con `tipo`, editar su nombre y sus tiempos. */
const ETAPAS_DE_RETENCION = [
  { clave: 'tiempoAI', siglas: 'AI', nombre: 'Archivo Intermedio', ayuda: 'Donde empieza el documento.' },
  { clave: 'tiempoAC', siglas: 'AC', nombre: 'Archivo Central', ayuda: 'Adonde pasa después del Archivo Intermedio.' },
  { clave: 'tiempoCE', siglas: 'CE', nombre: 'Custodia Externa', ayuda: 'Pon 0 si este tipo no llega a Custodia Externa.' },
] as const

function DialogoTipo({ tipo, tipos, gerencias, alCerrar, alTerminar }: PropsDialogo & { tipo?: TipoAdministrado; tipos: readonly TipoAdministrado[]; gerencias: readonly Gerencia[] }) {
  const actor = useActor()
  const [nombre, setNombre] = useState(tipo?.nombre ?? '')
  const [tiempos, setTiempos] = useState({ tiempoAI: String(tipo?.tiempoAI ?? 24), tiempoAC: String(tipo?.tiempoAC ?? 60), tiempoCE: String(tipo?.tiempoCE ?? 0) })
  const [gerenciaIds, setGerenciaIds] = useState<Id[]>(tipo?.gerenciaIds ?? [])
  const [descripcion, setDescripcion] = useState(tipo?.descripcion ?? '')
  const [digitaliza, setDigitaliza] = useState(tipo?.requiereDigitalizacion ?? true)
  const [intentado, setIntentado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const problemaDescripcion = !tipo && descripcion.trim() === '' ? 'Escribe la descripción.' : null

  const problemas = problemasDelTipo({ nombre, ...tiempos }, tipos, tipo?.id)
  const problemaGerencias = tipo ? null : problemaDeLasGerencias(gerenciaIds)
  const ver = (clave: keyof typeof problemas) => (intentado ? problemas[clave] : undefined)
  const unidad = tipo?.unidad ?? 'meses'

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setIntentado(true)
    if (Object.keys(problemas).length > 0 || problemaGerencias || problemaDescripcion) return
    setEnviando(true)
    setError(null)
    const numeros = { tiempoAI: Number(tiempos.tiempoAI), tiempoAC: Number(tiempos.tiempoAC), tiempoCE: Number(tiempos.tiempoCE) }
    try {
      if (tipo) {
        await servicios.tiposAdministrados.actualizarTipo(tipo.id, { nombre, ...numeros, descripcion, requiereDigitalizacion: digitaliza }, actor)
        toast.success(`Tipo «${nombre.trim()}» actualizado.`)
      } else {
        await servicios.tiposAdministrados.crear({ nombre, gerenciaIds, ...numeros, descripcion, requiereDigitalizacion: digitaliza }, actor)
        toast.success(`Tipo «${nombre.trim()}» agregado. Aún no tiene campos: usa «Editar campos».`)
      }
      alTerminar()
    } catch (e) {
      setError(e)
      setEnviando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && alCerrar()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto">
        <form onSubmit={enviar} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{tipo ? 'Editar tipo documental' : 'Nuevo tipo documental'}</DialogTitle>
            <DialogDescription>
              {tipo ? 'Cambia sus datos y los tiempos de retención.' : 'Define el nombre, la descripción y la gerencia propietaria.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="tipo-nombre">Tipo documental</Label>
            <Input id="tipo-nombre" value={nombre} aria-invalid={!!ver('nombre')} onChange={(e) => setNombre(e.target.value)} />
            {ver('nombre') && <p className="text-sm text-destructive">{ver('nombre')}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tipo-descripcion">Descripción</Label>
            <Textarea id="tipo-descripcion" rows={3} maxLength={300} placeholder="Alcance y uso de este tipo documental…" value={descripcion} aria-invalid={intentado && !!problemaDescripcion} onChange={(e) => setDescripcion(e.target.value)} />
            {intentado && problemaDescripcion && <p className="text-sm text-destructive">{problemaDescripcion}</p>}
          </div>
          {!tipo && (
            <div className="space-y-1.5">
              <Label htmlFor="tipo-gerencia">Gerencia propietaria</Label>
              <select id="tipo-gerencia" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={gerenciaIds[0] ?? ''} onChange={(e) => setGerenciaIds(e.target.value ? [e.target.value] : [])}>
                <option value="">Elige la gerencia…</option>
                {gerencias.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.codigo} · {g.nombre}
                  </option>
                ))}
              </select>
              {intentado && problemaGerencias && <p className="text-sm text-destructive">{problemaGerencias}</p>}
            </div>
          )}
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">¿Requiere digitalizarse / guardar imagen PDF?</legend>
            <div className="grid grid-cols-2 gap-2">
              {[true, false].map((si) => (
                <button
                  key={String(si)}
                  type="button"
                  aria-pressed={digitaliza === si}
                  onClick={() => setDigitaliza(si)}
                  className={`h-10 rounded-md border text-sm font-medium ${digitaliza === si ? 'border-primary bg-primary/10 text-primary' : 'bg-background text-muted-foreground'}`}
                >
                  {si ? 'Sí' : 'No'}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{digitaliza ? 'Sus documentos físicos exigen cargar el PDF en Digitalización.' : 'Sus documentos físicos no exigen PDF.'}</p>
          </fieldset>
          {tipo && (
          <fieldset className="space-y-3 rounded-lg border bg-muted/30 p-4">
            <legend className="px-1 text-sm font-medium">¿Cuánto tiempo se guarda un documento de este tipo?</legend>
            <p className="text-sm text-muted-foreground">
              Un documento pasa por tres archivos, uno después del otro. Escribe cuántos {unidad} se queda en cada uno. Esos plazos sirven para saber cuándo hay que trasladarlo.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {ETAPAS_DE_RETENCION.map(({ clave, siglas, nombre: etapa, ayuda }) => (
                <div key={clave} className="space-y-1.5">
                  <Label htmlFor={`tipo-${clave}`}>
                    {etapa} <span className="font-normal text-muted-foreground">({siglas})</span>
                  </Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id={`tipo-${clave}`}
                      inputMode="numeric"
                      className="w-24"
                      value={tiempos[clave]}
                      aria-invalid={!!ver(clave)}
                      onChange={(e) => setTiempos({ ...tiempos, [clave]: e.target.value })}
                    />
                    <span className="text-sm text-muted-foreground">{unidad}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">{ayuda}</p>
                  {ver(clave) && <p className="text-xs text-destructive">{ver(clave)}</p>}
                </div>
              ))}
            </div>
            {unidad === 'meses' && Object.keys(problemas).every((k) => !k.startsWith('tiempo')) && (
              <p className="rounded-md border bg-background px-3 py-2 text-sm" aria-live="polite">
                <span className="font-medium">Recorrido: </span>
                {resumenDeRetencion({ tiempoAI: Number(tiempos.tiempoAI), tiempoAC: Number(tiempos.tiempoAC), tiempoCE: Number(tiempos.tiempoCE) })}
              </p>
            )}
          </fieldset>
          )}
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

function ListaDeGerencias({ gerencias, marcadas, alCambiar }: { gerencias: readonly Gerencia[]; marcadas: readonly Id[]; alCambiar: (ids: Id[]) => void }) {
  return (
    <div className="max-h-56 space-y-1 overflow-y-auto rounded-md border p-2">
      {gerencias.map((g) => (
        <div key={g.id} className="flex items-center gap-2 text-sm" style={{ paddingLeft: `${(g.nivel - 1) * 16}px` }}>
          <Checkbox
            id={`gerencia-${g.id}`}
            checked={marcadas.includes(g.id)}
            onCheckedChange={(valor) => alCambiar(valor === true ? [...marcadas, g.id] : marcadas.filter((x) => x !== g.id))}
          />
          <Label htmlFor={`gerencia-${g.id}`} className="font-normal">
            {g.codigo} · {g.nombre}
          </Label>
        </div>
      ))}
    </div>
  )
}

function DialogoGerencias({ tipo, gerencias, alCerrar, alTerminar }: PropsDialogo & { tipo: TipoAdministrado; gerencias: readonly Gerencia[] }) {
  const actor = useActor()
  const [marcadas, setMarcadas] = useState<Id[]>(tipo.gerenciaIds)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const problema = problemaDeLasGerencias(marcadas)

  async function guardar() {
    if (problema) return
    setEnviando(true)
    setError(null)
    try {
      await servicios.tiposAdministrados.actualizarGerencias(tipo.id, marcadas, actor)
      toast.success(`Gerencias de «${tipo.nombre}» actualizadas.`)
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
          <DialogTitle>Gerencias de «{tipo.nombre}»</DialogTitle>
          <DialogDescription>Marca las gerencias que pueden usar este tipo documental.</DialogDescription>
        </DialogHeader>
        <ListaDeGerencias gerencias={gerencias} marcadas={marcadas} alCambiar={setMarcadas} />
        {problema && <p className="text-sm text-destructive">{problema}</p>}
        {error != null && <MensajeError error={error} />}
        <DialogFooter>
          <Button variant="outline" onClick={alCerrar}>
            Cancelar
          </Button>
          <Button disabled={enviando || !!problema} onClick={() => void guardar()}>
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DialogoCampos({ tipo, campos, alCerrar, alTerminar, alGuardar }: PropsDialogo & { tipo: TipoAdministrado; campos: readonly CampoAdministrado[]; alGuardar: () => void }) {
  const actor = useActor()
  const [filas, setFilas] = useState<FilaDeCampos[]>(() => filasDelTipo(tipo, campos))
  const [buscar, setBuscar] = useState('')
  const palabras = normalizarTexto(buscar).split(/\s+/).filter(Boolean)
  const coincide = (f: FilaDeCampos): boolean => {
    if (palabras.length === 0) return true
    const c = f.clase === 'propio' ? campoDe(f.campoId) : undefined
    const texto = normalizarTexto(f.clase === 'fijo' ? `dato fijo ${f.etiqueta}` : `${c?.catalogo ?? f.catalogo} ${c?.nombre ?? f.campoId}`)
    return palabras.every((w) => texto.includes(w))
  }
  const [catalogo, setCatalogo] = useState('')
  const [campoElegido, setCampoElegido] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const problema = problemaDeLosCampos(filas)

  const catalogos = CATALOGOS_DE_CAMPOS.filter((c) => campos.some((x) => x.catalogo === c))
  const camposDelCatalogo = campos.filter((c) => c.catalogo === catalogo).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  const yaEsta = campoElegido !== '' && filas.some((f) => f.clase === 'propio' && f.campoId === campoElegido)
  const campoDe = (id: Id | '') => campos.find((c) => c.id === id)

  function agregar() {
    if (campoElegido === '' || yaEsta) return
    setFilas([...filas, { clase: 'propio', clave: `propio-${campoElegido}`, catalogo, campoId: campoElegido, obligatorio: false, cargaMasiva: false }])
    setCampoElegido('')
  }
  const cambiar = (indice: number, cambios: { obligatorio?: boolean; cargaMasiva?: boolean }) =>
    setFilas(filas.map((f, i) => (i === indice && f.clase === 'propio' ? { ...f, ...cambios } : f)))

  async function guardar(salir: boolean) {
    if (problema) return
    setEnviando(true)
    setError(null)
    try {
      await servicios.tiposAdministrados.actualizarCampos(
        tipo.id,
        filas.map((f) => (f.clase === 'fijo' ? { campo: f.campo } : { campoId: f.campoId as Id, obligatorio: f.obligatorio, cargaMasiva: f.cargaMasiva })),
        actor,
      )
      toast.success(`Campos de «${tipo.nombre}» guardados.`)
      setEnviando(false)
      if (salir) alTerminar()
      else alGuardar()
    } catch (e) {
      setError(e)
      setEnviando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && alCerrar()}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Campos de «{tipo.nombre}»</DialogTitle>
          <DialogDescription>
            G = sirve para carga masiva (dato sin confirmar). O = obligatorio. Los datos fijos del documento (pedido, proveedor, fechas…) se pueden mover, pero no
            quitar. Quitar un campo del tipo no borra lo que los documentos ya guardaron.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="agregar-catalogo">Catálogo</Label>
            <Select
              value={catalogo}
              onValueChange={(valor) => {
                setCatalogo(valor)
                setCampoElegido('')
              }}
            >
              <SelectTrigger id="agregar-catalogo" className="w-60">
                <SelectValue placeholder="Elige un catálogo" />
              </SelectTrigger>
              <SelectContent>
                {catalogos.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="agregar-campo">Campo</Label>
            <Select value={campoElegido} disabled={catalogo === ''} onValueChange={setCampoElegido}>
              <SelectTrigger id="agregar-campo" className="w-60">
                <SelectValue placeholder="Elige un campo" />
              </SelectTrigger>
              <SelectContent>
                {camposDelCatalogo.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nombre} ({c.tipoDato})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            size="icon"
            variant="outline"
            aria-label="Agregar el campo a la lista"
            title={yaEsta ? 'Este tipo ya tiene ese campo.' : 'Agregar al final de la lista'}
            disabled={campoElegido === '' || yaEsta}
            onClick={agregar}
          >
            <Plus aria-hidden />
          </Button>
          {yaEsta && <p className="pb-2 text-sm text-muted-foreground">Este tipo ya tiene ese campo.</p>}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input className="pl-8" type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar un campo de la lista por nombre o catálogo" aria-label="Buscar en los campos del tipo" autoComplete="off" />
        </div>

        <div className="max-h-[50vh] overflow-auto rounded-md border">
          {/* Tabla simple (sin el contenedor con desplazamiento propio) para que el encabezado quede fijo. */}
          <table className="w-full caption-bottom text-sm">
            <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_var(--border)]">
              <TableRow>
                <TableHead>Catálogo</TableHead>
                <TableHead>Campo</TableHead>
                <TableHead className="w-16 text-right">Orden</TableHead>
                <TableHead className="w-10 text-center">G</TableHead>
                <TableHead className="w-10 text-center">O</TableHead>
                <TableHead className="text-right">Mover / quitar</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filas.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-6 text-center text-muted-foreground">
                    Este tipo todavía no tiene campos. Elige un catálogo y un campo, y usa el icono +.
                  </TableCell>
                </TableRow>
              )}
              {filas.length > 0 && !filas.some((f) => coincide(f)) && (
                <TableRow>
                  <TableCell colSpan={6} className="py-6 text-center text-muted-foreground">
                    Ningún campo de la lista coincide con «{buscar}».
                  </TableCell>
                </TableRow>
              )}
              {filas.map((fila, indice) => {
                const campo = fila.clase === 'propio' ? campoDe(fila.campoId) : undefined
                // Los números de orden y los botones de mover usan el lugar real de cada fila, aunque la búsqueda esconda otras.
                if (!coincide(fila)) return null
                return (
                  <TableRow key={fila.clave}>
                    {fila.clase === 'fijo' ? (
                      <>
                        <TableCell className="text-muted-foreground">Dato fijo del documento</TableCell>
                        <TableCell className="font-medium">{fila.etiqueta}</TableCell>
                      </>
                    ) : (
                      <>
                        <TableCell>{campo?.catalogo ?? fila.catalogo}</TableCell>
                        <TableCell className="font-medium">{campo ? `${campo.nombre} (${campo.tipoDato})` : fila.campoId}</TableCell>
                      </>
                    )}
                    <TableCell className="text-right tabular-nums">{indice + 1}</TableCell>
                    {fila.clase === 'fijo' ? (
                      <>
                        <TableCell />
                        <TableCell className="text-center">{fila.obligatorio ? 'Sí' : ''}</TableCell>
                      </>
                    ) : (
                      <>
                        <TableCell className="text-center">
                          <Checkbox aria-label={`Carga masiva (G) de la fila ${indice + 1}`} checked={fila.cargaMasiva} onCheckedChange={(v) => cambiar(indice, { cargaMasiva: v === true })} />
                        </TableCell>
                        <TableCell className="text-center">
                          <Checkbox aria-label={`Obligatorio (O) de la fila ${indice + 1}`} checked={fila.obligatorio} onCheckedChange={(v) => cambiar(indice, { obligatorio: v === true })} />
                        </TableCell>
                      </>
                    )}
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button size="icon" variant="ghost" aria-label={`Subir la fila ${indice + 1}`} title="Subir" disabled={indice === 0} onClick={() => setFilas(moverFila(filas, indice, -1))}>
                          <ArrowUp aria-hidden />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Bajar la fila ${indice + 1}`}
                          title="Bajar"
                          disabled={indice === filas.length - 1}
                          onClick={() => setFilas(moverFila(filas, indice, 1))}
                        >
                          <ArrowDown aria-hidden />
                        </Button>
                        {fila.clase === 'propio' && (
                          <Button size="icon" variant="ghost" aria-label={`Quitar la fila ${indice + 1}`} title="Quitar" onClick={() => setFilas(filas.filter((_, i) => i !== indice))}>
                            <X aria-hidden />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </table>
        </div>
        {problema && <p className="text-sm text-destructive">{problema}</p>}
        {error != null && <MensajeError error={error} />}
        <DialogFooter>
          <Button variant="outline" onClick={alCerrar}>
            Cancelar
          </Button>
          <Button variant="secondary" disabled={enviando || !!problema} onClick={() => void guardar(false)}>
            Guardar
          </Button>
          <Button disabled={enviando || !!problema} onClick={() => void guardar(true)}>
            Guardar y Salir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DialogoEliminar({ tipo, alCerrar, alTerminar }: PropsDialogo & { tipo: TipoAdministrado }) {
  const actor = useActor()
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<unknown>(null)

  async function eliminar() {
    setEnviando(true)
    setError(null)
    try {
      await servicios.tiposAdministrados.eliminar(tipo.id, actor)
      toast.success(`Tipo «${tipo.nombre}» eliminado.`)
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
          <DialogTitle>¿Eliminar el tipo «{tipo.nombre}»?</DialogTitle>
          <DialogDescription>No tiene documentos. Se borran también sus tiempos de retención y su lista de campos. Esta acción no se puede deshacer.</DialogDescription>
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
