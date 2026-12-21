import { AlertTriangle, ArrowLeft, ArrowRight, Check, CheckCircle2, Cloud, Download, FileSpreadsheet, FileText, FolderArchive, FolderTree, GitCompareArrows, SlidersHorizontal, Upload, XCircle } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { CampoFecha } from '@/components/comunes/CampoFecha'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { fechaLocalHoy, formatearFecha } from '@/lib/fechas'
import type { Documento } from '@/modelo'
import { useSesion } from '@/sesion/sesion'
import type { DescargaHecha } from './almacenDeDescargas'
import { Arbol, ConstructorDeNivel, Etiqueta, selectClase } from './componentesDeDescarga'
import {
  camposParaCruzar,
  columnaDeTipoDocumental,
  columnasPorDocumento,
  cruzar,
  documentosDelCruce,
  eleccionesIniciales,
  excelEnriquecido,
  leerArchivoDeExcel,
  resumenDelCruce,
  tablaDeFaltantes,
  tablaDesdeTexto,
  universoDeCruce,
  UNIVERSO_COMPLETO,
  type AcotarUniverso,
  type Eleccion,
  type TablaDeExcel,
} from './cruceDeExcel'
import {
  arbolDelPaquete,
  carpetasDelPaquete,
  categoriaDelTipo,
  ESTRUCTURA_INICIAL,
  MAXIMO_DE_NIVELES,
  nombreDelPaquete,
  patronEnTexto,
  rutasDelPaquete,
  subtipoDelTipo,
  type ContextoDeDescarga,
  type EstructuraDeDescarga,
} from './descargaMasiva'
import { DESTINO_INICIAL, faltaParaElDestino, raizDeLaEntrega, rutaEnSharepoint, SI_YA_EXISTE, SITIO_OTRO, SITIOS_DE_SHAREPOINT, type DestinoDeLaEntrega, type SiYaExiste } from './destinoDeLaEntrega'
import { armarPaquete } from './paquete'

type Paso = 1 | 2 | 3 | 4

interface Props {
  documentos: Documento[]
  ctx: ContextoDeDescarga
  alDescargar: (d: DescargaHecha) => void
}

const ESTRUCTURA_DEL_EXCEL: EstructuraDeDescarga = { niveles: [], archivo: ESTRUCTURA_INICIAL.archivo }

