import { Database, Filter, Play, RotateCcw, Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { CampoFecha } from '@/components/comunes/CampoFecha'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Gerencia } from '@/modelo'
import { CRITERIOS_VACIOS, ESTADOS_DE_PRESTAMO_DE_REPORTE, ETAPAS_DE_REPORTE, type Criterios } from './reporte'

const TODOS = '__todos__'

function Lista({ id, valor, alCambiar, textoVacio, opciones }: { id: string; valor: string; alCambiar: (v: string) => void; textoVacio: string; opciones: { valor: string; texto: string }[] }) {
  return (
    <Select value={valor || TODOS} onValueChange={(v) => alCambiar(v === TODOS ? '' : v)}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={TODOS}>{textoVacio}</SelectItem>
        {opciones.map((o) => (
          <SelectItem key={o.valor} value={o.valor}>
            {o.texto}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function Renglon({ etiqueta, htmlFor, children }: { etiqueta: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="grid items-center gap-2 md:grid-cols-12">
      <label htmlFor={htmlFor} className="text-sm font-medium md:col-span-3">
        {etiqueta}
      </label>
      {children}
    </div>
  )
}

function Rango({ id, etiqueta, desde, hasta, alCambiar, ejemploDesde, ejemploHasta }: { id: string; etiqueta: string; desde: string; hasta: string; alCambiar: (desde: string, hasta: string) => void; ejemploDesde: string; ejemploHasta: string }) {
  return (
    <Renglon etiqueta={etiqueta} htmlFor={`${id}-desde`}>
      <div className="md:col-span-4">
        <Input id={`${id}-desde`} value={desde} onChange={(e) => alCambiar(e.target.value, hasta)} placeholder={`Desde (ej. ${ejemploDesde})`} className="font-mono" />
      </div>
      <div className="text-center text-sm text-muted-foreground md:col-span-1">a</div>
      <div className="md:col-span-4">
        <Input id={`${id}-hasta`} aria-label={`${etiqueta} hasta`} value={hasta} onChange={(e) => alCambiar(desde, e.target.value)} placeholder={`Hasta (ej. ${ejemploHasta})`} className="font-mono" />
      </div>
    </Renglon>
  )
}

interface Props {
  criterios: Criterios
  alCambiar: (cambio: Partial<Criterios>) => void
  alEjecutar: () => void
  alVerTodo: () => void
  totalDeDocumentos: number
  gerencias: readonly Gerencia[]
  categorias: string[]
  tipos: string[]
  responsables: { nombre: string; rol: string }[]
}

/** Primera pantalla de Reportes: se eligen los criterios y se ejecuta. */
export function SeleccionDeReporte({ criterios, alCambiar, alEjecutar, alVerTodo, totalDeDocumentos, gerencias, categorias, tipos, responsables }: Props) {
  const limpiar = () => alCambiar(CRITERIOS_VACIOS)
  const siglas = [...gerencias].sort((a, b) => a.codigo.localeCompare(b.codigo))

  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/40 px-5 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={alEjecutar}>
            <Play className="size-4" aria-hidden /> Ejecutar reporte
          </Button>
          <Button type="button" variant="outline" onClick={alVerTodo} title="Mostrar todos los documentos sin aplicar filtros">
            <Database className="size-4" aria-hidden /> Ver base completa ({totalDeDocumentos})
          </Button>
        </div>
        <Button type="button" variant="outline" onClick={limpiar}>
          <RotateCcw className="size-4" aria-hidden /> Limpiar parámetros
        </Button>
      </div>

      <div className="p-5">
        <div className="overflow-hidden rounded-xl border">
          <div className="flex items-center gap-2 border-b bg-muted/40 px-4 py-2.5 text-sm font-semibold">
            <Filter className="size-4 text-primary" aria-hidden />
            Criterios de selección y rangos de búsqueda
          </div>

          <div className="space-y-4 p-5">
            <Rango id="rep-solicitud" etiqueta="Cód. Solicitud" desde={criterios.intakeFrom} hasta={criterios.intakeTo} alCambiar={(d, h) => alCambiar({ intakeFrom: d, intakeTo: h })} ejemploDesde="2026-0001" ejemploHasta="2026-0999" />
            <Rango id="rep-documento" etiqueta="Cód. Documento" desde={criterios.docCodeFrom} hasta={criterios.docCodeTo} alCambiar={(d, h) => alCambiar({ docCodeFrom: d, docCodeTo: h })} ejemploDesde="000000001" ejemploHasta="000009999" />

            <Renglon etiqueta="Fecha de ingreso" htmlFor="rep-fecha-desde">
              <div className="md:col-span-4">
                <CampoFecha id="rep-fecha-desde" valor={criterios.dateFrom} alCambiar={(iso) => alCambiar({ dateFrom: iso || '' })} />
              </div>
              <div className="text-center text-sm text-muted-foreground md:col-span-1">a</div>
              <div className="md:col-span-4">
                <CampoFecha id="rep-fecha-hasta" aria-label="Fecha de ingreso hasta" valor={criterios.dateTo} alCambiar={(iso) => alCambiar({ dateTo: iso || '' })} />
              </div>
            </Renglon>

            <div className="border-t" />

            <Renglon etiqueta="Gerencia propietaria" htmlFor="rep-gerencia">
              <div className="md:col-span-9">
                <Lista id="rep-gerencia" valor={criterios.gerencia} alCambiar={(v) => alCambiar({ gerencia: v })} textoVacio="Todas las gerencias" opciones={siglas.map((g) => ({ valor: g.codigo, texto: `${g.codigo} - ${g.nombre}` }))} />
              </div>
            </Renglon>

            <Renglon etiqueta="Categoría" htmlFor="rep-categoria">
              <div className="md:col-span-4">
                <Lista id="rep-categoria" valor={criterios.category} alCambiar={(v) => alCambiar({ category: v, docType: '' })} textoVacio="Todas las categorías" opciones={categorias.map((c) => ({ valor: c, texto: c }))} />
              </div>
              <label htmlFor="rep-tipo" className="pr-2 text-sm font-medium md:col-span-2 md:text-right">
                Tipo documental
              </label>
              <div className="md:col-span-3">
                <Lista id="rep-tipo" valor={criterios.docType} alCambiar={(v) => alCambiar({ docType: v })} textoVacio="Todos los tipos" opciones={tipos.map((t) => ({ valor: t, texto: t }))} />
              </div>
            </Renglon>

            <Renglon etiqueta="Etapa" htmlFor="rep-etapa">
              <div className="md:col-span-4">
                <Lista id="rep-etapa" valor={criterios.stage} alCambiar={(v) => alCambiar({ stage: v })} textoVacio="Todas las etapas" opciones={ETAPAS_DE_REPORTE.map((e) => ({ valor: e, texto: e }))} />
              </div>
              <label htmlFor="rep-origen" className="pr-2 text-sm font-medium md:col-span-2 md:text-right">
                Origen
              </label>
              <div className="md:col-span-3">
                <Lista
                  id="rep-origen"
                  valor={criterios.origin}
                  alCambiar={(v) => alCambiar({ origin: v })}
                  textoVacio="Físico y digital"
                  opciones={[
                    { valor: 'Físico', texto: 'Físico' },
                    { valor: 'Digital', texto: 'Digital' },
                  ]}
                />
              </div>
            </Renglon>

            <Rango id="rep-caja" etiqueta="Código de caja" desde={criterios.boxFrom} hasta={criterios.boxTo} alCambiar={(d, h) => alCambiar({ boxFrom: d, boxTo: h })} ejemploDesde="013000020" ejemploHasta="013000099" />

            <Renglon etiqueta="Estado de préstamo" htmlFor="rep-prestamo">
              <div className="md:col-span-9">
                <Lista id="rep-prestamo" valor={criterios.prestamoStatus} alCambiar={(v) => alCambiar({ prestamoStatus: v })} textoVacio="Todos los estados" opciones={ESTADOS_DE_PRESTAMO_DE_REPORTE.map((e) => ({ valor: e, texto: e }))} />
              </div>
            </Renglon>

            <Renglon etiqueta="Documento PDF" htmlFor="rep-pdf">
              <div className="md:col-span-4">
                <Lista
                  id="rep-pdf"
                  valor={criterios.hasPdf}
                  alCambiar={(v) => alCambiar({ hasPdf: v })}
                  textoVacio="Con o sin PDF"
                  opciones={[
                    { valor: 'Sí', texto: 'Con archivo PDF' },
                    { valor: 'No', texto: 'Sin archivo PDF' },
                  ]}
                />
              </div>
              <label htmlFor="rep-concluido" className="pr-2 text-sm font-medium md:col-span-2 md:text-right">
                Concluido
              </label>
              <div className="md:col-span-3">
                <Lista
                  id="rep-concluido"
                  valor={criterios.concluded}
                  alCambiar={(v) => alCambiar({ concluded: v })}
                  textoVacio="Todos"
                  opciones={[
                    { valor: 'Sí', texto: 'Sí (en Archivo Final)' },
                    { valor: 'No', texto: 'No (en proceso)' },
                  ]}
                />
              </div>
            </Renglon>

            <Renglon etiqueta="Responsable" htmlFor="rep-responsable">
              <div className="md:col-span-9">
                <Lista id="rep-responsable" valor={criterios.assignee} alCambiar={(v) => alCambiar({ assignee: v })} textoVacio="Todos los responsables" opciones={responsables.map((r) => ({ valor: r.nombre, texto: `${r.nombre} (${r.rol})` }))} />
              </div>
            </Renglon>

            <Renglon etiqueta="Descripción / palabras clave" htmlFor="rep-palabras">
              <div className="relative md:col-span-9">
                <Search className="absolute top-2.5 left-3 size-4 text-muted-foreground" aria-hidden />
                <Input id="rep-palabras" value={criterios.searchSubject} onChange={(e) => alCambiar({ searchSubject: e.target.value })} placeholder="Buscar por descripción, documento, solicitante o carpeta de proceso…" className="pl-9" />
              </div>
            </Renglon>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-end gap-3">
          <Button type="button" variant="outline" onClick={limpiar}>
            Limpiar
          </Button>
          <Button type="button" onClick={alEjecutar}>
            <Play className="size-4" aria-hidden /> Ejecutar reporte
          </Button>
        </div>
      </div>
    </section>
  )
}
