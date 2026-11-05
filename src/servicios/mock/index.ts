import { datos as datosEjemplo, type DatosEjemplo } from '@/datos'
import type { OcrService } from '../ocr/contrato'
import type { Servicios } from '../contratos'
import { crearRepositorio, demora } from './repositorio'

/** Implementación de `Servicios` sobre el JSON local. No guarda nada entre recargas. */
export function crearServiciosMock(ocr: OcrService, datos: DatosEjemplo = datosEjemplo): Servicios {
  return {
    usuarios: crearRepositorio(datos.usuarios, 'el usuario'),
    gerencias: crearRepositorio(datos.gerencias, 'la gerencia'),
    permisos: crearRepositorio(
      datos.permisos.map((permiso) => ({ ...permiso, id: `${permiso.usuarioId}:${permiso.gerenciaId}` })),
      'el permiso',
    ),
    proveedores: crearRepositorio(datos.proveedores, 'el proveedor'),
    campos: crearRepositorio(datos.campos, 'el campo'),
    tiposDocumentales: crearRepositorio(datos.tiposDocumentales, 'el tipo documental'),
    retencion: crearRepositorio(
      datos.retencion.map((fila) => ({ ...fila, id: fila.tipoDocumentalId })),
      'la fila de retención',
    ),
    solicitudes: crearRepositorio(datos.solicitudes, 'la solicitud'),
    documentos: crearRepositorio(datos.documentos, 'el documento'),
    cajas: crearRepositorio(datos.cajas, 'la caja'),
    paginas: crearRepositorio(datos.paginas, 'la página'),
    lotes: crearRepositorio(datos.lotes, 'el lote'),
    observaciones: crearRepositorio(datos.observaciones, 'la observación'),
    historial: crearRepositorio(datos.historial, 'el evento'),
    errores: crearRepositorio(datos.errores, 'el error'),
    prestamos: crearRepositorio(datos.prestamos, 'el préstamo'),
    vinculos: crearRepositorio(datos.vinculos, 'el vínculo'),
    ordenesRecogida: crearRepositorio(datos.ordenesRecogida, 'la orden de recogida'),
    ordenesTransporte: crearRepositorio(datos.ordenesTransporte, 'la orden de transporte'),
    obtenerCatalogos: () =>
      demora(() =>
        structuredClone({
          usuarios: datos.usuarios,
          gerencias: datos.gerencias,
          proveedores: datos.proveedores,
          campos: datos.campos,
          tiposDocumentales: datos.tiposDocumentales,
          configuracion: datos.configuracion,
        }),
      ),
    ocr,
  }
}
