import { esOperativo } from '@/modelo/permisos'
import { MoreHorizontal, Plus, Search, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { CampoFecha } from '@/components/comunes/CampoFecha'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { EsqueletoFilas } from '@/components/comunes/EsqueletoFilas'
import { SelectorGerencia } from '@/components/comunes/SelectorGerencia'
import { StatCard } from '@/components/comunes/StatCard'
import { TablaDatos, type ColumnaTabla } from '@/components/comunes/TablaDatos'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_ESTADO_SOLICITUD } from '@/lib/etiquetas'
import { formatearEntero } from '@/lib/numeros'
import { ESTADOS_SOLICITUD, motivoNoPermitido, puedeEjecutar, type Solicitud } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor, useSesion } from '@/sesion/sesion'
import { useRecargarDatosComunes } from '@/sesion/datos-comunes'
import { toast } from 'sonner'
import { COLUMNA_CODIGO, COLUMNA_ESTADO, COLUMNA_FECHA, columnaGerencia } from './columnas'
import { DialogoAccion } from './DialogoAccion'
import type { AccionConDialogo, PeticionAccion } from './tipos'
import { contarPorEstado, filtrarSolicitudes, hayCriterios, leerCriterios, SIN_RESPONSABLE } from './filtros'

const TODOS = '__todos__'
const VARIOS = '__varios__'

