import JsBarcode from 'jsbarcode'
import { Printer, Tag } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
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

type TipoEtiqueta = 'documento' | 'caja'

export function PantallaEtiqueta() {
  const { gerencias } = useDatosComunes()
  const [tipo, setTipo] = useState<TipoEtiqueta>('documento')
  const [codigo, setCodigo] = useState('')
  const [anchoMm, setAnchoMm] = useState(100)
  const [altoMm, setAltoMm] = useState(50)

  const consultaDocs = useConsulta(() => listarTodo(servicios.documentos), 'docs-etiqueta')
  const consultaCajas = useConsulta(() => listarTodo(servicios.cajas), 'cajas-etiqueta')

  const nombreGerencia = useMemo(() => {
    const m = new Map(gerencias.map((g) => [g.id, g.nombre]))
    return (id: string) => m.get(id) ?? id
  }, [gerencias])

  const documento = useMemo(
    () => (consultaDocs.datos ?? []).find((d) => d.codigoBarras === codigo || d.id === codigo),
    [consultaDocs.datos, codigo],
  )

  const caja = useMemo(
    () => (consultaCajas.datos ?? []).find((c) => c.numero === codigo || c.id === codigo),
    [consultaCajas.datos, codigo],
  )

  const datosParaEtiqueta = tipo === 'documento' ? documento : caja

  function imprimir() {
    window.print()
  }

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Etiqueta"
        descripcion="Vista previa e impresión de etiquetas con código de barras."
        acciones={
          <Button onClick={imprimir} disabled={!datosParaEtiqueta}>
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
              <Select value={tipo} onValueChange={(v) => { setTipo(v as TipoEtiqueta); setCodigo('') }}>
                <SelectTrigger id="tipo-etiqueta">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="documento">Documento</SelectItem>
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
          <CardContent className="flex items-center justify-center min-h-32">
            {!datosParaEtiqueta ? (
              <p className="text-sm text-muted-foreground">Elige un {tipo} para ver la etiqueta.</p>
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
      {datosParaEtiqueta && (
        <div className="hidden print:block">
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
