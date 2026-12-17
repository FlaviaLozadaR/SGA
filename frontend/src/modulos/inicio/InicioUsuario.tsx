import { FileText, Plus, Search } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { COLOR_ORIGEN, ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { rutaGerencia } from '@/lib/gerencias'
import { textoSinResponsable, ETIQUETAS_ROL } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'
import { cargarContadores } from './contadores'
import { COLOR_ETAPA, ETAPAS, etapaDe, resumir } from './etapas'
import { BienvenidaDelInicio, EtapasDelFlujo, TarjetasDelFlujo } from './InicioFlujo'
import type { ContextoInicio } from './tipos'

/**
 * Inicio del Usuario: quien pide documentos. Tiene un buscador, tres números de sus propias solicitudes y la línea de etapas
 * solo con lo suyo. No ve el trabajo del equipo.
 */
export function InicioUsuario() {
  const { usuario, rol } = useSesion()
  const { usuarios, configuracion, gerencias, tiposDocumentales } = useDatosComunes()
  const navegar = useNavigate()
  const [texto, setTexto] = useState('')
  const ctx = useMemo<ContextoInicio>(() => ({ servicios, usuario, rol, usuarios, configuracion }), [usuario, rol, usuarios, configuracion])

  const consulta = useConsulta(async () => {
    const [contadores, propias, documentos] = await Promise.all([
      cargarContadores(ctx),
      listarTodo(servicios.solicitudes, { filtros: { solicitanteId: usuario.id } }),
      listarTodo(servicios.documentos),
    ])
    const enCalidad = new Set(documentos.filter((d) => d.estado === 'en_calidad').map((d) => d.solicitudId))
    const recientes = [...propias].sort((a, b) => b.fechaRecepcion.localeCompare(a.fechaRecepcion)).slice(0, 5)
    return { contadores, resumen: resumir(propias, documentos), recientes, enCalidad }
  }, `inicio-usuario:${usuario.id}`)

  function buscar(evento: FormEvent) {
    evento.preventDefault()
    const q = texto.trim()
    navegar(rutaDe({ pantallaId: 'busqueda', filtros: q ? { q } : {} }))
  }

  return (
    <div className="space-y-5">
      <BienvenidaDelInicio
        nombre={usuario.nombre}
        rol={ETIQUETAS_ROL[rol]}
        descripcion="Pide documentos al archivo y sigue el estado de tus solicitudes."
        etiquetaSuperior={`Sistema de Gestión de Archivo · ${ETIQUETAS_ROL[rol]}`}
        compacta
        conAccesosComunes={false}
        acciones={
          <>
            <Button asChild>
              <Link to={rutaDe({ pantallaId: 'nueva-solicitud' })}>
                <Plus aria-hidden />
                Nueva entrega
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={rutaDe({ pantallaId: 'busqueda' })}>
                <Search aria-hidden />
                Buscar en archivo
              </Link>
            </Button>
          </>
        }
      />

      <form role="search" onSubmit={buscar} className="flex gap-2 rounded-xl border bg-card p-3">
        <div className="relative flex-1">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            aria-label="Buscar documentos"
            placeholder="Escribe un nombre, un número de pedido o una descripción"
            className="h-9 pl-8 text-sm"
          />
        </div>
        <Button type="submit">
          Buscar
        </Button>
      </form>

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {({ contadores, resumen, recientes, enCalidad }) => (
          <>
            <section aria-label="Mis números">
              <TarjetasDelFlujo contadores={contadores} />
            </section>
            <EtapasDelFlujo resumen={resumen} compacta />
            <section aria-label="Mis solicitudes de entrega" className="rounded-xl border bg-card">
              <div className="flex flex-wrap items-start justify-between gap-2 p-5 pb-3">
                <div>
                  <h2 className="text-lg font-semibold">Mis solicitudes de entrega</h2>
                  <p className="text-sm text-muted-foreground">Tus últimas solicitudes, con su etapa y su responsable.</p>
                </div>
                <div className="flex gap-4 text-sm font-medium">
                  <Link to={rutaDe({ pantallaId: 'entrega-documental' })} className="text-primary hover:underline">
                    Ver todas
                  </Link>
                  <Link to={rutaDe({ pantallaId: 'busqueda' })} className="text-primary hover:underline">
                    Consultar repositorio
                  </Link>
                </div>
              </div>
              {recientes.length === 0 ? (
                <p className="border-t px-5 py-8 text-center text-sm text-muted-foreground">Todavía no has pedido documentos. Pulsa «Nueva entrega» para empezar.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-y bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                        {['Código solicitud', 'Documento / descripción', 'Origen', 'Gerencia propietaria', 'Etapa', 'Responsable'].map((t) => (
                          <th key={t} scope="col" className="px-5 py-2.5">
                            {t}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {recientes.map((s) => {
                        const etapa = ETAPAS.find((e) => e.id === etapaDe(s, enCalidad))
                        const Icono = etapa?.icono
                        const tipos = s.tipoDocumentalIds.map((id) => tiposDocumentales.find((t) => t.id === id)?.nombre).filter(Boolean).join(', ')
                        return (
                          <tr key={s.id} className="border-b last:border-0">
                            <td className="px-5 py-3 font-mono text-xs font-semibold text-primary">{s.codigoGenerico}</td>
                            <td className="min-w-56 px-5 py-3">
                              <span className="block font-medium">{tipos || 'Sin tipo documental'}</span>
                              <span className="text-xs text-muted-foreground">{s.cantidadDocumentos} documentos</span>
                            </td>
                            <td className="px-5 py-3">
                              <span className={`inline-flex items-center gap-1.5 ${COLOR_ORIGEN[s.formato]}`}>
                                <FileText className="size-4" aria-hidden />
                                {ETIQUETAS_FORMATO_SOLICITUD[s.formato]}
                              </span>
                            </td>
                            <td className="px-5 py-3 font-mono text-xs">{rutaGerencia(s.gerenciaId, gerencias)}</td>
                            <td className="px-5 py-3">
                              <span className={`inline-flex items-center gap-1.5 font-medium ${etapa ? COLOR_ETAPA[etapa.id] : 'text-muted-foreground'}`}>
                                {Icono && <Icono className="size-4" aria-hidden />}
                                {etapa ? etapa.titulo.slice(4) : 'Cancelada'}
                              </span>
                            </td>
                            <td className="px-5 py-3">{s.responsableId ? (usuarios.find((u) => u.id === s.responsableId)?.nombre ?? 'Usuario desconocido') : textoSinResponsable(s)}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </EstadoBloque>
    </div>
  )
}
