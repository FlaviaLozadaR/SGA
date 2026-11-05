import { CheckCircle2, Copy, FilePlus2, Printer } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ETIQUETAS_ESTADO_DOCUMENTO } from '@/lib/etiquetas'
import { TONO_DOCUMENTO } from '@/lib/tonos'
import type { Caja, Documento, Solicitud } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'

interface Props {
  documento: Documento
  caja: Caja | null
  solicitud: Solicitud
  registrados: number
  alCrearComoEste: () => void
  alRegistrarOtro: () => void
}

/** Lo que se ve al terminar de registrar un documento. */
export function DocumentoRegistrado({ documento, caja, solicitud, registrados, alCrearComoEste, alRegistrarOtro }: Props) {
  return (
    <Card>
      <CardContent className="space-y-5">
        <div role="status" className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-emerald-700" aria-hidden />
          <div className="space-y-1">
            <h1 className="text-lg font-semibold">Documento registrado</h1>
            <p className="text-sm text-muted-foreground">{documento.titulo}</p>
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <EstadoBadge etiqueta={ETIQUETAS_ESTADO_DOCUMENTO[documento.estado]} tono={TONO_DOCUMENTO[documento.estado]} />
              <span>El siguiente paso es digitalizarlo.</span>
            </p>
          </div>
        </div>

        <dl className="grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-muted-foreground">Código de barras</dt>
            <dd className="text-2xl font-semibold tracking-tight tabular-nums">{documento.codigoBarras}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Caja y contenedor</dt>
            <dd className="font-medium">
              {caja ? <span className="tabular-nums">{caja.numero}</span> : 'Sin caja'} · {documento.contenedor ?? 'sin contenedor'}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Avance de {solicitud.codigoGenerico}</dt>
            <dd className="font-medium">
              {registrados} de {solicitud.cantidadDocumentos} registrados
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link to={rutaDe({ pantallaId: 'etiqueta', filtros: { codigoBarras: documento.codigoBarras } })}>
              <Printer aria-hidden />
              Imprimir etiqueta
            </Link>
          </Button>
          <Button type="button" variant="outline" onClick={alCrearComoEste}>
            <Copy aria-hidden />
            Crear uno como este
          </Button>
          <Button type="button" variant="outline" onClick={alRegistrarOtro}>
            <FilePlus2 aria-hidden />
            Registrar otro documento
          </Button>
          <Button asChild variant="ghost">
            <Link to={rutaDe({ pantallaId: 'detalle-solicitud', parametros: { id: solicitud.id } })}>Ver la solicitud</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
