import { datos as datosEjemplo, type DatosEjemplo } from '@/datos'
import type { OcrService } from '../ocr/contrato'
import type { Servicios } from '../contratos'
import { Almacen, type Almacenamiento } from './almacen'
import { crearRepositorioCajas } from './cajas'
import { crearRepositorioDocumentos } from './documentos'
import { crearRepositorio, demora } from './repositorio'
import { crearRepositorioSolicitudes } from './solicitudes'

interface OpcionesMock {
  /** Dónde sobreviven los cambios a una recarga. Sin él, duran lo que dure la página. */
  almacenamiento?: Almacenamiento | null
  /** Hora de los eventos de auditoría. */
  ahora?: () => string
}

/** Implementación de `Servicios` sobre el JSON local más los cambios guardados en el navegador. */
export function crearServiciosMock(
  ocr: OcrService,
  datos: DatosEjemplo = datosEjemplo,
  opciones: OpcionesMock = {},
): Servicios {
  const almacen = new Almacen(datos, opciones.almacenamiento ?? null)
  const ahora = opciones.ahora ?? (() => ahoraEnLaDemo(almacen.datos.configuracion.fechaReferencia))
  const de = <N extends keyof DatosEjemplo>(tabla: N) => () => almacen.datos[tabla]

  return {
    usuarios: crearRepositorio(de('usuarios'), 'el usuario'),
    gerencias: crearRepositorio(de('gerencias'), 'la gerencia'),
    permisos: crearRepositorio(
      () => almacen.datos.permisos.map((permiso) => ({ ...permiso, id: `${permiso.usuarioId}:${permiso.gerenciaId}` })),
      'el permiso',
    ),
    proveedores: crearRepositorio(de('proveedores'), 'el proveedor'),
    campos: crearRepositorio(de('campos'), 'el campo'),
    tiposDocumentales: crearRepositorio(de('tiposDocumentales'), 'el tipo documental'),
    retencion: crearRepositorio(
      () => almacen.datos.retencion.map((fila) => ({ ...fila, id: fila.tipoDocumentalId })),
      'la fila de retención',
    ),
    solicitudes: crearRepositorioSolicitudes(almacen, ahora),
    documentos: crearRepositorioDocumentos(almacen, ahora),
    cajas: crearRepositorioCajas(almacen, ahora),
    paginas: crearRepositorio(de('paginas'), 'la página'),
    lotes: crearRepositorio(de('lotes'), 'el lote'),
    observaciones: crearRepositorio(de('observaciones'), 'la observación'),
    historial: crearRepositorio(de('historial'), 'el evento'),
    errores: crearRepositorio(de('errores'), 'el error'),
    prestamos: crearRepositorio(de('prestamos'), 'el préstamo'),
    vinculos: crearRepositorio(de('vinculos'), 'el vínculo'),
    ordenesRecogida: crearRepositorio(de('ordenesRecogida'), 'la orden de recogida'),
    ordenesTransporte: crearRepositorio(de('ordenesTransporte'), 'la orden de transporte'),
    obtenerCatalogos: () =>
      demora(() =>
        structuredClone({
          usuarios: almacen.datos.usuarios,
          gerencias: almacen.datos.gerencias,
          proveedores: almacen.datos.proveedores,
          campos: almacen.datos.campos,
          tiposDocumentales: almacen.datos.tiposDocumentales,
          configuracion: almacen.datos.configuracion,
        }),
      ),
    restablecerDatos: () => demora(() => almacen.restablecer()),
    ocr,
  }
}

/** El "hoy" fijo de la demo, con la hora real, para que los eventos nuevos queden al día. */
function ahoraEnLaDemo(fechaReferencia: string): string {
  const hora = new Date().toTimeString().slice(0, 8)
  return `${fechaReferencia}T${hora}`
}
