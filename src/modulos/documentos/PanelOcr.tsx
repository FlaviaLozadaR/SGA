import { Barcode, FileUp, RefreshCw, Sparkles } from 'lucide-react'
import { AvisoOcr } from '@/components/comunes/AvisoOcr'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import type { ClaveCampo } from '@/modelo'
import type { ResultadoOcr } from '@/servicios'
import type { DescriptorCampo } from './campos'
import type { EstadoLectura } from './useLecturaOcr'
import type { ResultadoSugerencias, Sugerencia } from './sugerencias'

interface Props {
  estado: EstadoLectura
  hayArchivo: boolean
  sugerencias: ResultadoSugerencias['porClave']
  sinAplicar: ResultadoSugerencias['sinAplicar']
  altasPorAceptar: readonly Sugerencia[]
  pendientes: readonly Sugerencia[]
  descriptores: readonly DescriptorCampo[]
  /** El tipo elegido no tiene plantilla de lectura: el archivo se adjunta pero los campos van a mano. */
  tipoSinPlantilla: boolean
  alCancelar: () => void
  alLeerDeNuevo: () => void
  alAceptarAltas: () => void
  alIrAlCampo: (clave: ClaveCampo) => void
}

const etiquetaDe = (descriptores: readonly DescriptorCampo[], clave: ClaveCampo) =>
  descriptores.find((d) => d.clave === clave)?.etiqueta ?? clave

function resumen(resultado: ResultadoOcr, sugerencias: ResultadoSugerencias['porClave']) {
  const lista = Object.values(sugerencias).filter((s): s is Sugerencia => Boolean(s))
  const por = (nivel: Sugerencia['nivel']) => lista.filter((s) => s.nivel === nivel).length
  return { total: lista.length, alta: por('alta'), media: por('media'), revisar: por('revisar'), segundos: Math.round(resultado.duracionMs / 100) / 10 }
}

/** Lo que pasa con el OCR del archivo adjunto: leyendo, listo, con error o sin archivo todavía. */
export function PanelOcr({
  estado,
  hayArchivo,
  sugerencias,
  sinAplicar,
  altasPorAceptar,
  pendientes,
  descriptores,
  tipoSinPlantilla,
  alCancelar,
  alLeerDeNuevo,
  alAceptarAltas,
  alIrAlCampo,
}: Props) {
  if (estado.fase === 'inactiva') {
    return (
      <Card>
        <CardContent className="flex items-start gap-3 text-sm">
          <FileUp className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <div>
            <p className="font-medium">{hayArchivo ? 'Archivo adjunto' : 'Adjunta el archivo escaneado'}</p>
            <p className="text-muted-foreground">
              {tipoSinPlantilla
                ? 'Este tipo documental no tiene plantilla de lectura: el archivo se muestra, pero los campos se llenan a mano.'
                : hayArchivo
                  ? 'El sistema lee el documento y propone los campos para que los valides.'
                  : 'El sistema lee el documento y propone los campos para que los valides. También puedes llenarlos a mano.'}
            </p>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (estado.fase === 'leyendo') {
    return (
      <Card>
        <CardContent className="space-y-3">
          <div role="status" className="flex items-center gap-3">
            <RefreshCw className="size-5 shrink-0 animate-spin text-primary motion-reduce:animate-none" aria-hidden />
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-medium">Leyendo el documento… {estado.segundos} s</p>
              <p className="text-muted-foreground">Cada página puede tardar varios segundos. Puedes seguir llenando el formulario.</p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={alCancelar}>
              Cancelar
            </Button>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
            <div className="h-full w-1/3 animate-pulse rounded-full bg-primary motion-reduce:animate-none" />
          </div>
        </CardContent>
      </Card>
    )
  }

  if (estado.fase === 'error') {
    return (
      <div className="space-y-2">
        <MensajeError error={estado.error}>
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">No pasa nada: puedes llenar los campos a mano.</p>
            {hayArchivo && (
              <Button type="button" variant="outline" size="sm" onClick={alLeerDeNuevo}>
                Leer de nuevo
              </Button>
            )}
          </div>
        </MensajeError>
      </div>
    )
  }

  const datos = resumen(estado.resultado, sugerencias)
  return (
    <Card>
      <CardContent className="space-y-3">
        {estado.resultado.aviso ? (
          <AvisoOcr mensaje={estado.resultado.aviso} />
        ) : (
          estado.resultado.simulado && (
            <AvisoOcr mensaje="Lectura simulada: estos campos son datos de ejemplo, no se leyeron del archivo. Actívala con el OCR real para leer el documento." />
          )
        )}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
            <div className="text-sm">
              <p className="font-medium">
                {datos.total === 0
                  ? 'No se propuso ningún campo'
                  : `${datos.total} ${datos.total === 1 ? 'campo sugerido' : 'campos sugeridos'}`}
                {!estado.resultado.simulado && <span className="font-normal text-muted-foreground"> · leído en {datos.segundos} s</span>}
              </p>
              {datos.total > 0 && (
                <p className="text-muted-foreground">
                  {datos.alta} de confianza alta · {datos.media} media · {datos.revisar} por revisar
                </p>
              )}
              {estado.resultado.tipoDocumentalId === null && (
                <p className="text-muted-foreground">No se reconoció el tipo documental: elígelo y vuelve a leer.</p>
              )}
            </div>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={alLeerDeNuevo}>
            <RefreshCw aria-hidden />
            Leer de nuevo
          </Button>
        </div>

        {altasPorAceptar.length > 0 && (
          <Button type="button" size="sm" onClick={alAceptarAltas}>
            Aceptar los {altasPorAceptar.length} de confianza alta
          </Button>
        )}

        {pendientes.length > 0 ? (
          <div role="alert" className="space-y-1.5 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
            <p className="font-medium">
              {pendientes.length === 1
                ? 'Falta confirmar 1 campo antes de poder registrar:'
                : `Faltan confirmar ${pendientes.length} campos antes de poder registrar:`}
            </p>
            <p className="text-xs">Confirma cada uno o corrígelo.</p>
            <ul className="flex flex-wrap gap-1.5">
              {pendientes.map((s) => (
                <li key={s.clave}>
                  <Button type="button" size="xs" variant="outline" className="bg-white" onClick={() => alIrAlCampo(s.clave)}>
                    {etiquetaDe(descriptores, s.clave)}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          datos.revisar > 0 && <p className="text-sm text-emerald-800">Ya revisaste todos los campos marcados.</p>
        )}

        {sinAplicar.length > 0 && (
          <ul className="space-y-1 text-sm">
            {sinAplicar.map((s) => (
              <li key={s.etiqueta} className="text-muted-foreground">
                <span className="font-medium text-foreground">{s.etiqueta}:</span> se leyó «{s.leido}». {s.motivo}
              </li>
            ))}
          </ul>
        )}

        {estado.resultado.codigoBarras && (
          <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
            <Barcode className="size-4" aria-hidden />
            El papel trae el código de barras <span className="font-medium text-foreground tabular-nums">{estado.resultado.codigoBarras.codigo}</span>
            {estado.resultado.codigoBarras.formatoValido ? '' : ' (no tiene 9 dígitos)'}. El sistema asigna el suyo al guardar.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
