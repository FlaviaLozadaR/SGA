import { esOperativo } from '@/modelo/permisos'
import { ArrowLeft, ArrowRight, MoreHorizontal, Printer } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { EsqueletoFilas } from '@/components/comunes/EsqueletoFilas'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearFecha } from '@/lib/fechas'
import type { Documento } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'
import { BotonCrearRegistro } from '../inicio/BotonCrearRegistro'
import { destinoEtiquetaDeDocumento } from './etiquetas'
import {
  ESTADOS_DE_ENTREGA,
  ETIQUETAS_ESTADO_DE_ENTREGA,
  letraDeVersion,
  opcionesDeGerencia,
  paginarEntrega,
  traerDocumentos,
  ubicacionDelDocumento,
  type ConsultaDeEntrega,
  type EstadoDeEntrega,
} from './entrega'

const TODAS = '__todas'

/**
 * «Entrega de documentos»: se elige el estado (Borrador, Pendientes, Verificados, Rechazados o Aprobado) y la gerencia, se pulsa
 * «Traer documentos» y sale la lista, como en el SGA actual. Mientras no se pulse el botón, la lista no cambia.
 */
export function PantallaEntregaDocumentos() {
  const { gerencias, tiposDocumentales } = useDatosComunes()
  const { rol } = useSesion()
  const consultaDocs = useConsulta(() => listarTodo(servicios.documentos), 'entrega:documentos')
  const consultaCajas = useConsulta(() => listarTodo(servicios.cajas), 'entrega:cajas')

  const [estado, setEstado] = useState<EstadoDeEntrega>('pendientes')
  const [gerenciaId, setGerenciaId] = useState(TODAS)
  const [traida, setTraida] = useState<ConsultaDeEntrega | null>(null)
  const [pagina, setPagina] = useState(1)

  const opciones = useMemo(() => opcionesDeGerencia(gerencias), [gerencias])
  const documentos = useMemo(
    () => (traida && consultaDocs.datos ? traerDocumentos(consultaDocs.datos, traida, gerencias) : []),
    [traida, consultaDocs.datos, gerencias],
  )
  const vista = paginarEntrega(documentos, pagina)
  const numeroDeCaja = (cajaId: string | null) => (cajaId ? (consultaCajas.datos?.find((c) => c.id === cajaId)?.numero ?? '') : '')
  const tipoDe = (id: string) => tiposDocumentales.find((t) => t.id === id)?.nombre ?? id

  function traer() {
    setTraida({ estado, gerenciaId: gerenciaId === TODAS ? '' : gerenciaId })
    setPagina(1)
  }

  const botonesDePagina = (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="sm" aria-label="Página anterior" disabled={vista.pagina <= 1} onClick={() => setPagina(vista.pagina - 1)}>
        <ArrowLeft aria-hidden />
      </Button>
      <Button variant="outline" size="sm" aria-label="Página siguiente" disabled={vista.pagina >= vista.totalPaginas} onClick={() => setPagina(vista.pagina + 1)}>
        <ArrowRight aria-hidden />
      </Button>
      <span className="text-xs tabular-nums text-muted-foreground">
        Página {vista.pagina} de {vista.totalPaginas}
      </span>
    </div>
  )

  return (
    <div className="space-y-5">
      <EncabezadoPagina titulo="Entrega de documentos" descripcion="Elige el estado y la gerencia, y trae los documentos." />

      <div className="space-y-3">
        <RadioGroup
          value={estado}
          onValueChange={(valor) => setEstado(valor as EstadoDeEntrega)}
          className="flex flex-wrap gap-x-5 gap-y-2"
          aria-label="Estado de los documentos"
        >
          {ESTADOS_DE_ENTREGA.map((opcion) => (
            <div key={opcion} className="flex items-center gap-2">
              <RadioGroupItem value={opcion} id={`estado-entrega-${opcion}`} />
              <Label htmlFor={`estado-entrega-${opcion}`} className="font-normal">
                {ETIQUETAS_ESTADO_DE_ENTREGA[opcion]}
              </Label>
            </div>
          ))}
        </RadioGroup>

        <div className="flex flex-wrap items-center gap-3">
          <div className="w-72 max-w-full">
            <Label htmlFor="gerencia-entrega" className="sr-only">
              Gerencia
            </Label>
            <Select value={gerenciaId} onValueChange={setGerenciaId}>
              <SelectTrigger id="gerencia-entrega" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-80">
                <SelectItem value={TODAS}>Todas las Gerencias</SelectItem>
                {opciones.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.ruta}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={traer}>Traer documentos</Button>
        </div>
      </div>

      {!traida ? (
        <p role="status" className="rounded-md border border-dashed bg-muted/40 px-4 py-6 text-center text-sm text-muted-foreground">
          Elige el estado y la gerencia, y pulsa «Traer documentos».
        </p>
      ) : (
        <EstadoBloque consulta={consultaDocs} esqueleto={<EsqueletoFilas filas={6} />} esVacio={() => false}>
          {() => (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {botonesDePagina}
                <p aria-live="polite" className="text-sm text-muted-foreground">
                  {vista.total === 0 ? 'Ningún documento' : `${vista.total} ${vista.total === 1 ? 'documento' : 'documentos'}`} · {ETIQUETAS_ESTADO_DE_ENTREGA[traida.estado]}
                </p>
              </div>

              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-primary hover:bg-primary">
                      {['Código Barra', 'Código', 'Título', 'Versión', 'Fecha Registro', 'Fecha Doc', 'Tema', 'Tipo', 'Ubicación'].map((titulo) => (
                        <TableHead key={titulo} className="text-center font-semibold text-primary-foreground">
                          {titulo}
                        </TableHead>
                      ))}
                      {traida.estado === 'verificados' && <TableHead className="w-12 text-primary-foreground" aria-label="Opciones" />}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {vista.filas.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={traida.estado === 'verificados' ? 10 : 9} className="py-8 text-center text-muted-foreground">
                          No hay documentos {ETIQUETAS_ESTADO_DE_ENTREGA[traida.estado].toLowerCase()} en esa gerencia.
                        </TableCell>
                      </TableRow>
                    ) : (
                      vista.filas.map((d) => (
                        <FilaDeDocumento key={d.id} documento={d} ubicacion={ubicacionDelDocumento(d, numeroDeCaja(d.cajaId))} tipo={tipoDe(d.tipoDocumentalId)} conOpciones={traida.estado === 'verificados'} />
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {botonesDePagina}
            </div>
          )}
        </EstadoBloque>
      )}

      {/* Solo un Colaborador registra documentos: «Nuevo documento» abre el registro de una de sus solicitudes. */}
      {esOperativo(rol) && (
        <div className="border-t pt-4">
          <BotonCrearRegistro etiqueta="Nuevo documento" />
        </div>
      )}
    </div>
  )
}

function FilaDeDocumento({ documento: d, ubicacion, tipo, conOpciones }: { documento: Documento; ubicacion: string; tipo: string; conOpciones: boolean }) {
  return (
    <TableRow>
      <TableCell className="font-mono text-xs tabular-nums">{d.codigoBarras}</TableCell>
      <TableCell className="text-xs">{d.codigoDocumento ?? ''}</TableCell>
      <TableCell className="min-w-56 whitespace-normal">{d.titulo}</TableCell>
      <TableCell className="text-center">{letraDeVersion(d.version)}</TableCell>
      <TableCell className="whitespace-nowrap text-xs">{formatearFecha(d.fechaRegistro)}</TableCell>
      <TableCell className="whitespace-nowrap text-xs">{d.fechaDocumento ? formatearFecha(d.fechaDocumento) : ''}</TableCell>
      <TableCell className="min-w-40 whitespace-normal text-xs">{d.tema ?? ''}</TableCell>
      <TableCell className="min-w-40 whitespace-normal text-xs">{tipo}</TableCell>
      <TableCell className="whitespace-nowrap text-xs">{ubicacion}</TableCell>
      {conOpciones && (
        <TableCell>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label={`Opciones del documento ${d.codigoBarras}`} title="Opciones">
                <MoreHorizontal aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link to={rutaDe({ pantallaId: 'detalle-solicitud', parametros: { id: d.solicitudId } })}>Ver la solicitud</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to={rutaDe(destinoEtiquetaDeDocumento(d.codigoBarras))}>
                  <Printer aria-hidden /> Imprimir código de barras
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </TableCell>
      )}
    </TableRow>
  )
}
