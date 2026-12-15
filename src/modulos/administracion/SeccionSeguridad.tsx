import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, Info, Network, Pencil, Plus, Search, Settings2, UserCheck, UserX, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Paginacion, POR_PAGINA } from '@/components/comunes/Paginacion'
import { SelectorDePersonas } from '@/components/comunes/SelectorDePersonas'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SelectorGerencia } from '@/components/comunes/SelectorGerencia'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_ROL, ROLES, type AccesosDeUsuario, type Gerencia, type Id, type Permiso, type Rol, type UsuarioAdministrado } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useRecargarDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import {
  ACCESOS_NUEVOS,
  conPermiso,
  confirmacionDeEstado,
  consultarUsuarios,
  contarPorGrupoDeRol,
  etiquetaDeEstado,
  gerenciasDe,
  GRUPOS_DE_ROL,
  type GrupoDeRol,
  motivoNoSePuedeInhabilitar,
  GERENCIAS_SOLO_DE_RRHH,
  permisoNuevo,
  PERMISOS_POR_GERENCIA,
  problemaDeLaLlave,
  problemaDeLasGerenciasDelUsuario,
  problemaDeLosNombres,
  puedeAgregarLaGerencia,
  type ColumnaUsuarios,
  type FilaDePermiso,
} from '@/modelo/reglas/usuarios'

const TODAS = '__todas'

const COLUMNAS: { id: ColumnaUsuarios; titulo: string; ayuda?: string; centrada?: boolean }[] = [
  { id: 'llave', titulo: 'Llave' },
  { id: 'nombre', titulo: 'Nombres' },
  { id: 'gerenciaPrincipal', titulo: 'Gerencia' },
  { id: 'estado', titulo: 'Estado' },
  { id: 'rol', titulo: 'Rol' },
]
/** Ancho de cada columna, para que la tabla llene su espacio sin dejar huecos. */
const ANCHOS: Partial<Record<ColumnaUsuarios, string>> = { llave: 'w-[11%]', nombre: 'w-[22%]', gerenciaPrincipal: 'w-[17%]', estado: 'w-[13%]', rol: 'w-[27%]' }

const TOTAL_COLUMNAS = COLUMNAS.length + 1

interface Cargados {
  usuarios: UsuarioAdministrado[]
  gerencias: Gerencia[]
  permisos: (Permiso & { id: Id })[]
}

interface Edicion {
  id: Id
  llave: string
  nombre: string
  /** Todas las gerencias de la persona con sus permisos; una sola es la principal. */
  filas: FilaDePermiso[]
  rol: Rol
  activo: boolean
  /** Solo con rol Supervisor: los Auxiliares que lo ayudan. */
  auxiliaresIds: Id[]
}

interface Alta {
  llave: string
  nombre: string
  gerenciaId: Id | ''
  rol: Rol
  accesos: AccesosDeUsuario
}

const ALTA_VACIA: Alta = { llave: '', nombre: '', gerenciaId: '', rol: 'colaborador', accesos: ACCESOS_NUEVOS }

