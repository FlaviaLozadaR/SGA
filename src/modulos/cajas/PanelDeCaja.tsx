import { ChevronDown, ChevronRight, MapPin, Package, Pencil, Search } from 'lucide-react'
import { useState } from 'react'
import { Paginacion } from '@/components/comunes/Paginacion'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_ESTADO_CAJA } from '@/lib/etiquetas'
import { formatearFechaHora } from '@/lib/fechas'
import { rutaGerencia } from '@/lib/gerencias'
import { normalizarTexto } from '@/lib/texto'
import { ETIQUETAS_PROCESO_DE_CAJA, type Caja } from '@/modelo'
import { paginarEntrega } from '@/modulos/documentos/entrega'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { MarcaCerrada } from './BotonCierre'
import type { ContenidoDeCaja } from './contenidoDeCaja'

/** El detalle de una caja en una ventana lateral: sus datos y sus cosidos, como un árbol. `alEditar` solo si se puede editar. */
export function PanelDeCaja({ caja, contenido, alCerrar, alEditar }: { caja: Caja | null; contenido: ContenidoDeCaja | undefined; alCerrar: () => void; alEditar?: (caja: Caja) => void }) {
  return (
    <Sheet open={caja !== null} onOpenChange={(abierto) => !abierto && alCerrar()}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-[680px]">
        {caja && contenido && <Detalle key={caja.id} caja={caja} contenido={contenido} {...(alEditar ? { alEditar } : {})} />}
      </SheetContent>
    </Sheet>
  )
}

