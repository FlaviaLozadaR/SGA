import { ArrowDown, ArrowUp, ArrowUpDown, Ban, Building2, Check, Pencil, Plus, Search, UserCheck, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_ROL, ROLES, type AccesosDeUsuario, type Gerencia, type Id, type Permiso, type Rol, type UsuarioAdministrado } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useRecargarDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { OPCIONES_POR_PAGINA } from './catalogosCampos'
import {
  ACCESOS_NUEVOS,
  AVISO_GERENCIA_RRHH,
  conPermiso,
  confirmacionDeEstado,
  consultarUsuarios,
  ETIQUETA_ARCHIVO_INTERMEDIO,
  etiquetaDeEstado,
  gerenciasDe,
  motivoNoSePuedeInhabilitar,
  permisoNuevo,
  PERMISOS_POR_GERENCIA,
  problemaDeLaLlave,
  problemaDeLasGerenciasDelUsuario,
  problemaDeLosNombres,
  puedeAgregarLaGerencia,
  type ColumnaUsuarios,
  type FilaDePermiso,
} from './usuarios'

const TODAS = '__todas'
const SIN_CONFIRMAR = 'Significado sin confirmar'

const COLUMNAS: { id: ColumnaUsuarios; titulo: string; ayuda?: string; centrada?: boolean }[] = [
  { id: 'llave', titulo: 'Llave' },
  { id: 'nombre', titulo: 'Nombres' },
  { id: 'gerenciaPrincipal', titulo: 'Gerencia' },
  { id: 'estado', titulo: 'Estado' },
  { id: 'rol', titulo: 'Rol' },
  { id: 'ac', titulo: 'AC', ayuda: 'Archivo Central', centrada: true },
  { id: 'ai', titulo: 'AI', ayuda: 'Archivo Intermedio', centrada: true },
  { id: 'ce', titulo: 'CE', ayuda: 'Custodia Externa', centrada: true },
  { id: 'di', titulo: 'DI', ayuda: SIN_CONFIRMAR, centrada: true },
  { id: 'dii', titulo: 'DII', ayuda: SIN_CONFIRMAR, centrada: true },
]
const TOTAL_COLUMNAS = COLUMNAS.length + 1

const textoDeRangoUsuarios = ({ desde, hasta, total }: { desde: number; hasta: number; total: number }) =>
  total === 0 ? 'Mostrando 0 registros' : `Mostrando del ${desde} al ${hasta} de ${total} ${total === 1 ? 'registro' : 'registros'}`

interface Cargados {
  usuarios: UsuarioAdministrado[]
  gerencias: Gerencia[]
  permisos: (Permiso & { id: Id })[]
}

interface Edicion {
  id: Id
  rol: Rol
  accesos: AccesosDeUsuario
}

interface Alta {
  llave: string
  nombre: string
  gerenciaId: Id | ''
  rol: Rol
  accesos: AccesosDeUsuario
}

