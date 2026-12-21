import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { fechaLocalHoy, formatearFecha } from '@/lib/fechas'
import { ETIQUETAS_ROL } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { armarExcelDelReporte } from './excelDelReporte'
import { ModificarDisposicion } from './ModificarDisposicion'
import {
  aFilasDeTexto,
  armarFilas,
  codigosConSubareas,
  columnasValidas,
  CRITERIOS_VACIOS,
  DISPOSICION_GENERAL,
  disposicionesVisibles,
  filtrarFilas,
  ID_DISPOSICION_GENERAL,
  idDeDisposicion,
  nombreDeExcel,
  type Criterios,
  type Disposicion,
  type FilaDeReporte,
} from './reporte'
import { SeleccionDeReporte } from './SeleccionDeReporte'
import { TablaDeReporte } from './TablaDeReporte'

const CLAVE_DISPOSICIONES = 'archivo-digital.reportes.layouts'
const CLAVE_POR_DEFECTO = 'archivo-digital.reportes.layout-por-defecto'

function leerGuardadas(): Disposicion[] {
  try {
    const crudo = window.localStorage.getItem(CLAVE_DISPOSICIONES)
    const lista = crudo ? (JSON.parse(crudo) as Disposicion[]) : []
    return Array.isArray(lista) ? lista.map((d) => ({ ...d, columnas: columnasValidas(d.columnas ?? []), delSistema: false })) : []
  } catch {
    return []
  }
}

function leerPorDefecto(): string | null {
  try {
    return window.localStorage.getItem(CLAVE_POR_DEFECTO)
  } catch {
    return null
  }
}

function escribir(clave: string, valor: string | null) {
  try {
    if (valor === null) window.localStorage.removeItem(clave)
    else window.localStorage.setItem(clave, valor)
  } catch {
    /* Sin almacenamiento: el layout vale hasta cerrar la pantalla. */
  }
}

/**
 * «Reportes»: como el reporte de Mariela (estilo ALV de SAP). Primero se eligen los criterios; luego se ve la tabla de documentos con
 * las columnas de un layout, que se puede modificar, guardar con otro nombre y dejar como el de por defecto. Se descarga en CSV para Excel.
 */
