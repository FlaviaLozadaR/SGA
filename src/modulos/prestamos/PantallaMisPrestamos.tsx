import { Search, Send, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearFecha } from '@/lib/fechas'
import type { Documento, Prestamo } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useActor } from '@/sesion/sesion'
import { VisorImagenesDelDocumento } from '../busqueda/VisorImagenesDelDocumento'
import { contarPorPestana, MENSAJE_SIN_DOCUMENTOS, PESTANAS_DE_PRESTAMO, prestamosDeLaPestana, TEXTO_DE_PESTANA, TITULOS_DE_PESTANA, type PestanaDePrestamo } from './listado'

/**
 * «Mis solicitudes de préstamos»: tres pestañas (Por Enviar, En Proceso, En mi Poder). En «Por Enviar» está el grupo de documentos
 * listos para solicitar su préstamo; cada uno se puede ver o remover del listado, y el grupo se envía a Archivo.
 */
export function PantallaMisPrestamos() {
  const actor = useActor()
  const [pestana, setPestana] = useState<PestanaDePrestamo>('por_enviar')
  const [viendo, setViendo] = useState<Documento | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [enviando, setEnviando] = useState(false)

  const consulta = useConsulta(async () => {
    const prestamos = await listarTodo(servicios.prestamos, { filtros: { solicitanteId: actor.usuarioId } })
    const documentos = prestamos.length > 0 ? await listarTodo(servicios.documentos, { filtros: { id: prestamos.map((p) => p.documentoId) } }) : []
    return { prestamos, documentos }
  }, `mis-prestamos:${actor.usuarioId}`)

  const prestamos = useMemo(() => consulta.datos?.prestamos ?? [], [consulta.datos])
  const documentoDe = (p: Prestamo) => consulta.datos?.documentos.find((d) => d.id === p.documentoId)
  const cuenta = contarPorPestana(prestamos, actor.usuarioId)
  const lista = prestamosDeLaPestana(prestamos, actor.usuarioId, pestana)

  async function remover(prestamo: Prestamo) {
    setError(null)
    try {
      await servicios.prestamos.quitar(prestamo.id, actor)
      toast.success('Documento removido del listado.')
      consulta.reintentar()
    } catch (e) {
      setError(e)
    }
  }

  async function enviar() {
    setError(null)
    setEnviando(true)
    try {
      await servicios.prestamos.enviar(
        lista.map((p) => p.id),
        actor,
      )
      toast.success(`Solicitud enviada: ${lista.length} ${lista.length === 1 ? 'documento' : 'documentos'}.`)
      setPestana('en_proceso')
      consulta.reintentar()
    } catch (e) {
      setError(e)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="space-y-5">
      <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
        Solicitudes de Documentos
      </h1>

      <Card>
        <CardContent className="space-y-4">
          <div role="tablist" aria-label="Estado de mis solicitudes" className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
            {PESTANAS_DE_PRESTAMO.map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={pestana === id}
                onClick={() => setPestana(id)}
                className={`rounded-md px-4 py-1.5 text-sm font-medium ${pestana === id ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {TITULOS_DE_PESTANA[id]}
                {consulta.datos && cuenta[id] > 0 ? <span className="ml-1.5 rounded-full bg-primary/10 px-1.5 text-xs text-primary">{cuenta[id]}</span> : null}
              </button>
            ))}
          </div>

          <p className="text-base">{TEXTO_DE_PESTANA[pestana]}</p>

          {consulta.error != null ? (
            <MensajeError error={consulta.error}>
              <Button variant="outline" size="sm" onClick={consulta.reintentar}>
                Reintentar
              </Button>
            </MensajeError>
          ) : !consulta.datos ? (
            <Skeleton className="h-16 w-full" role="status" aria-label="Cargando" />
          ) : lista.length === 0 ? (
            <p role="status" className="rounded-sm border border-foreground/60 px-2 py-1 text-xs">
              {MENSAJE_SIN_DOCUMENTOS}
            </p>
          ) : (
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-primary hover:bg-primary">
                      {['Código Barra', 'Título', 'Fecha de envío', 'Proceso', 'Acciones'].map((titulo) => (
                        <TableHead key={titulo} className="text-primary-foreground">
                          {titulo}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lista.map((prestamo) => {
                      const documento = documentoDe(prestamo)
                      return (
                        <TableRow key={prestamo.id}>
                          <TableCell className="font-mono text-xs tabular-nums">{documento?.codigoBarras ?? prestamo.documentoId}</TableCell>
                          <TableCell className="min-w-56 whitespace-normal">{documento?.titulo ?? 'Documento no disponible'}</TableCell>
                          <TableCell className="whitespace-nowrap text-xs">{prestamo.fechaEnvio ? formatearFecha(prestamo.fechaEnvio) : '—'}</TableCell>
                          <TableCell>{prestamo.proceso}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Button
                                size="icon"
                                variant="ghost"
                                title="Ver Documento"
                                aria-label={`Ver Documento ${documento?.codigoBarras ?? ''}`}
                                disabled={!documento}
                                onClick={() => documento && setViendo(documento)}
                              >
                                <Search className="text-sky-600" aria-hidden />
                              </Button>
                              {pestana === 'por_enviar' && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  title="Remover del Listado"
                                  aria-label={`Remover del Listado ${documento?.codigoBarras ?? ''}`}
                                  onClick={() => void remover(prestamo)}
                                >
                                  <X className="text-destructive" aria-hidden />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
              {pestana === 'por_enviar' && (
                <div className="flex justify-end">
                  <Button disabled={enviando} onClick={() => void enviar()}>
                    <Send aria-hidden />
                    Enviar solicitud
                  </Button>
                </div>
              )}
            </div>
          )}

          {error != null && <MensajeError error={error} />}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-3 text-sm">
            <span className="font-semibold">Leyenda:</span>
            <span className="inline-flex items-center gap-1">
              <Search className="size-4 text-sky-600" aria-hidden /> Ver Documento
            </span>
            {pestana === 'por_enviar' && (
              <>
                <span aria-hidden>|</span>
                <span className="inline-flex items-center gap-1">
                  <X className="size-4 text-destructive" aria-hidden /> Remover del Listado
                </span>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <Dialog open={viendo !== null} onOpenChange={(abierto) => !abierto && setViendo(null)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Documento {viendo?.codigoBarras}</DialogTitle>
            <DialogDescription>{viendo?.titulo}</DialogDescription>
          </DialogHeader>
          {viendo && <VisorImagenesDelDocumento documento={viendo} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}