const ALTA_VACIA: Alta = { llave: '', nombre: '', gerenciaId: '', rol: 'usuario_final', accesos: ACCESOS_NUEVOS }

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
  const [orden, setOrden] = useState<{ columna: ColumnaUsuarios; direccion: 'asc' | 'desc' }>({ columna: 'llave', direccion: 'asc' })
  const [pagina, setPagina] = useState(1)
  const [porPagina, setPorPagina] = useState<number>(OPCIONES_POR_PAGINA[0])

  const [alta, setAlta] = useState<Alta | null>(null)
  const [edicion, setEdicion] = useState<Edicion | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [errorDeFila, setErrorDeFila] = useState<unknown>(null)
  const [mostrarProblemas, setMostrarProblemas] = useState(false)
  const [editandoGerencias, setEditandoGerencias] = useState<UsuarioAdministrado | null>(null)
  const [cambiandoEstado, setCambiandoEstado] = useState<UsuarioAdministrado | null>(null)

  const resultado = consultarUsuarios(usuarios, { texto, gerenciaId: gerencia === TODAS ? '' : gerencia, orden, pagina, porPagina })
  const hayFiltros = texto.trim() !== '' || gerencia !== TODAS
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
    setEdicion({ id: u.id, rol: u.rol, accesos: { ...u.accesos } })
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

  async function guardarEdicion() {
    if (!edicion || enviando) return
    setEnviando(true)
    setErrorDeFila(null)
    try {
      const actualizado = await servicios.usuariosAdministrados.actualizar(edicion.id, { rol: edicion.rol, accesos: edicion.accesos }, actor)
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
    <section className="space-y-4" aria-label="Seguridad">
      <div className="rounded-lg border border-dashed bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
        <strong className="font-medium text-foreground">Datos de ejemplo.</strong> Los usuarios, llaves y gerencias son inventados. AC, AI, CE, DI y DII son accesos del usuario;
        el significado de DI, DII y «DOC. PRESTADO» está sin confirmar. Inhabilitar solo cambia el estado: la persona ya no se puede elegir para entrar a la demo, pero su
        historial se conserva. Cada cambio queda en la bitácora.
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="w-72 max-w-full space-y-1.5">
          <Label htmlFor="filtro-gerencia-usuarios">Seleccione una gerencia</Label>
          <Select
            value={gerencia}
            onValueChange={(valor) => {
              setGerencia(valor)
              setPagina(1)
            }}
          >
            <SelectTrigger id="filtro-gerencia-usuarios" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODAS}>TODAS</SelectItem>
              {gerencias.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.codigo} · {g.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button onClick={empezarAlta} disabled={alta !== null}>
          <Plus aria-hidden /> Agregar usuario
        </Button>
        <div className="ml-auto flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2 text-sm">
            <Label htmlFor="por-pagina-usuarios" className="font-normal text-muted-foreground">
              Mostrar
            </Label>
            <Select
              value={String(porPagina)}
              onValueChange={(valor) => {
                setPorPagina(Number(valor))
                setPagina(1)
              }}
            >
              <SelectTrigger id="por-pagina-usuarios" className="w-20">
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
            <Label htmlFor="buscar-usuario" className="sr-only">
              Buscar usuario
            </Label>
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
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
                  const boton = (
                    <button type="button" onClick={() => ordenarPor(col.id)} className="inline-flex items-center gap-1 font-medium hover:text-foreground">
                      {col.titulo}
                      <Icono className={`size-3.5 ${activa ? '' : 'text-muted-foreground'}`} aria-hidden />
                    </button>
                  )
                  return (
                    <TableHead key={col.id} aria-sort={activa ? (orden.direccion === 'asc' ? 'ascending' : 'descending') : 'none'} className={col.centrada ? 'text-center' : undefined}>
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
                <TableHead className="text-right">Opciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {alta && (
                <>
                  <FilaDeAlta
                    alta={alta}
                    gerencias={gerencias}
                    misGerencias={misGerencias}
                    enviando={enviando}
                    alCambiar={setAlta}
                    alGuardar={() => void guardarAlta()}
                    alCancelar={cerrarFila}
                  />
                  {(errorDeFila != null || (mostrarProblemas && problemasDelAlta(alta).length > 0)) && (
                    <TableRow>
                      <TableCell colSpan={TOTAL_COLUMNAS} className="space-y-1 bg-muted/30 text-sm">
                        {mostrarProblemas &&
                          problemasDelAlta(alta).map((p) => (
                            <p key={p} className="text-destructive">
                              {p}
                            </p>
                          ))}
                        {errorDeFila != null && <MensajeError error={errorDeFila} />}
                      </TableCell>
                    </TableRow>
                  )}
                </>
              )}
              {resultado.filas.length === 0 && !alta ? (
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
                  const editando = edicion?.id === usuario.id ? edicion : null
                  const motivoInhabilitar = usuario.activo ? motivoNoSePuedeInhabilitar(usuario, actor.usuarioId) : null
                  return (
                    <FilaDeUsuario
                      key={usuario.id}
                      usuario={usuario}
                      codigosDeGerencias={usuario.gerenciaIds.map(codigoDe)}
                      edicion={editando}
                      errorDeFila={editando ? errorDeFila : null}
                      enviando={enviando}
                      motivoInhabilitar={motivoInhabilitar}
                      alCambiar={setEdicion}
                      alGuardar={() => void guardarEdicion()}
                      alCancelar={cerrarFila}
                      alEditar={() => empezarEdicion(usuario)}
                      alEditarGerencias={() => setEditandoGerencias(usuario)}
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

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p aria-live="polite" className="text-muted-foreground">
          {textoDeRangoUsuarios(resultado)}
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

      {editandoGerencias && (
        <DialogoGerencias
          usuario={editandoGerencias}
          gerencias={gerencias}
          permisos={permisos}
          misGerencias={misGerencias}
          alCambiar={refrescar}
          alCerrar={() => setEditandoGerencias(null)}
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

/** ● si lo tiene, ○ si no. Con texto para lectores de pantalla. */
function Punto({ tiene, nombre }: { tiene: boolean; nombre: string }) {
  return (
    <span role="img" aria-label={`${nombre}: ${tiene ? 'sí' : 'no'}`} className={tiene ? 'text-primary' : 'text-muted-foreground'}>
      {tiene ? '●' : '○'}
    </span>
  )
}

function ValorDeArchivoIntermedio({ valor }: { valor: AccesosDeUsuario['archivoIntermedio'] }) {
  if (valor === 'ninguno') return <span aria-label="Archivo Intermedio: ninguno">-</span>
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="cursor-help whitespace-nowrap text-xs font-medium underline decoration-dotted underline-offset-2">
          {ETIQUETA_ARCHIVO_INTERMEDIO[valor]}
        </span>
      </TooltipTrigger>
      <TooltipContent>{SIN_CONFIRMAR}</TooltipContent>
    </Tooltip>
  )
}

function EtiquetaDeEstado({ activo }: { activo: boolean }) {
  return (
    <Badge variant="outline" className={activo ? 'border-primary/30 bg-primary/10 text-primary' : 'text-muted-foreground'}>
      {etiquetaDeEstado(activo)}
    </Badge>
  )
}

/** Las casillas y el desplegable de los accesos: AC, AI, CE, DI y DII. Sirven en la fila nueva y en la fila editada. */
function CeldasDeAccesos({ valor, etiqueta, alCambiar }: { valor: AccesosDeUsuario; etiqueta: string; alCambiar: (nuevo: AccesosDeUsuario) => void }) {
  const casilla = (clave: 'archivoCentral' | 'custodiaExterna' | 'di' | 'dii', nombre: string) => (
    <TableCell className="text-center">
      <Checkbox aria-label={`${nombre} de ${etiqueta}`} checked={valor[clave]} onCheckedChange={(v) => alCambiar({ ...valor, [clave]: v === true })} />
    </TableCell>
  )
  return (
    <>
      {casilla('archivoCentral', 'AC (Archivo Central)')}
      <TableCell className="text-center">
        <Select value={valor.archivoIntermedio} onValueChange={(v) => alCambiar({ ...valor, archivoIntermedio: v as AccesosDeUsuario['archivoIntermedio'] })}>
          <SelectTrigger size="sm" className="w-36" aria-label={`AI (Archivo Intermedio) de ${etiqueta}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ninguno">{ETIQUETA_ARCHIVO_INTERMEDIO.ninguno}</SelectItem>
            <SelectItem value="doc_prestado">{ETIQUETA_ARCHIVO_INTERMEDIO.doc_prestado}</SelectItem>
          </SelectContent>
        </Select>
      </TableCell>
      {casilla('custodiaExterna', 'CE (Custodia Externa)')}
      {casilla('di', 'DI')}
      {casilla('dii', 'DII')}
    </>
  )
}

function SelectorDeRol({ valor, etiqueta, alCambiar }: { valor: Rol; etiqueta: string; alCambiar: (rol: Rol) => void }) {
  return (
    <Select value={valor} onValueChange={(v) => alCambiar(v as Rol)}>
      <SelectTrigger size="sm" className="w-44" aria-label={`Rol de ${etiqueta}`}>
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

function BotonesDeGuardar({ etiqueta, enviando, alGuardar, alCancelar }: { etiqueta: string; enviando: boolean; alGuardar: () => void; alCancelar: () => void }) {
  return (
    <div className="flex items-center justify-end gap-1">
      <Button size="icon" variant="ghost" aria-label={`Guardar ${etiqueta}`} title="Guardar" disabled={enviando} onClick={alGuardar}>
        <Check className="text-primary" aria-hidden />
      </Button>
      <Button size="icon" variant="ghost" aria-label={`Cancelar ${etiqueta}`} title="Cancelar" disabled={enviando} onClick={alCancelar}>
        <Ban aria-hidden />
      </Button>
    </div>
  )
}

interface PropsFilaDeAlta {
  alta: Alta
  gerencias: readonly Gerencia[]
  misGerencias: readonly Id[]
  enviando: boolean
  alCambiar: (alta: Alta) => void
  alGuardar: () => void
  alCancelar: () => void
}

/** La fila nueva: Llave y Nombres se escriben aquí y no se podrán cambiar después de guardar la llave. */
function FilaDeAlta({ alta, gerencias, misGerencias, enviando, alCambiar, alGuardar, alCancelar }: PropsFilaDeAlta) {
  const etiqueta = 'el usuario nuevo'
  return (
    <TableRow data-testid="fila-nueva" className="bg-primary/5">
      <TableCell>
        <Input
          aria-label="Llave del usuario nuevo"
          className="h-8 w-28 uppercase"
          maxLength={20}
          value={alta.llave}
          onChange={(e) => alCambiar({ ...alta, llave: e.target.value })}
        />
      </TableCell>
      <TableCell>
        <Input aria-label="Nombres del usuario nuevo" className="h-8 w-48" maxLength={80} value={alta.nombre} onChange={(e) => alCambiar({ ...alta, nombre: e.target.value })} />
      </TableCell>
      <TableCell>
        <Select value={alta.gerenciaId} onValueChange={(v) => alCambiar({ ...alta, gerenciaId: v })}>
          <SelectTrigger size="sm" className="w-36" aria-label="Gerencia principal del usuario nuevo">
            <SelectValue placeholder="Gerencia" />
          </SelectTrigger>
          <SelectContent>
            {gerencias.map((g) => {
              const permitida = puedeAgregarLaGerencia(g.id, misGerencias)
              return (
                <SelectItem key={g.id} value={g.id} disabled={!permitida}>
                  {g.codigo} · {g.nombre}
                  {!permitida ? ' (solo admin. de RH)' : ''}
                </SelectItem>
              )
            })}
          </SelectContent>
        </Select>
      </TableCell>
      <TableCell>
        <EtiquetaDeEstado activo />
      </TableCell>
      <TableCell>
        <SelectorDeRol valor={alta.rol} etiqueta={etiqueta} alCambiar={(rol) => alCambiar({ ...alta, rol })} />
      </TableCell>
      <CeldasDeAccesos valor={alta.accesos} etiqueta={etiqueta} alCambiar={(accesos) => alCambiar({ ...alta, accesos })} />
      <TableCell>
        <BotonesDeGuardar etiqueta={etiqueta} enviando={enviando} alGuardar={alGuardar} alCancelar={alCancelar} />
      </TableCell>
    </TableRow>
  )
}

interface PropsFilaDeUsuario {
  usuario: UsuarioAdministrado
  codigosDeGerencias: string[]
  edicion: Edicion | null
  errorDeFila: unknown
  enviando: boolean
  motivoInhabilitar: string | null
  alCambiar: (edicion: Edicion) => void
  alGuardar: () => void
  alCancelar: () => void
  alEditar: () => void
  alEditarGerencias: () => void
  alCambiarEstado: () => void
}

function FilaDeUsuario({
  usuario,
  codigosDeGerencias,
  edicion,
  errorDeFila,
  enviando,
  motivoInhabilitar,
  alCambiar,
  alGuardar,
  alCancelar,
  alEditar,
  alEditarGerencias,
  alCambiarEstado,
}: PropsFilaDeUsuario) {
  const etiqueta = usuario.llave
  const otras = codigosDeGerencias.length - 1
  return (
    <>
      <TableRow className={usuario.activo ? undefined : 'text-muted-foreground'}>
        <TableCell className="font-medium tabular-nums">{usuario.llave}</TableCell>
        <TableCell>{usuario.nombre}</TableCell>
        <TableCell title={codigosDeGerencias.join(', ')}>
          {usuario.gerenciaPrincipal || '—'}
          {otras > 0 && <span className="ml-1 text-xs text-muted-foreground">+{otras}</span>}
        </TableCell>
        <TableCell>
          <EtiquetaDeEstado activo={usuario.activo} />
        </TableCell>
        {edicion ? (
          <>
            <TableCell>
              <SelectorDeRol valor={edicion.rol} etiqueta={etiqueta} alCambiar={(rol) => alCambiar({ ...edicion, rol })} />
            </TableCell>
            <CeldasDeAccesos valor={edicion.accesos} etiqueta={etiqueta} alCambiar={(accesos) => alCambiar({ ...edicion, accesos })} />
            <TableCell>
              <BotonesDeGuardar etiqueta={etiqueta} enviando={enviando} alGuardar={alGuardar} alCancelar={alCancelar} />
            </TableCell>
          </>
        ) : (
          <>
            <TableCell>
              {ETIQUETAS_ROL[usuario.rol]}
              {usuario.otrosRoles.length > 0 && (
                <span className="block text-xs text-muted-foreground">también: {usuario.otrosRoles.map((r) => ETIQUETAS_ROL[r]).join(', ')}</span>
              )}
            </TableCell>
            <TableCell className="text-center">
              <Punto tiene={usuario.accesos.archivoCentral} nombre="AC" />
            </TableCell>
            <TableCell className="text-center">
              <ValorDeArchivoIntermedio valor={usuario.accesos.archivoIntermedio} />
            </TableCell>
            <TableCell className="text-center">
              <Punto tiene={usuario.accesos.custodiaExterna} nombre="CE" />
            </TableCell>
            <TableCell className="text-center">
              <Punto tiene={usuario.accesos.di} nombre="DI" />
            </TableCell>
            <TableCell className="text-center">
              <Punto tiene={usuario.accesos.dii} nombre="DII" />
            </TableCell>
            <TableCell className="text-right">
              <div className="flex items-center justify-end gap-1">
                <Button size="icon" variant="ghost" aria-label={`Editar gerencias de ${etiqueta}`} title="Editar gerencias" onClick={alEditarGerencias}>
                  <Building2 aria-hidden />
                </Button>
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
                    <X className="text-destructive" aria-hidden />
                  </Button>
                ) : (
                  <Button size="icon" variant="ghost" aria-label={`Habilitar usuario ${etiqueta}`} title="Habilitar usuario" onClick={alCambiarEstado}>
                    <UserCheck className="text-primary" aria-hidden />
                  </Button>
                )}
              </div>
            </TableCell>
          </>
        )}
      </TableRow>
      {errorDeFila != null && (
        <TableRow>
          <TableCell colSpan={TOTAL_COLUMNAS} className="bg-muted/30">
            <MensajeError error={errorDeFila} />
          </TableCell>
        </TableRow>
      )}
    </>
  )
}

function Leyenda() {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t px-4 py-2 text-xs text-muted-foreground">
      <span>Leyenda:</span>
      <span className="inline-flex items-center gap-1">
        <Building2 className="size-3.5" aria-hidden /> Editar gerencias
      </span>
      <span aria-hidden>|</span>
      <span className="inline-flex items-center gap-1">
        <Pencil className="size-3.5" aria-hidden /> Editar usuario
      </span>
      <span aria-hidden>|</span>
      <span className="inline-flex items-center gap-1">
        <X className="size-3.5 text-destructive" aria-hidden /> Inhabilitar usuario
      </span>
      <span aria-hidden>|</span>
      <span className="inline-flex items-center gap-1">
        <UserCheck className="size-3.5 text-primary" aria-hidden /> Habilitar usuario
      </span>
      <span aria-hidden>|</span>
      <span className="inline-flex items-center gap-1">
        <Check className="size-3.5 text-primary" aria-hidden /> Guardar
      </span>
      <span className="inline-flex items-center gap-1">
        <Ban className="size-3.5" aria-hidden /> Cancelar
      </span>
      <span aria-hidden>|</span>
      <span>
        <span className="text-primary">●</span> tiene · ○ no tiene
      </span>
    </p>
  )
}

// ---------- Selección de Gerencias ----------

interface PropsDialogoGerencias {
  usuario: UsuarioAdministrado
  gerencias: readonly Gerencia[]
  permisos: readonly (Permiso & { id: Id })[]
  misGerencias: readonly Id[]
  /** Se llama tras cada cambio guardado, para que la tabla se actualice detrás de la ventana. */
  alCambiar: () => void
  alCerrar: () => void
}

/**
 * «Selección de Gerencias». Cada cambio (agregar, quitar o marcar un permiso) se guarda al instante, como en el SGA; no hay
 * botón Guardar. Solo una gerencia puede ser la principal.
 */
function DialogoGerencias({ usuario, gerencias, permisos, misGerencias, alCambiar, alCerrar }: PropsDialogoGerencias) {
  const actor = useActor()
  const [filas, setFilas] = useState<FilaDePermiso[]>(() =>
    permisos
      .filter((p) => p.usuarioId === usuario.id)
      .map(({ gerenciaId, principal, entregar, buscar, verImagen, prestar }) => ({ gerenciaId, principal, entregar, buscar, verImagen, prestar })),
  )
  const [elegida, setElegida] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  const gerenciaDe = (id: Id) => gerencias.find((g) => g.id === id)
  const disponibles = gerencias.filter((g) => !filas.some((f) => f.gerenciaId === g.id))

  /** Valida, guarda y recién entonces muestra el cambio: si el servicio lo rechaza, la ventana queda como estaba. */
  async function aplicar(nuevas: FilaDePermiso[]): Promise<boolean> {
    const problema = problemaDeLasGerenciasDelUsuario(nuevas)
    setError(null)
    setAviso(problema)
    if (problema) return false
    setEnviando(true)
    try {
      await servicios.usuariosAdministrados.actualizarGerencias(usuario.id, nuevas, actor)
      setFilas(nuevas)
      alCambiar()
      return true
    } catch (e) {
      setError(e)
      return false
    } finally {
      setEnviando(false)
    }
  }

  async function agregar() {
    if (elegida === '') return
    const hecho = await aplicar([...filas, permisoNuevo(elegida, filas.length === 0)])
    if (hecho) setElegida('')
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && alCerrar()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Selección de Gerencias</DialogTitle>
          <DialogDescription>
            {usuario.llave} · {usuario.nombre}. Cada cambio se guarda al marcarlo.
          </DialogDescription>
        </DialogHeader>

        <p className="rounded-md border border-dashed bg-muted/40 px-3 py-2 text-sm text-muted-foreground">{AVISO_GERENCIA_RRHH}</p>

        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="agregar-gerencia">Agregar gerencia</Label>
            <Select value={elegida} onValueChange={setElegida} disabled={enviando}>
              <SelectTrigger id="agregar-gerencia" className="w-72">
                <SelectValue placeholder="Agregar gerencia" />
              </SelectTrigger>
              <SelectContent>
                {disponibles.map((g) => {
                  const permitida = puedeAgregarLaGerencia(g.id, misGerencias)
                  return (
                    <SelectItem key={g.id} value={g.id} disabled={!permitida}>
                      {g.codigo} · {g.nombre}
                      {!permitida ? ' (solo admin. de RH)' : ''}
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </Select>
          </div>
          <Button size="icon" variant="outline" aria-label="Agregar la gerencia al usuario" title="Agregar gerencia" disabled={elegida === '' || enviando} onClick={() => void agregar()}>
            <Plus aria-hidden />
          </Button>
        </div>

        <div className="max-h-[45vh] overflow-auto rounded-md border">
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
                    Este usuario no tiene gerencias.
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
                          disabled={enviando}
                          onCheckedChange={(v) => void aplicar(conPermiso(filas, fila.gerenciaId, p.clave, v === true))}
                        />
                      </TableCell>
                    ))}
                    <TableCell className="text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={fila.principal ? `La gerencia ${nombre} es la principal: marca otra antes de quitarla` : `Quitar la gerencia ${nombre}`}
                        title={fila.principal ? 'Es la principal: marca otra gerencia como principal para poder quitarla' : 'Quitar gerencia'}
                        disabled={enviando || fila.principal}
                        onClick={() => void aplicar(filas.filter((f) => f.gerenciaId !== fila.gerenciaId))}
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

        {aviso && <p className="text-sm text-destructive">{aviso}</p>}
        {error != null && <MensajeError error={error} />}

        <DialogFooter className="items-center sm:justify-between">
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Significado de los permisos">
            {PERMISOS_POR_GERENCIA.map((p) => (
              <li key={p.clave}>
                <strong className="font-medium text-foreground">{p.titulo}:</strong> {p.descripcion}
              </li>
            ))}
          </ul>
          <Button onClick={alCerrar}>Cerrar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