export function SeccionSeguridad() {
  const actor = useActor()
  const recargarComunes = useRecargarDatosComunes()
  const consulta = useConsulta<Cargados>(async () => {
    const [usuarios, gerencias, permisos] = await Promise.all([
      listarTodo(servicios.usuariosAdministrados),
      listarTodo(servicios.gerencias),
      listarTodo(servicios.permisos),
    ])
    return { usuarios, gerencias, permisos }
  }, 'admin:seguridad')
  const usuarios = useMemo(() => consulta.datos?.usuarios ?? [], [consulta.datos])
  const gerencias = useMemo(() => consulta.datos?.gerencias ?? [], [consulta.datos])
  const permisos = useMemo(() => consulta.datos?.permisos ?? [], [consulta.datos])
  const misGerencias = useMemo(() => gerenciasDe(actor.usuarioId, permisos), [actor.usuarioId, permisos])

  const [texto, setTexto] = useState('')
  const [gerencia, setGerencia] = useState(TODAS)
  const [grupoDeRol, setGrupoDeRol] = useState<GrupoDeRol>('equipo')
  const [orden, setOrden] = useState<{ columna: ColumnaUsuarios; direccion: 'asc' | 'desc' }>({ columna: 'llave', direccion: 'asc' })
  const [pagina, setPagina] = useState(1)

  const [alta, setAlta] = useState<Alta | null>(null)
  const [edicion, setEdicion] = useState<Edicion | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [errorDeFila, setErrorDeFila] = useState<unknown>(null)
  const [mostrarProblemas, setMostrarProblemas] = useState(false)
  const [cambiandoEstado, setCambiandoEstado] = useState<UsuarioAdministrado | null>(null)

  const resultado = consultarUsuarios(usuarios, { grupoDeRol, texto, gerenciaId: gerencia === TODAS ? '' : gerencia, orden, pagina, porPagina: POR_PAGINA })
  const hayFiltros = texto.trim() !== '' || gerencia !== TODAS
  const porGrupo = useMemo(() => contarPorGrupoDeRol(usuarios), [usuarios])
  const codigoDe = (id: Id) => gerencias.find((g) => g.id === id)?.codigo ?? id

  const refrescar = () => {
    consulta.reintentar()
    recargarComunes()
  }

  function ordenarPor(columna: ColumnaUsuarios) {
    setOrden((actual) => ({ columna, direccion: actual.columna === columna && actual.direccion === 'asc' ? 'desc' : 'asc' }))
    setPagina(1)
  }

  function cerrarFila() {
    setAlta(null)
    setEdicion(null)
    setErrorDeFila(null)
    setMostrarProblemas(false)
  }
  function empezarAlta() {
    cerrarFila()
    setPagina(1)
    setAlta({ ...ALTA_VACIA })
  }
  function empezarEdicion(u: UsuarioAdministrado) {
    cerrarFila()
    const filas = permisos
      .filter((p) => p.usuarioId === u.id)
      .map(({ gerenciaId, principal, entregar, buscar, verImagen, prestar }) => ({ gerenciaId, principal, entregar, buscar, verImagen, prestar }))
    setEdicion({ id: u.id, llave: u.llave, nombre: u.nombre, filas, rol: u.rol, activo: u.activo, auxiliaresIds: u.auxiliaresIds })
  }

  const problemasDelAlta = (a: Alta): string[] =>
    [
      problemaDeLaLlave(a.llave, usuarios),
      problemaDeLosNombres(a.nombre),
      a.gerenciaId === '' ? 'Elige la gerencia principal del usuario.' : null,
    ].filter((p): p is string => p !== null)

  async function guardarAlta() {
    if (!alta || enviando) return
    setMostrarProblemas(true)
    if (problemasDelAlta(alta).length > 0) return
    setEnviando(true)
    setErrorDeFila(null)
    try {
      const creado = await servicios.usuariosAdministrados.crear(
        { llave: alta.llave, nombre: alta.nombre, gerenciaId: alta.gerenciaId as Id, rol: alta.rol, accesos: alta.accesos },
        actor,
      )
      toast.success(`Usuario ${creado.llave} agregado.`)
      // Para que se vea de inmediato, sea cual sea su rol.
      setGrupoDeRol('todos')
      setPagina(1)
      cerrarFila()
      setTexto('')
      setGerencia(TODAS)
      refrescar()
    } catch (e) {
      setErrorDeFila(e)
    } finally {
      setEnviando(false)
    }
  }

  const problemasDeLaEdicion = (e: Edicion): string[] =>
    [
      problemaDeLaLlave(e.llave, usuarios, e.id),
      problemaDeLosNombres(e.nombre),
      problemaDeLasGerenciasDelUsuario(e.filas),
    ].filter((p): p is string => p !== null)

  async function guardarEdicion() {
    if (!edicion || enviando) return
    setMostrarProblemas(true)
    if (problemasDeLaEdicion(edicion).length > 0) return
    setEnviando(true)
    setErrorDeFila(null)
    try {
      const actualizado = await servicios.usuariosAdministrados.editar(
        edicion.id,
        { llave: edicion.llave, nombre: edicion.nombre, gerenciaPrincipalId: (edicion.filas.find((f) => f.principal)?.gerenciaId ?? '') as Id, gerencias: edicion.filas, rol: edicion.rol, activo: edicion.activo, ...(edicion.rol === 'colaborador' ? { auxiliaresIds: edicion.auxiliaresIds } : {}) },
        actor,
      )
      toast.success(`Usuario ${actualizado.llave} actualizado.`)
      cerrarFila()
      refrescar()
    } catch (e) {
      setErrorDeFila(e)
    } finally {
      setEnviando(false)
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
    <section className="space-y-4" aria-label="Roles y usuarios">
      <div className="space-y-4 rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
          <div className="min-w-0 max-w-3xl">
            <h2 className="text-base font-semibold">Directorio Corporativo y Asignación de Roles</h2>
            <p className="text-sm text-muted-foreground">
              Sincronizado con Microsoft 365 · <strong className="font-semibold text-foreground">Gestor</strong> visualiza todas las entregas de su gerencia asignada;{' '}
              {porGrupo.usuario === 1 ? 'el único colaborador con rol ' : `los ${porGrupo.usuario} colaboradores con rol `}
              <strong className="font-semibold text-foreground">Usuario</strong> {porGrupo.usuario === 1 ? 'visualiza' : 'visualizan'} únicamente sus propias entregas.
            </p>
          </div>
          <p className="font-mono text-xs text-muted-foreground">
            Total directorio: <strong className="text-sm font-semibold text-foreground tabular-nums">{usuarios.length}</strong> {usuarios.length === 1 ? 'cuenta' : 'cuentas'}
          </p>
        </div>
        <div role="tablist" aria-label="Filtrar por rol" className="flex w-fit max-w-full flex-wrap gap-1 rounded-lg bg-muted p-1 text-sm">
          {GRUPOS_DE_ROL.map(({ id, etiqueta }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={grupoDeRol === id}
              onClick={() => {
                setGrupoDeRol(id)
                setPagina(1)
              }}
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 font-medium ${grupoDeRol === id ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            >
              {etiqueta}
              <span className="font-mono text-xs tabular-nums text-muted-foreground">{porGrupo[id]}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="relative min-w-60 flex-1">
          <Label htmlFor="buscar-usuario" className="sr-only">
            Buscar usuario
          </Label>
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input
            id="buscar-usuario"
            className="pl-8"
            placeholder="Buscar por llave o nombre"
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value)
              setPagina(1)
            }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-72 max-w-full">
            <Label htmlFor="filtro-gerencia-usuarios" className="sr-only">
              Seleccione una gerencia
            </Label>
            <SelectorGerencia
              id="filtro-gerencia-usuarios"
              gerencias={gerencias}
              valor={gerencia === TODAS ? null : gerencia}
              alCambiar={(id) => {
                setGerencia(id ?? TODAS)
                setPagina(1)
              }}
              permiteVaciar
              textoVacio="TODAS"
            />
          </div>
          <Button onClick={empezarAlta}>
            <Plus aria-hidden /> Agregar usuario
          </Button>
        </div>
      </div>

      {consulta.cargando && !consulta.datos ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <div className="rounded-lg border bg-card">
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                {COLUMNAS.map((col) => {
                  const activa = orden.columna === col.id
                  const Icono = !activa ? ArrowUpDown : orden.direccion === 'asc' ? ArrowUp : ArrowDown
                  const boton = (
                    <button type="button" onClick={() => ordenarPor(col.id)} className="inline-flex items-center gap-1 font-medium hover:text-foreground">
                      {col.titulo}
                      <Icono className={`size-3.5 ${activa ? '' : 'text-muted-foreground'}`} aria-hidden />
                    </button>
                  )
                  return (
                    <TableHead key={col.id} aria-sort={activa ? (orden.direccion === 'asc' ? 'ascending' : 'descending') : 'none'} className={`${ANCHOS[col.id] ?? ''} ${col.centrada ? 'text-center' : ''}`}>
                      {col.ayuda ? (
                        <Tooltip>
                          <TooltipTrigger asChild>{boton}</TooltipTrigger>
                          <TooltipContent>{col.ayuda}</TooltipContent>
                        </Tooltip>
                      ) : (
                        boton
                      )}
                    </TableHead>
                  )
                })}
                <TableHead className="w-[12%] text-right">
                  <span className="inline-flex items-center justify-end gap-1.5 font-medium">
                    <Settings2 className="size-3.5 text-primary" aria-hidden />
                    Opciones
                  </span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {resultado.filas.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={TOTAL_COLUMNAS} className="py-10 text-center text-muted-foreground">
                    {usuarios.length === 0
                      ? 'Todavía no hay usuarios. Usa «Agregar usuario» para crear el primero.'
                      : hayFiltros
                        ? 'Ningún usuario coincide con la búsqueda o el filtro.'
                        : 'No hay usuarios para mostrar.'}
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
                resultado.filas.map((usuario) => {
                  const motivoInhabilitar = usuario.activo ? motivoNoSePuedeInhabilitar(usuario, actor.usuarioId) : null
                  return (
                    <FilaDeUsuario
                      key={usuario.id}
                      usuario={usuario}
                      codigosDeGerencias={usuario.gerenciaIds.map(codigoDe)}
                      nombresDeAuxiliares={usuario.auxiliaresIds.map((x) => usuarios.find((u) => u.id === x)?.nombre ?? x).join(', ')}
                      motivoInhabilitar={motivoInhabilitar}
                      alEditar={() => empezarEdicion(usuario)}
                      alCambiarEstado={() => setCambiandoEstado(usuario)}
                    />
                  )
                })
              )}
            </TableBody>
          </Table>
          <Leyenda />
        </div>
      )}

      <Paginacion pagina={resultado.pagina} totalPaginas={resultado.totalPaginas} total={resultado.total} irA={setPagina} className="px-1" />

      {(alta !== null || edicion !== null) && (
        <DialogoUsuario
          alta={alta}
          edicion={edicion}
          usuario={edicion ? usuarios.find((u) => u.id === edicion.id) : undefined}
          usuarios={usuarios}
          gerencias={gerencias}
          misGerencias={misGerencias}
          enviando={enviando}
          error={errorDeFila}
          problemas={mostrarProblemas ? (alta ? problemasDelAlta(alta) : edicion ? problemasDeLaEdicion(edicion) : []) : []}
          alCambiarAlta={setAlta}
          alCambiarEdicion={setEdicion}
          alGuardar={() => void (alta ? guardarAlta() : guardarEdicion())}
          alCancelar={cerrarFila}
        />
      )}
      {cambiandoEstado && (
        <DialogoEstado
          usuario={cambiandoEstado}
          alCerrar={() => setCambiandoEstado(null)}
          alTerminar={() => {
            setCambiandoEstado(null)
            refrescar()
          }}
        />
      )}
    </section>
  )
}

// ---------- Piezas de la tabla ----------

function EtiquetaDeEstado({ activo }: { activo: boolean }) {
  return (
    <Badge variant="outline" className={activo ? 'border-primary/30 bg-primary/10 text-primary' : 'text-muted-foreground'}>
      {etiquetaDeEstado(activo)}
    </Badge>
  )
}

/** Enter en una casilla pasa a la siguiente, como Tab, en vez de guardar a medias. Se guarda con el botón o con Enter en la última. */
const irAlSiguiente = (id: string) => (e: React.KeyboardEvent) => {
  if (e.key !== 'Enter') return
  e.preventDefault()
  document.getElementById(id)?.focus()
}

function SelectorDeRol({ valor, etiqueta, alCambiar }: { valor: Rol; etiqueta: string; alCambiar: (rol: Rol) => void }) {
  return (
    <Select value={valor} onValueChange={(v) => alCambiar(v as Rol)}>
      <SelectTrigger className="w-full" aria-label={`Rol de ${etiqueta}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ROLES.map((rol) => (
          <SelectItem key={rol} value={rol}>
            {ETIQUETAS_ROL[rol]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

interface PropsDialogoUsuario {
  alta: Alta | null
  edicion: Edicion | null
  usuario: UsuarioAdministrado | undefined
  usuarios: readonly UsuarioAdministrado[]
  gerencias: readonly Gerencia[]
  misGerencias: readonly Id[]
  enviando: boolean
  error: unknown
  problemas: string[]
  alCambiarAlta: (alta: Alta) => void
  alCambiarEdicion: (edicion: Edicion) => void
  alGuardar: () => void
  alCancelar: () => void
}

/**
 * La ventana para agregar un usuario o para editarlo. Al editar se puede cambiar todo: llave, nombres, gerencia principal, rol y
 * estado, y también sus gerencias y permisos (incluido «Buscar Doc.», las gerencias que puede consultar). Se abre como un panel por la derecha.
 */
function DialogoUsuario({ alta, edicion, usuario, usuarios, gerencias, misGerencias, enviando, error, problemas, alCambiarAlta, alCambiarEdicion, alGuardar, alCancelar }: PropsDialogoUsuario) {
  const agregando = alta !== null
  return (
    <Sheet open onOpenChange={(abierto) => !abierto && !enviando && alCancelar()}>
      <SheetContent side="right" className={`flex w-full flex-col gap-0 overflow-hidden bg-white p-0 ${edicion ? 'sm:max-w-3xl' : 'sm:max-w-md'}`}>
        <form
          noValidate
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault()
            alGuardar()
          }}
        >
          <SheetHeader className="border-b px-6 py-4 pr-12">
            <SheetTitle className="text-lg">{agregando ? 'Agregar usuario' : 'Editar usuario'}</SheetTitle>
            <SheetDescription>
              {agregando ? 'Se crea activo.' : `Cambia los datos de ${usuario?.nombre ?? 'la persona'}, sus gerencias y permisos. Todo queda en el Historial.`}
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">

          {alta && (
            <>
              <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
                <div className="space-y-1.5">
                  <Label htmlFor="usuario-llave">Llave</Label>
                  <Input id="usuario-llave" className="uppercase" maxLength={20} value={alta.llave} onChange={(e) => alCambiarAlta({ ...alta, llave: e.target.value })} onKeyDown={irAlSiguiente('usuario-nombres')} autoFocus />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="usuario-nombres">Nombres</Label>
                  <Input id="usuario-nombres" maxLength={80} value={alta.nombre} onChange={(e) => alCambiarAlta({ ...alta, nombre: e.target.value })} onKeyDown={irAlSiguiente('usuario-gerencia')} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="usuario-gerencia">Gerencia principal</Label>
                <SelectorGerencia
                  id="usuario-gerencia"
                  gerencias={gerencias}
                  valor={alta.gerenciaId || null}
                  alCambiar={(id) => alCambiarAlta({ ...alta, gerenciaId: id ?? '' })}
                  noElegible={(id) => (puedeAgregarLaGerencia(id, misGerencias) ? null : 'solo admin. de RH')}
                  textoVacio="Elige la gerencia"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Rol</Label>
                <SelectorDeRol valor={alta.rol} etiqueta="el usuario nuevo" alCambiar={(rol) => alCambiarAlta({ ...alta, rol })} />
              </div>
            </>
          )}

          {edicion && (
            <>
              <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
                <div className="space-y-1.5">
                  <Label htmlFor="usuario-llave">Llave</Label>
                  <Input id="usuario-llave" className="uppercase" maxLength={20} value={edicion.llave} onChange={(e) => alCambiarEdicion({ ...edicion, llave: e.target.value })} onKeyDown={irAlSiguiente('usuario-nombres')} autoFocus />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="usuario-nombres">Nombres</Label>
                  <Input id="usuario-nombres" maxLength={80} value={edicion.nombre} onChange={(e) => alCambiarEdicion({ ...edicion, nombre: e.target.value })} onKeyDown={irAlSiguiente('usuario-gerencia')} />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Rol</Label>
                  <SelectorDeRol valor={edicion.rol} etiqueta={usuario?.llave ?? 'el usuario'} alCambiar={(rol) => alCambiarEdicion({ ...edicion, rol })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="usuario-estado">Estado</Label>
                  <Select value={edicion.activo ? 'activo' : 'inactivo'} onValueChange={(v) => alCambiarEdicion({ ...edicion, activo: v === 'activo' })}>
                    <SelectTrigger id="usuario-estado" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="activo">Activo</SelectItem>
                      <SelectItem value="inactivo">Inactivo</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {edicion.rol === 'colaborador' && (
                <fieldset className="space-y-2 rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm">
                  <legend className="px-1 font-medium text-primary">Auxiliares que lo ayudan</legend>
                  <p className="text-muted-foreground">Entre ellos, el Supervisor elige desde su Inicio quién lo reemplaza mientras no esté: esa persona podrá asignar solicitudes y manejar las cajas.</p>
                  <SelectorDePersonas
                    personas={usuarios.filter((u) => u.rol === 'auxiliar' && (u.activo || edicion.auxiliaresIds.includes(u.id))).map((u) => ({ id: u.id, nombre: u.activo ? u.nombre : `${u.nombre} (inhabilitado)`, detalle: u.llave }))}
                    elegidas={edicion.auxiliaresIds}
                    alCambiar={(auxiliaresIds) => alCambiarEdicion({ ...edicion, auxiliaresIds })}
                    placeholder="Agregar un auxiliar"
                    textoVacio="No hay más Auxiliares para agregar."
                    sinElegidas="Todavía no tiene auxiliares."
                  />
                </fieldset>
              )}
              <div className="space-y-2">
                <Label>Gerencias y permisos</Label>
                <TablaDeGerencias
                  filas={edicion.filas}
                  gerencias={gerencias}
                  misGerencias={misGerencias}
                  yaTenia={usuario?.gerenciaIds ?? []}
                  deshabilitado={enviando}
                  alCambiar={(filas) => alCambiarEdicion({ ...edicion, filas })}
                />
              </div>
            </>
          )}

          {problemas.length > 0 && (
            <div role="alert" className="space-y-1 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              {problemas.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          )}
          {error != null && <MensajeError error={error} />}
          </div>

          <SheetFooter className="mt-0 flex-row justify-end gap-2 border-t px-6 py-4">
            <Button type="button" variant="outline" onClick={alCancelar} disabled={enviando}>
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando}>
              {agregando ? 'Agregar usuario' : 'Guardar cambios'}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}

interface PropsFilaDeUsuario {
  usuario: UsuarioAdministrado
  codigosDeGerencias: string[]
  nombresDeAuxiliares: string
  motivoInhabilitar: string | null
  alEditar: () => void
  alCambiarEstado: () => void
}

function FilaDeUsuario({ usuario, codigosDeGerencias, nombresDeAuxiliares, motivoInhabilitar, alEditar, alCambiarEstado }: PropsFilaDeUsuario) {
  const etiqueta = usuario.llave
  const otras = codigosDeGerencias.length - 1
  return (
    // Las filas pares llevan un gris clarísimo, solo para que se distingan unas de otras.
    <TableRow className={`even:bg-black/[0.025] dark:even:bg-white/[0.03] ${usuario.activo ? '' : 'text-muted-foreground'}`}>
      <TableCell className="font-medium tabular-nums">{usuario.llave}</TableCell>
      <TableCell>{usuario.nombre}</TableCell>
      <TableCell title={codigosDeGerencias.join(', ')}>
        {usuario.gerenciaPrincipal || '—'}
        {otras > 0 && <span className="ml-1 text-xs text-muted-foreground">+{otras}</span>}
      </TableCell>
      <TableCell>
        <EtiquetaDeEstado activo={usuario.activo} />
      </TableCell>
      <TableCell>
        {ETIQUETAS_ROL[usuario.rol]}
        {usuario.rol === 'colaborador' && usuario.auxiliaresIds.length > 0 && <span className="block text-xs text-muted-foreground">Auxiliares: {nombresDeAuxiliares}</span>}
        {usuario.rol === 'auxiliar' && usuario.puedeReemplazar && (
          <Badge variant={usuario.reemplazaAhora ? 'default' : 'secondary'} className="ml-2" title="Puede reemplazar al Supervisor">
            {usuario.reemplazaAhora ? 'Reemplazando' : 'Reemplazo'}
          </Badge>
        )}
        {usuario.otrosRoles.length > 0 && <span className="block text-xs text-muted-foreground">también: {usuario.otrosRoles.map((r) => ETIQUETAS_ROL[r]).join(', ')}</span>}
      </TableCell>
      <TableCell className="text-right">
        <div className="flex items-center justify-end gap-1">
          <Button size="icon" variant="ghost" aria-label={`Editar usuario ${etiqueta}`} title="Editar usuario" onClick={alEditar}>
            <Pencil aria-hidden />
          </Button>
          {usuario.activo ? (
            <Button
              size="icon"
              variant="ghost"
              aria-label={motivoInhabilitar ?? `Inhabilitar usuario ${etiqueta}`}
              title={motivoInhabilitar ?? 'Inhabilitar usuario'}
              disabled={!!motivoInhabilitar}
              onClick={alCambiarEstado}
            >
              <UserX className="text-destructive" aria-hidden />
            </Button>
          ) : (
            <Button size="icon" variant="ghost" aria-label={`Habilitar usuario ${etiqueta}`} title="Habilitar usuario" onClick={alCambiarEstado}>
              <UserCheck className="text-primary" aria-hidden />
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  )
}

function Leyenda() {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t px-4 py-2 text-xs text-muted-foreground">
      <span>Leyenda:</span>
      <span className="inline-flex items-center gap-1">
        <Pencil className="size-3.5" aria-hidden /> Editar usuario
      </span>
      <span aria-hidden>|</span>
      <span className="inline-flex items-center gap-1">
        <UserX className="size-3.5 text-destructive" aria-hidden /> Inhabilitar usuario
      </span>
      <span aria-hidden>|</span>
      <span className="inline-flex items-center gap-1">
        <UserCheck className="size-3.5 text-primary" aria-hidden /> Habilitar usuario
      </span>
    </p>
  )
}

// ---------- Selección de Gerencias ----------

interface PropsTablaDeGerencias {
  filas: FilaDePermiso[]
  gerencias: readonly Gerencia[]
  misGerencias: readonly Id[]
  /** Las gerencias que la persona ya tenía: quitar o dejar una de ellas no necesita permiso especial. */
  yaTenia: readonly Id[]
  deshabilitado: boolean
  alCambiar: (filas: FilaDePermiso[]) => void
}

/** Las gerencias de una persona con lo que puede hacer en cada una. Los cambios se guardan junto con el resto, al pulsar «Guardar cambios». */
function TablaDeGerencias({ filas, gerencias, misGerencias, yaTenia, deshabilitado, alCambiar }: PropsTablaDeGerencias) {
  const [elegida, setElegida] = useState('')
  const gerenciaDe = (id: Id) => gerencias.find((g) => g.id === id)
  const disponibles = gerencias.filter((g) => !filas.some((f) => f.gerenciaId === g.id))

  /** «Todas»: las gerencias de más arriba alcanzan para ver todas las demás (con sus subáreas). Las restringidas de RR. HH. se dejan si no se puede. */
  const paraTodas = [...gerencias.filter((g) => !g.padreId).map((g) => g.id), ...GERENCIAS_SOLO_DE_RRHH].filter(
    (id, i, lista) => lista.indexOf(id) === i && gerencias.some((g) => g.id === id) && !filas.some((f) => f.gerenciaId === id) && (yaTenia.includes(id) || puedeAgregarLaGerencia(id, misGerencias)),
  )
  function agregarTodas() {
    if (paraTodas.length === 0) return
    let siguiente = filas
    for (const id of paraTodas) siguiente = [...siguiente, permisoNuevo(id, siguiente.length === 0)]
    alCambiar(siguiente)
    toast.success('Se agregaron todas las gerencias. Con una de las de más arriba se ven también sus subáreas.')
  }

  function agregar() {
    if (elegida === '') return
    alCambiar([...filas, permisoNuevo(elegida, filas.length === 0)])
    setElegida('')
  }

  return (
    <div className="space-y-3">
      <div className="space-y-3 rounded-xl border bg-muted/30 p-3">
        <p className="text-sm font-medium">Agregar gerencias</p>
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-60 flex-1">
            <SelectorGerencia
              aria-label="Agregar gerencia"
              gerencias={disponibles}
              valor={elegida || null}
              alCambiar={(id) => setElegida(id ?? '')}
              noElegible={(id) => (yaTenia.includes(id) || puedeAgregarLaGerencia(id, misGerencias) ? null : 'solo admin. de RH')}
              deshabilitado={deshabilitado}
              textoVacio="Elige una gerencia"
            />
          </div>
          <Button type="button" variant="outline" aria-label="Agregar la gerencia al usuario" disabled={elegida === '' || deshabilitado} onClick={agregar}>
            <Plus aria-hidden />
            Agregar
          </Button>
          <Button
            type="button"
            aria-label="Agregar todas las gerencias"
            title={paraTodas.length === 0 ? 'Ya tiene todas las gerencias que puedes darle' : 'Agrega de una vez las gerencias de más arriba: con ellas ve todas las demás'}
            disabled={paraTodas.length === 0 || deshabilitado}
            onClick={agregarTodas}
          >
            <Network aria-hidden />
            Todas las gerencias
          </Button>
        </div>
      </div>

      <div className="max-h-[32vh] overflow-auto rounded-md border">
        <table className="w-full caption-bottom text-sm">
          <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_var(--border)]">
            <TableRow>
              <TableHead>Gerencia</TableHead>
              {PERMISOS_POR_GERENCIA.map((p) => (
                <TableHead key={p.clave} className="text-center">
                  {p.titulo}
                </TableHead>
              ))}
              <TableHead className="text-right">Quitar</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filas.length === 0 && (
              <TableRow>
                <TableCell colSpan={PERMISOS_POR_GERENCIA.length + 2} className="py-6 text-center text-muted-foreground">
                  Este usuario no tiene gerencias. Agrega al menos una.
                </TableCell>
              </TableRow>
            )}
            {filas.map((fila) => {
              const gerencia = gerenciaDe(fila.gerenciaId)
              const nombre = gerencia ? gerencia.codigo : fila.gerenciaId
              return (
                <TableRow key={fila.gerenciaId}>
                  <TableCell className="font-medium">
                    {nombre}
                    {gerencia && <span className="block text-xs font-normal text-muted-foreground">{gerencia.nombre}</span>}
                  </TableCell>
                  {PERMISOS_POR_GERENCIA.map((p) => (
                    <TableCell key={p.clave} className="text-center">
                      <Checkbox
                        aria-label={`${p.titulo} en ${nombre}`}
                        checked={fila[p.clave]}
                        disabled={deshabilitado}
                        onCheckedChange={(v) => alCambiar(conPermiso(filas, fila.gerenciaId, p.clave, v === true))}
                      />
                    </TableCell>
                  ))}
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={fila.principal ? `La gerencia ${nombre} es la principal: marca otra antes de quitarla` : `Quitar la gerencia ${nombre}`}
                      title={fila.principal ? 'Es la principal: marca otra gerencia como principal para poder quitarla' : 'Quitar gerencia'}
                      disabled={deshabilitado || fila.principal}
                      onClick={() => alCambiar(filas.filter((f) => f.gerenciaId !== fila.gerenciaId))}
                    >
                      <X className="text-destructive" aria-hidden />
                    </Button>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </table>
      </div>

      <details className="group rounded-xl border border-amber-200 bg-amber-50 text-sm text-amber-950" aria-label="Significado de los permisos">
        <summary className="flex cursor-pointer list-none items-center gap-2.5 px-4 py-3 font-semibold select-none [&::-webkit-details-marker]:hidden">
          <Info className="size-5 shrink-0 text-amber-600" aria-hidden />
          <span className="flex-1">¿Qué significa cada permiso?</span>
          <ChevronDown className="size-4 text-amber-700 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 border-t border-amber-200 px-4 py-3 text-[13px] leading-5">
          {PERMISOS_POR_GERENCIA.map((p) => (
            <div key={p.clave} className="contents">
              <dt className="font-semibold">{p.titulo}</dt>
              <dd className="text-amber-900/80">{p.descripcion}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  )
}

// ---------- Inhabilitar / habilitar ----------

function DialogoEstado({ usuario, alCerrar, alTerminar }: { usuario: UsuarioAdministrado; alCerrar: () => void; alTerminar: () => void }) {
  const actor = useActor()
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const desactivar = usuario.activo

  async function confirmar() {
    setEnviando(true)
    setError(null)
    try {
      await servicios.usuariosAdministrados.cambiarEstado(usuario.id, !desactivar, actor)
      toast.success(desactivar ? `Usuario ${usuario.llave} inhabilitado.` : `Usuario ${usuario.llave} habilitado.`)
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
          <DialogTitle>{desactivar ? 'Inhabilitar usuario' : 'Habilitar usuario'}</DialogTitle>
          <DialogDescription>{confirmacionDeEstado(usuario.activo, usuario)}</DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          {desactivar
            ? `${usuario.nombre} ya no se podrá elegir para entrar a la demo. Su historial se conserva y se puede volver a habilitar.`
            : `${usuario.nombre} volverá a poder elegirse para entrar a la demo.`}
        </p>
        {error != null && <MensajeError error={error} />}
        <DialogFooter>
          <Button variant="outline" onClick={alCerrar}>
            Cancelar
          </Button>
          <Button variant={desactivar ? 'destructive' : 'default'} disabled={enviando} onClick={() => void confirmar()}>
            Aceptar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
