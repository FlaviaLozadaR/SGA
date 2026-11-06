/**
 * Subida a caja — vista por caja del estado de digitalización.
 *
 * Muestra las cajas que tienen documentos en curso de digitalización, con un
 * resumen de cuántos están limpios, con avisos, con error o pendientes. Permite
 * acceder a cada documento para revisar o corregir, y enviar a Calidad los que
 * ya están listos.
 */
import { Box, CheckCircle2, Eye, XCircle } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { EsqueletoFilas } from '@/components/comunes/EsqueletoFilas'
import { MensajeError } from '@/components/comunes/MensajeError'
import { TablaDatos, type ColumnaTabla } from '@/components/comunes/TablaDatos'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useConsulta } from '@/hooks/useConsulta'
import { cn } from '@/lib/utils'
import {
  estadoDeCola,
  puedeEnviarseACalidad,
  puedeOperarDigitalizacion,
  resumirPaginas,
  type Documento,
  type EstadoCola,
  type Pagina,
} from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { InsigniaLimpieza } from './InsigniaLimpieza'

// ---------------------------------------------------------------- tipos locales

interface FilaDocumento {
  id: string
  codigoBarras: string
  titulo: string
  contenedor: string | null
  estadoCola: EstadoCola
  dudosas: number[]
  puedeEnviar: boolean
  documento: Documento
}

interface FilaCaja {
  id: string
  numero: string
  ubicacion: string
  gerencia: string
  documentos: FilaDocumento[]
  total: number
  listos: number
  conAvisos: number
  conError: number
  pendientes: number
}

// ---------------------------------------------------------------- pantalla

