import { History } from 'lucide-react'
import { useMemo, useState } from 'react'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { anotarDescarga, leerHistorial, type DescargaHecha } from './almacenDeDescargas'
import { type ContextoDeDescarga } from './descargaMasiva'
import { DescargaDesdeExcel } from './DescargaDesdeExcel'
import { HistorialDeDescargas } from './HistorialDeDescargas'

type Pestana = 'nueva' | 'historial'

/** «Descarga Masiva»: se carga el Excel de auditoría, se validan los documentos, se arman carpetas y nombres, y se baja un .ZIP o se guarda en SharePoint. */
export function PantallaDescargaMasiva() {
  const { gerencias, tiposDocumentales, campos } = useDatosComunes()
  const consulta = useConsulta(async () => {
    const [documentos, carpetas, solicitudes, cajas] = await Promise.all([listarTodo(servicios.documentos), listarTodo(servicios.carpetas), listarTodo(servicios.solicitudes), listarTodo(servicios.cajas)])
    return { documentos, carpetas, solicitudes, cajas }
  }, 'descarga-masiva')
  const [pestana, setPestana] = useState<Pestana>('nueva')
  const [historial, setHistorial] = useState<DescargaHecha[]>(() => leerHistorial())

  const ctx: ContextoDeDescarga = useMemo(
    () => ({ gerencias, tipos: tiposDocumentales, carpetas: consulta.datos?.carpetas ?? [], solicitudes: consulta.datos?.solicitudes ?? [], cajas: consulta.datos?.cajas ?? [], campos: campos.map((c) => ({ id: c.id, nombre: c.nombre })) }),
    [gerencias, tiposDocumentales, campos, consulta.datos],
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          Descarga Masiva
        </h1>
        {pestana === 'nueva' && (
          <Button type="button" variant="outline" size="sm" onClick={() => setPestana('historial')}>
            <History className="text-primary" aria-hidden /> Historial ({historial.length})
          </Button>
        )}
      </div>

      {pestana === 'historial' && <HistorialDeDescargas historial={historial} alVolver={() => setPestana('nueva')} />}

      {/* Se mantiene montado (solo oculto) para que, al ver el Historial, no se pierda el Excel cargado. */}
      <div hidden={pestana !== 'nueva'}>
        <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
          {({ documentos }) => (
            <DescargaDesdeExcel
              documentos={documentos}
              ctx={ctx}
              alDescargar={(d) => {
                anotarDescarga(d)
                setHistorial(leerHistorial())
              }}
            />
          )}
        </EstadoBloque>
      </div>
    </div>
  )
}
