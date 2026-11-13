import { CATALOGOS_DE_CAMPOS } from '@/modelo'
import type {
  Caja,
  Campo,
  Catalogo,
  ConfiguracionEjemplo,
  Contenedor,
  Documento,
  Escaneo,
  EventoHistorial,
  Gerencia,
  Lote,
  Observacion,
  OrdenRecogida,
  OrdenTransporte,
  Pagina,
  Permiso,
  Prestamo,
  Proveedor,
  RegistroError,
  Reporte,
  Solicitud,
  TablaRetencion,
  TipoDeDato,
  Usuario,
  Vinculo,
} from '@/modelo'
import type { EjemploOcr } from '@/servicios/ocr/ocr-simulado'
import cajas from './cajas.json'
import camposCatalogos from './campos-catalogos.json'
import catalogoSga from './catalogo-sga.json'
import { construirCatalogo, idDeCatalogo, type CatalogoSga, type ConfiguracionDeCampos } from './catalogo'
import configuracion from './configuracion.json'
import documentos from './documentos.json'
import ejemplosOcr from './ejemplos-ocr.json'
import errores from './errores.json'
import escaneos from './escaneos.json'
import gerencias from './gerencias.json'
import historial from './historial.json'
import lotes from './lotes.json'
import observaciones from './observaciones.json'
import ordenesRecogida from './ordenes-recogida.json'
import ordenesTransporte from './ordenes-transporte.json'
import paginas from './paginas.json'
import permisos from './permisos.json'
import prestamos from './prestamos.json'
import proveedores from './proveedores.json'
import reportes from './reportes.json'
import retencion from './retencion.json'
import solicitudes from './solicitudes.json'
// NOTA: los nombres de pila y la asignación de roles son provisionales; el cliente los confirmará en la siguiente reunión.
import usuarios from './usuarios.json'
import vinculos from './vinculos.json'

const configuracionDeCampos = camposCatalogos as unknown as ConfiguracionDeCampos & { camposSinUso: SinUso[] }
const catalogo = construirCatalogo(catalogoSga as unknown as CatalogoSga, configuracionDeCampos)

const catalogos: Catalogo[] = CATALOGOS_DE_CAMPOS.map((nombre) => ({ id: idDeCatalogo(nombre), nombre }))

/** Campos de ejemplo que ningún tipo usa (0 tipos y 0 documentos): sirven para probar el borrado. */
interface SinUso {
  catalogo: string
  nombre: string
  tipoDato: TipoDeDato
  opciones?: string[]
}
const camposSinUso: Campo[] = configuracionDeCampos.camposSinUso.map((c, i) => ({
  id: `ca-${String(i + 1).padStart(3, '0')}`,
  nombre: c.nombre,
  tipoDato: c.tipoDato,
  catalogoId: idDeCatalogo(c.catalogo),
  ...(c.opciones ? { opciones: c.opciones } : {}),
}))

/**
 * Datos de ejemplo, editables. El JSON no conoce los tipos de unión del modelo:
 * esta conversión es el único lugar donde se confía en él, y `datos.test.ts`
 * comprueba estados, referencias y formatos.
 */
export const datos = {
  cajas: cajas as Caja[],
  catalogos,
  campos: [...catalogo.campos, ...camposSinUso],
  configuracion: configuracion as ConfiguracionEjemplo,
  /** Los cocidos con código. Empieza vacío: se crean al guardar un documento o al imprimir la etiqueta de uno que ya existía. */
  contenedores: [] as Contenedor[],
  documentos: documentos as unknown as Documento[],
  ejemplosOcr: ejemplosOcr as EjemploOcr[],
  errores: errores as RegistroError[],
  escaneos: escaneos as Escaneo[],
  gerencias: gerencias as Gerencia[],
  historial: historial as EventoHistorial[],
  lotes: lotes as Lote[],
  observaciones: observaciones as Observacion[],
  ordenesRecogida: ordenesRecogida as OrdenRecogida[],
  ordenesTransporte: ordenesTransporte as OrdenTransporte[],
  paginas: paginas as Pagina[],
  permisos: permisos as Permiso[],
  prestamos: prestamos as Prestamo[],
  proveedores: proveedores as Proveedor[],
  /** Reportes dados de alta en Configuración › Administración de reportes. Datos de ejemplo. */
  reportes: reportes as Reporte[],
  retencion: retencion as TablaRetencion[],
  solicitudes: solicitudes as Solicitud[],
  /** Tipos de contenedor que se ofrecen al registrar; se editan desde el formulario y se guardan aparte. */
  tiposContenedor: [...(configuracion as ConfiguracionEjemplo).tiposContenedor],
  tiposDocumentales: catalogo.tiposDocumentales,
  usuarios: usuarios as Usuario[],
  vinculos: vinculos as Vinculo[],
}

export type DatosEjemplo = typeof datos
