import { ArrowLeft, ArrowRight, Bookmark, Check, Download, FileSpreadsheet, FileText, FolderArchive, FolderTree, Filter, History, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { CampoFecha } from '@/components/comunes/CampoFecha'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useConsulta } from '@/hooks/useConsulta'
import { fechaLocalHoy, formatearFecha } from '@/lib/fechas'
import { ordenarComoArbol, rutaGerencia } from '@/lib/gerencias'
import type { Documento } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'
import { anotarDescarga, guardarPlantillas, leerHistorial, leerPlantillas, type DescargaHecha, type PlantillaDeDescarga } from './almacenDeDescargas'
import {
  arbolDelPaquete,
  ATAJOS_DE_ESTRUCTURA,
  CAMPOS_DE_NOMBRE,
  categoriaDelTipo,
  ESTRUCTURA_INICIAL,
  ETIQUETA_DE_ETAPA,
  carpetasDelPaquete,
  folios,
  FILTROS_VACIOS,
  filtrarParaDescarga,
  MAXIMO_DE_NIVELES,
  nombreDelPaquete,
  patronEnTexto,
  rutasDelPaquete,
  SEPARADORES,
  subtipoDelTipo,
  valorDelCampo,
  type CampoDeNombre,
  type ContextoDeDescarga,
  type EstructuraDeDescarga,
  type FiltrosDeDescarga,
  type IdSeparador,
  type NivelDeCarpeta,
  type NodoDeArbol,
} from './descargaMasiva'
import { armarPaquete } from './paquete'

type Pestana = 'nueva' | 'plantillas' | 'historial'
type Paso = 1 | 2 | 3

