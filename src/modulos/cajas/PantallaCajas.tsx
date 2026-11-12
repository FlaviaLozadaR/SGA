import { zodResolver } from '@hookform/resolvers/zod'
import { Plus, Printer, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { SelectorGerencia } from '@/components/comunes/SelectorGerencia'
import { EsqueletoFilas } from '@/components/comunes/EsqueletoFilas'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { TablaDatos, type ColumnaTabla } from '@/components/comunes/TablaDatos'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CampoFecha } from '@/components/comunes/CampoFecha'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_ESTADO_CAJA } from '@/lib/etiquetas'
import { fechaLocalHoy } from '@/lib/fechas'
import { TONO_CAJA } from '@/lib/tonos'
import { ESTADOS_CAJA, ETIQUETAS_ESTADO_CONTENEDOR, FORMATO_NUMERO_CAJA, type Caja } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { destinoEtiquetaDeCocido } from '@/modulos/documentos/etiquetas'
import { conCodigo, listarCocidos, textoDeBusquedaDelCocido, textoDelCodigo, type CocidoVista } from './cocidos'
import { filtrarCajas, hayCriteriosDeCajas, leerCriteriosCajas } from './filtros'

const TODOS = '__todos'

const esquemaCajaNueva = z
  .object({
    tipo: z.enum(['temporal', 'definitiva']),
    gerenciaId: z.string().min(1, 'Elige la gerencia.'),
    ubicacion: z.string().trim().min(1, 'Indica la ubicación.'),
    codigoAnterior: z
      .string()
      .trim()
      .refine((v) => v === '' || FORMATO_NUMERO_CAJA.test(v), 'El código anterior debe tener 9 dígitos.'),
    precinto1: z.string().trim(),
    precinto2: z.string().trim(),
    descripcion: z.string().trim().max(200, 'Hasta 200 caracteres.'),
    fechaRecepcion: z.string().min(1, 'Indica la fecha de recepción.'),
  })
  .refine((v) => v.precinto1 === '' || v.precinto1 !== v.precinto2, {
    path: ['precinto2'],
    message: 'Los dos precintos no pueden ser iguales.',
  })

type ValoresCaja = z.infer<typeof esquemaCajaNueva>