export function PantallaSolicitudes() {
  const { gerencias, usuarios } = useDatosComunes()
  const { usuario, rol } = useSesion()
  const actor = useActor()
  const recargar = useRecargarDatosComunes()
  const reemplazo = usuarios.find((u) => u.reemplazoDeAsignacion === true)

  async function designar(valor: string) {
    try {
      await servicios.solicitudes.designarReemplazo(valor === TODOS ? null : valor, actor)
      recargar()
      toast.success(valor === TODOS ? 'Quitaste a tu reemplazo.' : 'Designaste a tu reemplazo para asignar solicitudes.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo cambiar el reemplazo.')
    }
  }
  const [parametros, setParametros] = useSearchParams()
  const [elegidas, setElegidas] = useState<ReadonlySet<string>>(new Set())
  const [peticion, setPeticion] = useState<PeticionAccion | null>(null)

  const consulta = useConsulta(
    () => listarTodo(servicios.solicitudes, { orden: { campo: 'fechaRecepcion', direccion: 'desc' } }),
    'solicitudes',
  )

  const criterios = useMemo(() => leerCriterios(parametros), [parametros])
  const nombreUsuario = useMemo(() => {
    const nombres = new Map(usuarios.map((u) => [u.id, u.nombre]))
    return (id: string) => nombres.get(id) ?? 'Usuario desconocido'
  }, [usuarios])

  const todas = consulta.datos
  const visibles = useMemo(
    () => (todas ? filtrarSolicitudes(todas, criterios, gerencias, nombreUsuario) : []),
    [todas, criterios, gerencias, nombreUsuario],
  )
  // Cuántas hay en cada pestaña, con los demás filtros aplicados.
  const porPestana = useMemo(() => {
    const base = todas ? filtrarSolicitudes(todas, { ...criterios, responsable: null }, gerencias, nombreUsuario) : []
    return { todas: base.length, mias: base.filter((s) => s.responsableId === usuario.id).length, porAsignar: base.filter((s) => s.responsableId === null).length }
  }, [todas, criterios, gerencias, nombreUsuario, usuario.id])
  // Con «Mías» o «Por asignar» ya se sabe quién es el responsable: el selector solo sirve para mirar a otra persona.
  const mostrarResponsable = criterios.responsable !== usuario.id && criterios.responsable !== SIN_RESPONSABLE
  const conteo = useMemo(
    () => (todas ? contarPorEstado(todas, criterios, gerencias, nombreUsuario) : null),
    [todas, criterios, gerencias, nombreUsuario],
  )
  // Solo cuentan las elegidas que siguen a la vista: un filtro nunca actúa sobre lo que no se ve.
  const seleccion = useMemo(() => visibles.filter((s) => elegidas.has(s.id)), [visibles, elegidas])

  function fijar(nombre: string, valor: string | null) {
    setParametros(
      (actuales) => {
        const nuevos = new URLSearchParams(actuales)
        if (valor) nuevos.set(nombre, valor)
        else nuevos.delete(nombre)
        return nuevos
      },
      { replace: true },
    )
  }

  const rutaEstado = (estado: Solicitud['estado']) => {
    const nuevos = new URLSearchParams(parametros)
    // La tarjeta activa quita el filtro al volver a pulsarla.
    if (criterios.estados.length === 1 && criterios.estados[0] === estado) nuevos.delete('estado')
    else nuevos.set('estado', estado)
    const texto = nuevos.toString()
    return `/solicitudes${texto ? `?${texto}` : ''}`
  }

  const columnas = useMemo<ColumnaTabla<Solicitud>[]>(
    () => [
      COLUMNA_CODIGO,
      columnaGerencia(gerencias),
      { id: 'solicitante', accessorKey: 'solicitante', header: 'Solicitante', sortFn: 'text' },
      COLUMNA_FECHA,
      {
        id: 'cantidad',
        accessorKey: 'cantidadDocumentos',
        header: 'Docs.',
        sortFn: 'alphanumeric',
        cell: ({ row }) => <span className="tabular-nums">{row.original.cantidadDocumentos > 0 ? formatearEntero(row.original.cantidadDocumentos) : '—'}</span>,
      },
      COLUMNA_ESTADO,
      {
        id: 'ubicacion',
        accessorFn: (s) => s.ubicacionTemporal ?? '',
        header: 'Ubicación',
        sortFn: 'text',
        cell: ({ row }) => row.original.ubicacionTemporal ?? '—',
      },
      {
        id: 'responsable',
        accessorFn: (s) => (s.responsableId ? nombreUsuario(s.responsableId) : ''),
        header: 'Responsable',
        sortFn: 'text',
        cell: ({ row }) => (row.original.responsableId ? nombreUsuario(row.original.responsableId) : 'Sin asignar'),
      },
      {
        id: 'acciones',
        header: () => <span className="sr-only">Acciones</span>,
        enableSorting: false,
        cell: ({ row }) => <MenuFila solicitud={row.original} alElegir={setPeticion} />,
      },
    ],
    [gerencias, nombreUsuario],
  )

  const valorEstado =
    criterios.estados.length === 0 ? TODOS : criterios.estados.length === 1 ? (criterios.estados[0] as string) : VARIOS
  const fechasInvertidas = Boolean(criterios.desde && criterios.hasta && criterios.desde > criterios.hasta)

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Solicitudes"
        descripcion="Todas las solicitudes: recíbelas, asígnalas a un responsable y organiza sus vagones."
        acciones={
          <Button asChild>
            <Link to={rutaDe({ pantallaId: 'nueva-solicitud' })}>
              <Plus aria-hidden />
              Nueva solicitud
            </Link>
          </Button>
        }
      />

      {rol === 'colaborador' && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card px-4 py-3">
          <Label htmlFor="reemplazo">Reemplazo para asignar solicitudes</Label>
          <Select value={reemplazo?.id ?? TODOS} onValueChange={(valor) => void designar(valor)}>
            <SelectTrigger id="reemplazo" className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Nadie</SelectItem>
              {usuarios
                .filter((u) => u.activo && u.roles.includes('auxiliar'))
                .map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.nombre}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          <span className="text-sm text-muted-foreground">Mientras no estés, esa persona puede asignar.</span>
        </div>
      )}

      <section aria-label="Solicitudes por estado">
        {conteo ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
            {ESTADOS_SOLICITUD.map((estado) => (
              <StatCard
                key={estado}
                compacta
                etiqueta={ETIQUETAS_ESTADO_SOLICITUD[estado]}
                valor={formatearEntero(conteo[estado])}
                ruta={rutaEstado(estado)}
                activa={criterios.estados.includes(estado)}
              />
            ))}
          </div>
        ) : (
          !consulta.error && <Skeleton className="h-20 w-full rounded-lg" />
        )}
      </section>

      <Card>
        <CardContent className="space-y-5">
          <div role="tablist" aria-label="Ver solicitudes" className="flex w-fit flex-wrap gap-1 rounded-lg bg-muted p-1">
            {(
              [
                ['Todas', null, porPestana.todas],
                ['Mías', usuario.id, porPestana.mias],
                ['Por asignar', SIN_RESPONSABLE, porPestana.porAsignar],
              ] as const
            ).map(([etiqueta, valor, cuantas]) => (
              <button
                key={etiqueta}
                type="button"
                role="tab"
                aria-selected={criterios.responsable === valor}
                onClick={() => fijar('responsable', valor)}
                className={`rounded-md px-4 py-1.5 text-sm font-medium ${criterios.responsable === valor ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {etiqueta}
                {todas && <span className="ml-1.5 rounded-full bg-primary/10 px-1.5 text-xs text-primary tabular-nums">{cuantas}</span>}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" role="search" aria-label="Filtros de solicitudes">
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
              <Label htmlFor="filtro-texto">Buscar</Label>
              <div className="relative">
                <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
                <Input
                  id="filtro-texto"
                  type="search"
                  className="pl-8"
                  placeholder="Código, solicitante, vagón…"
                  value={criterios.texto}
                  onChange={(evento) => fijar('q', evento.target.value || null)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="filtro-gerencia">Gerencia (con sus subáreas)</Label>
              <SelectorGerencia
                id="filtro-gerencia"
                gerencias={gerencias}
                valor={criterios.gerenciaId}
                alCambiar={(id) => fijar('gerencia', id)}
                textoVacio="Todas las gerencias"
                permiteVaciar
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="filtro-estado">Estado</Label>
              <Select value={valorEstado} onValueChange={(valor) => fijar('estado', valor === TODOS ? null : valor)}>
                <SelectTrigger id="filtro-estado" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS}>Todos</SelectItem>
                  {valorEstado === VARIOS && (
                    <SelectItem value={VARIOS} disabled>
                      {criterios.estados.map((estado) => ETIQUETAS_ESTADO_SOLICITUD[estado]).join(', ')}
                    </SelectItem>
                  )}
                  {ESTADOS_SOLICITUD.map((estado) => (
                    <SelectItem key={estado} value={estado}>
                      {ETIQUETAS_ESTADO_SOLICITUD[estado]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {mostrarResponsable && (
            <div className="space-y-1.5">
              <Label htmlFor="filtro-responsable">Responsable</Label>
              <Select
                value={criterios.responsable ?? TODOS}
                onValueChange={(valor) => fijar('responsable', valor === TODOS ? null : valor)}
              >
                <SelectTrigger id="filtro-responsable" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS}>Todos</SelectItem>
                  <SelectItem value={SIN_RESPONSABLE}>Sin asignar</SelectItem>
                  {usuarios
                    .filter((u) => u.roles.some(esOperativo))
                    .map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.nombre}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="filtro-desde">Recibida desde</Label>
              <CampoFecha id="filtro-desde" valor={criterios.desde} alCambiar={(iso) => fijar('desde', iso || null)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="filtro-hasta">Recibida hasta</Label>
              <CampoFecha id="filtro-hasta" valor={criterios.hasta} alCambiar={(iso) => fijar('hasta', iso || null)} />
            </div>
          </div>

          {fechasInvertidas && (
            <p role="alert" className="text-sm text-destructive">
              La fecha "desde" es posterior a la fecha "hasta": ninguna solicitud puede coincidir.
            </p>
          )}

          {hayCriterios(criterios) && (
            <Button variant="ghost" size="sm" onClick={() => setParametros({}, { replace: true })}>
              <X aria-hidden />
              Quitar filtros
            </Button>
          )}

          <BarraGrupo solicitudes={seleccion} alElegir={setPeticion} alLimpiar={() => setElegidas(new Set())} />

          <EstadoBloque
            consulta={consulta}
            esqueleto={<EsqueletoFilas />}
          >
            {() => (
              <TablaDatos
                titulo="Solicitudes"
                datos={visibles}
                columnas={columnas}
                idFila={(s) => s.id}
                seleccion={{ ids: elegidas, alCambiar: setElegidas, etiquetaFila: (s) => `la solicitud ${s.codigoGenerico}` }}
                tamanoPagina={10}
                mensajeVacio={
                  hayCriterios(criterios)
                    ? 'Ninguna solicitud coincide con estos filtros. Prueba quitando alguno.'
                    : 'Todavía no hay solicitudes.'
                }
              />
            )}
          </EstadoBloque>
        </CardContent>
      </Card>

      {peticion && (
        <DialogoAccion
          peticion={peticion}
          alCerrar={() => setPeticion(null)}
          alTerminar={() => {
            setElegidas(new Set())
            consulta.reintentar()
          }}
        />
      )}
    </div>
  )
}

interface PropsBarraGrupo {
  solicitudes: Solicitud[]
  alElegir: (peticion: PeticionAccion) => void
  alLimpiar: () => void
}

const ACCIONES_EN_GRUPO: { accion: AccionConDialogo; etiqueta: string }[] = [
  { accion: 'recibir', etiqueta: 'Recibir' },
  { accion: 'asignar', etiqueta: 'Asignar responsable' },
  { accion: 'cambiar_ubicacion', etiqueta: 'Cambiar vagón' },
]

function BarraGrupo({ solicitudes, alElegir, alLimpiar }: PropsBarraGrupo) {
  const actor = useActor()
  if (solicitudes.length === 0) return null
  const avisos = ACCIONES_EN_GRUPO.flatMap(({ accion, etiqueta }) => {
    const bloqueada = solicitudes.find((s) => !puedeEjecutar(accion, s, actor))
    return bloqueada ? [`${etiqueta}: ${motivoNoPermitido(accion, bloqueada, actor)}`] : []
  })

  return (
    <div className="space-y-2 rounded-md border border-primary/30 bg-accent/40 p-3" role="region" aria-label="Acciones en grupo">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-2 text-sm font-medium" aria-live="polite">
          {solicitudes.length === 1 ? '1 solicitud elegida' : `${solicitudes.length} solicitudes elegidas`}
        </p>
        {ACCIONES_EN_GRUPO.map(({ accion, etiqueta }) => (
          <Button
            key={accion}
            size="sm"
            variant="outline"
            disabled={solicitudes.some((s) => !puedeEjecutar(accion, s, actor))}
            onClick={(evento) => alElegir({ accion, solicitudes, origen: evento.currentTarget })}
          >
            {etiqueta}
          </Button>
        ))}
        <Button size="sm" variant="ghost" onClick={alLimpiar}>
          Quitar selección
        </Button>
      </div>
      {avisos.length > 0 && (
        <ul className="text-xs text-muted-foreground">
          {avisos.map((aviso) => (
            <li key={aviso}>{aviso}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

function MenuFila({ solicitud, alElegir }: { solicitud: Solicitud; alElegir: (peticion: PeticionAccion) => void }) {
  const actor = useActor()
  const disparador = useRef<HTMLButtonElement>(null)
  const opcion = (accion: AccionConDialogo, etiqueta: string) => (
    <DropdownMenuItem
      disabled={!puedeEjecutar(accion, solicitud, actor)}
      onSelect={() => alElegir({ accion, solicitudes: [solicitud], origen: disparador.current })}
    >
      {etiqueta}
    </DropdownMenuItem>
  )
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button ref={disparador} variant="ghost" size="icon" aria-label={`Acciones de ${solicitud.codigoGenerico}`}>
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link to={rutaDe({ pantallaId: 'detalle-solicitud', parametros: { id: solicitud.id } })}>Ver detalle</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {opcion('recibir', 'Recibir')}
        {opcion('asignar', solicitud.responsableId ? 'Reasignar' : 'Asignar responsable')}
        {opcion('cambiar_ubicacion', 'Cambiar vagón')}
        <DropdownMenuSeparator />
        {opcion('cancelar', 'Cancelar solicitud')}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
