import { Pencil, Plus, ScrollText, Search } from 'lucide-react'
import { useState } from 'react'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Paginacion, usePaginas } from '@/components/comunes/Paginacion'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearFecha } from '@/lib/fechas'
import { idsConSubareas, rutaGerencia } from '@/lib/gerencias'
import { normalizarTexto } from '@/lib/texto'
import { esArchivoFinal, esArchivoIntermedio, puedeEnCajas, type Caja, type Documento, type ProcesoDeCaja } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { BotonCierre } from './BotonCierre'
import { COLUMNAS_DE_CAJA, CodigoDeCaja, Cuenta, ENCABEZADO, PastillaDeArchivo, UbicacionDeCaja } from './celdasDeCaja'
import { cajaActualDe, type ContenidoDeCaja } from './contenidoDeCaja'
import { DialogoCaja } from './DialogoCaja'
import { FiltroDeGerencia } from './FiltroDeGerencia'
import { PanelDeCaja } from './PanelDeCaja'
import { PanelLogCaja } from './PanelLogCaja'

interface CajaEnCustodia {
  clave: string
  numero: string
  gerenciaId: string
  /** Sin ella, es un número anotado al enviar que no corresponde a ninguna caja creada. */
  caja: Caja | undefined
  cocidos: Map<string, Documento[]>
}

const TEXTOS = {
  AI: {
    nombre: 'Archivo Intermedio',
    ayuda: 'Cajas que se quedan en oficinas, con lo que guarda cada una. Se ordenan desde «Cajas».',
    nueva: 'Nueva caja',
    vacio: 'Todavía no hay cajas en Archivo Intermedio. Crea una con «Nueva caja».',
  },
  CE: {
    nombre: 'Archivo Final',
    ayuda: 'Cajas en custodia externa. Se llenan desde «Cajas», con «Enviar a Archivo Final».',
    nueva: 'Nueva caja',
    vacio: 'Todavía no hay cajas en Archivo Final. Crea una con «Nueva caja de Archivo Final».',
  },
} as const
const CENTRADAS = ['Contenedores (cosidos)', 'Documentos']

const documentosDe = (c: CajaEnCustodia) => [...c.cocidos.values()].flat()
const contenidoDe = (c: CajaEnCustodia): ContenidoDeCaja => ({
  total: documentosDe(c).length,
  contenedores: [...c.cocidos].map(([texto, documentos]) => ({ texto, documentos })).sort((a, b) => a.texto.localeCompare(b.texto, 'es', { numeric: true })),
})

export const CajasEnArchivoIntermedio = () => <CajasDeArchivo archivo="AI" />
export const CajasEnArchivoExterno = () => <CajasDeArchivo archivo="CE" />

