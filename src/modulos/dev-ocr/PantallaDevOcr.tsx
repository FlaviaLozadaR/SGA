import { Barcode, RefreshCw, ScanText } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AvisoOcr } from '@/components/comunes/AvisoOcr'
import { Campo } from '@/components/comunes/Campo'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useConsulta } from '@/hooks/useConsulta'
import { servicios, type ResultadoOcr } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { VisorPagina } from './VisorPagina'

const AUTOMATICO = '__automatico__'

const segundos = (ms: number) => `${(ms / 1000).toLocaleString('es-BO', { maximumFractionDigits: 1 })} s`

/**
 * Página de desarrollo, para verificar el OCR antes de la pantalla de Registro.
 * No está en el menú y no existe en el build de producción.
 */
export function Component() {
  const { tiposDocumentales } = useDatosComunes()
  const estado = useConsulta(() => servicios.ocr.estado(), 'estado-ocr')
  const [archivo, setArchivo] = useState<File | null>(null)
  const [tipo, setTipo] = useState(AUTOMATICO)
  const [leyendo, setLeyendo] = useState(false)
  const [resultado, setResultado] = useState<ResultadoOcr | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [paginaActual, setPaginaActual] = useState(1)
  const [campoActivo, setCampoActivo] = useState<string | null>(null)
  const [urlArchivo, setUrlArchivo] = useState<string | null>(null)
  const control = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!archivo || !archivo.type.startsWith('image/')) {
      setUrlArchivo(null)
      return
    }
    const url = URL.createObjectURL(archivo)
    setUrlArchivo(url)
    return () => URL.revokeObjectURL(url)
  }, [archivo])

  async function leer(evento: FormEvent) {
    evento.preventDefault()
    if (!archivo) return
    control.current = new AbortController()
    setLeyendo(true)
    setError(null)
    setResultado(null)
    setPaginaActual(1)
    setCampoActivo(null)
    try {
      setResultado(
        await servicios.ocr.analizar(archivo, {
          incluirImagenes: true,
          signal: control.current.signal,
          ...(tipo === AUTOMATICO ? {} : { tipoDocumentalId: tipo }),
        }),
      )
    } catch (causa) {
      setError(causa)
    } finally {
      setLeyendo(false)
      estado.reintentar()
    }
  }

  const pagina = resultado?.paginas.find((p) => p.numero === paginaActual) ?? null
  const aviso = resultado?.aviso ?? estado.datos?.aviso ?? null

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Verificación del OCR"
        descripcion="Página de desarrollo. El archivo se lee en este computador y no se guarda."
        acciones={
          estado.datos && (
            <EstadoBadge
              etiqueta={estado.datos.modo === 'real' ? `OCR real · ${estado.datos.motor}` : `OCR simulado`}
              tono={estado.datos.modo === 'real' ? 'exito' : 'atencion'}
            />
          )
        }
      />

      {aviso && <AvisoOcr mensaje={aviso} />}

      <Card>
        <CardContent>
          <form onSubmit={leer} className="grid items-start gap-4 md:grid-cols-[1fr_1fr_auto]">
            <Campo etiqueta="Documento" ayuda="PDF o imagen PNG, JPG o TIFF.">
              {(controlCampo) => (
                <Input
                  {...controlCampo}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff"
                  onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
                />
              )}
            </Campo>
            <Campo etiqueta="Tipo documental" ayuda="En automático, el sistema intenta reconocerlo.">
              {(controlCampo) => (
                <Select value={tipo} onValueChange={setTipo}>
                  <SelectTrigger className="w-full" {...controlCampo}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={AUTOMATICO}>Automático</SelectItem>
                    {tiposDocumentales.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Campo>
            <div className="flex gap-2 md:pt-[1.375rem]">
              <Button type="submit" disabled={!archivo || leyendo}>
                {leyendo ? <RefreshCw className="animate-spin" aria-hidden /> : <ScanText aria-hidden />}
                {leyendo ? 'Leyendo…' : 'Leer documento'}
              </Button>
              {leyendo && (
                <Button type="button" variant="outline" onClick={() => control.current?.abort()}>
                  Cancelar
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {leyendo && (
        <p role="status" className="text-sm text-muted-foreground">
          Leyendo el documento. Cada página puede tardar varios segundos.
        </p>
      )}
      {error !== null && <MensajeError error={error} />}

      {resultado && pagina && (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>
                <h2 className="text-base font-semibold">Documento</h2>
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                {resultado.nombreArchivo} · {resultado.paginas.length === 1 ? '1 página' : `${resultado.paginas.length} páginas`} ·{' '}
                {segundos(resultado.duracionMs)}
                {pagina.anguloEnderezado !== 0 && ` · Enderezada ${pagina.anguloEnderezado.toLocaleString('es-BO')}°`}
                {pagina.ruidoEliminado && ' · Ruido eliminado'}
              </p>
            </CardHeader>
            <CardContent className="space-y-3">
              {resultado.paginas.length > 1 && (
                <nav aria-label="Páginas" className="flex gap-1">
                  {resultado.paginas.map((p) => (
                    <Button
                      key={p.numero}
                      size="sm"
                      variant={p.numero === paginaActual ? 'default' : 'outline'}
                      aria-current={p.numero === paginaActual ? 'page' : undefined}
                      aria-label={`Página ${p.numero}`}
                      onClick={() => setPaginaActual(p.numero)}
                    >
                      {p.numero}
                    </Button>
                  ))}
                </nav>
              )}
              <VisorPagina
                pagina={pagina}
                imagen={pagina.imagen ?? urlArchivo}
                campos={resultado.campos}
                codigoBarras={resultado.codigoBarras}
                campoActivo={campoActivo}
              />
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2 className="flex items-center gap-2 text-base font-semibold">
                    <Barcode className="size-4" aria-hidden />
                    Código de barras
                  </h2>
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm">
                {resultado.codigoBarras ? (
                  <div className="flex flex-wrap items-center gap-2" data-prueba="codigo-barras">
                    <span className="font-medium tabular-nums">{resultado.codigoBarras.codigo}</span>
                    <span className="text-muted-foreground">{resultado.codigoBarras.formato}</span>
                    <EstadoBadge
                      etiqueta={resultado.codigoBarras.formatoValido ? 'Formato válido: 9 dígitos' : 'No tiene 9 dígitos'}
                      tono={resultado.codigoBarras.formatoValido ? 'exito' : 'error'}
                    />
                  </div>
                ) : (
                  <p className="text-muted-foreground">No se encontró ningún código de barras.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  <h2 className="text-base font-semibold">Campos propuestos</h2>
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  {resultado.tipoDocumentalId
                    ? `Plantilla ${resultado.tipoDocumentalId}${resultado.tipoDetectado ? ' (reconocida por el sistema)' : ''}.`
                    : 'No se reconoció el tipo documental: elige uno para extraer campos.'}{' '}
                  Pasa el cursor o el foco sobre un campo para ubicarlo.
                </p>
              </CardHeader>
              <CardContent>
                <Table>
                  <caption className="sr-only">Campos propuestos por el OCR</caption>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Campo</TableHead>
                      <TableHead>Valor</TableHead>
                      <TableHead>Confianza</TableHead>
                      <TableHead>Estado</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {resultado.campos.map((campo) => {
                      const enfocar = () => {
                        setCampoActivo(campo.campo)
                        if (campo.posicion) setPaginaActual(campo.posicion.pagina)
                      }
                      return (
                        <TableRow
                          key={campo.campo}
                          tabIndex={0}
                          data-campo={campo.campo}
                          className="focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
                          onMouseEnter={enfocar}
                          onFocus={enfocar}
                          onMouseLeave={() => setCampoActivo(null)}
                          onBlur={() => setCampoActivo(null)}
                        >
                          <TableCell className="whitespace-normal">{campo.etiqueta}</TableCell>
                          <TableCell className="font-medium whitespace-normal">{campo.valor || '—'}</TableCell>
                          <TableCell className="tabular-nums">{Math.round(campo.confianza * 100)} %</TableCell>
                          <TableCell className="whitespace-normal">
                            {campo.valor === '' ? (
                              <EstadoBadge etiqueta="No encontrado" tono="error" className="whitespace-normal" />
                            ) : campo.requiereRevision ? (
                              <EstadoBadge etiqueta="Requiere revisión" tono="atencion" className="whitespace-normal" />
                            ) : (
                              <EstadoBadge etiqueta="Confiable" tono="exito" className="whitespace-normal" />
                            )}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                    {resultado.campos.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4} className="py-6 text-center text-muted-foreground">
                          Sin campos.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  <h2 className="text-base font-semibold">Texto leído</h2>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {resultado.paginas.map((p) => (
                  <details key={p.numero} open={resultado.paginas.length === 1}>
                    <summary className="cursor-pointer rounded-sm text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                      Página {p.numero} · {segundos(p.duracionMs)}
                    </summary>
                    <pre
                      tabIndex={0}
                      aria-label={`Texto de la página ${p.numero}`}
                      className="mt-2 max-h-72 overflow-auto rounded-md bg-muted p-3 text-xs whitespace-pre-wrap focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      {p.texto || 'No se leyó texto en esta página.'}
                    </pre>
                  </details>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}
