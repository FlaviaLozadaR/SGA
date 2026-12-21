import { ChevronDown, ChevronRight, File as IconoArchivo, Folder, FolderPlus, FolderTree, Pencil, Plus, RotateCcw, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { Documento } from '@/modelo'
import { CAMPOS_DE_NOMBRE, MAXIMO_DE_NIVELES, SEPARADORES, valorDeSeparador, type CampoDeNombre, type IdSeparador, type NivelDeCarpeta, type NodoDeArbol, type ParteDeNombre } from './descargaMasiva'

/** Cómo se ve una pieza (ficha) de un nombre. */
export function etiquetaDeParte(p: ParteDeNombre): string {
  return p.tipo === 'campo' ? (CAMPOS_DE_NOMBRE.find((c) => c.id === p.campo)?.etiqueta ?? p.campo) : p.tipo === 'columna' ? p.columna : p.tipo === 'dato' ? p.etiqueta : p.texto
}

/** «[Codigo de Barras]_[Código de Documento]»: el patrón de un nivel o de un nombre, con sus piezas entre corchetes. */
export function patronDeNivel(nivel: NivelDeCarpeta): string {
  return nivel.partes.map((p) => (p.tipo === 'texto' ? p.texto : `[${etiquetaDeParte(p)}]`)).join(valorDeSeparador(nivel.separador))
}

const TEXTO_DEL_SEPARADOR: Record<IdSeparador, string> = { guion_bajo: '_', guion: '-', raya: '–', espacio: 'espacio', punto: '.', ninguno: 'ninguno' }

function SeparadorDe({ valor, alCambiar }: { valor: IdSeparador; alCambiar: (s: IdSeparador) => void }) {
  return (
    <select aria-label="Separador" className="h-8 rounded-md border bg-background px-2 font-mono text-xs" value={valor} onChange={(e) => alCambiar(e.target.value as IdSeparador)}>
      {SEPARADORES.map((s) => (
        <option key={s.id} value={s.id}>
          Sep: {TEXTO_DEL_SEPARADOR[s.id]}
        </option>
      ))}
    </select>
  )
}

/** «+ Campo»: texto fijo o un campo del Excel / del SGA, con buscador. */
function MasCampo({ columnas, alAgregar }: { columnas: readonly string[]; alAgregar: (p: ParteDeNombre) => void }) {
  const [abierto, setAbierto] = useState(false)
  const [texto, setTexto] = useState('')
  const [buscar, setBuscar] = useState('')
  const filtro = buscar.trim().toLowerCase()
  const delExcel = columnas.filter((c) => c.toLowerCase().includes(filtro))
  const delSga = CAMPOS_DE_NOMBRE.filter((c) => c.etiqueta.toLowerCase().includes(filtro))
  const agregar = (p: ParteDeNombre) => {
    alAgregar(p)
    setAbierto(false)
    setTexto('')
    setBuscar('')
  }
  return (
    <Popover open={abierto} onOpenChange={setAbierto}>
      <PopoverTrigger asChild>
        <button type="button" className="inline-flex items-center gap-1 rounded-md border border-dashed px-2 py-1 text-xs text-muted-foreground hover:border-primary/50 hover:text-foreground">
          <Plus className="size-3" aria-hidden /> Campo
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 space-y-2 p-3">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (texto.trim() !== '') agregar({ tipo: 'texto', texto: texto.trim() })
          }}
        >
          <Input aria-label="Texto fijo" className="h-8 text-xs" placeholder="Texto fijo (ej. CM, AC, FISC)" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <Button type="submit" size="sm" disabled={texto.trim() === ''}>
            Agregar
          </Button>
        </form>
        <div className="relative">
          <Search className="absolute top-2 left-2 size-3.5 text-muted-foreground" aria-hidden />
          <Input aria-label="Buscar campo" className="h-8 pl-7 text-xs" placeholder="Buscar campo del Excel o SGA..." value={buscar} onChange={(e) => setBuscar(e.target.value)} />
        </div>
        <div className="max-h-56 overflow-auto text-sm">
          {delExcel.length > 0 && (
            <div>
              <p className="px-1 py-1 text-[10px] font-semibold tracking-wide text-muted-foreground">COLUMNAS DEL EXCEL</p>
              {delExcel.map((c) => (
                <button key={c} type="button" className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left hover:bg-muted" onClick={() => agregar({ tipo: 'columna', columna: c })}>
                  {c}
                  <span className="text-[10px] font-medium text-emerald-700">Excel</span>
                </button>
              ))}
            </div>
          )}
          {delSga.length > 0 && (
            <div>
              <p className="px-1 py-1 text-[10px] font-semibold tracking-wide text-muted-foreground">CAMPOS DEL SGA</p>
              {delSga.map((c) => (
                <button key={c.id} type="button" className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left hover:bg-muted" onClick={() => agregar({ tipo: 'campo', campo: c.id as CampoDeNombre })}>
                  {c.etiqueta}
                  <span className="text-[10px] font-medium text-muted-foreground">SGA</span>
                </button>
              ))}
            </div>
          )}
          {delExcel.length === 0 && delSga.length === 0 && <p className="px-2 py-3 text-center text-xs text-muted-foreground">No hay campos con ese nombre.</p>}
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** Las piezas de un nombre como fichas: se quitan con la × y se mueven con las flechas. */
function Fichas({ partes, columnas, alCambiar, sufijo, separador }: { partes: ParteDeNombre[]; columnas: readonly string[]; alCambiar: (p: ParteDeNombre[]) => void; sufijo?: string; separador?: IdSeparador }) {
  const glifo = separador === undefined ? '' : valorDeSeparador(separador)
  const mover = (i: number, d: -1 | 1) => {
    const copia = [...partes]
    const otro = copia[i + d]
    if (!otro) return
    copia[i + d] = copia[i]!
    copia[i] = otro
    alCambiar(copia)
  }
  return (
    <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border bg-muted/30 p-2">
      {partes.length === 0 && <span className="text-xs text-muted-foreground">Agrega al menos un campo.</span>}
      {partes.map((p, i) => (
        <span key={i} className="inline-flex items-center gap-1">
        <span
          className={`group inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs ${p.tipo === 'columna' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : p.tipo === 'campo' || p.tipo === 'dato' ? 'border-sky-200 bg-sky-50 text-sky-900' : 'border-neutral-200 bg-white text-neutral-700'}`}
        >
          {etiquetaDeParte(p)}
          {partes.length > 1 && (
            <span className="inline-flex items-center opacity-45 transition-opacity group-hover:opacity-100">
              {i > 0 && (
                <button type="button" aria-label="Mover a la izquierda" className="px-0.5 text-muted-foreground hover:text-foreground" onClick={() => mover(i, -1)}>
                  ‹
                </button>
              )}
              {i < partes.length - 1 && (
                <button type="button" aria-label="Mover a la derecha" className="px-0.5 text-muted-foreground hover:text-foreground" onClick={() => mover(i, 1)}>
                  ›
                </button>
              )}
            </span>
          )}
          <button type="button" aria-label={`Quitar ${etiquetaDeParte(p)}`} className="text-muted-foreground hover:text-foreground" onClick={() => alCambiar(partes.filter((_, j) => j !== i))}>
            ×
          </button>
        </span>
        {i < partes.length - 1 && glifo !== '' && <span className="font-mono text-[11px] text-muted-foreground select-none">{glifo === ' ' ? '␣' : glifo}</span>}
        </span>
      ))}
      <MasCampo columnas={columnas} alAgregar={(p) => alCambiar([...partes, p])} />
      {sufijo && <span className="ml-auto rounded bg-muted px-2 py-1 font-mono text-xs text-muted-foreground">{sufijo}</span>}
    </div>
  )
}

/** «1. Estructura de Carpetas»: hasta cuatro niveles, cada uno con sus campos y su separador. */
export function EstructuraDeCarpetas({
  niveles,
  columnas,
  archivo,
  alCambiar,
  alCambiarArchivo,
  atajos,
}: {
  niveles: NivelDeCarpeta[]
  columnas: readonly string[]
  archivo: NivelDeCarpeta
  alCambiar: (n: NivelDeCarpeta[]) => void
  alCambiarArchivo?: (n: NivelDeCarpeta) => void
  atajos?: React.ReactNode
}) {
  return (
    <section className="rounded-xl border bg-card" aria-label="Estructura de carpetas">
      <div className="flex items-center justify-between gap-2 border-b px-5 py-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <FolderTree className="size-4 text-primary" aria-hidden /> 1. Estructura de Carpetas
        </h2>
        <Button type="button" size="sm" disabled={niveles.length >= MAXIMO_DE_NIVELES} onClick={() => alCambiar([...niveles, { partes: [], separador: 'guion_bajo' }])}>
          <FolderPlus aria-hidden /> Nivel ({niveles.length}/{MAXIMO_DE_NIVELES})
        </Button>
      </div>
      <div className="space-y-3 p-4">
        {niveles.length === 0 && <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">Sin subcarpetas (todos los archivos se guardarán en la raíz).</p>}
        {niveles.map((nivel, i) => (
          <div key={i} className="space-y-2 rounded-xl border p-3">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="font-medium">Nivel {i + 1}</span>
              <span className="flex items-center gap-2">
                <SeparadorDe valor={nivel.separador} alCambiar={(separador) => alCambiar(niveles.map((x, j) => (j === i ? { ...x, separador } : x)))} />
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Quitar el nivel ${i + 1}`} onClick={() => alCambiar(niveles.filter((_, j) => j !== i))}>
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </span>
            </div>
            <Fichas partes={nivel.partes} separador={nivel.separador} columnas={columnas} alCambiar={(partes) => alCambiar(niveles.map((x, j) => (j === i ? { ...x, partes } : x)))} />
          </div>
        ))}
        {alCambiarArchivo && (
        <div className="space-y-2 rounded-xl border p-3">
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="font-medium">Nombre del archivo (todos los tipos)</span>
            <SeparadorDe valor={archivo.separador} alCambiar={(separador) => alCambiarArchivo({ ...archivo, separador })} />
          </div>
          <Fichas partes={archivo.partes} separador={archivo.separador} columnas={columnas} sufijo=".pdf" alCambiar={(partes) => alCambiarArchivo({ ...archivo, partes })} />
        </div>
        )}
        {atajos}
      </div>
    </section>
  )
}

export interface TipoParaRenombrar {
  id: string
  nombre: string
  /** El nombre que tendría el primer PDF de este tipo (para mostrar al lado). */
  ejemplo: string
  /** Cuántos niveles de carpeta usa (0 = en la raíz). */
  niveles: number
  archivo: NivelDeCarpeta
  conCambios: boolean
}

/** «2. Ubicación y Renombrado por Tipo Documental»: cada tipo puede tener su carpeta y su nombre de archivo. */
export function RenombradoPorTipo({
  tipos,
  nivelesDelPaquete,
  columnas,
  alCambiarNiveles,
  alCambiarArchivo,
  alRestablecer,
}: {
  tipos: TipoParaRenombrar[]
  nivelesDelPaquete: NivelDeCarpeta[]
  columnas: readonly string[]
  alCambiarNiveles: (tipoId: string, niveles: number) => void
  alCambiarArchivo: (tipoId: string, archivo: NivelDeCarpeta) => void
  alRestablecer: (tipoId: string) => void
}) {
  const [elegido, setAbierto] = useState<string | null | undefined>(undefined)
  const abierto = elegido === undefined ? (tipos[0]?.id ?? null) : elegido
  const opcionesDeCarpeta = [{ n: 0, texto: 'Raíz (sin subcarpetas)' }, ...nivelesDelPaquete.map((_, i) => ({ n: i + 1, texto: `Nivel ${i + 1}: ${nivelesDelPaquete.slice(0, i + 1).map(patronDeNivel).join(' / ')}/` }))]
  return (
    <section className="rounded-xl border bg-card" aria-label="Ubicación y renombrado por tipo documental">
      <div className="border-b px-5 py-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <Pencil className="size-4 text-primary" aria-hidden /> 2. Ubicación y Renombrado por Tipo Documental
        </h2>
      </div>
      {tipos.length === 0 && <p className="px-5 py-6 text-center text-sm text-muted-foreground">Todavía no hay documentos para organizar.</p>}
      <div className="max-h-[28rem] divide-y overflow-auto">
        {tipos.map((t) => {
          const esta = abierto === t.id
          return (
            <div key={t.id}>
              <button type="button" aria-expanded={esta} onClick={() => setAbierto(esta ? null : t.id)} className={`flex w-full items-center gap-2 px-5 py-3 text-left text-sm ${esta ? 'bg-primary/5 text-primary' : ''}`}>
                {esta ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                <span className="font-medium">{t.nombre}</span>
                <span className="text-xs text-muted-foreground">· {t.niveles === 0 ? 'Raíz del ZIP' : `Nivel ${t.niveles}`}</span>
                {t.conCambios && <span className="rounded bg-primary/10 px-1.5 text-[10px] font-medium text-primary">Personalizado</span>}
                <span className="ml-auto max-w-[45%] truncate font-mono text-xs text-muted-foreground">{t.ejemplo}</span>
              </button>
              {esta && (
                <div className="space-y-3 px-5 pt-1 pb-4">
                  <div className="grid items-center gap-2 text-xs text-muted-foreground sm:grid-cols-[auto_1fr]">
                    Carpeta
                    <select aria-label={`Carpeta de ${t.nombre}`} className="h-9 w-full rounded-md border bg-background px-2 text-sm text-foreground" value={t.niveles} onChange={(e) => alCambiarNiveles(t.id, Number(e.target.value))}>
                      {opcionesDeCarpeta.map((o) => (
                        <option key={o.n} value={o.n}>
                          {o.texto}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    Nombre de archivo
                    <span className="flex items-center gap-3">
                      <SeparadorDe valor={t.archivo.separador} alCambiar={(separador) => alCambiarArchivo(t.id, { ...t.archivo, separador })} />
                      <button type="button" className="hover:text-foreground" onClick={() => alRestablecer(t.id)}>
                        Restablecer
                      </button>
                    </span>
                  </div>
                  <Fichas partes={t.archivo.partes} separador={t.archivo.separador} columnas={columnas} sufijo=".pdf" alCambiar={(partes) => alCambiarArchivo(t.id, { ...t.archivo, partes })} />
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

function NodosConIconos({ nodos, nivel }: { nodos: NodoDeArbol[]; nivel: number }) {
  return (
    <>
      {nodos.map((n, i) => (
        <div key={`${n.nombre}-${i}`}>
          <p className={`flex items-center gap-1.5 py-0.5 ${n.esCarpeta ? 'font-semibold text-amber-300' : 'text-neutral-100'}`} style={{ paddingLeft: `${nivel * 0.9}rem` }}>
            {n.esCarpeta ? <Folder className="size-3.5 shrink-0" aria-hidden /> : <IconoArchivo className="size-3.5 shrink-0 text-sky-300" aria-hidden />}
            {n.esCarpeta ? `${n.nombre}/` : n.nombre}
          </p>
          {n.esCarpeta && <NodosConIconos nodos={n.hijos} nivel={nivel + 1} />}
        </div>
      ))}
    </>
  )
}

/** «Vista Previa»: el árbol del ZIP tal como quedará. */
export function VistaPreviaDelZip({ raiz, extras, arbol, archivos, carpetas }: { raiz: string; extras: string[]; arbol: NodoDeArbol[]; archivos: number; carpetas: number }) {
  return (
    <section className="rounded-xl border bg-card" aria-label="Vista previa">
      <div className="flex items-center justify-between border-b px-5 py-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <FolderTree className="size-4 text-primary" aria-hidden /> Vista Previa
        </h2>
        <span className="font-mono text-xs text-muted-foreground">{archivos} archivos</span>
      </div>
      <div className="p-4">
        <div className="max-h-[32rem] overflow-auto rounded-lg bg-[#12201b] p-4 font-mono text-xs">
          <p className="flex items-center gap-1.5 pb-2 font-semibold text-emerald-300">
            <Folder className="size-3.5" aria-hidden /> {raiz}/
          </p>
          {extras.length > 0 && (
            <div className="mb-2 space-y-0.5 border-b border-white/10 pb-2">
              {extras.map((e, i) => (
                <p key={e} className={`flex items-center gap-1.5 pl-3.5 ${i === 0 ? 'text-emerald-300' : 'text-sky-300'}`}>
                  <IconoArchivo className="size-3.5 shrink-0" aria-hidden /> {e}
                </p>
              ))}
            </div>
          )}
          <NodosConIconos nodos={arbol} nivel={0} />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Carpetas en vista previa: <strong className="text-foreground">{carpetas === 0 ? 'Raíz única' : carpetas}</strong>
        </p>
      </div>
    </section>
  )
}

export interface FilaDeRevision {
  documento: Documento
  fila: number
  tipo: string
  /** Carpeta de destino dentro del ZIP (vacía = raíz). */
  carpeta: string
  /** El nombre de archivo que le toca, sin «.pdf». */
  nombre: string
  incluido: boolean
}

/** «3. Revisión y Renombrado de Archivos Previo a la Descarga»: una fila por PDF, con su nombre final editable. */
export function RevisionDeArchivos({
  filas,
  editados,
  alAlternar,
  alEditar,
  alRestablecer,
  alRestablecerTodos,
  enSharepoint = false,
}: {
  filas: FilaDeRevision[]
  editados: Readonly<Record<string, string>>
  alAlternar: (documentoId: string) => void
  alEditar: (documentoId: string, nombre: string) => void
  alRestablecer?: (documentoId: string) => void
  alRestablecerTodos?: () => void
  /** La entrega va a SharePoint: la columna de carpeta lo dice. */
  enSharepoint?: boolean
}) {
  const [filtro, setFiltro] = useState('')
  const editadosCount = Object.values(editados).filter((v) => v.trim() !== '').length
  const q = filtro.trim().toLowerCase()
  const visibles = q === '' ? filas : filas.filter((f) => [f.documento.codigoDocumento, f.documento.codigoBarras, f.tipo, f.carpeta, f.nombre].some((v) => (v ?? '').toLowerCase().includes(q)))
  return (
    <section className="rounded-xl border bg-card" aria-label="Revisión de archivos">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <Pencil className="size-4 text-primary" aria-hidden /> 3. Revisión y Renombrado de Archivos Previo a la Descarga
          {editadosCount > 0 && <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">{editadosCount} renombrado(s) manualmente</span>}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
        {editadosCount > 0 && alRestablecerTodos && (
          <Button type="button" variant="outline" size="sm" onClick={alRestablecerTodos}>
            <RotateCcw aria-hidden /> Restablecer automáticos
          </Button>
        )}
        <div className="relative w-64">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input aria-label="Filtrar archivos" className="h-9 pl-8" placeholder="Filtrar archivos..." value={filtro} onChange={(e) => setFiltro(e.target.value)} />
        </div>
        </div>
      </div>
      <div className="max-h-[28rem] overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-card">
            <tr className="border-b text-left text-xs font-semibold text-muted-foreground">
              <th className="px-5 py-2.5">Inc.</th>
              <th className="px-2 py-2.5">Fila</th>
              <th className="px-2 py-2.5">Cód. Doc</th>
              <th className="px-2 py-2.5">Tipo Documental</th>
              <th className="px-2 py-2.5">Carpeta Destino en {enSharepoint ? 'SharePoint' : '.ZIP'}</th>
              <th className="px-2 py-2.5">Nombre de Archivo Final (editable)</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {visibles.map((f) => {
              const id = f.documento.id
              return (
                <tr key={id} className={f.incluido ? '' : 'bg-neutral-50 text-muted-foreground'}>
                  <td className="px-5 py-2.5">
                    <input type="checkbox" className="size-4 accent-primary" aria-label={`Incluir ${f.documento.codigoDocumento ?? f.documento.codigoBarras} en el ZIP`} checked={f.incluido} onChange={() => alAlternar(id)} />
                  </td>
                  <td className="px-2 py-2.5 text-xs">#{f.fila + 1}</td>
                  <td className="px-2 py-2.5 font-mono text-xs font-semibold text-primary">{f.documento.codigoDocumento ?? f.documento.codigoBarras}</td>
                  <td className="px-2 py-2.5">{f.tipo}</td>
                  <td className="px-2 py-2.5 font-mono text-xs">{f.carpeta ? `${f.carpeta}/` : '(raíz del ZIP)'}</td>
                  <td className="px-2 py-1.5">
                    <div className="flex items-center">
                      <Input
                        aria-label={`Nombre final de ${f.documento.codigoDocumento ?? f.documento.codigoBarras}`}
                        className="h-9 rounded-r-none font-mono text-xs"
                        disabled={!f.incluido}
                        value={editados[id] ?? f.nombre}
                        onChange={(e) => alEditar(id, e.target.value)}
                      />
                      <span className="flex h-9 items-center rounded-r-md border border-l-0 bg-muted px-2 font-mono text-xs text-muted-foreground">.pdf</span>
                      {alRestablecer && (editados[id] ?? '').trim() !== '' && (
                        <button type="button" aria-label="Restablecer el nombre automático" title="Restablecer el nombre automático" className="ml-1.5 rounded-md p-1.5 text-primary hover:bg-primary/10" onClick={() => alRestablecer(id)}>
                          <RotateCcw className="size-3.5" aria-hidden />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {visibles.length === 0 && <p className="px-5 py-6 text-center text-sm text-muted-foreground">Ningún archivo coincide con «{filtro}».</p>}
      </div>
    </section>
  )
}
