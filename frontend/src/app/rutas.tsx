import type { ComponentType } from 'react'
import { createBrowserRouter, Link, useRouteError } from 'react-router-dom'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { MensajeError } from '@/components/comunes/MensajeError'
import { PantallaPendiente } from '@/components/comunes/PantallaPendiente'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { ETIQUETAS_ROL } from '@/modelo'
import { PantallaAdministracion } from '@/modulos/administracion/PantallaAdministracion'
import { PantallaCatalogoCampos } from '@/modulos/administracion/PantallaCatalogoCampos'
import { PantallaIndicadores } from '@/modulos/administracion/PantallaIndicadores'
import { PantallaCajas } from '@/modulos/administracion/PantallaCajas'
import { PantallaDescargaMasiva } from '@/modulos/descargaMasiva/PantallaDescargaMasiva'
import { PantallaArchivoFinal } from '@/modulos/administracion/PantallaArchivoFinal'
import { PantallaCarpetas } from '@/modulos/carpetas/PantallaCarpetas'
import { PantallaMisPrestamos, PantallaPrestamos } from '@/modulos/prestamos/PantallaPrestamos'
import { PantallaOperaciones } from '@/modulos/administracion/PantallaOperaciones'
import { PantallaBusquedaRepositorio } from '@/modulos/administracion/PantallaBusquedaRepositorio'
import { PantallaConfiguracionSistema } from '@/modulos/administracion/PantallaConfiguracionSistema'
import { PantallaEntregaDocumental } from '@/modulos/administracion/PantallaEntregaDocumental'
import { PantallaDocumentoEntrega } from '@/modulos/administracion/PantallaDocumentoEntrega'
import { PantallaCategorias } from '@/modulos/administracion/PantallaCategorias'
import { PantallaGerencias } from '@/modulos/administracion/PantallaGerencias'
import { PantallaPermisos } from '@/modulos/administracion/PantallaPermisos'
import { PantallaSeguridad } from '@/modulos/administracion/PantallaSeguridad'
import { PantallaTiposDeCarpeta } from '@/modulos/administracion/PantallaTiposDeCarpeta'
import { PantallaTiposDocumentales } from '@/modulos/administracion/PantallaTiposDocumentales'
import { PantallaEtiqueta } from '@/modulos/cajas/PantallaEtiqueta'
import { PantallaCola } from '@/modulos/digitalizacion/PantallaCola'
import { PantallaLimpieza } from '@/modulos/digitalizacion/PantallaLimpieza'
import { PantallaRegistro } from '@/modulos/documentos/PantallaRegistro'
import { PantallaBusqueda } from '@/modulos/busqueda/PantallaBusqueda'
import { PantallaInicio } from '@/modulos/inicio/PantallaInicio'
import { PantallaNuevoDocumento } from '@/modulos/administracion/PantallaNuevoDocumento'
import { PantallaNuevaSolicitud } from '@/modulos/solicitudes/PantallaNuevaSolicitud'
import { PANTALLAS, type Pantalla } from '@/navegacion/pantallas'
import { useActor, useSesion } from '@/sesion/sesion'

export const router = createBrowserRouter([
  {
    element: <AppShell />,
    errorElement: <PantallaError />,
    children: [
      ...PANTALLAS.map((pantalla) => ({
        path: pantalla.ruta,
        handle: { pantalla },
        element: <GuardaRol pantalla={pantalla} />,
      })),
      // Solo en desarrollo: en el build de producción esta ruta y su código no existen.
      ...(import.meta.env.DEV ? [{ path: '/dev/ocr', lazy: () => import('@/modulos/dev-ocr/PantallaDevOcr') }] : []),
      { path: '*', element: <NoEncontrada /> },
    ],
  },
])

/** Pantallas ya construidas, por id. Las demás muestran el marcador. */
const PANTALLAS_CONSTRUIDAS: Partial<Record<string, ComponentType>> = {
  administracion: PantallaAdministracion,
  'catalogo-campos': PantallaCatalogoCampos,
  'tipos-documentales': PantallaTiposDocumentales,
  seguridad: PantallaSeguridad,
  permisos: PantallaPermisos,
  categorias: PantallaCategorias,
  'carpetas-de-proceso': PantallaTiposDeCarpeta,
  gerencias: PantallaGerencias,
  'entrega-documental': PantallaEntregaDocumental,
  'detalle-documento-entrega': PantallaDocumentoEntrega,
  'busqueda-repositorio': PantallaBusquedaRepositorio,
  'nuevo-documento': PantallaNuevoDocumento,
  operaciones: PantallaOperaciones,
  'archivo-final': PantallaArchivoFinal,
  'descarga-masiva': PantallaDescargaMasiva,
  carpetas: PantallaCarpetas,
  prestamos: PantallaPrestamos,
  'mis-prestamos': PantallaMisPrestamos,
  cajas: PantallaCajas,
  indicadores: PantallaIndicadores,
  'configuracion-sistema': PantallaConfiguracionSistema,
  busqueda: PantallaBusqueda,
  inicio: PantallaInicio,
  'nueva-solicitud': PantallaNuevaSolicitud,
  registro: PantallaRegistro,
  etiqueta: PantallaEtiqueta,
  'cola-digitalizacion': PantallaCola,
  limpieza: PantallaLimpieza,
}

/** Control de acceso por rol. */
function GuardaRol({ pantalla }: { pantalla: Pantalla }) {
  const { rol } = useSesion()
  const { esReemplazo } = useActor()
  if (pantalla.roles.includes(rol) && pantalla.conReemplazo && rol === 'auxiliar' && !esReemplazo) {
    return (
      <AvisoConRegreso
        titulo="Esta pantalla no está disponible ahora"
        descripcion={`${pantalla.titulo} es del Supervisor. Un Auxiliar solo puede usarla cuando el Supervisor lo designa como su reemplazo.`}
      />
    )
  }
  if (!pantalla.roles.includes(rol)) {
    return (
      <AvisoConRegreso
        titulo="Esta pantalla no está disponible para tu rol"
        descripcion={`${pantalla.titulo} es para: ${pantalla.roles.map((r) => ETIQUETAS_ROL[r]).join(', ')}. Tu rol actual es ${ETIQUETAS_ROL[rol]}.`}
      />
    )
  }
  const Construida = PANTALLAS_CONSTRUIDAS[pantalla.id]
  return Construida ? <Construida /> : <PantallaPendiente pantalla={pantalla} />
}

function NoEncontrada() {
  return <AvisoConRegreso titulo="No encontramos esta página" descripcion="Puede que el enlace esté mal escrito o ya no exista." />
}

function AvisoConRegreso({ titulo, descripcion }: { titulo: string; descripcion: string }) {
  return (
    <div className="space-y-6">
      <EncabezadoPagina titulo={titulo} descripcion={descripcion} />
      <Button asChild>
        <Link to="/">Ir al inicio</Link>
      </Button>
    </div>
  )
}

function PantallaError() {
  const error = useRouteError()
  return (
    <div className="mx-auto max-w-lg p-8">
      <MensajeError error={error}>
        <Button asChild variant="outline" size="sm">
          <a href="/">Volver al inicio</a>
        </Button>
      </MensajeError>
    </div>
  )
}
