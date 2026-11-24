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
import { PantallaOperaciones } from '@/modulos/administracion/PantallaOperaciones'
import { PantallaBusquedaRepositorio } from '@/modulos/administracion/PantallaBusquedaRepositorio'
import { PantallaConfiguracionSistema } from '@/modulos/administracion/PantallaConfiguracionSistema'
import { PantallaEntregaDocumental } from '@/modulos/administracion/PantallaEntregaDocumental'
import { PantallaDocumentoEntrega } from '@/modulos/administracion/PantallaDocumentoEntrega'
import { PantallaRegistroMasivo } from '@/modulos/documentos/PantallaRegistroMasivo'
import { PantallaEntregaDocumentos } from '@/modulos/documentos/PantallaEntregaDocumentos'
import { PantallaSeguridad } from '@/modulos/administracion/PantallaSeguridad'
import { PantallaTiposDocumentales } from '@/modulos/administracion/PantallaTiposDocumentales'
import { PantallaCajas } from '@/modulos/cajas/PantallaCajas'
import { PantallaDetalleCaja } from '@/modulos/cajas/PantallaDetalleCaja'
import { PantallaEtiqueta } from '@/modulos/cajas/PantallaEtiqueta'
import { PantallaCalidad } from '@/modulos/calidad/PantallaCalidad'
import { PantallaLoteCalidad } from '@/modulos/calidad/PantallaLoteCalidad'
import { PantallaRevisionCalidad } from '@/modulos/calidad/PantallaRevisionCalidad'
import { PantallaCola } from '@/modulos/digitalizacion/PantallaCola'
import { PantallaLimpieza } from '@/modulos/digitalizacion/PantallaLimpieza'
import { PantallaSubida } from '@/modulos/digitalizacion/PantallaSubida'
import { PantallaLote } from '@/modulos/documentos/PantallaLote'
import { PantallaRegistro } from '@/modulos/documentos/PantallaRegistro'
import { PantallaBusqueda } from '@/modulos/busqueda/PantallaBusqueda'
import { PantallaInicio } from '@/modulos/inicio/PantallaInicio'
import { PantallaDetalleSolicitud } from '@/modulos/solicitudes/PantallaDetalleSolicitud'
import { PantallaNuevoDocumento } from '@/modulos/administracion/PantallaNuevoDocumento'
import { PantallaNuevaSolicitud } from '@/modulos/solicitudes/PantallaNuevaSolicitud'
import { PantallaSolicitudes } from '@/modulos/solicitudes/PantallaSolicitudes'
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
  'entrega-documentos': PantallaEntregaDocumentos,
  'registro-masivo': PantallaRegistroMasivo,
  'entrega-documental': PantallaEntregaDocumental,
  'detalle-documento-entrega': PantallaDocumentoEntrega,
  'busqueda-repositorio': PantallaBusquedaRepositorio,
  'nuevo-documento': PantallaNuevoDocumento,
  operaciones: PantallaOperaciones,
  indicadores: PantallaIndicadores,
  'configuracion-sistema': PantallaConfiguracionSistema,
  busqueda: PantallaBusqueda,
  inicio: PantallaInicio,
  'nueva-solicitud': PantallaNuevaSolicitud,
  solicitudes: PantallaSolicitudes,
  'detalle-solicitud': PantallaDetalleSolicitud,
  registro: PantallaRegistro,
  'registro-lote': PantallaLote,
  cajas: PantallaCajas,
  'detalle-caja': PantallaDetalleCaja,
  etiqueta: PantallaEtiqueta,
  'cola-digitalizacion': PantallaCola,
  limpieza: PantallaLimpieza,
  subida: PantallaSubida,
  calidad: PantallaCalidad,
  'lote-calidad': PantallaLoteCalidad,
  'revision-calidad': PantallaRevisionCalidad,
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