const selectClase = 'h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** «Descarga Masiva»: elige documentos con filtros, arma carpetas y nombres, y baja todo en un .ZIP con su índice en Excel. */
export function PantallaDescargaMasiva() {
  const { gerencias, tiposDocumentales } = useDatosComunes()
  const consulta = useConsulta(async () => {
    const [documentos, carpetas, solicitudes, cajas] = await Promise.all([listarTodo(servicios.documentos), listarTodo(servicios.carpetas), listarTodo(servicios.solicitudes), listarTodo(servicios.cajas)])
    return { documentos, carpetas, solicitudes, cajas }
  }, 'descarga-masiva')
  const [pestana, setPestana] = useState<Pestana>('nueva')
  const [paso, setPaso] = useState<Paso>(1)
  const [plantillas, setPlantillas] = useState<PlantillaDeDescarga[]>(() => leerPlantillas())
  const [historial, setHistorial] = useState<DescargaHecha[]>(() => leerHistorial())
  const [estructura, setEstructura] = useState<EstructuraDeDescarga>(ESTRUCTURA_INICIAL)
  const [conIndice, setConIndice] = useState(true)
  const [conCaratula, setConCaratula] = useState(true)
  const [cuantos, setCuantos] = useState(0)

  const ctx: ContextoDeDescarga = useMemo(
    () => ({ gerencias, tipos: tiposDocumentales, carpetas: consulta.datos?.carpetas ?? [], solicitudes: consulta.datos?.solicitudes ?? [], cajas: consulta.datos?.cajas ?? [] }),
    [gerencias, tiposDocumentales, consulta.datos],
  )

  const usarPlantilla = (p: PlantillaDeDescarga) => {
    setEstructura(p.estructura)
    setConIndice(p.conIndice)
    setConCaratula(p.conCaratula)
    setPestana('nueva')
    setPaso(1)
    toast.success(`Plantilla «${p.nombre}» aplicada.`)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
            Descarga Masiva
          </h1>
          <p className="text-sm text-muted-foreground">Cruce automático desde Excel de auditoría, organización libre en carpetas, renombrado masivo y descarga en paquete .ZIP sin macros externas.</p>
        </div>
        <div role="tablist" aria-label="Descarga Masiva" className="flex gap-1 rounded-lg border bg-card p-1 text-sm">
          {(
            [
              ['nueva', 'Nueva Descarga', Download, ''],
              ['plantillas', 'Plantillas', Bookmark, ` (${plantillas.length})`],
              ['historial', 'Historial', History, ` (${historial.length})`],
            ] as const
          ).map(([id, texto, Icono, cuenta]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={pestana === id}
              onClick={() => setPestana(id)}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${pestana === id ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground'}`}
            >
              <Icono className="size-3.5" aria-hidden />
              {texto}
              {cuenta}
            </button>
          ))}
        </div>
      </div>

      {pestana === 'plantillas' && (
        <section className="rounded-xl border bg-card" aria-label="Plantillas">
          {plantillas.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">Todavía no hay plantillas. Se guardan en el paso 2, con «Guardar esta configuración como Plantilla».</p>
          ) : (
            <ul className="divide-y">
              {plantillas.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="font-medium">{p.nombre}</p>
                    <p className="truncate font-mono text-xs text-muted-foreground">{[...p.estructura.niveles.map(patronEnTexto), `${patronEnTexto(p.estructura.archivo)}.pdf`].join(' / ')}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button type="button" size="sm" onClick={() => usarPlantilla(p)}>
                      Usar
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Eliminar la plantilla ${p.nombre}`}
                      onClick={() => {
                        const resto = plantillas.filter((x) => x.id !== p.id)
                        guardarPlantillas(resto)
                        setPlantillas(resto)
                      }}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {pestana === 'historial' && (
        <section className="overflow-hidden rounded-xl border bg-card" aria-label="Historial">
          {historial.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">Todavía no se ha descargado ningún paquete.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                  <th className="px-4 py-2.5">Fecha</th>
                  <th className="px-4 py-2.5">Paquete</th>
                  <th className="px-4 py-2.5">Motivo</th>
                  <th className="px-4 py-2.5">Preparó</th>
                  <th className="px-4 py-2.5 text-right">PDF incluidos</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {historial.map((h) => (
                  <tr key={h.id}>
                    <td className="px-4 py-2.5 whitespace-nowrap">{formatearFecha(h.fecha.slice(0, 10))}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{h.paquete}.zip</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{h.motivo || '—'}</td>
                    <td className="px-4 py-2.5">{h.quien}</td>
                    <td className="px-4 py-2.5 text-right">
                      {h.incluidos} de {h.total}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {pestana === 'nueva' && (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="flex items-start gap-3 rounded-xl border bg-card p-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <FileSpreadsheet className="size-5" aria-hidden />
              </span>
              <div>
                <p className="font-semibold">
                  Desde Excel de Auditoría <span className="ml-1 rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary">Reemplaza Macros</span> <span className="ml-1 rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">Próximamente</span>
                </p>
                <p className="text-sm text-muted-foreground">Sube o pega el Excel del auditor, haz cruce tipo BUSCARX contra el SGA, arma carpetas y renombra PDFs usando tus propias columnas.</p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-primary/50 bg-primary/5 p-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Filter className="size-5" aria-hidden />
              </span>
              <div>
                <p className="font-semibold">Por Filtros del Repositorio</p>
                <p className="text-sm text-muted-foreground">Selecciona documentos directamente por Gerencia, Categoría, Tipo Documental, Carpeta de Proceso, fechas o lista de códigos.</p>
              </div>
            </div>
          </div>

          <ol className="grid gap-3 md:grid-cols-3" aria-label="Pasos">
            {(
              [
                [1, 'Qué descargar', Filter, `${cuantos} documento(s) seleccionado(s)`],
                [2, 'Carpetas y Nombres', FolderTree, 'Constructor libre de carpetas y PDF'],
                [3, 'Ejecutar Descarga', Download, 'Paquete .ZIP + Índice Excel'],
              ] as const
            ).map(([n, titulo, Icono, ayuda]) => (
              <li key={n} className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${paso === n ? 'border-primary/50 bg-primary/5' : 'bg-card'}`}>
                <span className={`flex size-8 items-center justify-center rounded-lg ${paso === n ? 'bg-primary text-primary-foreground' : paso > n ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>
                  {paso > n ? <Check className="size-4" aria-hidden /> : <Icono className="size-4" aria-hidden />}
                </span>
                <span className="min-w-0">
                  <span className={`block text-sm font-semibold ${paso === n ? 'text-primary' : ''}`}>
                    {n}. {titulo}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">{ayuda}</span>
                </span>
              </li>
            ))}
          </ol>

          <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
            {({ documentos }) => (
              <NuevaDescarga
                documentos={documentos}
                ctx={ctx}
                paso={paso}
                setPaso={setPaso}
                estructura={estructura}
                setEstructura={setEstructura}
                conIndice={conIndice}
                setConIndice={setConIndice}
                conCaratula={conCaratula}
                setConCaratula={setConCaratula}
                alGuardarPlantilla={(nombre) => {
                  const nueva = [...plantillas, { id: `pl-${Date.now()}`, nombre, estructura, conIndice, conCaratula }]
                  guardarPlantillas(nueva)
                  setPlantillas(nueva)
                  toast.success(`Plantilla «${nombre}» guardada.`)
                }}
                alCambiarCuantos={setCuantos}
                alDescargar={(d) => {
                  anotarDescarga(d)
                  setHistorial(leerHistorial())
                }}
              />
            )}
          </EstadoBloque>
        </>
      )}
    </div>
  )
}

interface PropsNueva {
  documentos: Documento[]
  ctx: ContextoDeDescarga
  paso: Paso
  setPaso: (p: Paso) => void
  estructura: EstructuraDeDescarga
  setEstructura: (e: EstructuraDeDescarga) => void
  conIndice: boolean
  setConIndice: (v: boolean) => void
  conCaratula: boolean
  setConCaratula: (v: boolean) => void
  alGuardarPlantilla: (nombre: string) => void
  alDescargar: (d: DescargaHecha) => void
  alCambiarCuantos: (n: number) => void
}

function NuevaDescarga({ documentos, ctx, paso, setPaso, estructura, setEstructura, conIndice, setConIndice, conCaratula, setConCaratula, alGuardarPlantilla, alDescargar, alCambiarCuantos }: PropsNueva) {
  const { usuario } = useSesion()
  const [filtros, setFiltros] = useState<FiltrosDeDescarga>(FILTROS_VACIOS)
  const [quitados, setQuitados] = useState<Set<string>>(new Set())
  const [nombreEscrito, setNombreEscrito] = useState<string | null>(null)
  const [motivo, setMotivo] = useState('')
  const [bajando, setBajando] = useState(false)
  const [resultado, setResultado] = useState<{ incluidos: number; total: number } | null>(null)

  const paquete = nombreEscrito ?? nombreDelPaquete(filtros.gerenciaId ? rutaGerencia(filtros.gerenciaId, ctx.gerencias) : 'PEB', fechaLocalHoy())
  const encontrados = useMemo(() => filtrarParaDescarga(documentos, filtros, ctx), [documentos, filtros, ctx])
  const elegidos = useMemo(() => encontrados.filter((d) => !quitados.has(d.id)), [encontrados, quitados])
  useEffect(() => alCambiarCuantos(elegidos.length), [elegidos.length, alCambiarCuantos])
  const rutas = useMemo(() => rutasDelPaquete(elegidos, estructura, ctx), [elegidos, estructura, ctx])
  const cambiar = (c: Partial<FiltrosDeDescarga>) => {
    setFiltros({ ...filtros, ...c })
    setQuitados(new Set())
  }
  const ofrecidos = ctx.tipos.filter((t) => t.visibleEnSelector !== false)
  const categorias = [...new Set(ofrecidos.map(categoriaDelTipo))].sort((a, b) => a.localeCompare(b, 'es'))
  const tipos = ofrecidos.filter((t) => !filtros.categoria || categoriaDelTipo(t) === filtros.categoria)
  const todosMarcados = encontrados.length > 0 && elegidos.length === encontrados.length

  async function descargar() {
    setBajando(true)
    try {
      const r = await armarPaquete(elegidos, rutas, ctx, { nombre: paquete, motivo, quien: usuario.nombre, fecha: formatearFecha(fechaLocalHoy()), conIndice, conCaratula })
      const enlace = document.createElement('a')
      enlace.href = URL.createObjectURL(r.zip)
      enlace.download = `${paquete}.zip`
      enlace.click()
      setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000)
      alDescargar({ id: `d-${Date.now()}`, fecha: new Date().toISOString(), paquete, motivo, quien: usuario.nombre, total: r.total, incluidos: r.incluidos })
      setResultado({ incluidos: r.incluidos, total: r.total })
      toast.success('Paquete descargado.')
    } catch {
      toast.error('No se pudo armar el paquete. Inténtalo otra vez.')
    } finally {
      setBajando(false)
    }
  }

  if (paso === 1) {
    return (
      <>
        <section className="space-y-4 rounded-xl border bg-card p-4" aria-label="Criterios de selección">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold">
              <Filter className="size-4 text-primary" aria-hidden /> Criterios de Selección Documental
            </h2>
            <Button type="button" variant="ghost" size="sm" onClick={() => cambiar(FILTROS_VACIOS)}>
              <RotateCcw aria-hidden /> Limpiar filtros
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Etiqueta texto="Gerencia Propietaria">
              <select className={selectClase} value={filtros.gerenciaId} onChange={(e) => cambiar({ gerenciaId: e.target.value })}>
                <option value="">Todas las Gerencias (PEB)</option>
                {ordenarComoArbol(ctx.gerencias).map((g) => (
                  <option key={g.id} value={g.id}>
                    {rutaGerencia(g.id, ctx.gerencias)} · {g.nombre}
                  </option>
                ))}
              </select>
            </Etiqueta>
            <Etiqueta texto="Categoría Documental">
              <select className={selectClase} value={filtros.categoria} onChange={(e) => cambiar({ categoria: e.target.value, tipoId: '' })}>
                <option value="">Todas las Categorías</option>
                {categorias.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Etiqueta>
            <Etiqueta texto="Tipo Documental">
              <select className={selectClase} value={filtros.tipoId} onChange={(e) => cambiar({ tipoId: e.target.value })}>
                <option value="">Todos los Tipos Documentales</option>
                {tipos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {subtipoDelTipo(t)}
                  </option>
                ))}
              </select>
            </Etiqueta>
            <Etiqueta texto="Carpeta de Proceso">
              <select className={selectClase} value={filtros.carpetaId} onChange={(e) => cambiar({ carpetaId: e.target.value })}>
                <option value="">Todas (con o sin carpeta)</option>
                <option value="sin">Solo sin carpeta</option>
                {ctx.carpetas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.codigo} · {c.nombre}
                  </option>
                ))}
              </select>
            </Etiqueta>
            <Etiqueta texto="Fecha de Ingreso (Desde)">
              <CampoFecha valor={filtros.desde} alCambiar={(v) => cambiar({ desde: v })} vaciarSiEsInvalida />
            </Etiqueta>
            <Etiqueta texto="Fecha de Ingreso (Hasta)">
              <CampoFecha valor={filtros.hasta} alCambiar={(v) => cambiar({ hasta: v })} vaciarSiEsInvalida />
            </Etiqueta>
            <Etiqueta texto="Origen">
              <select className={selectClase} value={filtros.origen} onChange={(e) => cambiar({ origen: e.target.value as FiltrosDeDescarga['origen'] })}>
                <option value="">Todos (Físico y Digital)</option>
                <option value="fisico">Físico</option>
                <option value="digital">Digital</option>
              </select>
            </Etiqueta>
            <Etiqueta texto="Estado en Repositorio">
              <select className={selectClase} value={filtros.estado} onChange={(e) => cambiar({ estado: e.target.value as FiltrosDeDescarga['estado'] })}>
                <option value="">Todos los documentos</option>
                {(['ingreso', 'procesamiento', 'calidad', 'digitalizacion', 'archivo'] as const).map((e) => (
                  <option key={e} value={e}>
                    En {ETIQUETA_DE_ETAPA[e]}
                  </option>
                ))}
                <option value="con_pdf">Con PDF cargado</option>
                <option value="sin_pdf">Sin PDF cargado</option>
              </select>
            </Etiqueta>
          </div>
          <div className="grid gap-3 border-t pt-4 lg:grid-cols-2">
            <Etiqueta texto="Lista rápida de Códigos de Documento o Solicitud (opcional)">
              <Textarea rows={2} className="font-mono text-xs" placeholder="Pegue códigos separados por coma o salto de línea. Ej: 00000465, 00002219..." value={filtros.codigos} onChange={(e) => cambiar({ codigos: e.target.value })} />
            </Etiqueta>
            <Etiqueta texto="Búsqueda por Palabras Clave">
              <Input className="h-10" placeholder="Descripción, caja, solicitante o tipo documental..." value={filtros.texto} onChange={(e) => cambiar({ texto: e.target.value })} />
            </Etiqueta>
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border bg-card" aria-label="Documentos a incluir">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
            <h2 className="font-semibold">
              Documentos a Incluir: <span className="text-primary">{elegidos.length}</span> <span className="text-sm font-normal text-muted-foreground">de {encontrados.length} encontrados ({folios(encontrados).toLocaleString('es')} folios)</span>
            </h2>
            <Button type="button" disabled={elegidos.length === 0} onClick={() => setPaso(2)}>
              Configurar Carpetas y Nombres <ArrowRight aria-hidden />
            </Button>
          </div>
          <div className="max-h-[22rem] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-card">
              <tr className="border-b bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                <th className="w-10 px-4 py-2.5">
                  <input type="checkbox" aria-label="Marcar o quitar todos" className="size-4 accent-primary" checked={todosMarcados} onChange={() => setQuitados(todosMarcados ? new Set(encontrados.map((d) => d.id)) : new Set())} />
                </th>
                <th className="px-2 py-2.5">Cód. Documento</th>
                <th className="px-2 py-2.5">Descripción</th>
                <th className="px-2 py-2.5">Tipo Documental</th>
                <th className="px-2 py-2.5">Gerencia</th>
                <th className="px-2 py-2.5">Origen</th>
                <th className="px-2 py-2.5">Etapa</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {encontrados.map((d) => (
                <tr key={d.id}>
                  <td className="px-4 py-2">
                    <input
                      type="checkbox"
                      aria-label={`Incluir ${valorDelCampo('codigo', d, ctx)}`}
                      className="size-4 accent-primary"
                      checked={!quitados.has(d.id)}
                      onChange={() =>
                        setQuitados((q) => {
                          const n = new Set(q)
                          if (n.has(d.id)) n.delete(d.id)
                          else n.add(d.id)
                          return n
                        })
                      }
                    />
                  </td>
                  <td className="px-2 py-2 font-mono text-xs font-semibold text-primary">{valorDelCampo('codigo', d, ctx)}</td>
                  <td className="max-w-xs truncate px-2 py-2">{d.titulo}</td>
                  <td className="px-2 py-2 text-muted-foreground">
                    {valorDelCampo('categoria', d, ctx)} · {valorDelCampo('tipo', d, ctx)}
                  </td>
                  <td className="px-2 py-2 font-mono text-xs">{rutaGerencia(d.gerenciaId, ctx.gerencias)}</td>
                  <td className={`px-2 py-2 text-xs font-medium ${d.formato === 'digital' ? 'text-sky-700' : 'text-muted-foreground'}`}>{valorDelCampo('origen', d, ctx)}</td>
                  <td className="px-2 py-2 text-xs">{valorDelCampo('etapa', d, ctx)}</td>
                </tr>
              ))}
              {encontrados.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                    Ningún documento cumple los filtros.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </section>
      </>
    )
  }

  if (paso === 2) {
    const arbol = arbolDelPaquete(rutas.values())
    return (
      <>
        <section className="space-y-4 rounded-xl border bg-card p-4" aria-label="Paquete">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-semibold">
              <FolderArchive className="size-4 text-primary" aria-hidden /> Identificación del Paquete y Entregables Adicionales
            </h2>
            <BotonDePlantilla alGuardar={alGuardarPlantilla} />
          </div>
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
              {ATAJOS_DE_ESTRUCTURA.map((a) => (
                <Button key={a.etiqueta} type="button" size="sm" variant="outline" onClick={() => setEstructura({ ...estructura, niveles: a.niveles })}>
                  {a.etiqueta}
                </Button>
              ))}
            </section>
            <section className="space-y-3 rounded-xl border bg-card p-4" aria-label="Estructura de carpetas">
              <div>
                <h2 className="flex items-center gap-2 font-semibold">
                  <FolderTree className="size-4 text-primary" aria-hidden /> Estructura de Carpetas en el .ZIP
                </h2>
                <p className="text-xs text-muted-foreground">Agrega los niveles de subcarpetas combinando datos del documento con texto fijo.</p>
              </div>
              {estructura.niveles.map((nivel, i) => (
                <ConstructorDeNivel
                  key={i}
                  numero={i + 1}
                  titulo={`Carpeta Nivel ${i + 1}${i === 0 ? ' (Principal)' : i === 1 ? ' (Subcarpeta)' : ''}`}
                  nivel={nivel}
                  alCambiar={(n) => setEstructura({ ...estructura, niveles: estructura.niveles.map((x, j) => (j === i ? n : x)) })}
                  alQuitar={() => setEstructura({ ...estructura, niveles: estructura.niveles.filter((_, j) => j !== i) })}
                />
              ))}
              {estructura.niveles.length < MAXIMO_DE_NIVELES && (
                <Button type="button" size="sm" onClick={() => setEstructura({ ...estructura, niveles: [...estructura.niveles, { partes: [{ tipo: 'campo', campo: 'gerencia' }], separador: 'guion_bajo' }] })}>
                  <Plus aria-hidden /> Agregar Nivel ({estructura.niveles.length}/{MAXIMO_DE_NIVELES})
                </Button>
              )}
              <ConstructorDeNivel titulo="Nombre del Archivo PDF" nivel={estructura.archivo} alCambiar={(archivo) => setEstructura({ ...estructura, archivo })} />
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
              {conIndice && <p className="pl-3">00_Indice_Maestro_Documentos.xlsx</p>}
              {conCaratula && <p className="pl-3">00_Caratula_Entrega_Auditoria.txt</p>}
              <Arbol nodos={arbol} nivel={1} />
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
              <span>Carpetas en muestra: {carpetasDelPaquete(rutas.values())}</span>
              <span>Colisiones de nombre se numeran automáticamente (2), (3)…</span>
            </div>
          </section>
        </div>

        <div className="flex justify-between">
          <Button type="button" variant="outline" onClick={() => setPaso(1)}>
            <ArrowLeft aria-hidden /> Volver a Qué descargar
          </Button>
          <Button
            type="button"
            disabled={elegidos.length === 0 || paquete.trim() === ''}
            onClick={() => {
              setResultado(null)
              setPaso(3)
            }}
          >
            Continuar a Ejecutar Descarga <ArrowRight aria-hidden />
          </Button>
        </div>
      </>
    )
  }

  const sinPdf = elegidos.filter((d) => !d.pdf).length
  return (
    <>
      <section className="space-y-4 rounded-xl border bg-card p-5" aria-label="Resumen">
        <h2 className="flex items-center gap-2 font-semibold">
          <Download className="size-4 text-primary" aria-hidden /> Resumen del paquete
        </h2>
        <dl className="grid gap-3 text-sm sm:grid-cols-4">
          {[
            ['Paquete', `${paquete}.zip`],
            ['Documentos', String(elegidos.length)],
            ['Con PDF cargado', String(elegidos.length - sinPdf)],
            ['Sin PDF cargado', String(sinPdf)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg border px-3 py-2">
              <dt className="text-[11px] text-muted-foreground">{k}</dt>
              <dd className="mt-0.5 font-medium break-all">{v}</dd>
            </div>
          ))}
        </dl>
        {sinPdf > 0 && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {sinPdf} {sinPdf === 1 ? 'documento no tiene' : 'documentos no tienen'} PDF cargado en este computador: {conIndice ? 'no entran al .ZIP, pero figuran en el índice marcados como «No».' : 'no entran al .ZIP.'}
          </p>
        )}
        {resultado && (
          <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            Listo: se descargó el paquete con {resultado.incluidos} de {resultado.total} PDF. Queda anotado en el Historial.
          </p>
        )}
      </section>
      <div className="flex justify-between">
        <Button type="button" variant="outline" disabled={bajando} onClick={() => setPaso(2)}>
          <ArrowLeft aria-hidden /> Volver a Carpetas y Nombres
        </Button>
        <Button type="button" disabled={bajando} aria-busy={bajando} onClick={() => void descargar()}>
          <FileText aria-hidden /> {bajando ? 'Armando el paquete…' : 'Descargar paquete .ZIP'}
        </Button>
      </div>
    </>
  )
}

function Etiqueta({ texto, children }: { texto: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1 text-xs font-medium text-muted-foreground">
      {texto}
      <div className="text-sm font-normal text-foreground">{children}</div>
    </label>
  )
}

function Arbol({ nodos, nivel }: { nodos: NodoDeArbol[]; nivel: number }) {
  return (
    <>
      {nodos.map((n, i) => (
        <div key={`${n.nombre}-${i}`}>
          <p className={n.esCarpeta ? 'text-amber-300' : ''} style={{ paddingLeft: `${nivel * 0.75}rem` }}>
            {n.esCarpeta ? `${n.nombre}/` : n.nombre}
          </p>
          {n.esCarpeta && <Arbol nodos={n.hijos} nivel={nivel + 1} />}
        </div>
      ))}
    </>
  )
}

function BotonDePlantilla({ alGuardar }: { alGuardar: (nombre: string) => void }) {
  const [abierto, setAbierto] = useState(false)
  const [nombre, setNombre] = useState('')
  if (!abierto) {
    return (
      <Button type="button" variant="outline" size="sm" onClick={() => setAbierto(true)}>
        <Bookmark aria-hidden /> Guardar esta configuración como Plantilla
      </Button>
    )
  }
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (nombre.trim() === '') return
        alGuardar(nombre.trim())
        setNombre('')
        setAbierto(false)
      }}
    >
      <Input autoFocus className="h-8 w-56" placeholder="Nombre de la plantilla" value={nombre} onChange={(e) => setNombre(e.target.value)} />
      <Button type="submit" size="sm">
        Guardar
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => setAbierto(false)}>
        Cancelar
      </Button>
    </form>
  )
}

/** Un nivel de carpeta (o el nombre del archivo): piezas (dato del documento o texto fijo) y su separador. */
function ConstructorDeNivel({ titulo, numero, nivel, alCambiar, alQuitar }: { titulo: string; numero?: number; nivel: NivelDeCarpeta; alCambiar: (n: NivelDeCarpeta) => void; alQuitar?: () => void }) {
  const [campo, setCampo] = useState<CampoDeNombre>('codigo')
  const [texto, setTexto] = useState('')
  return (
    <div className="space-y-2 rounded-xl border p-3">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-2 font-medium">
          {numero !== undefined && <span className="flex size-5 items-center justify-center rounded border text-[11px] text-muted-foreground">{numero}</span>}
          {titulo}
        </span>
        <span className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Separador:</span>
          <select aria-label="Separador" className="h-8 rounded-md border bg-background px-2 text-xs" value={nivel.separador} onChange={(e) => alCambiar({ ...nivel, separador: e.target.value as IdSeparador })}>
            {SEPARADORES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.etiqueta}
              </option>
            ))}
          </select>
          {alQuitar && (
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Quitar ${titulo}`} onClick={alQuitar}>
              <Trash2 className="size-4" aria-hidden />
            </Button>
          )}
        </span>
      </div>
      <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border bg-muted/30 p-2">
        {nivel.partes.length === 0 && <span className="text-xs text-muted-foreground">Agrega al menos un dato.</span>}
        {nivel.partes.map((p, i) => (
          <span key={i} className="inline-flex items-center gap-1 rounded-md border bg-white px-2 py-0.5 text-xs">
            <span className="text-[10px] font-semibold text-primary">{p.tipo === 'campo' ? 'SGA' : 'T'}</span>
            {p.tipo === 'campo' ? CAMPOS_DE_NOMBRE.find((c) => c.id === p.campo)?.etiqueta : p.texto}
            <button type="button" aria-label="Quitar" className="text-muted-foreground hover:text-foreground" onClick={() => alCambiar({ ...nivel, partes: nivel.partes.filter((_, j) => j !== i) })}>
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Dato del SGA" className="h-8 rounded-md border bg-background px-2 text-xs" value={campo} onChange={(e) => setCampo(e.target.value as CampoDeNombre)}>
          {CAMPOS_DE_NOMBRE.map((c) => (
            <option key={c.id} value={c.id}>
              SGA: {c.etiqueta}
            </option>
          ))}
        </select>
        <Button type="button" size="sm" className="bg-neutral-800 text-white hover:bg-neutral-700" onClick={() => alCambiar({ ...nivel, partes: [...nivel.partes, { tipo: 'campo', campo }] })}>
          + SGA
        </Button>
        <Input aria-label="Texto fijo" className="h-8 w-40 text-xs" placeholder="Texto fijo (ej. OS)" value={texto} onChange={(e) => setTexto(e.target.value)} />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={texto.trim() === ''}
          onClick={() => {
            alCambiar({ ...nivel, partes: [...nivel.partes, { tipo: 'texto', texto: texto.trim() }] })
            setTexto('')
          }}
        >
          + Texto
        </Button>
      </div>
    </div>
  )
}