function Detalle({ caja, contenido, alEditar }: { caja: Caja; contenido: ContenidoDeCaja; alEditar?: (caja: Caja) => void }) {
  const { gerencias, usuarios } = useDatosComunes()
  const [buscado, setBuscado] = useState('')
  // Los cosidos van cerrados: se abre el que se quiera ver. Al buscar salen abiertos.
  const [alternados, setAlternados] = useState<ReadonlySet<string>>(new Set())
  const [paginaDeCocidos, setPaginaDeCocidos] = useState(1)
  const [paginaEnCocido, setPaginaEnCocido] = useState<Record<string, number>>({})
  const creacion = useConsulta(
    async () => (await listarTodo(servicios.historial, { filtros: { entidad: 'caja', entidadId: caja.id } })).find((e) => e.accion === 'Creó la caja') ?? null,
    `creacion-de-caja:${caja.id}`,
  ).datos

  const palabras = normalizarTexto(buscado).split(/\s+/).filter(Boolean)
  const buscando = palabras.length > 0
  const coincidentes = contenido.contenedores
    .map((c) => ({ ...c, total: c.documentos.length, documentos: c.documentos.filter((d) => palabras.every((p) => normalizarTexto(`${c.texto} ${d.codigoDocumento ?? ''} ${d.codigoBarras} ${d.titulo}`).includes(p))) }))
    .filter((c) => !buscando || c.documentos.length > 0)
  const cocidos = paginarEntrega(coincidentes, paginaDeCocidos)
  const abierto = (texto: string) => buscando !== alternados.has(texto)
  const todosAbiertos = cocidos.filas.every((c) => abierto(c.texto))
  const cuantosCocidos = contenido.contenedores.filter((c) => c.texto !== '').length
  const quien = creacion ? (usuarios.find((u) => u.id === creacion.usuarioId)?.nombre ?? creacion.usuarioId) : ''

  const alternar = (texto: string) => {
    const siguiente = new Set(alternados)
    if (!siguiente.delete(texto)) siguiente.add(texto)
    setAlternados(siguiente)
  }

  return (
    <>
      <div className="border-b px-5 pt-4 pb-3 pr-12">
        <div className="flex flex-wrap items-center gap-2">
          <SheetTitle className="text-lg">
            Caja <span className="font-mono text-primary">{caja.numero}</span>
          </SheetTitle>
          {caja.cierre ? <MarcaCerrada caja={caja} /> : <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">{ETIQUETAS_ESTADO_CAJA[caja.estado]}</span>}
          {alEditar && (
            <Button type="button" variant="outline" size="sm" className="ml-auto" onClick={() => alEditar(caja)}>
              <Pencil aria-hidden />
              Editar
            </Button>
          )}
        </div>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="font-mono font-semibold">{rutaGerencia(caja.gerenciaId, gerencias)}</span>
          {caja.ubicacion && (
            <span className="flex items-center gap-1 text-muted-foreground">
              <MapPin className="size-3.5" aria-hidden />
              {caja.ubicacion}
            </span>
          )}
          <span className="text-muted-foreground">{ETIQUETAS_PROCESO_DE_CAJA[caja.proceso]}</span>
        </p>
        <SheetDescription className="mt-1 text-xs">
          {cuantosCocidos} {cuantosCocidos === 1 ? 'cosido' : 'cosidos'} · {contenido.total} {contenido.total === 1 ? 'documento' : 'documentos'}
          {creacion ? ` · Creada el ${formatearFechaHora(creacion.fecha)} por ${quien}` : ''}
        </SheetDescription>
        {(caja.descripcion || caja.codigoAnterior) && (
          <p className="mt-1 text-xs text-muted-foreground">
            {[caja.descripcion, caja.codigoAnterior ? `Código anterior: ${caja.codigoAnterior}` : ''].filter(Boolean).join(' · ')}
          </p>
        )}
      </div>

      <div className="border-b px-5 py-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            aria-label="Buscar en la caja"
            placeholder="Buscar por cosido, código de documento o título…"
            className="h-9 pl-8 text-sm"
            value={buscado}
            onChange={(e) => {
              setBuscado(e.target.value)
              setAlternados(new Set())
              setPaginaDeCocidos(1)
              setPaginaEnCocido({})
            }}
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
        {contenido.contenedores.length === 0 ? (
          <p className="text-sm text-muted-foreground">Esta caja todavía no tiene contenedores ni documentos.</p>
        ) : coincidentes.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nada de esta caja coincide.</p>
        ) : (
          <>
            {cocidos.filas.length > 1 && (
              <button type="button" className="mb-1 text-xs font-medium text-primary underline-offset-2 hover:underline" onClick={() => setAlternados(todosAbiertos === buscando ? new Set(cocidos.filas.map((c) => c.texto)) : new Set())}>
                {todosAbiertos ? 'Cerrar todos' : 'Abrir todos'}
              </button>
            )}
            {/* Como un árbol que baja de la caja: una rama por cosido. */}
            <ul className="ml-2" aria-label={`Contenedores de la caja ${caja.numero}`}>
              {cocidos.filas.map((c, indice) => {
                const desplegado = abierto(c.texto)
                const suPagina = paginarEntrega(c.documentos, paginaEnCocido[c.texto] ?? 1)
                const ultimo = indice === cocidos.filas.length - 1
                return (
                  <li key={c.texto} className="relative pl-5">
                    <span className={`absolute top-0 left-0 border-l border-primary/30 ${ultimo ? 'h-4' : 'h-full'}`} aria-hidden />
                    <span className="absolute top-4 left-0 w-4 border-t border-primary/30" aria-hidden />
                    <button type="button" aria-expanded={desplegado} onClick={() => alternar(c.texto)} className="flex h-8 items-center gap-1.5 rounded-md pr-2 pl-1 text-xs hover:bg-primary/5">
                      {desplegado ? <ChevronDown className="size-3.5 text-primary" aria-hidden /> : <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden />}
                      <Package className="size-3.5 text-primary" aria-hidden />
                      <span className="font-medium">{c.texto ? <>Cosido <span className="font-mono">{c.texto}</span></> : 'Sin cosido'}</span>
                      <span className="text-muted-foreground tabular-nums">
                        · {buscando ? `${c.documentos.length} de ` : ''}
                        {c.total} {c.total === 1 ? 'documento' : 'documentos'}
                      </span>
                    </button>
                    {desplegado && (
                      <div className="mb-1 pl-6">
                        {c.documentos.length === 0 ? (
                          <p className="py-1 text-xs text-muted-foreground">Este cosido está vacío.</p>
                        ) : (
                          <ul className="text-xs text-azul-oscuro">
                            {suPagina.filas.map((d) => (
                              <li key={d.id} className="flex items-baseline gap-3 py-1">
                                <span className="w-28 shrink-0 font-mono font-semibold">{d.codigoDocumento ?? d.codigoBarras}</span>
                                <span className="min-w-0">{d.titulo}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                        <Paginacion pagina={suPagina.pagina} totalPaginas={suPagina.totalPaginas} total={suPagina.total} irA={(n) => setPaginaEnCocido((actuales) => ({ ...actuales, [c.texto]: n }))} />
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
            <Paginacion pagina={cocidos.pagina} totalPaginas={cocidos.totalPaginas} total={cocidos.total} irA={setPaginaDeCocidos} />
          </>
        )}
      </div>
    </>
  )
}
