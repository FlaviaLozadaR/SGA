import { Download, FileDown, FileUp, X } from 'lucide-react'
import { useRef, useState, useMemo } from 'react'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { EsqueletoFilas } from '@/components/comunes/EsqueletoFilas'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import type { Caja, Contenedor, Documento } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useConsulta } from '@/hooks/useConsulta'
import { crearPdfDePaginas, imagenesDelDocumento } from '../busqueda/imagenesDelDocumento'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import {
  buscarPorCodigos,
  contenidoTxt,
  detectarColumna,
  extraerValores,
  ETIQUETAS_TIPO_DE_CODIGO,
  filasDelInforme,
  planDeDescarga,
  type ResultadoDelArchivo,
  type TipoDeCodigo,
  type ColumnaDetectada,
  type FilaBusqueda,
  type TipoColumna,
  resumenDeTitulos,
} from './auditoria'

const ETIQUETA_TIPO: Record<TipoColumna, string> = {
  numeroPedido: 'Número de pedido',
  caja: 'Número de caja',
  codigo: 'Códigos (pedidos, cajas, cocidos o documentos)',
}

interface EstadoArchivo {
  nombre: string
  columna: ColumnaDetectada
  claves: string[]
}

export function PantallaAuditoria() {
  const { tiposDocumentales } = useDatosComunes()
  const consultaDocs = useConsulta(() => listarTodo(servicios.documentos), 'auditoria:docs')
  const consultaCajas = useConsulta(() => listarTodo(servicios.cajas), 'auditoria:cajas')
  const consultaCocidos = useConsulta(() => listarTodo(servicios.contenedores), 'auditoria:cocidos')
  const actor = useActor()
  const documentos = consultaDocs.datos ?? []
  const cajas = consultaCajas.datos ?? []
  const cocidos = (consultaCocidos.datos ?? []) as Contenedor[]

  const [archivo, setArchivo] = useState<EstadoArchivo | null>(null)
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null)
  const [descargando, setDescargando] = useState(false)
  const [progreso, setProgreso] = useState<{ hecho: number; total: number } | null>(null)
  // «Cancelar» detiene la descarga entre un documento y el siguiente; no se arma el ZIP.
  const cancelada = useRef(false)
  const entradaArchivo = useRef<HTMLInputElement>(null)

  // Cada valor se reconoce por separado: pedido, caja, cocido o documento, aunque vengan mezclados en la misma columna.
  const filas: FilaBusqueda[] = useMemo(() => {
    if (!archivo) return []
    return buscarPorCodigos(archivo.claves, { documentos, cajas, contenedores: cocidos })
  }, [archivo, documentos, cajas, cocidos])
  const cuentaPorTipo = useMemo(() => {
    const cuenta = new Map<TipoDeCodigo, number>()
    for (const f of filas) if (f.tipo) cuenta.set(f.tipo, (cuenta.get(f.tipo) ?? 0) + 1)
    return [...cuenta.entries()].map(([tipo, n]) => `${n} ${ETIQUETAS_TIPO_DE_CODIGO[tipo].toLowerCase()}`).join(' · ')
  }, [filas])

  const totalDocs = filas.reduce((s, f) => s + f.documentos.length, 0)
  // Los archivos que se van a bajar, con el nombre que les toca (se ve antes de descargar).
  const plan = useMemo(() => planDeDescarga(filas), [filas])
  const nombresPorClave = useMemo(() => {
    const mapa = new Map<string, string[]>()
    for (const { clave, nombre, documento } of plan) mapa.set(clave, [...(mapa.get(clave) ?? []), `${nombre}${documento.documentoPadreId ? ' (adjunto)' : ''}`])
    return mapa
  }, [plan])
  const numeroDeCaja = (cajaId: string | null) => (cajaId ? ((cajas as Caja[]).find((c) => c.id === cajaId)?.numero ?? '') : '')
  const codigoDelPrincipal = (documento: Documento) =>
    documento.documentoPadreId ? ((documentos as Documento[]).find((d) => d.id === documento.documentoPadreId)?.codigoBarras ?? '') : ''
  const sinResultados = filas.filter((f) => f.documentos.length === 0).length

  async function cargarArchivo(file: File) {
    setErrorArchivo(null)
    setArchivo(null)
    try {
      const XLSX = await import('xlsx')
      const buffer = await file.arrayBuffer()
      const libro = XLSX.read(buffer, { type: 'array' })
      const hoja = libro.Sheets[libro.SheetNames[0]!]
      if (!hoja) throw new Error('El archivo está vacío.')
      const datos = XLSX.utils.sheet_to_json<string[]>(hoja, { header: 1, defval: '' }) as string[][]
      const filasCadena = datos.map((fila) => fila.map((c) => String(c ?? '').trim()))

      const columna = detectarColumna(filasCadena)
      if (!columna) {
        setErrorArchivo(
          `No se reconoció ninguna columna de pedidos ni de códigos. ` +
          `Asegúrate de que el archivo tenga una columna llamada "Número de pedido", "Caja" o "Código", ` +
          `o que los valores sean números de 10 dígitos que empiecen por 45 (pedidos) ` +
          `o códigos de 9 dígitos (cajas, cocidos o documentos).`,
        )
        return
      }
      const claves = extraerValores(filasCadena, columna)
      if (claves.length === 0) {
        setErrorArchivo('El archivo no contiene valores en la columna detectada.')
        return
      }
      setArchivo({ nombre: file.name, columna, claves })
    } catch (err) {
      setErrorArchivo(err instanceof Error ? err.message : 'No se pudo leer el archivo.')
    }
  }

  async function descargarZip() {
    if (filas.length === 0 || totalDocs === 0) return
    cancelada.current = false
    setDescargando(true)
    try {
      const [{ default: JSZip }, XLSX] = await Promise.all([import('jszip'), import('xlsx')])
      const zip = new JSZip()
      const resultados = new Map<string, ResultadoDelArchivo>()
      let sinServicio = false
      for (const [i, { documento, nombre }] of plan.entries()) {
        if (cancelada.current) {
          toast.info('Descarga cancelada. No se generó ningún archivo.')
          return
        }
        setProgreso({ hecho: i, total: plan.length })
        // El PDF sale de las páginas limpias que dejó Digitalización. Sin imagen, o sin servicio de limpieza, sale una ficha de texto.
        let pdf: Uint8Array | null = null
        let observacion = ''
        try {
          const imagenes = await imagenesDelDocumento(documento)
          if (imagenes.length === 0) observacion = 'El documento no tiene imagen escaneada.'
          else pdf = await crearPdfDePaginas(imagenes)
        } catch (error) {
          sinServicio = true
          observacion = error instanceof Error ? error.message : 'No se pudo bajar la imagen.'
        }
        if (pdf) {
          zip.file(`${nombre}.pdf`, pdf)
          resultados.set(documento.id, { formato: 'pdf', observacion })
        } else {
          zip.file(`${nombre}.txt`, contenidoTxt(documento, tiposDocumentales))
          resultados.set(documento.id, { formato: 'ficha', observacion })
        }
      }
      setProgreso({ hecho: plan.length, total: plan.length })
      const informe = filasDelInforme(plan, filas, resultados, tiposDocumentales, numeroDeCaja, codigoDelPrincipal)
      const hoja = XLSX.utils.aoa_to_sheet(informe)
      const libro = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(libro, hoja, 'Informe')
      zip.file('informe.xlsx', XLSX.write(libro, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)
      if (cancelada.current) {
        toast.info('Descarga cancelada. No se generó ningún archivo.')
        return
      }
      if (sinServicio) toast.warning('No se pudieron bajar algunas imágenes: esos documentos salieron como ficha de texto. Revisa el informe.')
      const blob = await zip.generateAsync({ type: 'blob' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'auditoria.zip'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      toast.success(`Descargando ${plan.length} archivo${plan.length === 1 ? '' : 's'} y el informe en auditoria.zip`)
      // Queda en la bitácora quién descargó y cuántos documentos. Si no se pudo anotar, la descarga ya salió: solo se avisa.
      void servicios.recuperaciones
        .registrar(
          {
            archivo: archivo?.nombre ?? 'planilla',
            valores: filas.length,
            documentos: plan.length,
            sinResultados: filas.filter((f) => f.documentos.length === 0).length,
            fichas: [...resultados.values()].filter((r) => r.formato === 'ficha').length,
          },
          actor,
        )
        .catch(() => toast.warning('La descarga salió, pero no se pudo anotar en la bitácora.'))
    } catch {
      toast.error('No se pudo generar el archivo .zip.')
    } finally {
      setDescargando(false)
      setProgreso(null)
    }
  }

  async function descargarPlantilla() {
    const pedidos = [...new Set(
      (documentos as Documento[])
        .filter((d) => d.estado === 'publicado' && d.numeroPedido)
        .map((d) => d.numeroPedido as string)
    )].slice(0, 8)

    if (pedidos.length === 0) {
      toast.info('No hay documentos publicados con número de pedido para generar la plantilla.')
      return
    }
    try {
      const XLSX = await import('xlsx')
      const filas = [['Número de pedido'], ...pedidos.map((p) => [p])]
      const ws = XLSX.utils.aoa_to_sheet(filas)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Pedidos')
      XLSX.writeFile(wb, 'plantilla_auditoria.xlsx')
      toast.success('Plantilla descargada. Ábrela, agrega o quita pedidos y súbela.')
    } catch {
      toast.error('No se pudo generar la plantilla.')
    }
  }

  const consultaCombinada = {
    ...consultaDocs,
    cargando: consultaDocs.cargando || consultaCajas.cargando,
    error: consultaDocs.error ?? consultaCajas.error,
  }

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Recuperación para auditoría"
        descripcion="Sube un Excel o CSV con números de pedido o códigos de Archivo Central (cajas, cocidos o documentos), también mezclados. Se descargan los documentos publicados como PDF, ya renombrados, junto con un informe."
      />

      {/* Zona de carga */}
      <Card>
        <CardContent className="space-y-4 pt-5">
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={entradaArchivo}
              type="file"
              accept=".xlsx,.csv"
              className="sr-only"
              aria-label="Subir archivo de pedidos"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void cargarArchivo(f)
                e.target.value = ''
              }}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => entradaArchivo.current?.click()}
            >
              <FileUp className="size-4" aria-hidden />
              {archivo ? 'Cambiar archivo' : 'Subir archivo (.xlsx o .csv)'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void descargarPlantilla()}
            >
              <FileDown className="size-4" aria-hidden />
              Descargar plantilla de ejemplo
            </Button>
          </div>

          {/* Estado del archivo */}
          {archivo && (
            <div className="flex items-start gap-2 rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm dark:border-green-800 dark:bg-green-950">
              <span className="flex-1 text-green-800 dark:text-green-200">
                <strong>{archivo.nombre}</strong> · columna detectada:{' '}
                <strong>{ETIQUETA_TIPO[archivo.columna.tipo]}</strong> ·{' '}
                {archivo.claves.length} {archivo.claves.length === 1 ? 'valor' : 'valores'}
              </span>
              <button
                type="button"
                onClick={() => setArchivo(null)}
                className="shrink-0 text-green-700 hover:text-green-900 dark:text-green-300"
                aria-label="Quitar archivo"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
          )}

          {errorArchivo && (
            <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
              {errorArchivo}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Resultados */}
      {archivo && (
        <EstadoBloque consulta={consultaCombinada} esqueleto={<EsqueletoFilas filas={5} />} esVacio={() => false}>
          {() => (
            <div className="space-y-4">
              {/* Resumen */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                  <strong className="text-foreground">{archivo.claves.length}</strong>{' '}
                  {archivo.claves.length === 1 ? 'valor' : 'valores'} ({cuentaPorTipo}){' · '}
                  <strong className="text-foreground">{totalDocs}</strong>{' '}
                  {totalDocs === 1 ? 'documento encontrado' : 'documentos encontrados'}{' · '}
                  <strong className="text-foreground">{sinResultados}</strong> sin resultados
                </p>
                <Button
                  type="button"
                  disabled={descargando || totalDocs === 0}
                  onClick={() => void descargarZip()}
                >
                  <Download className="size-4" aria-hidden />
                  {descargando ? (progreso ? `Generando ${progreso.hecho} de ${progreso.total}…` : 'Generando…') : 'Descargar todo (.zip con PDFs e informe)'}
                </Button>
                {descargando && (
                  <Button type="button" variant="outline" onClick={() => { cancelada.current = true }}>
                    Cancelar
                  </Button>
                )}
              </div>

              {/* Tabla por pedido */}
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/50">
                      <th className="px-4 py-2 text-left font-medium">Valor buscado</th>
                      <th className="px-4 py-2 text-left font-medium">Es un…</th>
                      <th className="px-4 py-2 text-right font-medium">Documentos</th>
                      <th className="px-4 py-2 text-left font-medium">Títulos</th>
                      <th className="px-4 py-2 text-left font-medium">Nombre de los archivos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filas.map((fila) => (
                      <tr key={fila.clave} className="border-b last:border-0 hover:bg-muted/30">
                        <td className="px-4 py-2 font-mono tabular-nums">{fila.clave}</td>
                        <td className="px-4 py-2 text-muted-foreground">{fila.tipo ? ETIQUETAS_TIPO_DE_CODIGO[fila.tipo] : ''}</td>
                        <td className="px-4 py-2 text-right">
                          {fila.documentos.length === 0 ? (
                            <span className="text-muted-foreground">Sin resultados</span>
                          ) : (
                            <strong>{fila.documentos.length}</strong>
                          )}
                        </td>
                        <td className="px-4 py-2 text-muted-foreground" title={fila.documentos.map((d) => d.titulo).join('\n')}>
                          {fila.documentos.length === 0 ? (fila.motivoSinResultados ?? '—') : resumenDeTitulos(fila.documentos.map((d) => d.titulo))}
                        </td>
                        <td className="px-4 py-2 font-mono text-xs text-muted-foreground">
                          {(nombresPorClave.get(fila.clave) ?? []).map((n) => (
                            <span key={n} className="block">
                              {n}
                            </span>
                          ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </EstadoBloque>
      )}
    </div>
  )
}