/** Las cajas de un archivo (el intermedio o la custodia externa), con lo que hay en cada una. */
function CajasDeArchivo({ archivo }: { archivo: ProcesoDeCaja }) {
  const externo = archivo === 'CE'
  const textos = TEXTOS[archivo]
  // Solo en la custodia externa importa cuándo llegó lo último.
  const columnas = [...COLUMNAS_DE_CAJA, ...(externo ? ['Último envío'] : []), 'Opciones']
  const { gerencias, configuracion } = useDatosComunes()
  const actor = useActor()
  const puedeCrear = puedeEnCajas('crear', actor.rol, actor.esReemplazo)
  const puedeModificar = puedeEnCajas('modificar', actor.rol, actor.esReemplazo)
  const [texto, setTexto] = useState('')
  const [gerenciaId, setGerenciaId] = useState('')
  const [abierta, setAbierta] = useState('')
  const [formulario, setFormulario] = useState<'nueva' | CajaEnCustodia | null>(null)
  const [conLog, setConLog] = useState<Caja | null>(null)

  const consulta = useConsulta(async () => {
    const [cajas, documentos, solicitudes] = await Promise.all([listarTodo(servicios.cajas), listarTodo(servicios.documentos), listarTodo(servicios.solicitudes)])
    const porCaja = new Map<string, CajaEnCustodia>()
    // Por número y gerencia; como los números se reciclan, manda la que está abierta.
    const cajaDe = (numero: string, gerencia: string) => {
      const iguales = cajas.filter((c) => c.gerenciaId === gerencia && c.numero.toLowerCase() === numero.toLowerCase())
      return iguales.find((c) => c.estado !== 'cerrada') ?? iguales[0]
    }
    const entrada = (numero: string, gerencia: string, caja = cajaDe(numero, gerencia)) => {
      const clave = `${gerencia}:${numero.toLowerCase()}`
      const actual = porCaja.get(clave) ?? { clave, numero, gerenciaId: gerencia, caja, cocidos: new Map<string, Documento[]>() }
      porCaja.set(clave, actual)
      return actual
    }
    const poner = (destino: CajaEnCustodia, cosido: string, documento: Documento) => destino.cocidos.set(cosido, [...(destino.cocidos.get(cosido) ?? []), documento])
    for (const documento of documentos) {
      if (externo) {
        if (!esArchivoFinal(documento) || !documento.despachoExterno) continue
        poner(entrada(documento.despachoExterno.cajaExterna || 'Sin número', documento.gerenciaId), documento.despachoExterno.contenedor || '', documento)
      } else if (esArchivoIntermedio(documento)) {
        const actual = cajaActualDe(documento, cajas)
        if (actual) poner(entrada(actual.caja.numero, actual.caja.gerenciaId, actual.caja), actual.contenedor, documento)
      }
    }
    // Las de este archivo que todavía no tienen nada.
    for (const caja of cajas) if (caja.proceso === archivo && caja.estado !== 'cerrada') entrada(caja.numero, caja.gerenciaId, caja)
    // Las más nuevas arriba.
    const lista = [...porCaja.values()].sort((a, b) => b.numero.localeCompare(a.numero, undefined, { numeric: true }))
    return { lista, solicitudDe: new Map(solicitudes.map((s) => [s.id, s.codigoGenerico])) }
  }, `cajas-de-archivo:${archivo}`)

  const palabras = normalizarTexto(texto).split(/\s+/).filter(Boolean)
  const subarbol = gerenciaId ? idsConSubareas(gerenciaId, gerencias) : null
  const visibles = (consulta.datos?.lista ?? []).filter((c) => {
    if (subarbol && !subarbol.has(c.gerenciaId)) return false
    const buscado = normalizarTexto(
      `${c.numero} ${c.caja?.ubicacion ?? ''} ${rutaGerencia(c.gerenciaId, gerencias)} ${[...c.cocidos.keys()].join(' ')} ${documentosDe(c)
        .map((d) => `${d.codigoDocumento ?? ''} ${d.codigoBarras} ${d.titulo} ${consulta.datos!.solicitudDe.get(d.solicitudId) ?? ''}`)
        .join(' ')}`,
    )
    return palabras.every((p) => buscado.includes(p))
  })
  const paginas = usePaginas(visibles, `${texto}|${gerenciaId}`)
  const elegida = consulta.datos?.lista.find((c) => c.clave === abierta)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{textos.ayuda}</p>
        {puedeCrear && (
          <Button onClick={() => setFormulario('nueva')}>
            <Plus aria-hidden />
            {textos.nueva}
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input type="search" aria-label={`Buscar en ${textos.nombre}`} placeholder="Buscar caja, cosido, documento o solicitud…" className="h-11 pl-9" value={texto} onChange={(e) => setTexto(e.target.value)} />
        </div>
        <FiltroDeGerencia valor={gerenciaId} alCambiar={setGerenciaId} />
      </div>

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {() => (
          <section className="rounded-xl border bg-card" aria-label={`Cajas en ${textos.nombre}`}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-left">
                    {columnas.map((t) => (
                      <th key={t} scope="col" className={`${ENCABEZADO} ${CENTRADAS.includes(t) ? 'text-center' : ''}`}>
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paginas.filas.map((c) => {
                    const documentos = documentosDe(c)
                    const ultimo = documentos.flatMap((d) => d.despachoExterno?.fecha ?? []).sort().at(-1)
                    return (
                      <tr
                        key={c.clave}
                        className={`cursor-pointer border-b last:border-0 hover:bg-muted/40 ${abierta === c.clave ? 'bg-primary/5' : ''}`}
                        onClick={(e) => {
                          if (!(e.target as HTMLElement).closest('button, input, a')) setAbierta(c.clave)
                        }}
                      >
                        <td className="px-4 py-4">
                          <button type="button" className="underline-offset-2 hover:underline" aria-label={`Ver el detalle de la caja ${c.numero}`} onClick={() => setAbierta(c.clave)}>
                            <CodigoDeCaja numero={c.numero} archivo={archivo} />
                          </button>
                        </td>
                        <td className="px-4 py-4">
                          <PastillaDeArchivo archivo={archivo} />
                        </td>
                        <td className="px-4 py-4 text-sm font-semibold whitespace-nowrap">{rutaGerencia(c.gerenciaId, gerencias)}</td>
                        <td className="min-w-48 px-4 py-4">
                          <UbicacionDeCaja ubicacion={c.caja?.ubicacion ?? ''} />
                        </td>
                        <td className="px-4 py-4 text-center">
                          <Cuenta cuantos={[...c.cocidos.keys()].filter(Boolean).length} de="cosidos" />
                        </td>
                        <td className="px-4 py-4 text-center">
                          <Cuenta cuantos={documentos.length} de="documentos" />
                        </td>
                        {externo && <td className="px-4 py-4 whitespace-nowrap text-muted-foreground">{ultimo ? formatearFecha(ultimo.slice(0, 10)) : '—'}</td>}
                        <td className="px-4 py-4">
                          {c.caja && (
                            <div className="flex gap-1">
                              <Button type="button" variant="outline" size="icon-sm" title="Ver log" aria-label={`Ver log de la caja ${c.numero}`} onClick={() => setConLog(c.caja!)}>
                                <ScrollText aria-hidden />
                              </Button>
                              <BotonCierre caja={c.caja} alCambiar={consulta.reintentar} tamano="icon-sm" />
                              {puedeModificar && (
                                <Button type="button" variant="outline" size="icon-sm" title="Editar gerencia y ubicación" aria-label={`Editar la caja ${c.numero}`} onClick={() => setFormulario(c)}>
                                  <Pencil aria-hidden />
                                </Button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                  {visibles.length === 0 && (
                    <tr>
                      <td colSpan={columnas.length} className="px-4 py-12 text-center text-muted-foreground">
                        {(consulta.datos?.lista.length ?? 0) === 0 ? textos.vacio : 'Ninguna caja coincide con lo que buscas.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Paginacion {...paginas} />
          </section>
        )}
      </EstadoBloque>

      <PanelDeCaja
        caja={
          elegida
            ? (elegida.caja ?? { id: elegida.clave, numero: elegida.numero, gerenciaId: elegida.gerenciaId, proceso: archivo, procesoAnterior: null, ubicacion: '', descripcion: '', codigoAnterior: null, estado: 'abierta', tipo: 'definitiva', responsableId: '', precinto1: null, precinto2: null, fechaRecepcion: '' })
            : null
        }
        contenido={elegida ? contenidoDe(elegida) : undefined}
        alCerrar={() => setAbierta('')}
        {...(puedeModificar && elegida?.caja
          ? {
              alEditar: () => {
                setAbierta('')
                setFormulario(elegida)
              },
            }
          : {})}
      />
      <PanelLogCaja caja={conLog} alCerrar={() => setConLog(null)} />
      {formulario && (formulario === 'nueva' || formulario.caja) && (
        <DialogoCaja
          caja={formulario === 'nueva' ? null : formulario.caja!}
          archivoInicial={archivo}
          conDocumentos={formulario !== 'nueva' && documentosDe(formulario).length > 0}
          actor={actor}
          hoy={configuracion.fechaReferencia}
          alCerrar={() => setFormulario(null)}
          alTerminar={consulta.reintentar}
        />
      )}
    </div>
  )
}
