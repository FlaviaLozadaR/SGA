import { zodResolver } from '@hookform/resolvers/zod'
import { Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import { EstadoBloque } from '@/components/comunes/Bloque'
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
import { FORMATO_NUMERO_CAJA, type Caja } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'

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
  const { gerencias } = useDatosComunes()
  const actor = useActor()
  const [q, setQ] = useState('')
  const [creando, setCreando] = useState(false)

  const consulta = useConsulta(
    () => listarTodo(servicios.cajas, { orden: { campo: 'fechaRecepcion', direccion: 'desc' } }),
    'cajas',
  )
  const docsConsulta = useConsulta(() => listarTodo(servicios.documentos), 'documentos-cajas')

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

  const visibles = useMemo(() => {
    const cajas = consulta.datos ?? []
    if (!q.trim()) return cajas
    const buscar = q.toLowerCase()
    return cajas.filter(
      (c) =>
        c.numero.includes(buscar) ||
        c.ubicacion.toLowerCase().includes(buscar) ||
        nombreGerencia(c.gerenciaId).toLowerCase().includes(buscar) ||
        c.descripcion.toLowerCase().includes(buscar),
    )
  }, [consulta.datos, q, nombreGerencia])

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

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          placeholder="Buscar por código, ubicación, gerencia…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="pl-9"
          aria-label="Buscar cajas"
        />
      </div>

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
            mensajeVacio="Ninguna caja coincide con la búsqueda."
            ordenInicial={{ id: 'fechaRecepcion', desc: true }}
            tamanoPagina={20}
          />
        )}
      </EstadoBloque>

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
