import { crearRepositorioGerencias } from './gerencias'
import { datos as datosEjemplo, type DatosEjemplo } from '@/datos'
import { ahoraLocalISO } from '@/lib/fechas'
import { LimpiezaReal } from '../limpieza/limpieza-real'
import type { LimpiezaService } from '../limpieza/contrato'
import type { OcrService } from '../ocr/contrato'
import type { Servicios } from '../contratos'
import { Almacen, type Almacenamiento } from './almacen'
import { crearRepositorioCajas } from './cajas'
import { crearRepositorioCalidad } from './calidad'
import { crearRepositorioCategorias } from './categorias'
import { crearRepositorioCarpetas, crearRepositorioTiposDeCarpeta } from './carpetas'
import { crearRepositorioPrestamos } from './prestamos'
import { crearRepositorioContenedores } from './contenedores'
import { crearRepositorioCamposAdministrados } from './camposAdministrados'
import { crearRepositorioDigitalizacion } from './digitalizacion'
import { crearRepositorioDocumentos } from './documentos'
import { crearRepositorio, demora } from './repositorio'
import { crearRepositorioRecuperaciones } from './recuperaciones'
import { crearRepositorioSolicitudes } from './solicitudes'
import { crearRepositorioTiposAdministrados } from './tiposAdministrados'
import { crearRepositorioTiposContenedor } from './tiposContenedor'
import { crearRepositorioUsuariosAdministrados } from './usuariosAdministrados'

interface OpcionesMock {
  /** Dónde sobreviven los cambios a una recarga. Sin él, duran lo que dure la página. */
  almacenamiento?: Almacenamiento | null
  /** Hora de los eventos de auditoría. */
  ahora?: () => string
  /** El servicio que limpia las imágenes. Sin él, los métodos de `limpieza` fallan con «no está activo». */
  limpieza?: LimpiezaService
}

/** Implementación de `Servicios` sobre el JSON local más los cambios guardados en el navegador. */
export function crearServiciosMock(
  ocr: OcrService,
  datos: DatosEjemplo = datosEjemplo,
  opciones: OpcionesMock = {},
): Servicios {
  const almacen = new Almacen(datos, opciones.almacenamiento ?? null)
  // La fecha y la hora de los eventos son las reales: la bitácora no debe mezclar el «hoy» fijo de la demo con la hora del equipo.
  const ahora = opciones.ahora ?? (() => ahoraLocalISO())
  const de = <N extends keyof DatosEjemplo>(tabla: N) => () => almacen.datos[tabla]

  return {
    usuarios: crearRepositorio(de('usuarios'), 'el usuario'),
    usuariosAdministrados: crearRepositorioUsuariosAdministrados(almacen, ahora),
    gerencias: crearRepositorioGerencias(almacen, ahora),
    permisos: crearRepositorio(
      () => almacen.datos.permisos.map((permiso) => ({ ...permiso, id: `${permiso.usuarioId}:${permiso.gerenciaId}` })),
      'el permiso',
    ),
    proveedores: crearRepositorio(de('proveedores'), 'el proveedor'),
    campos: crearRepositorio(de('campos'), 'el campo'),
    camposAdministrados: crearRepositorioCamposAdministrados(almacen),
    tiposDocumentales: crearRepositorio(de('tiposDocumentales'), 'el tipo documental'),
    tiposAdministrados: crearRepositorioTiposAdministrados(almacen, ahora),
    tiposContenedor: crearRepositorioTiposContenedor(almacen),
    retencion: crearRepositorio(
      () => almacen.datos.retencion.map((fila) => ({ ...fila, id: fila.tipoDocumentalId })),
      'la fila de retención',
    ),
    solicitudes: crearRepositorioSolicitudes(almacen, ahora),
    documentos: crearRepositorioDocumentos(almacen, ahora),
    cajas: crearRepositorioCajas(almacen, ahora),
    contenedores: crearRepositorioContenedores(almacen, ahora),
    carpetas: crearRepositorioCarpetas(almacen, ahora),
    prestamos: crearRepositorioPrestamos(almacen, ahora),
    tiposDeCarpeta: crearRepositorioTiposDeCarpeta(almacen, ahora),
    categorias: crearRepositorioCategorias(almacen, ahora),
    recuperaciones: crearRepositorioRecuperaciones(almacen, ahora),
    paginas: crearRepositorio(de('paginas'), 'la página'),
    escaneos: crearRepositorio(de('escaneos'), 'el escaneo'),
    digitalizacion: crearRepositorioDigitalizacion(almacen, ahora),
    calidad: crearRepositorioCalidad(almacen, ahora),
    lotes: crearRepositorio(de('lotes'), 'el lote'),
    observaciones: crearRepositorio(de('observaciones'), 'la observación'),
    historial: crearRepositorio(de('historial'), 'el evento'),
    errores: crearRepositorio(de('errores'), 'el error'),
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
          // La lista de tipos de contenedor se puede editar: manda la guardada, no la de los datos de ejemplo.
          configuracion: { ...almacen.datos.configuracion, tiposContenedor: almacen.datos.tiposContenedor },
        }),
      ),
    restablecerDatos: () => demora(() => almacen.restablecer()),
    ocr,
    limpieza: opciones.limpieza ?? new LimpiezaReal(),
  }
}

