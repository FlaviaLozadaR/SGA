import { ScrollText } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Resaltado } from '@/components/comunes/Resaltado'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { rutaGerencia } from '@/lib/gerencias'
import { normalizarTexto } from '@/lib/texto'
import { esArchivoIntermedio, type Documento, type Id, puedeEnCajas } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { paginarEntrega } from '../documentos/entrega'
import { BotonEnviarAExterno } from './BotonEnviarAExterno'
import { cajaActualDe } from './contenidoDeCaja'
import { DialogoEnviarAExterno } from './DialogosDeArchivoIntermedio'
import { PanelLogDocumento } from './PanelLogDocumento'
import { analizarEnvio, ubicarDocumentos, type Seleccion } from './seleccionDeCajas'

const POR_PAGINA = 15
const COLUMNAS = ['Cód. documento', 'Título / tipo', 'Solicitud', 'Gerencia', 'Caja', 'Cosido', 'Log']

/** Archivo Intermedio visto por documento: dónde quedó cada uno. Desde aquí se envía a Archivo Final; `texto` filtra la lista. */
export function ArchivoIntermedioPorDocumento({ texto, alVerLogDeSolicitud, alCambiar, seleccionCompartida, lugarDeEnvio, alFiltrar }: { alFiltrar?: (documentos: Documento[]) => void; lugarDeEnvio: HTMLElement | null; texto: string; alVerLogDeSolicitud: (solicitudId: Id) => void; alCambiar: () => void; seleccionCompartida?: Seleccion }) {
  const actor = useActor()
  const puedeEnviar = puedeEnCajas('modificar', actor.rol, actor.esReemplazo)
  const [propios, setPropios] = useState<ReadonlySet<string>>(new Set())
  const marcados = seleccionCompartida?.marcados ?? propios
  const setMarcados = seleccionCompartida?.alMarcar ?? setPropios
  const [enviando, setEnviando] = useState(false)
  const { gerencias, tiposDocumentales } = useDatosComunes()
  const [paginaPedida, setPagina] = useState(1)
  const [rastro, setRastro] = useState<{ documento: Documento; solicitud: string } | null>(null)
  useEffect(() => setPagina(1), [texto])

  const consulta = useConsulta(async () => {
    const [cajas, documentos, solicitudes] = await Promise.all([listarTodo(servicios.cajas), listarTodo(servicios.documentos), listarTodo(servicios.solicitudes)])
    const solicitudDe = new Map(solicitudes.map((s) => [s.id, s]))
    const lista = documentos
      .filter(esArchivoIntermedio)
      .map((documento) => {
        const solicitud = solicitudDe.get(documento.solicitudId)
        const actual = cajaActualDe(documento, cajas)
        const digital = solicitud?.formato === 'digital'
        return {
          documento,
          solicitud: solicitud?.codigoGenerico.replace(/^SOL-/, '') ?? '—',
          caja: digital ? 'Digital' : (actual?.caja.numero ?? 'Sin caja'),
          cocido: digital ? '—' : (actual?.contenedor || '—'),
        }
      })
      .sort((a, b) => b.solicitud.localeCompare(a.solicitud) || a.documento.codigoBarras.localeCompare(b.documento.codigoBarras))
    return { lista, cajas, todos: ubicarDocumentos(documentos, cajas, solicitudes) }
  }, 'archivo-intermedio-por-documento')

  const palabras = normalizarTexto(texto).split(/\s+/).filter(Boolean)
  const visibles = (consulta.datos?.lista ?? []).filter((f) => palabras.every((p) => normalizarTexto(`${f.documento.codigoDocumento ?? ''} ${f.documento.codigoBarras} ${f.documento.titulo} ${f.solicitud} ${f.caja} ${f.cocido}`).includes(p)))
  const { filas, pagina, totalPaginas } = paginarEntrega(visibles, paginaPedida, POR_PAGINA)
  // Avisa qué quedó a la vista, para que las tarjetas de arriba cuenten lo mismo.
  useEffect(() => alFiltrar?.(visibles.map((f) => f.documento)), [consulta.datos, texto]) // eslint-disable-line react-hooks/exhaustive-deps

  const todos = consulta.datos?.todos ?? []
  // Se puede marcar lo físico; lo digital no va en cajas.
  const fisicos = new Set(todos.map((u) => u.documento.id))
  const marcables = visibles.filter((f) => fisicos.has(f.documento.id)).map((f) => f.documento.id)
  const envio = analizarEnvio(marcados, todos)
  const alternar = (ids: readonly Id[], marcar: boolean) => {
    const siguiente = new Set(marcados)
    for (const id of ids) {
      if (marcar) siguiente.add(id)
      else siguiente.delete(id)
    }
    setMarcados(siguiente)
  }
  return (
    <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
      {() => (
        <section className="rounded-xl border bg-card" aria-label="Archivo Intermedio por documento">
          {puedeEnviar &&
            lugarDeEnvio &&
            createPortal(
              <>
                <p className="text-right text-xs font-medium text-azul-oscuro">
                  {marcados.size > 0 ? (
                    <>
                      <strong>
                        {marcados.size} {marcados.size === 1 ? 'marcado' : 'marcados'}.
                      </strong>{' '}
                      {envio.motivo}{' '}
                      <button type="button" className="font-semibold underline" onClick={() => setMarcados(new Set())}>
                        Quitar selección
                      </button>
                    </>
                  ) : (
                    ''
                  )}
                </p>
                <BotonEnviarAExterno deshabilitado={envio.motivo !== null} marcados={marcados.size} alPulsar={() => setEnviando(true)} />
              </>,
              lugarDeEnvio,
            )}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                  {puedeEnviar && (
                    <th scope="col" className="w-8 px-4 py-2.5">
                      <input type="checkbox" aria-label="Marcar todos los de la lista" checked={marcables.length > 0 && marcables.every((id) => marcados.has(id))} onChange={(e) => alternar(marcables, e.target.checked)} />
                    </th>
                  )}
                  {COLUMNAS.map((c) => (
                    <th key={c} scope="col" className="px-4 py-2.5 whitespace-nowrap">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.map(({ documento, solicitud, caja, cocido }) => {
                  const codigo = documento.codigoDocumento ?? documento.codigoBarras
                  const tipo = tiposDocumentales.find((t) => t.id === documento.tipoDocumentalId)
                  return (
                    <tr key={documento.id} className={`border-b last:border-0 ${marcados.has(documento.id) ? 'bg-primary/5' : ''}`}>
                      {puedeEnviar && (
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            aria-label={`Marcar ${codigo}`}
                            title={fisicos.has(documento.id) ? undefined : 'Los documentos digitales no van en cajas.'}
                            disabled={!fisicos.has(documento.id)}
                            checked={marcados.has(documento.id)}
                            onChange={(e) => alternar([documento.id], e.target.checked)}
                          />
                        </td>
                      )}
                      <td className="px-4 py-3 font-mono text-xs font-semibold whitespace-nowrap">
                        <Link to={rutaDe({ pantallaId: 'nuevo-documento', filtros: { solicitud: documento.solicitudId, documento: documento.id, desde: 'operaciones', pestana: 'archivo' } })} className="text-primary underline-offset-2 hover:underline">
                          <Resaltado texto={codigo} palabras={palabras} />
                        </Link>
                      </td>
                      <td className="min-w-56 px-4 py-3">
                        <span className="block font-medium"><Resaltado texto={documento.titulo} palabras={palabras} /></span>
                        <span className="text-xs text-muted-foreground"><Resaltado texto={tipo?.nombre ?? '—'} palabras={palabras} /></span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-mono text-xs"><Resaltado texto={solicitud} palabras={palabras} /></span>
                        <Button type="button" variant="ghost" size="icon-sm" className="ml-1" title="Log de la solicitud" aria-label={`Ver log de la solicitud ${solicitud}`} onClick={() => alVerLogDeSolicitud(documento.solicitudId)}>
                          <ScrollText aria-hidden />
                        </Button>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{rutaGerencia(documento.gerenciaId, gerencias)}</td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold whitespace-nowrap"><Resaltado texto={caja} palabras={palabras} /></td>
                      <td className="px-4 py-3 font-mono text-xs whitespace-nowrap"><Resaltado texto={cocido} palabras={palabras} /></td>
                      <td className="px-4 py-3">
                        <Button type="button" variant="outline" size="icon-sm" title="Log del documento" aria-label={`Ver log de ${codigo}`} onClick={() => setRastro({ documento, solicitud })}>
                          <ScrollText aria-hidden />
                        </Button>
                      </td>
                    </tr>
                  )
                })}
                {visibles.length === 0 && (
                  <tr>
                    <td colSpan={COLUMNAS.length + 1} className="px-4 py-10 text-center text-muted-foreground">
                      No hay documentos en Archivo Intermedio con ese filtro.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground">
            <span>
              {visibles.length} {visibles.length === 1 ? 'documento' : 'documentos'} · Página {pagina} de {totalPaginas}
            </span>
            {totalPaginas > 1 && (
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>
                  Anterior
                </Button>
                <Button type="button" variant="outline" size="sm" disabled={pagina >= totalPaginas} onClick={() => setPagina(pagina + 1)}>
                  Siguiente
                </Button>
              </div>
            )}
          </div>
          {enviando && (
            <DialogoEnviarAExterno
              envio={envio}
              todos={todos}
              cajas={consulta.datos!.cajas}
              actor={actor}
              alCerrar={() => setEnviando(false)}
              alTerminar={() => {
                setMarcados(new Set())
                consulta.reintentar()
                alCambiar()
              }}
            />
          )}
          <PanelLogDocumento documento={rastro?.documento ?? null} solicitud={rastro?.solicitud ?? ''} alCerrar={() => setRastro(null)} />
        </section>
      )}
    </EstadoBloque>
  )
}