export function PantallaCajas() {
  const { gerencias, usuarios } = useDatosComunes()
  const actor = useActor()
  const [parametros, setParametros] = useSearchParams()
  const criterios = useMemo(() => leerCriteriosCajas(parametros), [parametros])
  const [creando, setCreando] = useState(false)

  const consulta = useConsulta(
    () => listarTodo(servicios.cajas, { orden: { campo: 'fechaRecepcion', direccion: 'desc' } }),
    'cajas',
  )
  const docsConsulta = useConsulta(() => listarTodo(servicios.documentos), 'documentos-cajas')
  const cocidosConsulta = useConsulta(() => listarTodo(servicios.contenedores), 'contenedores-cajas')
  const [vista, setVista] = useState<'cajas' | 'cocidos'>('cajas')

  const conteoPorCaja = useMemo(() => {
    const mapa = new Map<string, number>()
    for (const d of docsConsulta.datos ?? []) {
      if (d.cajaId) mapa.set(d.cajaId, (mapa.get(d.cajaId) ?? 0) + 1)
    }
    return mapa
  }, [docsConsulta.datos])

  const contenedoresPorCaja = useMemo(() => {
    const mapa = new Map<string, Set<string>>()
    for (const d of docsConsulta.datos ?? []) {
      if (d.cajaId && d.contenedor) {
        if (!mapa.has(d.cajaId)) mapa.set(d.cajaId, new Set())
        mapa.get(d.cajaId)!.add(d.contenedor)
      }
    }
    return mapa
  }, [docsConsulta.datos])

  const nombreGerencia = useMemo(() => {
    const m = new Map(gerencias.map((g) => [g.id, g.nombre]))
    return (id: string) => m.get(id) ?? id
  }, [gerencias])

  const visibles = useMemo(() => filtrarCajas(consulta.datos ?? [], criterios, gerencias), [consulta.datos, criterios, gerencias])
  // Los responsables que se pueden elegir: quienes tienen cajas a su cargo.
  const responsables = useMemo(() => {
    const ids = new Set((consulta.datos ?? []).map((c) => c.responsableId).filter((id): id is string => id !== null))
    return usuarios.filter((u) => ids.has(u.id)).sort((x, y) => x.nombre.localeCompare(y.nombre, 'es'))
  }, [consulta.datos, usuarios])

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

  // Los cocidos de las cajas que quedan con los filtros de arriba, con su código y su estado.
  const cocidos = useMemo(() => {
    const idsVisibles = new Set(visibles.map((c) => c.id))
    return listarCocidos(consulta.datos ?? [], docsConsulta.datos ?? [], cocidosConsulta.datos ?? []).filter((c) => idsVisibles.has(c.cajaId))
  }, [visibles, consulta.datos, docsConsulta.datos, cocidosConsulta.datos])
  const columnasCocidos: ColumnaTabla<CocidoVista>[] = [
    {
      id: 'codigo',
      header: 'Código',
      accessorFn: (c) => c.codigo ?? '',
      cell: ({ row }) =>
        row.original.codigo ? (
          <span className="font-mono font-medium">{row.original.codigo}</span>
        ) : (
          <span className="text-xs text-muted-foreground">{textoDelCodigo(row.original)}</span>
        ),
    },
    { id: 'cocido', header: 'Cocido', accessorKey: 'texto' },
    {
      id: 'caja',
      header: 'Caja',
      accessorKey: 'numeroCaja',
      cell: ({ row }) => (
        <Link to={rutaDe({ pantallaId: 'detalle-caja', parametros: { id: row.original.cajaId } })} className="font-mono text-primary hover:underline">
          {row.original.numeroCaja}
        </Link>
      ),
    },
    {
      id: 'estado',
      header: 'Estado',
      accessorFn: (c) => ETIQUETAS_ESTADO_CONTENEDOR[c.estado],
      cell: ({ row }) => (
        <EstadoBadge etiqueta={ETIQUETAS_ESTADO_CONTENEDOR[row.original.estado]} tono={row.original.estado === 'definitivo' ? 'exito' : row.original.estado === 'libre' ? 'neutro' : 'info'} />
      ),
    },
    { id: 'documentos', header: 'Docs.', accessorKey: 'documentos' },
    {
      id: 'opciones',
      header: 'Etiqueta',
      enableSorting: false,
      cell: ({ row }) => (
        <Button asChild size="sm" variant="outline">
          <Link to={rutaDe(destinoEtiquetaDeCocido(row.original.numeroCaja, row.original.texto))}>
            <Printer aria-hidden />
            Imprimir
            <span className="sr-only"> etiqueta del cocido {row.original.texto} de la caja {row.original.numeroCaja}</span>
          </Link>
        </Button>
      ),
    },
  ]

  const columnas: ColumnaTabla<Caja>[] = [
    {
      id: 'numero',
      header: 'Código',
      cell: ({ row }) => (
        <Link
          to={rutaDe({ pantallaId: 'detalle-caja', parametros: { id: row.original.id } })}
          className="font-mono font-medium text-primary hover:underline"
        >
          {row.original.numero}
        </Link>
      ),
      accessorKey: 'numero',
    },
    {
      id: 'tipo',
      header: 'Tipo',
      cell: ({ row }) => <span className="capitalize">{row.original.tipo}</span>,
      accessorKey: 'tipo',
    },
    {
      id: 'gerencia',
      header: 'Gerencia',
      cell: ({ row }) => nombreGerencia(row.original.gerenciaId),
      accessorFn: (c) => nombreGerencia(c.gerenciaId),
    },
    {
      id: 'ubicacion',
      header: 'Ubicación',
      accessorKey: 'ubicacion',
    },
    {
      id: 'documentos',
      header: 'Docs.',
      cell: ({ row }) => conteoPorCaja.get(row.original.id) ?? 0,
      accessorFn: (c) => conteoPorCaja.get(c.id) ?? 0,
    },
    {
      id: 'contenedores',
      header: 'Contenedores',
      cell: ({ row }) => contenedoresPorCaja.get(row.original.id)?.size ?? 0,
      accessorFn: (c) => contenedoresPorCaja.get(c.id)?.size ?? 0,
    },
    {
      id: 'estado',
      header: 'Estado',
      cell: ({ row }) => (
        <EstadoBadge etiqueta={ETIQUETAS_ESTADO_CAJA[row.original.estado]} tono={TONO_CAJA[row.original.estado]} />
      ),
      accessorKey: 'estado',
    },
    {
      id: 'fechaRecepcion',
      header: 'Creada',
      accessorKey: 'fechaRecepcion',
    },
  ]

  function alCrear(caja: Caja) {
    consulta.reintentar()
    toast.success(`Caja ${caja.numero} creada.`)
    setCreando(false)
  }

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Cajas y contenedores"
        descripcion="Lista de cajas del sistema con sus documentos y contenedores."
        acciones={
          <Button size="sm" onClick={() => setCreando(true)}>
            <Plus className="size-4" aria-hidden />
            Crear caja
          </Button>
        }
      />

      <div className="space-y-3" role="search" aria-label="Filtros de cajas">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative sm:col-span-2 lg:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              placeholder="Buscar por código, ubicación, gerencia…"
              value={criterios.texto}
              onChange={(e) => fijar('q', e.target.value || null)}
              className="pl-9"
              aria-label="Buscar cajas"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="filtro-estado-caja">Estado</Label>
            <Select
              value={criterios.estados.length === 1 ? (criterios.estados[0] as string) : TODOS}
              onValueChange={(valor) => fijar('estado', valor === TODOS ? null : valor)}
            >
              <SelectTrigger id="filtro-estado-caja" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODOS}>Todos</SelectItem>
                {ESTADOS_CAJA.map((estado) => (
                  <SelectItem key={estado} value={estado}>
                    {ETIQUETAS_ESTADO_CAJA[estado]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="filtro-tipo-caja">Tipo</Label>
            <Select value={criterios.tipo || TODOS} onValueChange={(valor) => fijar('tipo', valor === TODOS ? null : valor)}>
              <SelectTrigger id="filtro-tipo-caja" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODOS}>Todos</SelectItem>
                <SelectItem value="temporal">Temporal</SelectItem>
                <SelectItem value="definitiva">Definitiva</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="filtro-gerencia-caja">Gerencia</Label>
            <SelectorGerencia
              id="filtro-gerencia-caja"
              className="w-full"
              gerencias={gerencias}
              valor={criterios.gerenciaId || null}
              alCambiar={(id) => fijar('gerencia', id)}
              textoVacio="Todas las gerencias"
              permiteVaciar
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="filtro-responsable-caja">Responsable</Label>
            <Select value={criterios.responsable || TODOS} onValueChange={(valor) => fijar('responsable', valor === TODOS ? null : valor)}>
              <SelectTrigger id="filtro-responsable-caja" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODOS}>Todos</SelectItem>
                <SelectItem value={actor.usuarioId}>Mis cajas</SelectItem>
                {responsables
                  .filter((u) => u.id !== actor.usuarioId)
                  .map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.nombre}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        {criterios.estados.length > 1 && (
          <p className="text-sm text-muted-foreground">
            Filtrado por estado: {criterios.estados.map((e) => ETIQUETAS_ESTADO_CAJA[e]).join(', ')}. Elige un estado arriba para cambiarlo.
          </p>
        )}
        {hayCriteriosDeCajas(criterios) && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-muted-foreground">
              {visibles.length} {visibles.length === 1 ? 'caja' : 'cajas'} con estos filtros
            </span>
            <Button variant="ghost" size="sm" onClick={() => setParametros({}, { replace: true })}>
              <X aria-hidden />
              Quitar filtros
            </Button>
          </div>
        )}
      </div>
      <div role="tablist" aria-label="Qué ver" className="inline-flex rounded-lg bg-muted p-1 text-sm">
        {(['cajas', 'cocidos'] as const).map((opcion) => (
          <button
            key={opcion}
            type="button"
            role="tab"
            aria-selected={vista === opcion}
            onClick={() => setVista(opcion)}
            className={`rounded-md px-3 py-1.5 font-medium ${vista === opcion ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
          >
            {opcion === 'cajas' ? 'Cajas' : `Cocidos (${cocidos.length})`}
          </button>
        ))}
      </div>

      {vista === 'cajas' ? (
        <EstadoBloque
          consulta={consulta}
          esqueleto={<EsqueletoFilas filas={8} />}
          esVacio={(d) => d.length === 0}
          mensajeVacio="No hay cajas registradas."
        >
          {() => (
            <TablaDatos
              titulo="Cajas y contenedores"
              datos={visibles}
              columnas={columnas}
              idFila={(c) => c.id}
              mensajeVacio="Ninguna caja coincide con la búsqueda o los filtros."
              ordenInicial={{ id: 'fechaRecepcion', desc: true }}
              tamanoPagina={20}
            />
          )}
        </EstadoBloque>
      ) : (
        <EstadoBloque
          consulta={docsConsulta}
          esqueleto={<EsqueletoFilas filas={8} />}
          esVacio={() => false}
          mensajeVacio=""
        >
          {() => (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                {cocidos.length} {cocidos.length === 1 ? 'cocido' : 'cocidos'} en las cajas de la lista; {conCodigo(cocidos)} con código. El código lo asigna el sistema la primera vez que se
                imprime la etiqueta del cocido (o al guardar un documento nuevo en él).
              </p>
              <TablaDatos
                titulo="Cocidos"
                datos={cocidos}
                columnas={columnasCocidos}
                idFila={(c) => c.clave}
                busqueda={{ etiqueta: 'Buscar cocido', placeholder: 'Código, cocido o número de caja', textoDe: textoDeBusquedaDelCocido }}
                filtro={{ columnaId: 'estado', etiqueta: 'Estado' }}
                unidad={{ singular: 'cocido', plural: 'cocidos', ninguno: 'Ningún cocido' }}
                mensajeVacio="Ningún cocido coincide con la búsqueda o los filtros."
                tamanoPagina={20}
              />
            </div>
          )}
        </EstadoBloque>
      )}

      <DialogoCrearCaja
        abierto={creando}
        onCerrar={() => setCreando(false)}
        actor={actor}
        gerencias={gerencias}
        alCrear={alCrear}
      />
    </div>
  )
}

// ---------- Diálogo crear caja ----------

interface PropsDialogoCrear {
  abierto: boolean
  onCerrar: () => void
  actor: ReturnType<typeof useActor>
  gerencias: ReturnType<typeof useDatosComunes>['gerencias']
  alCrear: (caja: Caja) => void
}

function DialogoCrearCaja({ abierto, onCerrar, actor, gerencias, alCrear }: PropsDialogoCrear) {
  const [errorGuardar, setErrorGuardar] = useState<string | null>(null)
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ValoresCaja>({
    resolver: zodResolver(esquemaCajaNueva),
    defaultValues: {
      tipo: 'temporal',
      gerenciaId: '',
      ubicacion: '',
      codigoAnterior: '',
      precinto1: '',
      precinto2: '',
      descripcion: '',
      fechaRecepcion: fechaLocalHoy(),
    },
  })

  async function onSubmit(valores: ValoresCaja) {
    setErrorGuardar(null)
    try {
      const caja = await servicios.cajas.crear(
        {
          tipo: valores.tipo,
          gerenciaId: valores.gerenciaId,
          ubicacion: valores.ubicacion,
          codigoAnterior: valores.codigoAnterior || null,
          precinto1: valores.precinto1 || null,
          precinto2: valores.precinto2 || null,
          descripcion: valores.descripcion,
          fechaRecepcion: valores.fechaRecepcion,
        },
        actor,
      )
      reset()
      alCrear(caja)
    } catch (e) {
      setErrorGuardar(e instanceof Error ? e.message : 'Error al guardar.')
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(open) => {
        if (!open) { reset(); setErrorGuardar(null); onCerrar() }
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Crear caja</DialogTitle>
          <DialogDescription>Los campos marcados con * son obligatorios.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1">
            <Label htmlFor="tipo-caja">Tipo *</Label>
            <Controller
              control={control}
              name="tipo"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="tipo-caja">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="temporal">Temporal</SelectItem>
                    <SelectItem value="definitiva">Definitiva</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="gerencia-caja">Gerencia *</Label>
            <Controller
              control={control}
              name="gerenciaId"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="gerencia-caja">
                    <SelectValue placeholder="Elegir gerencia…" />
                  </SelectTrigger>
                  <SelectContent>
                    {gerencias.map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.gerenciaId && <p className="text-xs text-destructive">{errors.gerenciaId.message}</p>}
          </div>
          <div className="space-y-1">
            <Label htmlFor="ubicacion-caja">Ubicación *</Label>
            <Input id="ubicacion-caja" {...register('ubicacion')} />
            {errors.ubicacion && <p className="text-xs text-destructive">{errors.ubicacion.message}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="precinto1">Precinto 1</Label>
              <Input id="precinto1" {...register('precinto1')} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="precinto2">Precinto 2</Label>
              <Input id="precinto2" {...register('precinto2')} />
              {errors.precinto2 && <p className="text-xs text-destructive">{errors.precinto2.message}</p>}
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="descripcion-caja">Descripción</Label>
            <Textarea id="descripcion-caja" {...register('descripcion')} rows={2} />
            {errors.descripcion && <p className="text-xs text-destructive">{errors.descripcion.message}</p>}
          </div>
          <div className="space-y-1">
            <Label htmlFor="fecha-recepcion">Fecha de recepción *</Label>
            <Controller
              control={control}
              name="fechaRecepcion"
              render={({ field }) => <CampoFecha id="fecha-recepcion" valor={field.value} alCambiar={field.onChange} vaciarSiEsInvalida />}
            />
            {errors.fechaRecepcion && <p className="text-xs text-destructive">{errors.fechaRecepcion.message}</p>}
          </div>
          {errorGuardar && <p className="text-sm text-destructive">{errorGuardar}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => { reset(); setErrorGuardar(null); onCerrar() }}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Guardando…' : 'Crear caja'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