/** Baja una tabla como .xlsx (la plantilla y los faltantes). */
async function bajarExcel(filas: (string | number)[][], nombre: string, hoja = 'Hoja1') {
  const XLSX = await import('xlsx')
  const libro = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), hoja)
  const blob = new Blob([XLSX.write(libro, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  bajarBlob(blob, nombre)
}

function bajarBlob(blob: Blob, nombre: string) {
  const enlace = document.createElement('a')
  enlace.href = URL.createObjectURL(blob)
  enlace.download = nombre
  enlace.click()
  setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000)
}

/** «Desde Excel de Auditoría»: carga el Excel del auditor, cruza (BUSCARX) contra el sistema, arma carpetas con sus columnas y baja el .ZIP. */
export function DescargaDesdeExcel({ documentos, ctx, alDescargar }: Props) {
  const { usuario } = useSesion()
  const [paso, setPaso] = useState<Paso>(1)
  const [tabla, setTabla] = useState<TablaDeExcel | null>(null)
  const [nombreArchivo, setNombreArchivo] = useState('')
  const [columna, setColumna] = useState(0)
  const [campo, setCampo] = useState('codigo')
  const [flexible, setFlexible] = useState(true)
  const [acotar, setAcotar] = useState<AcotarUniverso>(UNIVERSO_COMPLETO)
  const [elecciones, setElecciones] = useState<Eleccion[]>([])
  const [estructura, setEstructura] = useState<EstructuraDeDescarga>(ESTRUCTURA_DEL_EXCEL)
  const [conIndice, setConIndice] = useState(true)
  const [conCaratula, setConCaratula] = useState(true)
  const [conEnriquecido, setConEnriquecido] = useState(true)
  const [nombreEscrito, setNombreEscrito] = useState<string | null>(null)
  const [motivo, setMotivo] = useState('')
  const [bajando, setBajando] = useState(false)
  const [ajustes, setAjustes] = useState(false)
  const [destino, setDestino] = useState<DestinoDeLaEntrega>(DESTINO_INICIAL)
  const [resultadoFinal, setResultadoFinal] = useState<{ incluidos: number; total: number } | null>(null)

  const columnasDeTipo = useMemo(() => (acotar.tiposIds.length > 0 ? ctx.tipos.filter((t) => acotar.tiposIds.includes(t.id)).sort((a, b) => subtipoDelTipo(a).localeCompare(subtipoDelTipo(b), 'es')) : [null]), [acotar.tiposIds, ctx.tipos])
  const camposDeCruce = useMemo(() => camposParaCruzar(ctx), [ctx])
  const universo = useMemo(() => universoDeCruce(documentos, acotar, ctx), [documentos, acotar, ctx])
  const columnaDeTipo = useMemo(() => (tabla ? columnaDeTipoDocumental(tabla) : null), [tabla])
  const resultados = useMemo(() => (tabla ? cruzar(tabla, columna, campo, universo, ctx, flexible, columnaDeTipo) : []), [tabla, columna, campo, universo, ctx, flexible, columnaDeTipo])
  const resumen = useMemo(() => resumenDelCruce(resultados), [resultados])
  useEffect(() => setElecciones(eleccionesIniciales(resultados)), [resultados])
  const elegidos = useMemo(() => documentosDelCruce(resultados, elecciones), [resultados, elecciones])
  const documentosElegidos = useMemo(() => elegidos.map((e) => e.documento), [elegidos])
  const columnas = useMemo(() => (tabla ? columnasPorDocumento(tabla, elegidos) : new Map<string, Record<string, string>>()), [tabla, elegidos])
  const rutas = useMemo(() => rutasDelPaquete(documentosElegidos, estructura, ctx, columnas), [documentosElegidos, estructura, ctx, columnas])
  const paquete = nombreEscrito ?? nombreDelPaquete('PEB', fechaLocalHoy())

  const categorias = [...new Set(ctx.tipos.filter((t) => t.visibleEnSelector !== false).map(categoriaDelTipo))].sort((a, b) => a.localeCompare(b, 'es'))
  const tiposDeLaCategoria = ctx.tipos.filter((t) => t.visibleEnSelector !== false && (!acotar.categoria || categoriaDelTipo(t) === acotar.categoria))

  function cargar(nueva: TablaDeExcel, nombre: string) {
    const guess = nueva.columnas.findIndex((c) => /c[oó]d/i.test(c))
    setTabla(nueva)
    setNombreArchivo(nombre)
    setColumna(guess >= 0 ? guess : 0)
    setCampo('codigo')
    setEstructura(ESTRUCTURA_DEL_EXCEL)
    setResultadoFinal(null)
  }

  async function descargar() {
    if (!tabla) return
    setBajando(true)
    try {
      const enSharepoint = destino.tipo === 'sharepoint'
      const r = await armarPaquete(documentosElegidos, rutas, ctx, {
        nombre: paquete,
        motivo,
        quien: usuario.nombre,
        fecha: formatearFecha(fechaLocalHoy()),
        conIndice,
        conCaratula,
        excelEnriquecido: conEnriquecido ? (conPdf) => excelEnriquecido(tabla, resultados, elegidos, rutas, conPdf) : undefined,
      })
      // SharePoint es una maqueta: no hay conexión real; se anota la entrega y no se baja nada.
      if (!enSharepoint) bajarBlob(r.zip, `${paquete}.zip`)
      alDescargar({ id: `d-${Date.now()}`, fecha: new Date().toISOString(), paquete: enSharepoint ? raizDeLaEntrega(destino, paquete) : paquete, motivo, quien: usuario.nombre, total: r.total, incluidos: r.incluidos })
      setResultadoFinal({ incluidos: r.incluidos, total: r.total })
      toast.success(enSharepoint ? 'Entrega guardada en SharePoint (simulado).' : 'Paquete descargado.')
    } catch {
      toast.error('No se pudo armar el paquete. Inténtalo otra vez.')
    } finally {
      setBajando(false)
    }
  }

  const pasos = [
    { n: 1, titulo: 'Carga de Requerimiento', Icono: FileSpreadsheet },
    { n: 2, titulo: 'Validación de Documentos', Icono: GitCompareArrows },
    { n: 3, titulo: 'Carpetas y Renombrado', Icono: FolderTree },
    { n: 4, titulo: destino.tipo === 'sharepoint' ? 'Publicar en SharePoint' : 'Ejecutar Descarga', Icono: destino.tipo === 'sharepoint' ? Cloud : Download },
  ] as const

  return (
    <>
      <ol className="grid gap-3 md:grid-cols-4" aria-label="Pasos">
        {pasos.map(({ n, titulo, Icono }) => (
          <li key={n} className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${paso === n ? 'border-primary/50 bg-primary/5' : 'bg-card'}`}>
            <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${paso === n ? 'bg-primary text-primary-foreground' : paso > n ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>
              {paso > n ? <Check className="size-4" aria-hidden /> : <Icono className="size-4" aria-hidden />}
            </span>
            <span className="min-w-0">
              <span className={`block text-sm font-semibold ${paso === n ? 'text-primary' : ''}`}>
                {n}. {titulo}
              </span>
            </span>
          </li>
        ))}
      </ol>

      {paso === 1 && <DestinoDeLaEntregaBloque destino={destino} setDestino={setDestino} propuesta={paquete} />}

      {paso === 1 && (
        <PasoCargar
          alPlantilla={() => void bajarExcel([['Código de Documento', 'Tipo Documental', 'Descripción', 'Carpeta']], 'Plantilla_Requerimiento_Auditoria.xlsx', 'Requerimiento')}
          tabla={tabla}
          columnaDeTipo={columnaDeTipo}
          tipos={ctx.tipos.filter((t) => t.visibleEnSelector !== false).map((t) => ({ id: t.id, nombre: subtipoDelTipo(t) })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))}
          tiposElegidos={acotar.tiposIds}
          alElegirTipos={(tiposIds) => setAcotar({ ...acotar, tiposIds })}
          nombreArchivo={nombreArchivo}
          alCargar={cargar}
          alContinuar={() => setPaso(2)}
        />
      )}

      {paso === 2 && tabla && (
        <>
          {ajustes && (
          <section className="space-y-4 rounded-xl border bg-card p-4" aria-label="Configuración del cruce">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-semibold">
                <GitCompareArrows className="size-4 text-primary" aria-hidden /> Validación de Documentos: cruce automático (tipo BUSCARX)
              </h2>
              <span className="text-xs text-muted-foreground">
                Universo evaluado: <strong>{universo.length}</strong> documento(s) en SGA
              </span>
            </div>
            <div className="grid items-end gap-3 md:grid-cols-[1fr_auto_1fr]">
              <Etiqueta texto="1. Columna clave en tu Excel de Auditoría">
                <select className={selectClase} value={columna} onChange={(e) => setColumna(Number(e.target.value))}>
                  {tabla.columnas.map((c, i) => (
                    <option key={i} value={i}>
                      Excel: {c}
                    </option>
                  ))}
                </select>
              </Etiqueta>
              <GitCompareArrows className="mb-2 hidden size-5 text-primary md:block" aria-hidden />
              <Etiqueta texto="2. Cruzar contra campo del SGA">
                <select className={selectClase} value={campo} onChange={(e) => setCampo(e.target.value)}>
                  {camposDeCruce.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.etiqueta}
                    </option>
                  ))}
                </select>
              </Etiqueta>
            </div>
            <div className="space-y-3 border-t pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-muted-foreground">Acotar universo de búsqueda en SGA (opcional)</p>
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" className="size-4 accent-primary" checked={flexible} onChange={(e) => setFlexible(e.target.checked)} /> Coincidencia flexible (ignora espacios y ceros a la izquierda)
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <Etiqueta texto="Categoría Documental">
                  <select className={selectClase} value={acotar.categoria} onChange={(e) => setAcotar({ ...acotar, categoria: e.target.value, tipoId: '' })}>
                    <option value="">Todas las Categorías</option>
                    {categorias.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Etiqueta>
                <Etiqueta texto="Tipo Documental">
                  <select className={selectClase} value={acotar.tipoId} onChange={(e) => setAcotar({ ...acotar, tipoId: e.target.value })}>
                    <option value="">Todos los Tipos</option>
                    {tiposDeLaCategoria.map((t) => (
                      <option key={t.id} value={t.id}>
                        {subtipoDelTipo(t)}
                      </option>
                    ))}
                  </select>
                </Etiqueta>
                <Etiqueta texto="Ingreso Desde">
                  <CampoFecha valor={acotar.desde} alCambiar={(v) => setAcotar({ ...acotar, desde: v })} vaciarSiEsInvalida />
                </Etiqueta>
                <Etiqueta texto="Ingreso Hasta">
                  <CampoFecha valor={acotar.hasta} alCambiar={(v) => setAcotar({ ...acotar, hasta: v })} vaciarSiEsInvalida />
                </Etiqueta>
                <label className="flex items-center gap-2 self-end pb-2 text-xs">
                  <input type="checkbox" className="size-4 accent-primary" checked={acotar.soloConcluidos} onChange={(e) => setAcotar({ ...acotar, soloConcluidos: e.target.checked })} /> Solo concluidos
                </label>
              </div>
            </div>
          </section>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tarjeta titulo="Solicitados" valor={resumen.total} clase="border-neutral-900 bg-card" />
            <Tarjeta titulo="Encontrados" valor={resumen.encontrados} clase="bg-card" colorValor="text-emerald-700" Icono={CheckCircle2} />
            <Tarjeta titulo="Múltiples" valor={resumen.multiples} clase="bg-card" colorValor="text-amber-600" Icono={AlertTriangle} />
            <Tarjeta titulo="Faltantes" valor={resumen.noEncontrados} clase={resumen.noEncontrados > 0 ? 'border-red-200 bg-red-50/50' : 'bg-card'} colorValor="text-red-600" Icono={XCircle} />
          </div>

          <section className="overflow-hidden rounded-xl border bg-card" aria-label="Resultado del cruce">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
              <div>
                <h2 className="font-semibold">
                  Documentos Encontrados — <span className="font-mono text-primary">{elegidos.length} archivos únicos</span>
                </h2>
                <p className="text-xs text-muted-foreground">Haz clic en cualquier celda para inspeccionar el documento, excluirlo o elegir entre múltiples coincidencias.</p>
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" aria-expanded={ajustes} onClick={() => setAjustes((v) => !v)}>
                  <SlidersHorizontal aria-hidden /> Ajustes de búsqueda
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-red-200 text-red-700 hover:bg-red-50"
                  disabled={resumen.noEncontrados === 0}
                  onClick={() => {
                    const f = tablaDeFaltantes(tabla, resultados)
                    void bajarExcel([f.columnas, ...f.filas], 'Faltantes_del_Cruce.xlsx', 'Faltantes')
                  }}
                >
                  <Download aria-hidden /> Descargar Faltantes ({resumen.noEncontrados})
                </Button>
              </div>
            </div>
            <div className="max-h-[26rem] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10">
                  <tr className="border-b text-left text-xs font-semibold text-muted-foreground">
                    <th className="bg-amber-50 px-4 py-2.5">#</th>
                    {tabla.columnas.map((c, i) => (
                      <th key={i} className={`bg-amber-50 px-3 py-2.5 ${i === columna ? 'text-foreground' : ''}`}>
                        {c}
                      </th>
                    ))}
                    {columnasDeTipo.map((t) => (
                      <th key={t?.id ?? 'todos'} className="bg-emerald-50 px-3 py-2.5 text-emerald-800">
                        {t ? subtipoDelTipo(t) : 'Documento SGA'}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {resultados.map((r) => {
                    const e = elecciones[r.fila] ?? { incluir: false, documentoId: null }
                    return (
                      <tr key={r.fila}>
                        <td className="px-4 py-3 text-xs text-muted-foreground">{r.fila + 1}</td>
                        {tabla.filas[r.fila]!.map((v, i) => (
                          <td key={i} className="px-3 py-3 font-mono text-xs">
                            {v}
                          </td>
                        ))}
                        {columnasDeTipo.map((t) => {
                          const docs = r.documentos.filter((d) => !t || d.tipoDocumentalId === t.id)
                          const nombre = t ? subtipoDelTipo(t) : 'Sin coincidencia'
                          if (docs.length === 0)
                            return (
                              <td key={t?.id ?? 'todos'} className="px-3 py-2">
                                <div className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
                                  <span className="flex items-center gap-1 font-medium">
                                    <XCircle className="size-3" aria-hidden /> Faltante
                                  </span>
                                  <span className="text-[11px] opacity-80">{nombre}</span>
                                </div>
                              </td>
                            )
                          if (r.estado === 'multiple')
                            return (
                              <td key={t?.id ?? 'todos'} className="px-3 py-2">
                                <select
                                  aria-label={`Elegir el documento de la fila ${r.fila + 1}`}
                                  className="h-9 max-w-64 rounded-md border border-amber-300 bg-amber-50 px-2 text-xs"
                                  value={e.documentoId ?? ''}
                                  onChange={(ev) => setElecciones((l) => l.map((x, i) => (i === r.fila ? { incluir: ev.target.value !== '', documentoId: ev.target.value || null } : x)))}
                                >
                                  <option value="">Elige uno de {r.documentos.length}…</option>
                                  {r.documentos.map((d) => (
                                    <option key={d.id} value={d.id}>
                                      {d.codigoDocumento ?? d.codigoBarras} · {d.titulo}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            )
                          const d = docs[0]!
                          const incluido = e.incluir && e.documentoId === d.id
                          return (
                            <td key={t?.id ?? 'todos'} className="px-3 py-2">
                              <button
                                type="button"
                                aria-pressed={incluido}
                                aria-label={`${incluido ? 'Excluir' : 'Incluir'} el documento de la fila ${r.fila + 1}`}
                                onClick={() => setElecciones((l) => l.map((x, i) => (i === r.fila ? { incluir: !incluido, documentoId: d.id } : x)))}
                                className={`w-full max-w-64 rounded-md border px-2.5 py-1.5 text-left text-xs ${incluido ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-neutral-200 bg-neutral-50 text-neutral-500 line-through'}`}
                              >
                                <span className="flex items-center gap-1 font-mono font-semibold">
                                  <CheckCircle2 className="size-3" aria-hidden /> {d.codigoDocumento ?? d.codigoBarras}
                                </span>
                                <span className="block truncate text-[11px] opacity-80">{incluido ? d.titulo : 'Excluido'}</span>
                              </button>
                            </td>
                          )
                        })}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
          <div className="flex justify-between">
            <Button type="button" variant="outline" onClick={() => setPaso(1)}>
              <ArrowLeft aria-hidden /> Volver al Excel
            </Button>
            <Button type="button" disabled={elegidos.length === 0} onClick={() => setPaso(3)}>
              Siguiente: Carpetas y Renombrado ({elegidos.length}) <ArrowRight aria-hidden />
            </Button>
          </div>
        </>
      )}

      {paso === 3 && tabla && (
        <>
          <section className="space-y-4 rounded-xl border bg-card p-4" aria-label="Paquete">
            <h2 className="flex items-center gap-2 font-semibold">
              <FolderArchive className="size-4 text-primary" aria-hidden /> Identificación del Paquete y Entregables Adicionales
            </h2>
            <div className="grid gap-3 lg:grid-cols-2">
              <Etiqueta texto="Nombre del Paquete (.zip)">
                <Input className="h-10 font-mono text-xs" value={paquete} onChange={(e) => setNombreEscrito(e.target.value)} />
              </Etiqueta>
              <Etiqueta texto="Motivo / Auditoría Solicitante (para trazabilidad)">
                <Input className="h-10" placeholder="Ej. Auditoría Externa Asientos Contables Q4 2026" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
              </Etiqueta>
            </div>
            <div className="flex flex-wrap gap-5 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" className="size-4 accent-primary" checked={conEnriquecido} onChange={(e) => setConEnriquecido(e.target.checked)} /> Incluir tu Excel enriquecido con el resultado del cruce
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="size-4 accent-primary" checked={conIndice} onChange={(e) => setConIndice(e.target.checked)} /> Incluir Índice Maestro en Excel (.xlsx)
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="size-4 accent-primary" checked={conCaratula} onChange={(e) => setConCaratula(e.target.checked)} /> Incluir Carátula / Acta de Entrega (.txt)
              </label>
            </div>
          </section>

          <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
            <div className="space-y-4">
              <section className="flex flex-wrap items-center gap-2 rounded-xl border bg-card px-4 py-3 text-sm" aria-label="Atajos">
                <span className="mr-auto font-medium text-muted-foreground">Atajos rápidos de estructura:</span>
                {tabla.columnas.slice(0, 4).map((c) => (
                  <Button key={c} type="button" size="sm" variant="outline" onClick={() => setEstructura({ ...estructura, niveles: [{ partes: [{ tipo: 'columna', columna: c }], separador: 'guion_bajo' }] })}>
                    Por {c}
                  </Button>
                ))}
                <Button type="button" size="sm" variant="outline" onClick={() => setEstructura({ ...estructura, niveles: ESTRUCTURA_INICIAL.niveles })}>
                  Categoría / Tipo
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setEstructura({ ...estructura, niveles: [] })}>
                  Sin subcarpetas (raíz)
                </Button>
              </section>
              <section className="space-y-3 rounded-xl border bg-card p-4" aria-label="Estructura de carpetas">
                <div>
                  <h2 className="flex items-center gap-2 font-semibold">
                    <FolderTree className="size-4 text-primary" aria-hidden /> Estructura de Carpetas en el .ZIP
                  </h2>
                  <p className="text-xs text-muted-foreground">Combina columnas de tu Excel (XLS), datos del documento (SGA) y texto fijo (T).</p>
                </div>
                {estructura.niveles.map((nivel, i) => (
                  <ConstructorDeNivel
                    key={i}
                    numero={i + 1}
                    titulo={`Carpeta Nivel ${i + 1}${i === 0 ? ' (Principal)' : i === 1 ? ' (Subcarpeta)' : ''}`}
                    nivel={nivel}
                    columnas={tabla.columnas}
                    alCambiar={(n) => setEstructura({ ...estructura, niveles: estructura.niveles.map((x, j) => (j === i ? n : x)) })}
                    alQuitar={() => setEstructura({ ...estructura, niveles: estructura.niveles.filter((_, j) => j !== i) })}
                  />
                ))}
                {estructura.niveles.length < MAXIMO_DE_NIVELES && (
                  <Button type="button" size="sm" onClick={() => setEstructura({ ...estructura, niveles: [...estructura.niveles, { partes: [{ tipo: 'columna', columna: tabla.columnas[0]! }], separador: 'guion_bajo' }] })}>
                    + Agregar Nivel ({estructura.niveles.length}/{MAXIMO_DE_NIVELES})
                  </Button>
                )}
                <ConstructorDeNivel titulo="Nombre del Archivo PDF" nivel={estructura.archivo} columnas={tabla.columnas} alCambiar={(archivo) => setEstructura({ ...estructura, archivo })} />
              </section>
            </div>

            <section className="rounded-xl border bg-card p-4" aria-label="Vista previa">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-semibold">
                  <FolderTree className="size-4 text-primary" aria-hidden /> Vista Previa en Vivo del .ZIP
                </h2>
                <span className="font-mono text-xs text-muted-foreground">{elegidos.length} PDF(s)</span>
              </div>
              <p className="mb-2 rounded-lg border bg-muted/30 p-2 font-mono text-[11px] text-muted-foreground">
                Carpetas: {estructura.niveles.length ? estructura.niveles.map(patronEnTexto).join(' / ') : '(todo en la raíz)'}
                <br />
                Archivo: {patronEnTexto(estructura.archivo)}.pdf
              </p>
              <div className="max-h-96 overflow-auto rounded-lg bg-neutral-900 p-3 font-mono text-xs text-neutral-100">
                <p className="text-emerald-300">{paquete}.zip/</p>
                {conEnriquecido && <p className="pl-3">00_Excel_Enriquecido.xlsx</p>}
                {conIndice && <p className="pl-3">00_Indice_Maestro_Documentos.xlsx</p>}
                {conCaratula && <p className="pl-3">00_Caratula_Entrega_Auditoria.txt</p>}
                <Arbol nodos={arbolDelPaquete(rutas.values())} nivel={1} />
              </div>
              <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
                <span>Carpetas en muestra: {carpetasDelPaquete(rutas.values())}</span>
                <span>Colisiones de nombre se numeran automáticamente (2), (3)…</span>
              </div>
            </section>
          </div>

          <div className="flex justify-between">
            <Button type="button" variant="outline" onClick={() => setPaso(2)}>
              <ArrowLeft aria-hidden /> Volver al Cruce
            </Button>
            <Button
              type="button"
              disabled={elegidos.length === 0 || paquete.trim() === ''}
              onClick={() => {
                setResultadoFinal(null)
                setPaso(4)
              }}
            >
              Continuar a Ejecutar Descarga <ArrowRight aria-hidden />
            </Button>
          </div>
        </>
      )}

      {paso === 4 && tabla && (
        <>
          <section className="space-y-4 rounded-xl border bg-card p-5" aria-label="Resumen">
            <h2 className="flex items-center gap-2 font-semibold">
              <Download className="size-4 text-primary" aria-hidden /> Resumen del paquete
            </h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-5">
              {[
                destino.tipo === 'sharepoint' ? ['Guardar en SharePoint', rutaEnSharepoint(destino, paquete)] : ['Paquete', `${paquete}.zip`],
                ['Filas del Excel', String(tabla.filas.length)],
                ['Documentos', String(elegidos.length)],
                ['Con PDF cargado', String(documentosElegidos.filter((d) => d.pdf).length)],
                ['Sin PDF cargado', String(documentosElegidos.filter((d) => !d.pdf).length)],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg border px-3 py-2">
                  <dt className="text-[11px] text-muted-foreground">{k}</dt>
                  <dd className="mt-0.5 font-medium break-all">{v}</dd>
                </div>
              ))}
            </dl>
            {resumen.noEncontrados + resumen.multiples > 0 && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {tabla.filas.length - elegidos.length} fila(s) del Excel no entran al paquete (no encontradas, sin elegir o repetidas): {conEnriquecido ? 'quedan marcadas en tu Excel enriquecido.' : 'actívalo en el paso 3 para verlas marcadas.'}
              </p>
            )}
            {documentosElegidos.some((d) => !d.pdf) && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {documentosElegidos.filter((d) => !d.pdf).length} documento(s) no tienen PDF cargado en este computador: no entran al .ZIP, pero figuran en los Excel marcados como «No».
              </p>
            )}
            {faltaParaElDestino(destino, paquete) && (
              <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {faltaParaElDestino(destino, paquete)} Se corrige en el paso 1.
              </p>
            )}
            {resultadoFinal && (
              <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                {destino.tipo === 'sharepoint' ? 'Listo (simulado, sin conexión real a SharePoint)' : 'Listo: se descargó el paquete'} con {resultadoFinal.incluidos} de {resultadoFinal.total} PDF. Queda anotado en el Historial.
              </p>
            )}
          </section>
          <div className="flex justify-between">
            <Button type="button" variant="outline" disabled={bajando} onClick={() => setPaso(3)}>
              <ArrowLeft aria-hidden /> Volver a Carpetas y Renombrado
            </Button>
            <Button type="button" disabled={bajando || faltaParaElDestino(destino, paquete) !== null} aria-busy={bajando} onClick={() => void descargar()}>
              <FileText aria-hidden /> {bajando ? 'Armando el paquete…' : destino.tipo === 'sharepoint' ? 'Guardar en SharePoint' : 'Descargar paquete .ZIP'}
            </Button>
          </div>
        </>
      )}
    </>
  )
}

