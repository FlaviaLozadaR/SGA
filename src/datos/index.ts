import type {
  Caja,
  CampoAdministrado,
  ConfiguracionEjemplo,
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
  Solicitud,
  TablaRetencion,
  Usuario,
  Vinculo,
} from '@/modelo'
import type { EjemploOcr } from '@/servicios/ocr/ocr-simulado'
import cajas from './cajas.json'
import camposAdministracion from './campos-administracion.json'
import catalogoSga from './catalogo-sga.json'
import { construirCatalogo, type CatalogoSga } from './catalogo'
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
import retencion from './retencion.json'
import solicitudes from './solicitudes.json'
// NOTA: los nombres de pila y la asignación de roles son provisionales; el cliente los confirmará en la siguiente reunión.
import usuarios from './usuarios.json'
import vinculos from './vinculos.json'

const catalogo = construirCatalogo(catalogoSga as unknown as CatalogoSga)

/**
 * Datos de ejemplo, editables. El JSON no conoce los tipos de unión del modelo:
 * esta conversión es el único lugar donde se confía en él, y `datos.test.ts`
 * comprueba estados, referencias y formatos.
 */
export const datos = {
  cajas: cajas as Caja[],
  campos: catalogo.campos,
  // Campos de la maqueta de Administración (catálogos y campos): se les da un id interno según su orden.
  camposAdministracion: (camposAdministracion as Omit<CampoAdministrado, 'id'>[]).map((campo, i) => ({ id: `ca-${String(i + 1).padStart(3, '0')}`, ...campo })) as CampoAdministrado[],
  configuracion: configuracion as ConfiguracionEjemplo,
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
  retencion: retencion as TablaRetencion[],
  solicitudes: solicitudes as Solicitud[],
  tiposDocumentales: catalogo.tiposDocumentales,
  usuarios: usuarios as Usuario[],
  vinculos: vinculos as Vinculo[],
}

export type DatosEjemplo = typeof datos
