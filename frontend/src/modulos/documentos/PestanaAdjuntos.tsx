import { Eye, FilePlus2, Pencil } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ETIQUETAS_ESTADO_DOCUMENTO } from '@/lib/etiquetas'
import { cn } from '@/lib/utils'
import { TONO_DOCUMENTO } from '@/lib/tonos'
import { ESTADOS_EDITABLES, type Documento, type TipoDocumental } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { obtenerArchivoDelRegistro } from './archivoDelRegistro'
import { NuevoAdjunto } from './NuevoAdjunto'

/** Lo que el visor de la izquierda muestra mientras se está en la pestaña Adjuntos. */
export interface VistaAdjunto {
  archivo: File | null
  /** De quién es lo que se ve, por ejemplo «Adjunto 014230213». */
  etiqueta: string
  /** Qué decir si todavía no hay archivo. */
  vacio?: string
  /** Se llama cuando el visor termina de cargar y sabe cuántas páginas tiene. */
  alCargar?: (paginas: number) => void
}

interface Props {
  /** El documento principal, ya guardado. `null` si todavía no se guardó. */
  documento: Documento | null
  /** Este documento es a su vez un adjunto: no puede tener otros. */
  esAdjunto: boolean
  adjuntos: readonly Documento[]
  codigoSolicitud: string
  /** El tipo documental del principal: el adjunto toma de él lo que comparten. */
  tipo: TipoDocumental | undefined
  /** Abre el formulario completo de registro para un adjunto. */
  alAgregar: () => void
  /** Se guardó un adjunto nuevo: hay que volver a cargar la lista. */
  alGuardarAdjunto: () => void
  /** Cambia lo que muestra el visor de la izquierda; `null` lo devuelve al archivo del documento principal. */
  alMostrar: (vista: VistaAdjunto | null) => void
  /** Hay cambios sin guardar: agregar un adjunto los perdería. */
  hayCambiosSinGuardar: boolean
}

/**
 * Pestaña «Adjuntos». En «Datos del documento» el visor de la izquierda muestra el archivo del principal; aquí muestra el que
 * se elige en la lista con «Ver», o el del adjunto nuevo que se está armando. Todo en la misma pantalla, sin ventanas.
 */
export function PestanaAdjuntos({ documento, esAdjunto, adjuntos, codigoSolicitud, tipo, alAgregar, alGuardarAdjunto, alMostrar, hayCambiosSinGuardar }: Props) {
  const [viendoId, setViendoId] = useState<string | null>(null)
  const [nuevo, setNuevo] = useState(false)

  if (esAdjunto) {
    return <p className="text-sm text-muted-foreground">Este documento es un adjunto, así que no puede tener otros adjuntos.</p>
  }

  async function ver(doc: Documento, esPrincipal: boolean) {
    setViendoId(doc.id)
    setNuevo(false)
    const etiqueta = `${esPrincipal ? 'Documento principal' : 'Adjunto'} ${doc.codigoBarras}`
    const archivo = await obtenerArchivoDelRegistro(doc.id).catch(() => null)
    alMostrar({
      archivo,
      etiqueta,
      vacio: 'Este documento no tiene un archivo guardado en este computador (por ejemplo, es un documento de ejemplo o se registró en papel).',
    })
  }

  function volverALista() {
    setNuevo(false)
    setViendoId(null)
    alMostrar(null)
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Un adjunto es un documento hijo de este: subes su imagen o PDF, la lectura automática propone el título y tú lo revisas. Tiene su propio código de barras y
        no cuenta como un documento más de la entrega. El archivo que eliges con «Ver» se muestra a la izquierda.
      </p>

      {!documento ? (
        <p role="status" className="rounded-md bg-muted p-3 text-sm">
          Guarda el documento (como borrador o registrándolo) para poder agregarle adjuntos.
        </p>
      ) : (
        <>
          <section aria-labelledby="lista-adjuntos" className="space-y-2">
            <h3 id="lista-adjuntos" className="rounded-md bg-primary px-3 py-1.5 text-center text-sm font-medium text-primary-foreground">
              Lista de documentos adjuntos
            </h3>
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Código de barras</TableHead>
                    <TableHead>Título</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Opciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {/* El documento principal va siempre primero y aparte: así se ve que sus adjuntos no lo reemplazan. */}
                  <TableRow className={cn('bg-muted/40', viendoId === documento.id && 'outline outline-2 -outline-offset-2 outline-primary')}>
                    <TableCell className="font-medium tabular-nums">{documento.codigoBarras}</TableCell>
                    <TableCell>
                      {documento.titulo} <span className="ml-1 rounded-full border px-2 py-0.5 text-xs text-muted-foreground">Documento principal</span>
                    </TableCell>
                    <TableCell>
                      <EstadoBadge etiqueta={ETIQUETAS_ESTADO_DOCUMENTO[documento.estado]} tono={TONO_DOCUMENTO[documento.estado]} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button type="button" size="sm" onClick={() => void ver(documento, true)} aria-label={`Ver el documento principal ${documento.codigoBarras}`}>
                        <Eye aria-hidden />
                        Ver
                      </Button>
                    </TableCell>
                  </TableRow>
                  {adjuntos.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} className="py-4 text-center text-muted-foreground">
                        Todavía no tiene adjuntos. Usa «Nuevo documento» para agregar el primero.
                      </TableCell>
                    </TableRow>
                  )}
                  {adjuntos.map((adjunto) => (
                    <TableRow key={adjunto.id} className={cn(viendoId === adjunto.id && 'outline outline-2 -outline-offset-2 outline-primary')}>
                      <TableCell className="font-medium tabular-nums">{adjunto.codigoBarras}</TableCell>
                      <TableCell>{adjunto.titulo}</TableCell>
                      <TableCell>
                        <EstadoBadge etiqueta={ETIQUETAS_ESTADO_DOCUMENTO[adjunto.estado]} tono={TONO_DOCUMENTO[adjunto.estado]} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button type="button" size="sm" onClick={() => void ver(adjunto, false)} aria-label={`Ver el adjunto ${adjunto.codigoBarras}`}>
                            <Eye aria-hidden />
                            Ver
                          </Button>
                          {ESTADOS_EDITABLES.includes(adjunto.estado) && (
                            <Button asChild variant="outline" size="sm">
                              <Link to={rutaDe({ pantallaId: 'registro', filtros: { solicitud: codigoSolicitud, documento: adjunto.id } })}>
                                <Pencil aria-hidden />
                                Editar
                              </Link>
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>

          {nuevo ? (
            <NuevoAdjunto
              padre={documento}
              tipo={tipo}
              alMostrar={alMostrar}
              alCancelar={volverALista}
              alGuardar={() => {
                volverALista()
                alGuardarAdjunto()
              }}
            />
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button
                type="button"
                onClick={() => {
                  setViendoId(null)
                  setNuevo(true)
                }}
              >
                <FilePlus2 aria-hidden />
                Nuevo documento
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={alAgregar}>
                Registrar con el formulario completo
              </Button>
            </div>
          )}
          {hayCambiosSinGuardar && (
            <p className="text-center text-xs text-muted-foreground">Hay cambios sin guardar en este documento: al agregar un adjunto se guardan como borrador.</p>
          )}
        </>
      )}
    </div>
  )
}
