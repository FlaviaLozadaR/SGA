import JsBarcode from 'jsbarcode'
import { Printer, Tag } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { EsqueletoFilas } from '@/components/comunes/EsqueletoFilas'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useConsulta } from '@/hooks/useConsulta'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'

type TipoEtiqueta = 'documento' | 'solicitud' | 'caja'

export function PantallaEtiqueta() {
  const { gerencias } = useDatosComunes()
  const actor = useActor()
  const [params] = useSearchParams()

  const paramDoc = params.get('documento')
  const paramSol = params.get('solicitud')
  const paramCaja = params.get('caja')

  const [tipo, setTipo] = useState<TipoEtiqueta>(() =>
    paramSol ? 'solicitud' : paramCaja ? 'caja' : 'documento',
  )
  const [codigo, setCodigo] = useState(() => paramDoc ?? paramCaja ?? '')
  const [codigoSolicitud, setCodigoSolicitud] = useState(() => paramSol ?? '')
  const [anchoMm, setAnchoMm] = useState(100)
  const [altoMm, setAltoMm] = useState(50)

  const consultaDocs = useConsulta(() => listarTodo(servicios.documentos), 'docs-etiqueta')
  const consultaCajas = useConsulta(() => listarTodo(servicios.cajas), 'cajas-etiqueta')
  const consultaSolicitudes = useConsulta(() => listarTodo(servicios.solicitudes), 'solicitudes-etiqueta')

  const nombreGerencia = useMemo(() => {
    const m = new Map(gerencias.map((g) => [g.id, g.nombre]))
    return (id: string) => m.get(id) ?? id
  }, [gerencias])

  const documento = useMemo(
    () =>
      tipo === 'documento'
        ? (consultaDocs.datos ?? []).find((d) => d.codigoBarras === codigo || d.id === codigo)
        : undefined,
    [consultaDocs.datos, codigo, tipo],
  )

  const caja = useMemo(
    () =>
      tipo === 'caja'
        ? (consultaCajas.datos ?? []).find((c) => c.numero === codigo || c.id === codigo)
        : undefined,
    [consultaCajas.datos, codigo, tipo],
  )

  const solicitud = useMemo(
    () =>
      tipo === 'solicitud'
        ? (consultaSolicitudes.datos ?? []).find((s) => s.codigoGenerico === codigoSolicitud || s.id === codigoSolicitud)
        : undefined,
    [consultaSolicitudes.datos, codigoSolicitud, tipo],
  )

  const docsDeStolicitud = useMemo(
    () =>
      solicitud
        ? (consultaDocs.datos ?? []).filter((d) => d.solicitudId === solicitud.id)
        : [],
    [consultaDocs.datos, solicitud],
  )

  const haySeleccion = tipo === 'documento' ? !!documento : tipo === 'solicitud' ? !!solicitud : !!caja

  async function imprimir() {
    if (tipo === 'documento' && documento) {
      await servicios.documentos.imprimirEtiqueta(documento.id, actor)
    } else if (tipo === 'solicitud' && docsDeStolicitud.length > 0) {
      await Promise.all(docsDeStolicitud.map((d) => servicios.documentos.imprimirEtiqueta(d.id, actor)))
    } else if (tipo === 'caja' && caja) {
      await servicios.cajas.imprimirEtiqueta(caja.id, actor)
    }
    window.print()
  }

  function cambiarTipo(nuevoTipo: TipoEtiqueta) {
    setTipo(nuevoTipo)
    setCodigo('')
    setCodigoSolicitud('')
  }

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Etiqueta"
        descripcion="Vista previa e impresión de etiquetas con código de barras."
        acciones={
          <Button onClick={() => void imprimir()} disabled={!haySeleccion}>
            <Printer className="size-4" aria-hidden />
            Imprimir
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2 print:hidden">
        {/* Configuración */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Tag className="size-4" />
              Configuración
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="tipo-etiqueta">Tipo</Label>
              <Select value={tipo} onValueChange={(v) => cambiarTipo(v as TipoEtiqueta)}>
                <SelectTrigger id="tipo-etiqueta">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="documento">Documento</SelectItem>
                  <SelectItem value="solicitud">Solicitud completa</SelectItem>
                  <SelectItem value="caja">Caja</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {tipo === 'documento' && (
              <div className="space-y-1">
                <Label htmlFor="codigo-barras-buscar">Código de barras del documento</Label>
                {!consultaDocs.datos ? (
                  <EsqueletoFilas filas={1} />
                ) : (
                  <Select value={codigo} onValueChange={setCodigo}>
                    <SelectTrigger id="codigo-barras-buscar">
                      <SelectValue placeholder="Elegir documento…" />
                    </SelectTrigger>
                    <SelectContent>
                      {(consultaDocs.datos ?? []).map((d) => (
                        <SelectItem key={d.id} value={d.codigoBarras}>
                          {d.codigoBarras} — {d.titulo}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            )}

            {tipo === 'solicitud' && (
              <div className="space-y-1">
                <Label htmlFor="solicitud-buscar">Solicitud</Label>
                {!consultaSolicitudes.datos ? (
                  <EsqueletoFilas filas={1} />
                ) : (
                  <Select value={codigoSolicitud} onValueChange={setCodigoSolicitud}>
                    <SelectTrigger id="solicitud-buscar">
                      <SelectValue placeholder="Elegir solicitud…" />
                    </SelectTrigger>
                    <SelectContent>
                      {(consultaSolicitudes.datos ?? []).map((s) => (
                        <SelectItem key={s.id} value={s.codigoGenerico}>
                          {s.codigoGenerico}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                {solicitud && (
                  <p className="text-xs text-muted-foreground">
                    {docsDeStolicitud.length} documento(s) — se imprimirá una etiqueta por cada uno.
                  </p>
                )}
              </div>
            )}

            {tipo === 'caja' && (
              <div className="space-y-1">
                <Label htmlFor="numero-caja-buscar">Número de caja</Label>
                {!consultaCajas.datos ? (
                  <EsqueletoFilas filas={1} />
                ) : (
                  <Select value={codigo} onValueChange={setCodigo}>
                    <SelectTrigger id="numero-caja-buscar">
                      <SelectValue placeholder="Elegir caja…" />
                    </SelectTrigger>
                    <SelectContent>
                      {(consultaCajas.datos ?? []).map((c) => (
                        <SelectItem key={c.id} value={c.numero}>
                          {c.numero} — {c.ubicacion}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="ancho-mm">Ancho (mm)</Label>
                <Input
                  id="ancho-mm"
                  type="number"
                  min={50}
                  max={200}
                  value={anchoMm}
                  onChange={(e) => setAnchoMm(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="alto-mm">Alto (mm)</Label>
                <Input
                  id="alto-mm"
                  type="number"
                  min={30}
                  max={150}
                  value={altoMm}
                  onChange={(e) => setAltoMm(Number(e.target.value))}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Vista previa en pantalla */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">Vista previa</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-center justify-center gap-2 min-h-32">
            {!haySeleccion ? (
              <p className="text-sm text-muted-foreground">
                {tipo === 'solicitud' ? 'Elige una solicitud para ver sus etiquetas.' : `Elige un ${tipo} para ver la etiqueta.`}
              </p>
            ) : tipo === 'documento' && documento ? (
              <EtiquetaDocumento
                documento={documento}
                gerencia={nombreGerencia(documento.gerenciaId)}
                caja={
                  documento.cajaId
                    ? (consultaCajas.datos ?? []).find((c) => c.id === documento.cajaId)?.numero ?? ''
                    : ''
                }
                anchoMm={anchoMm}
                altoMm={altoMm}
              />
            ) : tipo === 'solicitud' && docsDeStolicitud.length > 0 ? (
              docsDeStolicitud.map((d) => (
                <EtiquetaDocumento
                  key={d.id}
                  documento={d}
                  gerencia={nombreGerencia(d.gerenciaId)}
                  caja={
                    d.cajaId
                      ? (consultaCajas.datos ?? []).find((c) => c.id === d.cajaId)?.numero ?? ''
                      : ''
                  }
                  anchoMm={anchoMm}
                  altoMm={altoMm}
                />
              ))
            ) : caja ? (
              <EtiquetaCaja
                caja={caja}
                gerencia={nombreGerencia(caja.gerenciaId)}
                anchoMm={anchoMm}
                altoMm={altoMm}
              />
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Versión de impresión */}
      {haySeleccion && (
        <div className="hidden print:block space-y-2">
          {tipo === 'documento' && documento ? (
            <EtiquetaDocumento
              documento={documento}
              gerencia={nombreGerencia(documento.gerenciaId)}
              caja={
                documento.cajaId
                  ? (consultaCajas.datos ?? []).find((c) => c.id === documento.cajaId)?.numero ?? ''
                  : ''
              }
              anchoMm={anchoMm}
              altoMm={altoMm}
            />
          ) : tipo === 'solicitud' && docsDeStolicitud.length > 0 ? (
            docsDeStolicitud.map((d) => (
              <EtiquetaDocumento
                key={d.id}
                documento={d}
                gerencia={nombreGerencia(d.gerenciaId)}
                caja={
                  d.cajaId
                    ? (consultaCajas.datos ?? []).find((c) => c.id === d.cajaId)?.numero ?? ''
                    : ''
                }
                anchoMm={anchoMm}
                altoMm={altoMm}
              />
            ))
          ) : caja ? (
            <EtiquetaCaja
              caja={caja}
              gerencia={nombreGerencia(caja.gerenciaId)}
              anchoMm={anchoMm}
              altoMm={altoMm}
            />
          ) : null}
        </div>
      )}
    </div>
  )
}

// ---------- Componentes de etiqueta ----------

interface PropsEtiquetaDoc {
  documento: { codigoBarras: string; titulo: string; gerenciaId: string; cajaId: string | null; contenedor: string | null }
  gerencia: string
  caja: string
  anchoMm: number
  altoMm: number
}

function EtiquetaDocumento({ documento, gerencia, caja, anchoMm, altoMm }: PropsEtiquetaDoc) {
  const svgRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (!svgRef.current) return
    try {
      JsBarcode(svgRef.current, documento.codigoBarras, {
        format: 'CODE128',
        width: 2,
        height: 40,
        displayValue: false,
        margin: 0,
      })
    } catch {
      // código inválido: no renderizar
    }
  }, [documento.codigoBarras])

  return (
    <div
      className="border border-gray-800 p-2 font-mono text-black bg-white"
      style={{ width: `${anchoMm}mm`, minHeight: `${altoMm}mm` }}
      role="img"
      aria-label={`Etiqueta de documento ${documento.codigoBarras}`}
    >
      <p className="text-[8pt] text-center font-semibold uppercase tracking-widest">{gerencia}</p>
      <div className="flex justify-center my-1">
        <svg ref={svgRef} />
      </div>
      <p className="text-[10pt] text-center font-bold tracking-wider">{documento.codigoBarras}</p>
      <p className="text-[7pt] text-center truncate mt-1">{documento.titulo}</p>
      {caja && (
        <p className="text-[7pt] text-center text-gray-600">
          Caja: {caja}{documento.contenedor ? ` · ${documento.contenedor}` : ''}
        </p>
      )}
    </div>
  )
}

interface PropsEtiquetaCaja {
  caja: { numero: string; tipo: string; ubicacion: string; gerenciaId: string }
  gerencia: string
  anchoMm: number
  altoMm: number
}

function EtiquetaCaja({ caja, gerencia, anchoMm, altoMm }: PropsEtiquetaCaja) {
  const svgRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (!svgRef.current) return
    try {
      JsBarcode(svgRef.current, caja.numero, {
        format: 'CODE128',
        width: 2,
        height: 50,
        displayValue: false,
        margin: 0,
      })
    } catch {
      // código inválido: no renderizar
    }
  }, [caja.numero])

  return (
    <div
      className="border border-gray-800 p-3 font-mono text-black bg-white"
      style={{ width: `${anchoMm}mm`, minHeight: `${altoMm}mm` }}
      role="img"
      aria-label={`Etiqueta de caja ${caja.numero}`}
    >
      <p className="text-[8pt] text-center font-semibold uppercase tracking-widest">{gerencia}</p>
      <div className="flex justify-center my-2">
        <svg ref={svgRef} />
      </div>
      <p className="text-[12pt] text-center font-bold tracking-wider">{caja.numero}</p>
      <p className="text-[7pt] text-center capitalize">{caja.tipo} · {caja.ubicacion}</p>
    </div>
  )
}
