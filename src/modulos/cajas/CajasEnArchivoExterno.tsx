import { Paginacion, usePaginas } from '@/components/comunes/Paginacion'
import { Package } from 'lucide-react'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearFecha } from '@/lib/fechas'
import { rutaGerencia } from '@/lib/gerencias'
import { esArchivoFinal, type Caja, type Documento } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'

interface CajaEnCustodia {
  numero: string
  caja: Caja | undefined
  gerenciaId: string
  cocidos: Map<string, Documento[]>
}

/** Las cajas que están en Archivo Externo, con lo que se envió en cada una. Aquí solo se consulta. */
export function CajasEnArchivoExterno() {
  const { gerencias } = useDatosComunes()
  const consulta = useConsulta(async () => {
    const [cajas, documentos] = await Promise.all([listarTodo(servicios.cajas), listarTodo(servicios.documentos)])
    const porCaja = new Map<string, CajaEnCustodia>()
    const entrada = (numero: string, gerenciaId: string) => {
      const clave = `${gerenciaId}:${numero.toLowerCase()}`
      const actual = porCaja.get(clave) ?? { numero, gerenciaId, caja: cajas.find((c) => c.estado !== 'cerrada' && c.gerenciaId === gerenciaId && c.numero.toLowerCase() === numero.toLowerCase()), cocidos: new Map<string, Documento[]>() }
      porCaja.set(clave, actual)
      return actual
    }
    for (const documento of documentos) {
      if (!esArchivoFinal(documento) || !documento.despachoExterno) continue
      const destino = entrada(documento.despachoExterno.cajaExterna || 'Sin número', documento.gerenciaId)
      const cocido = documento.despachoExterno.contenedor || 'Sin cocido'
      destino.cocidos.set(cocido, [...(destino.cocidos.get(cocido) ?? []), documento])
    }
    // Las marcadas como custodia externa que todavía no tienen documentos despachados.
    for (const caja of cajas) if (caja.proceso === 'CE' && caja.estado !== 'cerrada') entrada(caja.numero, caja.gerenciaId)
    return [...porCaja.values()].sort((a, b) => a.numero.localeCompare(b.numero, undefined, { numeric: true }))
  }, 'cajas-en-archivo-externo')
  const paginas = usePaginas(consulta.datos ?? [], '')

  return (
    <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
      {() =>
        (consulta.datos?.length ?? 0) === 0 ? (
          <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">Todavía no hay cajas en Archivo Externo.</p>
        ) : (
          <div className="space-y-3">
          <ul className="grid gap-3 lg:grid-cols-2">
            {paginas.filas.map((c) => {
              const documentos = [...c.cocidos.values()].flat()
              const fechas = documentos.map((d) => d.despachoExterno!.fecha).sort()
              const remesas = [...new Set(documentos.map((d) => d.despachoExterno!.remesa))]
              const precintos = [c.caja?.precinto1, c.caja?.precinto2].filter(Boolean)
              return (
                <li key={`${c.gerenciaId}:${c.numero}`} className="rounded-xl border bg-card p-4 text-sm">
                  <p className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-mono font-semibold text-primary">{c.numero}</span>
                    <span className="font-mono text-xs">{rutaGerencia(c.gerenciaId, gerencias)}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Precintos: {precintos.length > 0 ? precintos.join(' · ') : 'sin anotar'}
                    {c.caja?.ubicacion ? ` · Ubicación ${c.caja.ubicacion}` : ''}
                    {remesas.length > 0 ? ` · ${remesas.join(', ')}` : ''}
                    {fechas.length > 0 ? ` · Último envío ${formatearFecha(fechas.at(-1)!.slice(0, 10))}` : ''}
                  </p>
                  <div className="mt-2 max-h-52 space-y-2 overflow-y-auto border-t pt-2 text-xs">
                    {[...c.cocidos].map(([cocido, suyos]) => (
                      <div key={cocido}>
                        <p className="flex items-center gap-1.5">
                          <Package className="size-3.5 text-primary" aria-hidden />
                          <span className="font-mono font-semibold">{cocido}</span>
                          <span className="text-muted-foreground">
                            {suyos.length} {suyos.length === 1 ? 'documento' : 'documentos'}
                          </span>
                        </p>
                        <ul className="mt-1 space-y-0.5 pl-5">
                          {suyos.map((d) => (
                            <li key={d.id}>
                              <span className="font-mono font-medium text-primary">{d.codigoDocumento ?? d.codigoBarras}</span> {d.titulo}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                    {documentos.length === 0 && <p className="text-muted-foreground">Sin documentos enviados.</p>}
                  </div>
                </li>
              )
            })}
          </ul>
          <Paginacion {...paginas} className="rounded-xl border bg-card px-4 py-2.5" />
          </div>
        )
      }
    </EstadoBloque>
  )
}
