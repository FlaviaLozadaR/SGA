import { CATALOGOS_DE_CAMPOS } from '@/modelo'
import type {
  Caja,
  Carpeta,
  Prestamo,
  CategoriaDocumental,
  TipoDeCarpeta,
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
  Proveedor,
  RegistroError,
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
import proveedores from './proveedores.json'
import retencion from './retencion.json'
import solicitudes from './solicitudes.json'
// NOTA: los nombres de pila y la asignación de roles son provisionales; el cliente los confirmará en la siguiente reunión.
import usuarios from './usuarios.json'
import vinculos from './vinculos.json'
import carpetas from './carpetas.json'
import prestamos from './prestamos.json'
import categorias from './categorias.json'
import tiposDeCarpeta from './tiposDeCarpeta.json'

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
  carpetas: carpetas as Carpeta[],
  /** Las categorías documentales con su descripción; las que un tipo nombra y no están aquí se suman al consultar. */
  categorias: categorias as CategoriaDocumental[],
  catalogos,
  campos: [...catalogo.campos, ...camposSinUso],
  configuracion: configuracion as ConfiguracionEjemplo,
  /** Los cosidos con código. Empieza vacío: se crean al guardar un documento o al imprimir la etiqueta de uno que ya existía. */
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
  /** Los préstamos de documentos físicos; empieza vacío: se crean desde Búsqueda. */
  prestamos: prestamos as Prestamo[],
  proveedores: proveedores as Proveedor[],
  retencion: retencion as TablaRetencion[],
  solicitudes: solicitudes as Solicitud[],
  /** Tipos de contenedor que se ofrecen al registrar; se editan desde el formulario y se guardan aparte. */
  tiposContenedor: [...(configuracion as ConfiguracionEjemplo).tiposContenedor],
  /** Los tipos de carpeta de proceso (plantillas), que se editan en Configuración. */
  tiposDeCarpeta: tiposDeCarpeta as TipoDeCarpeta[],
  tiposDocumentales: catalogo.tiposDocumentales,
  usuarios: usuarios as Usuario[],
  vinculos: vinculos as Vinculo[],
}

export type DatosEjemplo = typeof datos
