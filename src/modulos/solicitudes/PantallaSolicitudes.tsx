import { MoreHorizontal, Plus, Search, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { CampoFecha } from '@/components/comunes/CampoFecha'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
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
import { formatearFecha } from '@/lib/fechas'
import { rutaGerencia } from '@/lib/gerencias'
import { formatearEntero } from '@/lib/numeros'
import { TONO_SOLICITUD } from '@/lib/tonos'
import { ESTADOS_SOLICITUD, motivoNoPermitido, puedeEjecutar, type Solicitud } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { DialogoAccion, type AccionConDialogo, type PeticionAccion } from './DialogoAccion'
import { contarPorEstado, filtrarSolicitudes, hayCriterios, leerCriterios, SIN_RESPONSABLE } from './filtros'

const TODOS = '__todos__'
const VARIOS = '__varios__'

export function PantallaSolicitudes() {
  const { gerencias, usuarios } = useDatosComunes()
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
      {
        id: 'codigo',
        accessorKey: 'codigoGenerico',
        header: 'Código',
        sortFn: 'alphanumeric',
        cell: ({ row }) => (
          <Link
            to={rutaDe({ pantallaId: 'detalle-solicitud', parametros: { id: row.original.id } })}
            className="font-medium whitespace-nowrap text-primary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {row.original.codigoGenerico}
          </Link>
        ),
      },
      {
        id: 'gerencia',
        accessorFn: (s) => rutaGerencia(s.gerenciaId, gerencias),
        header: 'Gerencia',
        sortFn: 'text',
      },
      { id: 'solicitante', accessorKey: 'solicitante', header: 'Solicitante', sortFn: 'text' },
      {
        id: 'fecha',
        accessorKey: 'fechaRecepcion',
        header: 'Fecha',
        sortFn: 'text',
        cell: ({ row }) => <span className="whitespace-nowrap">{formatearFecha(row.original.fechaRecepcion)}</span>,
      },
      {
        id: 'cantidad',
        accessorKey: 'cantidadDocumentos',
        header: 'Docs.',
        sortFn: 'alphanumeric',
        cell: ({ row }) => <span className="tabular-nums">{formatearEntero(row.original.cantidadDocumentos)}</span>,
      },
      {
        id: 'estado',
        accessorFn: (s) => ETIQUETAS_ESTADO_SOLICITUD[s.estado],
        header: 'Estado',
        sortFn: 'text',
        cell: ({ row }) => (
          <EstadoBadge etiqueta={ETIQUETAS_ESTADO_SOLICITUD[row.original.estado]} tono={TONO_SOLICITUD[row.original.estado]} />
        ),
      },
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
        titulo="Solicitudes y asignación"
        descripcion="Recibe solicitudes, asígnalas a Producción y organiza sus vagones."
        acciones={
          <Button asChild>
            <Link to={rutaDe({ pantallaId: 'nueva-solicitud' })}>
              <Plus aria-hidden />
              Nueva solicitud
            </Link>
          </Button>
        }
      />

      <section aria-label="Solicitudes por estado">
        {conteo ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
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
                    .filter((u) => u.roles.includes('produccion'))
                    .map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.nombre}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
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
            esqueleto={
              <div className="space-y-2">
                {Array.from({ length: 6 }, (_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            }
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
