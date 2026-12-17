import { Check, Clock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { codigoParaElPdf, type Documento, type Solicitud } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'

/** Qué documentos de la solicitud ya tienen su PDF y cuáles faltan; desde cada uno se va a su pestaña Imagen. */
export function PdfDeLaSolicitud({ solicitud, documentos, alCerrar }: { solicitud: Solicitud; documentos: readonly Documento[]; alCerrar: () => void }) {
  const faltan = documentos.filter((d) => !d.pdf)
  const cargados = documentos.filter((d) => d.pdf)
  const grupos = [
    { titulo: 'Faltan por cargar', lista: faltan, accion: 'Cargar', color: 'text-amber-700', Icono: Clock },
    { titulo: 'Ya cargados', lista: cargados, accion: 'Ver', color: 'text-emerald-700', Icono: Check },
  ]
  return (
    <Dialog open onOpenChange={(abierto) => !abierto && alCerrar()}>
      <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>PDF de {solicitud.codigoGenerico}</DialogTitle>
          <DialogDescription>
            {cargados.length} de {documentos.length} con PDF cargado{faltan.length > 0 ? ` · faltan ${faltan.length}` : ''}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 space-y-4 overflow-y-auto">
          {grupos.map(
            ({ titulo, lista, accion, color, Icono }) =>
              lista.length > 0 && (
                <section key={titulo}>
                  <h3 className={`flex items-center gap-1.5 text-sm font-semibold ${color}`}>
                    <Icono className="size-4" aria-hidden />
                    {titulo} ({lista.length})
                  </h3>
                  <ul className="mt-1 divide-y rounded-lg border">
                    {lista.map((d) => (
                      <li key={d.id} className="flex items-center justify-between gap-3 px-3 py-1.5">
                        <span className="min-w-0">
                          <span className="block font-mono text-xs font-semibold">{codigoParaElPdf(d)}</span>
                          <span className="block truncate text-xs text-muted-foreground">{d.titulo}</span>
                        </span>
                        <Link
                          className="shrink-0 text-xs font-semibold text-primary underline-offset-2 hover:underline"
                          to={rutaDe({ pantallaId: 'nuevo-documento', filtros: { solicitud: solicitud.id, documento: d.id, desde: 'operaciones', pestana: 'digitalizacion', ver: 'imagen' } })}
                        >
                          {accion}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ),
          )}
        </div>
        <DialogFooter>
          <Button type="button" onClick={alCerrar}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
