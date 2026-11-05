import { servicios, type Paginado } from '@/servicios'

export interface MuestraDatos {
  etiqueta: string
  consultar: () => Promise<Paginado<unknown>>
}

const contar = <T>(listar: (parametros: { tamanoPagina: number }) => Promise<Paginado<T>>) => () =>
  listar({ tamanoPagina: 1 }) as Promise<Paginado<unknown>>

/**
 * Qué datos de ejemplo tiene lista cada pantalla pendiente. Sirve para comprobar
 * la capa de datos; cada entrada se borra cuando su pantalla queda construida.
 */
export const MUESTRAS_POR_PANTALLA: Record<string, MuestraDatos[]> = {
  inicio: [
    { etiqueta: 'Solicitudes', consultar: contar((p) => servicios.solicitudes.listar(p)) },
    { etiqueta: 'Documentos', consultar: contar((p) => servicios.documentos.listar(p)) },
    { etiqueta: 'Cajas', consultar: contar((p) => servicios.cajas.listar(p)) },
  ],
  'nueva-solicitud': [
    { etiqueta: 'Tipos documentales', consultar: contar((p) => servicios.tiposDocumentales.listar(p)) },
    { etiqueta: 'Gerencias', consultar: contar((p) => servicios.gerencias.listar(p)) },
  ],
  solicitudes: [
    {
      etiqueta: 'Sin asignar',
      consultar: () => servicios.solicitudes.listar({ tamanoPagina: 1, filtros: { estado: 'recibida' } }),
    },
    { etiqueta: 'Solicitudes en total', consultar: contar((p) => servicios.solicitudes.listar(p)) },
  ],
  'detalle-solicitud': [
    {
      etiqueta: 'En proceso',
      consultar: () => servicios.solicitudes.listar({ tamanoPagina: 1, filtros: { estado: 'en_proceso' } }),
    },
    {
      etiqueta: 'Documentos en borrador',
      consultar: () => servicios.documentos.listar({ tamanoPagina: 1, filtros: { estado: 'borrador' } }),
    },
  ],
  registro: [
    { etiqueta: 'Tipos documentales', consultar: contar((p) => servicios.tiposDocumentales.listar(p)) },
    { etiqueta: 'Campos reutilizables', consultar: contar((p) => servicios.campos.listar(p)) },
    { etiqueta: 'Proveedores', consultar: contar((p) => servicios.proveedores.listar(p)) },
  ],
  cajas: [
    { etiqueta: 'Cajas en total', consultar: contar((p) => servicios.cajas.listar(p)) },
    { etiqueta: 'Cajas abiertas', consultar: () => servicios.cajas.listar({ tamanoPagina: 1, filtros: { estado: 'abierta' } }) },
  ],
  etiqueta: [{ etiqueta: 'Cajas en total', consultar: contar((p) => servicios.cajas.listar(p)) }],
  'cola-digitalizacion': [
    {
      etiqueta: 'Por digitalizar',
      consultar: () => servicios.documentos.listar({ tamanoPagina: 1, filtros: { estado: 'por_digitalizar' } }),
    },
  ],
  limpieza: [
    {
      etiqueta: 'Páginas dudosas',
      consultar: () => servicios.paginas.listar({ tamanoPagina: 1, filtros: { estadoLimpieza: 'dudosa' } }),
    },
    { etiqueta: 'Páginas de muestra', consultar: contar((p) => servicios.paginas.listar(p)) },
  ],
  subida: [
    {
      etiqueta: 'Lotes en rojo',
      consultar: () => servicios.lotes.listar({ tamanoPagina: 1, filtros: { resultado: 'rojo' } }),
    },
  ],
  calidad: [
    {
      etiqueta: 'Lotes por revisar',
      consultar: () => servicios.lotes.listar({ tamanoPagina: 1, filtros: { estado: 'en_calidad' } }),
    },
    {
      etiqueta: 'Observaciones abiertas',
      consultar: () => servicios.observaciones.listar({ tamanoPagina: 1, filtros: { estado: 'abierta' } }),
    },
  ],
  busqueda: [
    {
      etiqueta: 'Documentos publicados',
      consultar: () => servicios.documentos.listar({ tamanoPagina: 1, filtros: { estado: 'publicado' } }),
    },
  ],
  'busqueda-operativa': [{ etiqueta: 'Documentos', consultar: contar((p) => servicios.documentos.listar(p)) }],
  panel: [
    {
      etiqueta: 'Lotes aprobados',
      consultar: () => servicios.lotes.listar({ tamanoPagina: 1, filtros: { estado: 'aprobado' } }),
    },
  ],
  prestamos: [{ etiqueta: 'Préstamos', consultar: contar((p) => servicios.prestamos.listar(p)) }],
  vinculos: [{ etiqueta: 'Vínculos', consultar: contar((p) => servicios.vinculos.listar(p)) }],
  retencion: [{ etiqueta: 'Tipos con tiempos', consultar: contar((p) => servicios.retencion.listar(p)) }],
  ordenes: [
    { etiqueta: 'Órdenes de recogida', consultar: contar((p) => servicios.ordenesRecogida.listar(p)) },
    { etiqueta: 'Órdenes de transporte', consultar: contar((p) => servicios.ordenesTransporte.listar(p)) },
  ],
  'estado-cajas': [
    { etiqueta: 'Cajas en total', consultar: contar((p) => servicios.cajas.listar(p)) },
    { etiqueta: 'Lotes en total', consultar: contar((p) => servicios.lotes.listar(p)) },
  ],
  administracion: [
    { etiqueta: 'Usuarios', consultar: contar((p) => servicios.usuarios.listar(p)) },
    { etiqueta: 'Gerencias', consultar: contar((p) => servicios.gerencias.listar(p)) },
    { etiqueta: 'Permisos', consultar: contar((p) => servicios.permisos.listar(p)) },
  ],
}