export function PantallaSubida() {
  const actor = useActor()
  const { gerencias } = useDatosComunes()
  const puedeOperar = puedeOperarDigitalizacion(actor)

  const consultaDocs = useConsulta(
    () => listarTodo(servicios.documentos, { filtros: { estado: ['por_digitalizar', 'en_digitalizacion', 'en_calidad'] } }),
    'subida-docs',
  )
  const consultaCajas = useConsulta(() => listarTodo(servicios.cajas), 'subida-cajas')
  const consultaPaginas = useConsulta(() => listarTodo(servicios.paginas), 'subida-paginas')

  const nombreGerencia = useMemo(() => {
    const m = new Map(gerencias.map((g) => [g.id, g.nombre]))
    return (id: string) => m.get(id) ?? id
  }, [gerencias])

  const filasCaja = useMemo((): FilaCaja[] => {
    if (!consultaDocs.datos || !consultaCajas.datos || !consultaPaginas.datos) return []

    const pagsPorDoc = new Map<string, Pagina[]>()
    for (const p of consultaPaginas.datos) {
      const lista = pagsPorDoc.get(p.documentoId) ?? []
      lista.push(p)
      pagsPorDoc.set(p.documentoId, lista)
    }

    const docsPorCaja = new Map<string, FilaDocumento[]>()
    for (const doc of consultaDocs.datos) {
      const cola = estadoDeCola(doc)
      if (!cola || !doc.cajaId) continue

      const paginas = pagsPorDoc.get(doc.id) ?? []
      const resumen = resumirPaginas(paginas)

      const fila: FilaDocumento = {
        id: doc.id,
        codigoBarras: doc.codigoBarras,
        titulo: doc.titulo,
        contenedor: doc.contenedor,
        estadoCola: cola,
        dudosas: resumen.dudosas.map((p) => p.numero),
        puedeEnviar: puedeEnviarseACalidad(doc),
        documento: doc,
      }

      const lista = docsPorCaja.get(doc.cajaId) ?? []
      lista.push(fila)
      docsPorCaja.set(doc.cajaId, lista)
    }

    return consultaCajas.datos
      .filter((c) => docsPorCaja.has(c.id))
      .map((c) => {
        const docs = docsPorCaja.get(c.id) ?? []
        return {
          id: c.id,
          numero: c.numero,
          ubicacion: c.ubicacion,
          gerencia: nombreGerencia(c.gerenciaId),
          documentos: docs,
          total: docs.length,
          listos: docs.filter((d) => d.estadoCola === 'limpio' || d.estadoCola === 'corregido_a_mano').length,
          conAvisos: docs.filter((d) => d.estadoCola === 'limpio_con_avisos').length,
          conError: docs.filter((d) => d.estadoCola === 'con_error').length,
          pendientes: docs.filter((d) => d.estadoCola === 'por_digitalizar' || d.estadoCola === 'limpiando').length,
        }
      })
      .sort((a, b) => a.numero.localeCompare(b.numero))
  }, [consultaDocs.datos, consultaCajas.datos, consultaPaginas.datos, nombreGerencia])

  const error = consultaDocs.error ?? consultaCajas.error ?? consultaPaginas.error

  if (error) return <MensajeError error={error} />

  const cargando = !consultaDocs.datos || !consultaCajas.datos || !consultaPaginas.datos

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Subida a caja"
        descripcion="Estado de digitalización por caja. Verde: limpio; amarillo: revisar; rojo: con error; gris: pendiente."
      />

      {cargando ? (
        <EsqueletoFilas filas={4} />
      ) : filasCaja.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay cajas con documentos en digitalización.</p>
      ) : (
        <div className="space-y-4">
          {filasCaja.map((caja) => (
            <TarjetaCaja
              key={caja.id}
              caja={caja}
              puedeOperar={puedeOperar}
              actor={actor}
              onEnviado={() => {
                void consultaDocs.reintentar()
                toast.success('Documento enviado a Calidad.')
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- tarjeta por caja

function TarjetaCaja({
  caja,
  puedeOperar,
  actor,
  onEnviado,
}: {
  caja: FilaCaja
  puedeOperar: boolean
  actor: ReturnType<typeof useActor>
  onEnviado: () => void
}) {
  const todoListo = caja.listos + caja.conAvisos === caja.total
  const hayError = caja.conError > 0

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base font-semibold">
          <Box className="size-4 shrink-0" aria-hidden />
          <span>
            Caja {caja.numero}
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              {caja.ubicacion} · {caja.gerencia}
            </span>
          </span>
          <span className="ml-auto flex items-center gap-2 text-sm font-normal">
            {todoListo && !hayError ? (
              <span className="flex items-center gap-1 text-green-700">
                <CheckCircle2 className="size-4" aria-hidden />
                Lista
              </span>
            ) : hayError ? (
              <span className="flex items-center gap-1 text-destructive">
                <XCircle className="size-4" aria-hidden />
                Con errores
              </span>
            ) : (
              <span className="text-muted-foreground">
                {caja.listos + caja.conAvisos}/{caja.total} listos
              </span>
            )}
          </span>
        </CardTitle>
        <div className="flex gap-4 text-xs text-muted-foreground">
          <IndicadorEstado valor={caja.listos} etiqueta="limpios" color="text-green-700" />
          {caja.conAvisos > 0 && <IndicadorEstado valor={caja.conAvisos} etiqueta="con avisos" color="text-amber-700" />}
          {caja.conError > 0 && <IndicadorEstado valor={caja.conError} etiqueta="con error" color="text-destructive" />}
          {caja.pendientes > 0 && <IndicadorEstado valor={caja.pendientes} etiqueta="pendientes" color="text-muted-foreground" />}
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        <TablaDocsCaja caja={caja} puedeOperar={puedeOperar} actor={actor} onEnviado={onEnviado} />
      </CardContent>
    </Card>
  )
}

function IndicadorEstado({ valor, etiqueta, color }: { valor: number; etiqueta: string; color: string }) {
  return (
    <span className={cn('font-medium', color)}>
      {valor} {etiqueta}
    </span>
  )
}

// ---------------------------------------------------------------- tabla interna por caja

function TablaDocsCaja({
  caja,
  puedeOperar,
  actor,
  onEnviado,
}: {
  caja: FilaCaja
  puedeOperar: boolean
  actor: ReturnType<typeof useActor>
  onEnviado: () => void
}) {
  const columnas = useMemo<ColumnaTabla<FilaDocumento>[]>(
    () => [
      {
        id: 'codigoBarras',
        accessorKey: 'codigoBarras',
        header: 'Código de barras',
        sortFn: 'alphanumeric',
      },
      {
        id: 'titulo',
        accessorKey: 'titulo',
        header: 'Documento',
        sortFn: 'text',
      },
      {
        id: 'contenedor',
        accessorKey: 'contenedor',
        header: 'Contenedor',
        cell: ({ row }) => row.original.contenedor ?? <span className="text-muted-foreground">—</span>,
      },
      {
        id: 'estado',
        accessorKey: 'estadoCola',
        header: 'Estado',
        cell: ({ row }) => (
          <InsigniaLimpieza estado={row.original.estadoCola} dudosas={row.original.dudosas} />
        ),
      },
      {
        id: 'acciones',
        header: '',
        cell: ({ row }) => (
          <AccionesFila fila={row.original} puedeOperar={puedeOperar} actor={actor} onEnviado={onEnviado} />
        ),
      },
    ],
    [puedeOperar, actor, onEnviado],
  )

  return (
    <TablaDatos<FilaDocumento>
      titulo={`Documentos de la caja ${caja.numero}`}
      datos={caja.documentos}
      columnas={columnas}
      mensajeVacio="Sin documentos"
    />
  )
}

function AccionesFila({
  fila,
  puedeOperar,
  actor,
  onEnviado,
}: {
  fila: FilaDocumento
  puedeOperar: boolean
  actor: ReturnType<typeof useActor>
  onEnviado: () => void
}) {
  const hayPaginas = fila.estadoCola !== 'por_digitalizar'

  async function enviar() {
    try {
      await servicios.digitalizacion.enviarACalidad(fila.id, actor)
      onEnviado()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo enviar a Calidad.')
    }
  }

  return (
    <div className="flex items-center gap-2 justify-end">
      {hayPaginas && (
        <Button asChild variant="ghost" size="sm">
          <Link to={rutaDe({ pantallaId: 'limpieza', filtros: { documento: fila.id } })}>
            <Eye aria-hidden />
            Ver
          </Link>
        </Button>
      )}
      {puedeOperar && fila.puedeEnviar && (
        <Button size="sm" onClick={() => void enviar()}>
          Enviar a Calidad
        </Button>
      )}
      {!hayPaginas && (
        <Button asChild variant="outline" size="sm">
          <Link to={rutaDe({ pantallaId: 'cola-digitalizacion' })}>
            Subir escaneo
          </Link>
        </Button>
      )}
    </div>
  )
}