function Tarjeta({ titulo, valor, clase, colorValor = '', Icono }: { titulo: string; valor: number; clase: string; colorValor?: string; Icono?: typeof CheckCircle2 }) {
  return (
    <div className={`flex items-center justify-between rounded-xl border px-4 py-3.5 ${clase}`}>
      <p className={`flex items-center gap-1.5 text-sm ${colorValor || 'text-muted-foreground'}`}>
        {Icono && <Icono className="size-3.5" aria-hidden />} {titulo}
      </p>
      <p className={`font-mono text-2xl font-bold ${colorValor}`}>{valor}</p>
    </div>
  )
}

function PasoCargar({
  alPlantilla,
  tabla,
  columnaDeTipo,
  tipos,
  tiposElegidos,
  alElegirTipos,
  nombreArchivo,
  alCargar,
  alContinuar,
}: {
  alPlantilla: () => void
  tabla: TablaDeExcel | null
  columnaDeTipo: number | null
  tipos: { id: string; nombre: string }[]
  tiposElegidos: string[]
  alElegirTipos: (ids: string[]) => void
  nombreArchivo: string
  alCargar: (t: TablaDeExcel, nombre: string) => void
  alContinuar: () => void
}) {
  const [via, setVia] = useState<'archivo' | 'pegar'>('archivo')
  const [pegado, setPegado] = useState('')
  const [leyendo, setLeyendo] = useState(false)
  const [arrastrando, setArrastrando] = useState(false)
  const entrada = useRef<HTMLInputElement>(null)

  async function recibir(archivo: File | undefined) {
    if (!archivo) return
    if (!/\.(xlsx|xls|csv)$/i.test(archivo.name)) {
      toast.error('Usa un archivo .xlsx, .xls o .csv.')
      return
    }
    setLeyendo(true)
    try {
      alCargar(await leerArchivoDeExcel(archivo), archivo.name)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo leer el archivo.')
    } finally {
      setLeyendo(false)
    }
  }

  return (
    <>
      <section className="overflow-hidden rounded-xl border bg-card" aria-label="Cargar Excel">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          <h2 className="flex items-center gap-2 font-semibold">
            <FileSpreadsheet className="size-4 text-primary" aria-hidden /> 2. Cargar Matriz de Requerimiento de Auditoría
          </h2>
          <Button type="button" variant="outline" size="sm" onClick={alPlantilla}>
            <Download aria-hidden /> Descargar Plantilla Excel (.xlsx)
          </Button>
        </div>
        <div className="space-y-4 p-4">
          <div role="tablist" aria-label="Cómo cargar" className="inline-flex gap-1 rounded-lg border bg-muted/40 p-1 text-sm">
            {(
              [
                ['archivo', 'Subir archivo (.xlsx, .xls, .csv)', Upload],
                ['pegar', 'Pegar tabla directo desde Excel (Ctrl+V)', FileSpreadsheet],
              ] as const
            ).map(([id, texto, Icono]) => (
              <button key={id} type="button" role="tab" aria-selected={via === id} onClick={() => setVia(id)} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${via === id ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground'}`}>
                <Icono className="size-3.5" aria-hidden /> {texto}
              </button>
            ))}
          </div>

          {via === 'archivo' ? (
            <div
              role="button"
              tabIndex={0}
              aria-label="Soltar o elegir el Excel"
              onClick={() => entrada.current?.click()}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && entrada.current?.click()}
              onDragOver={(e) => {
                e.preventDefault()
                setArrastrando(true)
              }}
              onDragLeave={() => setArrastrando(false)}
              onDrop={(e) => {
                e.preventDefault()
                setArrastrando(false)
                void recibir(e.dataTransfer.files[0])
              }}
              className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center ${arrastrando ? 'border-primary bg-primary/10' : 'border-primary/30 bg-primary/5'}`}
            >
              <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Upload className="size-5" aria-hidden />
              </span>
              <p className="font-semibold">{leyendo ? 'Leyendo el archivo…' : 'Arrastra tu archivo Excel aquí o haz clic para seleccionarlo'}</p>
              <p className="max-w-xl text-xs text-muted-foreground">
                Formatos admitidos: <strong>.xlsx</strong>, <strong>.xls</strong>, <strong>.csv</strong>. Los tipos documentales deben escribirse con su nombre oficial exacto del SGA. La primera fila debe tener los encabezados.
              </p>
              <input ref={entrada} type="file" accept=".xlsx,.xls,.csv" className="hidden" aria-label="Archivo de Excel" onChange={(e) => void recibir(e.target.files?.[0]).then(() => (e.target.value = ''))} />
            </div>
          ) : (
            <div className="space-y-2">
              <Textarea rows={6} className="font-mono text-xs" aria-label="Tabla pegada desde Excel" placeholder="Copia las celdas en Excel (con los encabezados en la primera fila) y pégalas aquí con Ctrl+V." value={pegado} onChange={(e) => setPegado(e.target.value)} />
              <Button
                type="button"
                size="sm"
                disabled={pegado.trim() === ''}
                onClick={() => {
                  const t = tablaDesdeTexto(pegado)
                  if (!t || t.filas.length === 0) toast.error('No se encontraron filas. La primera fila debe tener los encabezados.')
                  else alCargar(t, 'Tabla pegada')
                }}
              >
                Usar esta tabla
              </Button>
            </div>
          )}
        </div>
      </section>

      {tabla && (
        <section className="overflow-hidden rounded-xl border bg-card" aria-label="Matriz cargada">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
            <div>
              <h2 className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="size-4 text-primary" aria-hidden /> Matriz cargada: {nombreArchivo}
              </h2>
              <p className="text-xs text-muted-foreground">
                {tabla.filas.length} fila(s) · {tabla.columnas.length - (columnaDeTipo === null ? 0 : 1)} campo(s) de búsqueda · {columnaDeTipo === null ? 0 : 1} columna(s) de tipo documental
              </p>
            </div>
            <Button type="button" onClick={alContinuar}>
              Ejecutar Búsqueda Multi-Tipo <ArrowRight aria-hidden />
            </Button>
          </div>
          <div className="space-y-2 border-b px-4 py-3 text-sm">
            {columnaDeTipo === null ? (
              <>
                <p className="font-medium">Tu Excel no incluye columnas de Tipo Documental — Selecciona los Tipos Documentales a buscar para cada fila:</p>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Tipos documentales a buscar">
                  {tipos.map((t) => {
                    const marcado = tiposElegidos.includes(t.id)
                    return (
                      <button
                        key={t.id}
                        type="button"
                        aria-pressed={marcado}
                        onClick={() => alElegirTipos(marcado ? tiposElegidos.filter((x) => x !== t.id) : [...tiposElegidos, t.id])}
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${marcado ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:border-primary/40'}`}
                      >
                        {t.nombre}
                      </button>
                    )
                  })}
                </div>
                <p className="text-xs text-muted-foreground">Si no marcas ninguno, se busca en todos los tipos.</p>
              </>
            ) : (
              <p className="font-medium">Tu Excel incluye la columna «{tabla.columnas[columnaDeTipo]}»: cada fila se busca solo en su tipo documental.</p>
            )}
          </div>
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-card">
                <tr className="border-b bg-amber-50 text-left text-xs font-semibold text-muted-foreground">
                  <th className="px-4 py-2">#</th>
                  {tabla.columnas.map((c) => (
                    <th key={c} className="px-2 py-2">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {tabla.filas.slice(0, 100).map((f, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2 text-xs text-muted-foreground">{i + 1}</td>
                    {f.map((v, j) => (
                      <td key={j} className="px-2 py-2 font-mono text-xs">
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {tabla.filas.length > 100 && <p className="px-4 py-2 text-center text-xs text-muted-foreground">Se muestran las primeras 100 de {tabla.filas.length} filas.</p>}
          </div>
        </section>
      )}
    </>
  )
}

/** Bloque «1. ¿Cómo deseas recibir los documentos?»: .ZIP o, sin comprimir, una carpeta de SharePoint (maqueta). */
function DestinoDeLaEntregaBloque({ destino, setDestino, propuesta }: { destino: DestinoDeLaEntrega; setDestino: (d: DestinoDeLaEntrega) => void; propuesta: string }) {
  const falta = faltaParaElDestino(destino, propuesta)
  const cambiar = (parte: Partial<DestinoDeLaEntrega>) => setDestino({ ...destino, ...parte })
  return (
    <section className="overflow-hidden rounded-xl border bg-card" aria-label="Cómo recibir los documentos">
      <div className="border-b px-5 py-4">
        <h2 className="font-semibold">1. ¿Cómo deseas recibir los documentos?</h2>
        <p className="text-sm text-muted-foreground">
          Elige si deseas descargar un archivo comprimido <span className="font-mono">.ZIP</span> o guardar directamente todas las carpetas y archivos sin comprimir en <strong className="text-foreground">SharePoint</strong>.
        </p>
      </div>
      <div className="grid gap-4 p-5 md:grid-cols-2" role="radiogroup" aria-label="Cómo recibir los documentos">
        {(
          [
            ['zip', 'Descargar paquete comprimido (.ZIP)', FolderArchive],
            ['sharepoint', 'Guardar en SharePoint (sin comprimir)', Cloud],
          ] as const
        ).map(([id, texto, Icono]) => {
          const activo = destino.tipo === id
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={activo}
              onClick={() => cambiar({ tipo: id })}
              className={`flex items-center gap-4 rounded-xl border-2 px-4 py-5 text-left transition-colors ${activo ? 'border-primary bg-primary/5' : 'bg-card hover:border-primary/30'}`}
            >
              <span className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${activo ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                <Icono className="size-5" aria-hidden />
              </span>
              <span className="flex-1 font-semibold">{texto}</span>
              {activo && <span className="rounded bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">Seleccionado</span>}
            </button>
          )
        })}
      </div>

      {destino.tipo === 'sharepoint' && (
        <div className="grid gap-4 border-t px-5 py-5 md:grid-cols-2" aria-label="Destino en SharePoint">
          <Etiqueta texto="Sitio / Biblioteca en SharePoint">
            <select aria-label="Sitio o biblioteca en SharePoint" className={selectClase} value={destino.sitio} onChange={(e) => cambiar({ sitio: e.target.value })}>
              {SITIOS_DE_SHAREPOINT.map((sitio) => (
                <option key={sitio} value={sitio}>
                  {sitio}
                </option>
              ))}
            </select>
          </Etiqueta>
          {destino.sitio === SITIO_OTRO && (
            <Etiqueta texto="Dirección (URL) de la carpeta en SharePoint">
              <Input aria-label="Dirección de la carpeta en SharePoint" placeholder="https://…sharepoint.com/sites/…" value={destino.url} onChange={(e) => cambiar({ url: e.target.value })} />
            </Etiqueta>
          )}
          <Etiqueta texto="Carpeta raíz de esta entrega">
            <Input aria-label="Carpeta raíz de esta entrega" placeholder={propuesta} value={destino.raiz} onChange={(e) => cambiar({ raiz: e.target.value })} />
          </Etiqueta>
          <Etiqueta texto="Si ya existe el archivo">
            <select aria-label="Si ya existe el archivo" className={selectClase} value={destino.siYaExiste} onChange={(e) => cambiar({ siYaExiste: e.target.value as SiYaExiste })}>
              {SI_YA_EXISTE.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </Etiqueta>
          {falta && (
            <p role="alert" className="text-sm text-amber-800 md:col-span-2">
              {falta}
            </p>
          )}
          <p className="text-xs text-muted-foreground md:col-span-2">Por ahora es una maqueta: no hay conexión real con SharePoint, la entrega solo queda anotada en el Historial.</p>
        </div>
      )}
    </section>
  )
}
