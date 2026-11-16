import { FileText, Search } from 'lucide-react'
import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { formatearFecha } from '@/lib/fechas'
import { rutaGerencia } from '@/lib/gerencias'
import { normalizarTexto } from '@/lib/texto'
import { listarTodo, servicios } from '@/servicios'
import { rutaDe } from '@/navegacion/destinos'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'
import { ETAPAS, etapaDe } from '../inicio/etapas'

type Origen = 'todas' | 'digital' | 'fisico'
const ORIGENES: { id: Origen; etiqueta: string }[] = [
  { id: 'todas', etiqueta: 'Todas' },
  { id: 'digital', etiqueta: 'Digital' },
  { id: 'fisico', etiqueta: 'Físico' },
]

/**
 * «Entrega documental» del administrador: el historial de todas las solicitudes generadas, con su origen, su gerencia y la etapa
 * en la que están. Solo se mira: el administrador no crea ni mueve solicitudes.
 */
export function PantallaEntregaDocumental() {
  const { gerencias, tiposDocumentales } = useDatosComunes()
  const { usuario, rol } = useSesion()
  const [parametros] = useSearchParams()
  const esUsuario = rol === 'usuario'
  const estados = (parametros.get('estado') ?? '').split(',').filter(Boolean)
  const [texto, setTexto] = useState('')
  const [origen, setOrigen] = useState<Origen>('todas')

  const consulta = useConsulta(async () => {
    const [solicitudes, documentos] = await Promise.all([
      listarTodo(servicios.solicitudes, { orden: { campo: 'fechaRecepcion', direccion: 'desc' }, ...(esUsuario ? { filtros: { solicitanteId: usuario.id } } : {}) }),
      listarTodo(servicios.documentos),
    ])
    return { solicitudes, enCalidad: new Set(documentos.filter((d) => d.estado === 'en_calidad').map((d) => d.solicitudId)) }
  }, `entrega-documental:${rol}:${usuario.id}`)

  const descripcionDe = (tipoIds: readonly string[]) =>
    tipoIds.map((id) => tiposDocumentales.find((t) => t.id === id)?.nombre).filter(Boolean).join(', ') || 'Sin tipo documental'

  const visibles = useMemo(() => {
    const buscado = normalizarTexto(texto)
    return (consulta.datos?.solicitudes ?? []).filter((s) => {
      if (estados.length > 0 && !estados.includes(s.estado)) return false
      if (origen === 'digital' && s.formato !== 'digital') return false
      if (origen === 'fisico' && s.formato === 'digital') return false
      if (!buscado) return true
      return normalizarTexto([s.codigoGenerico, s.solicitante, s.ubicacionTemporal ?? '', rutaGerencia(s.gerenciaId, gerencias), descripcionDe(s.tipoDocumentalIds)].join(' ')).includes(buscado)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consulta.datos, texto, origen, gerencias, tiposDocumentales, parametros])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
            Solicitudes generadas
          </h1>
          <p className="text-sm text-muted-foreground">
            {esUsuario ? 'Tus entregas digitales y solicitudes de recolección física.' : 'Historial completo de entregas digitales y solicitudes de recolección física registradas.'}
          </p>
        </div>
        {esUsuario && (
          <Button asChild>
            <Link to={rutaDe({ pantallaId: 'nueva-solicitud' })}>
              <Plus aria-hidden />
              Nueva entrega
            </Link>
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
        <div className="relative w-full max-w-md" role="search">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input type="search" className="pl-8" aria-label="Buscar solicitudes" placeholder="Buscar por código, descripción, gerencia o estación…" value={texto} onChange={(e) => setTexto(e.target.value)} />
        </div>
        <div role="tablist" aria-label="Origen" className="flex gap-1 rounded-lg bg-muted p-1">
          {ORIGENES.map(({ id, etiqueta }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={origen === id}
              onClick={() => setOrigen(id)}
              className={`rounded-md px-4 py-1.5 text-sm font-medium ${origen === id ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            >
              {etiqueta}
            </button>
          ))}
        </div>
      </div>

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {() => (
          <section className="rounded-xl border bg-card" aria-label="Solicitudes generadas">
            <p className="px-5 py-3 text-sm text-muted-foreground">
              Solicitudes mostradas: <strong className="text-foreground">{visibles.length}</strong>
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    {['Código solicitud', 'Descripción de la entrega', 'Origen / estación', 'Gerencia propietaria', 'Etapa actual', 'Fecha de registro'].map((t) => (
                      <th key={t} scope="col" className="px-5 py-2.5">
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((s) => {
                    const etapa = ETAPAS.find((e) => e.id === etapaDe(s, consulta.datos!.enCalidad))
                    const Icono = etapa?.icono
                    return (
                      <tr key={s.id} className="border-b last:border-0">
                        <td className="px-5 py-3 font-mono text-xs font-semibold text-primary">{s.codigoGenerico}</td>
                        <td className="min-w-56 px-5 py-3">
                          <span className="block font-medium">{descripcionDe(s.tipoDocumentalIds)}</span>
                          <span className="text-xs text-muted-foreground">Solicita: {s.solicitante}</span>
                        </td>
                        <td className="px-5 py-3">
                          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                            <FileText className="size-4" aria-hidden />
                            {ETIQUETAS_FORMATO_SOLICITUD[s.formato]}
                          </span>
                          {s.ubicacionTemporal && <span className="block text-xs text-muted-foreground">{s.ubicacionTemporal}</span>}
                        </td>
                        <td className="px-5 py-3 font-mono text-xs">{rutaGerencia(s.gerenciaId, gerencias)}</td>
                        <td className="px-5 py-3">
                          <span className="inline-flex items-center gap-1.5 font-medium text-primary">
                            {Icono && <Icono className="size-4" aria-hidden />}
                            {etapa ? etapa.titulo.slice(4) : 'Cancelada'}
                          </span>
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap text-right font-mono text-xs text-muted-foreground">{formatearFecha(s.fechaRecepcion)}</td>
                      </tr>
                    )
                  })}
                  {visibles.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-muted-foreground">
                        Ninguna solicitud coincide con la búsqueda.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </EstadoBloque>
    </div>
  )
}