export function PantallaReportes() {
  const { gerencias, tiposDocumentales, usuarios } = useDatosComunes()
  const [vista, setVista] = useState<'seleccion' | 'tabla'>('seleccion')
  const [criterios, setCriterios] = useState<Criterios>(CRITERIOS_VACIOS)
  const [ejecutados, setEjecutados] = useState<Criterios>(CRITERIOS_VACIOS)
  const [guardadas, setGuardadas] = useState<Disposicion[]>(leerGuardadas)
  const [idPorDefecto, setIdPorDefecto] = useState<string | null>(leerPorDefecto)
  const [elegida, setElegida] = useState<string | null>(null)
  const [temporal, setTemporal] = useState<Disposicion | null>(null)
  const [modificando, setModificando] = useState(false)

  const consulta = useConsulta(async () => {
    const [documentos, solicitudes, cajas, prestamos, carpetas] = await Promise.all([
      listarTodo(servicios.documentos),
      listarTodo(servicios.solicitudes),
      listarTodo(servicios.cajas),
      listarTodo(servicios.prestamos),
      listarTodo(servicios.carpetas),
    ])
    return { documentos, solicitudes, cajas, prestamos, carpetas }
  }, 'reportes')

  const hoy = fechaLocalHoy()
  const filas = useMemo(() => (consulta.datos ? armarFilas({ ...consulta.datos, usuarios, gerencias, tiposDocumentales, hoy }) : []), [consulta.datos, usuarios, gerencias, tiposDocumentales, hoy])

  const disposiciones = useMemo(() => disposicionesVisibles(guardadas, idPorDefecto), [guardadas, idPorDefecto])
  const idActual = elegida && disposiciones.some((d) => d.id === elegida) ? elegida : (disposiciones.find((d) => d.porDefecto)?.id ?? ID_DISPOSICION_GENERAL)
  const actual = temporal?.id === idActual ? temporal : (disposiciones.find((d) => d.id === idActual) ?? DISPOSICION_GENERAL)

  const categorias = useMemo(() => [...new Set(tiposDocumentales.map((t) => t.grupo?.trim() || t.nombre))].sort((a, b) => a.localeCompare(b, 'es')), [tiposDocumentales])
  const tipos = useMemo(() => {
    const delaCategoria = criterios.category ? tiposDocumentales.filter((t) => (t.grupo?.trim() || t.nombre) === criterios.category) : tiposDocumentales
    return [...new Set(delaCategoria.map((t) => t.subtipo?.trim() || t.nombre))].sort((a, b) => a.localeCompare(b, 'es'))
  }, [tiposDocumentales, criterios.category])
  const responsables = useMemo(
    () =>
      usuarios
        .filter((u) => u.activo && u.roles.some((r) => r === 'administrador' || r === 'colaborador' || r === 'auxiliar'))
        .map((u) => ({ nombre: u.nombre, rol: ETIQUETAS_ROL[u.roles[0] ?? 'usuario'] }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [usuarios],
  )

  const resultado = useMemo(
    () => filtrarFilas(filas, ejecutados, ejecutados.gerencia ? codigosConSubareas(gerencias, ejecutados.gerencia) : null),
    [filas, ejecutados, gerencias],
  )

  function ejecutar(con: Criterios) {
    setEjecutados(con)
    setElegida(null)
    setTemporal(null)
    setVista('tabla')
  }

  function guardarLista(lista: Disposicion[]) {
    setGuardadas(lista)
    escribir(CLAVE_DISPOSICIONES, JSON.stringify(lista))
  }

  function elegirPorDefecto(id: string | null) {
    setIdPorDefecto(id)
    escribir(CLAVE_POR_DEFECTO, id)
  }

  function guardarComo(nueva: Disposicion) {
    const id = idDeDisposicion(nueva.nombre, [])
    const guardada: Disposicion = { ...nueva, id, delSistema: false }
    guardarLista([...guardadas.filter((d) => d.id !== id), guardada])
    if (nueva.porDefecto) elegirPorDefecto(id)
    else if (idPorDefecto === id) elegirPorDefecto(null)
    setElegida(id)
    setTemporal(null)
    setModificando(false)
    toast.success(`Se guardó el layout «${guardada.nombre}».`)
  }

  async function exportar(visibles: FilaDeReporte[]) {
    if (visibles.length === 0) {
      toast.error('No hay registros para descargar con estos criterios.')
      return
    }
    const buffer = await armarExcelDelReporte(aFilasDeTexto(visibles, actual.columnas), `Reporte de documentos — ${actual.nombre}`, `Generado el ${formatearFecha(hoy)} · ${visibles.length} ${visibles.length === 1 ? 'registro' : 'registros'}`)
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
    const url = URL.createObjectURL(blob)
    const enlace = document.createElement('a')
    enlace.href = url
    enlace.download = nombreDeExcel(actual.nombre, hoy)
    document.body.appendChild(enlace)
    enlace.click()
    enlace.remove()
    URL.revokeObjectURL(url)
    toast.success('Se descargó el reporte en Excel (.xlsx).')
  }

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <p className="text-xs font-medium tracking-widest text-amber-700 uppercase">Gestión</p>
        <h1 tabIndex={-1} className="mt-1 text-2xl font-semibold tracking-tight outline-none">
          Reportes
        </h1>
        <p className="text-sm text-muted-foreground">Elige los criterios, ejecuta el reporte y descárgalo con las columnas que necesites.</p>
      </div>

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-96 w-full" />}>
        {() =>
          vista === 'seleccion' ? (
          <SeleccionDeReporte
            criterios={criterios}
            alCambiar={(cambio) => setCriterios((c) => ({ ...c, ...cambio }))}
            alEjecutar={() => ejecutar(criterios)}
            alVerTodo={() => {
              setCriterios(CRITERIOS_VACIOS)
              ejecutar(CRITERIOS_VACIOS)
            }}
            totalDeDocumentos={filas.length}
            gerencias={gerencias}
            categorias={categorias}
            tipos={tipos}
            responsables={responsables}
          />
          ) : (
          <TablaDeReporte
            filas={resultado}
            totalDeLaBase={filas.length}
            disposiciones={disposiciones}
            disposicion={actual}
            alElegirDisposicion={(id) => {
              setElegida(id)
              setTemporal(null)
            }}
            alModificarDisposicion={() => setModificando(true)}
            alVolver={() => setVista('seleccion')}
            alExportar={exportar}
          />
          )
        }
      </EstadoBloque>

      {modificando && (
        <ModificarDisposicion
          key={actual.id}
          disposicion={actual}
          alAplicar={(d) => {
            setTemporal(d)
            setModificando(false)
          }}
          alGuardarComo={guardarComo}
          alRestablecer={() => {
            elegirPorDefecto(null)
            setElegida(ID_DISPOSICION_GENERAL)
            setTemporal(null)
            setModificando(false)
            toast.success('Se volvió a la vista general.')
          }}
          alCerrar={() => setModificando(false)}
        />
      )}
    </div>
  )
}
