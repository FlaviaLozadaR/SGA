import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import {
  ACCIONES_DE_CAJAS,
  estadoCajaTrasPublicar,
  PERMISOS_DE_CAJAS,
  puedeEnCajas,
  ROLES,
  ROLES_COLABORADORES,
  type Actor,
  type DatosCaja,
  type DatosDocumento,
  type Rol,
} from '@/modelo'
import { menuParaRol, PANTALLAS } from '@/navegacion/pantallas'
import { ErrorServicio } from '@/servicios/errores'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'

/** Los Supervisores ven, crean, modifican y cierran cajas sin importar el proceso (Producción, Digitalización o Archivo Central). La aprobación de la caja es solo automática. */

const actorDe = (rol: Rol, usuarioId: string): Actor => ({ usuarioId, rol })
const PRODUCCION = actorDe('colaborador', 'u-marco')
const DIGITALIZACION = actorDe('colaborador', 'u-ruben')
const CALIDAD = actorDe('colaborador', 'u-silvia')
const ARCHIVO = actorDe('colaborador', 'u-lucia')
const ADMIN = actorDe('administrador', 'u-paola')
const COLABORADORES = [PRODUCCION, DIGITALIZACION, CALIDAD, ARCHIVO]

const CAJA: DatosCaja = {
  tipo: 'temporal',
  gerenciaId: 'g-mant',
  ubicacion: 'Vagón 3',
  codigoAnterior: null,
  precinto1: null,
  precinto2: null,
  descripcion: 'Mantenimiento, prueba',
  fechaRecepcion: '2026-11-05',
}

const documento = (cajaId: string, numero: string): DatosDocumento => ({
  solicitudId: 's-396',
  documentoPadreId: null,
  codigoDocumento: null,
  titulo: `Contrato ${numero}`,
  fechaDocumento: null,
  folio: null,
  observaciones: null,
  version: 'original',
  seDigitaliza: true,
  seEscanea: true,
  gerenciaId: 'g-mant',
  tipoDocumentalId: 'td-contrato-sap',
  numeroPedido: `45888${numero}`,
  numeroBoletin: null,
  detalleBoletin: null,
  ges: null,
  contratoMarco: `CM-${numero}`,
  proveedorId: 'pr-1',
  fechaInicio: null,
  fechaFinal: null,
  valoresCampos: { 'c-codigo-de-proveedor': '100235' },
  tema: null,
  formato: 'fisico',
  nivelSeguridad: 'corporativa',
  cajaId,
  contenedor: 'Cocido 01',
  cantidadPaginas: 2,
  motivoDuplicado: null,
})

const nuevosServicios = () => serviciosDePrueba(structuredClone(originales))

const rechaza = async (promesa: Promise<unknown>, codigo: string) => {
  const error = await promesa.then(
    () => null,
    (e: unknown) => e,
  )
  expect(error).toBeInstanceOf(ErrorServicio)
  expect((error as ErrorServicio).codigo).toBe(codigo)
  return error as ErrorServicio
}

describe('la tabla de permisos de cajas', () => {
  it('tiene una fila por acción y todas son de los Supervisores', () => {
    expect(Object.keys(PERMISOS_DE_CAJAS).sort()).toEqual([...ACCIONES_DE_CAJAS].sort())
    // Ver e imprimir etiquetas: Supervisor y Auxiliar. Crear, modificar y cerrar cajas: solo el Supervisor.
    for (const accion of ACCIONES_DE_CAJAS) {
      const esperado = ['crear', 'modificar'].includes(accion) ? ['colaborador'] : [...ROLES_COLABORADORES].sort()
      expect([...PERMISOS_DE_CAJAS[accion]].sort(), accion).toEqual(esperado)
    }
  })

  it('el administrador no cambia: no gestiona cajas', () => {
    for (const accion of ACCIONES_DE_CAJAS) {
      expect(puedeEnCajas(accion, 'colaborador'), accion).toBe(true)
      expect(puedeEnCajas(accion, 'administrador'), accion).toBe(false)
    }
  })

  it('el Supervisor ve la pantalla Etiqueta; el administrador no', () => {
    for (const rol of ROLES) {
      const ven = menuParaRol(rol).map((p) => p.id)
      const colaborador = ROLES_COLABORADORES.includes(rol)
      expect(ven.includes('etiqueta'), rol).toBe(colaborador)
      for (const id of ['etiqueta']) {
        expect(PANTALLAS.find((p) => p.id === id)!.roles.includes(rol), `${id} / ${rol}`).toBe(colaborador)
      }
    }
  })
})

describe('crear, modificar y cerrar cajas', () => {
  it('lo puede hacer cualquier Supervisor, no el administrador', async () => {
    const sv = nuevosServicios()
    for (const actor of COLABORADORES) {
      const caja = await sv.cajas.crear(CAJA, actor)
      const cambiada = await sv.cajas.actualizar(caja.id, { ubicacion: `Vagón de ${actor.rol}` }, actor)
      expect(cambiada.ubicacion).toBe(`Vagón de ${actor.rol}`)
    }
    for (const actor of [ADMIN]) {
      await rechaza(sv.cajas.crear(CAJA, actor), 'accion_no_permitida')
    }
  })

  it('basta con el tipo, la gerencia y la ubicación: lo demás queda vacío y la fecha es la de hoy', async () => {
    const sv = nuevosServicios()
    const hoy = '2026-11-12'
    const caja = await sv.cajas.crear(
      { tipo: 'temporal', gerenciaId: 'g-sup', ubicacion: 'Vagón 2', codigoAnterior: null, precinto1: null, precinto2: null, descripcion: '', fechaRecepcion: hoy },
      DIGITALIZACION,
    )
    expect(caja).toMatchObject({ tipo: 'temporal', gerenciaId: 'g-sup', ubicacion: 'Vagón 2', estado: 'abierta', fechaRecepcion: hoy, codigoAnterior: null, precinto1: null, precinto2: null, descripcion: '' })
    expect(caja.numero).toMatch(/^\d{9}$/)
    // Sin gerencia o sin ubicación no se crea.
    await rechaza(sv.cajas.crear({ ...CAJA, gerenciaId: '', ubicacion: 'Vagón 2' }, PRODUCCION), 'datos_invalidos')
    await rechaza(sv.cajas.crear({ ...CAJA, ubicacion: '  ' }, PRODUCCION), 'datos_invalidos')
  })

  it('un Supervisor de cualquier proceso cierra una caja temporal pasando sus documentos a una definitiva', async () => {
    const sv = nuevosServicios()
    const origen = await sv.cajas.crear(CAJA, PRODUCCION)
    const destino = await sv.cajas.crear({ ...CAJA, tipo: 'definitiva' }, PRODUCCION)
    const doc = await sv.documentos.guardar(documento(origen.id, '502'), PRODUCCION)
    const resultado = await sv.cajas.cerrar(
      { cajaOrigenId: origen.id, cajaDestinoId: destino.id, movimientos: [{ documentoId: doc.id, contenedor: 'Cocido 01' }] },
      DIGITALIZACION,
    )
    expect(resultado.cajaOrigen.estado).toBe('cerrada')
  })
})

describe('la aprobación de las cajas', () => {
  it('ya no hay paso manual: ni el servicio ni la tabla de permisos tienen «aprobar»', () => {
    expect(ACCIONES_DE_CAJAS).not.toContain('aprobar')
    expect('aprobar' in PERMISOS_DE_CAJAS).toBe(false)
    expect('aprobar' in nuevosServicios().cajas).toBe(false)
  })

  it('la aprobación automática cuando todos los documentos quedan publicados se mantiene', () => {
    expect(estadoCajaTrasPublicar({ estado: 'en_calidad' }, [{ estado: 'publicado' }, { estado: 'publicado' }])).toBe('aprobada')
    expect(estadoCajaTrasPublicar({ estado: 'en_calidad' }, [{ estado: 'publicado' }, { estado: 'en_calidad' }])).toBeNull()
    // Una caja ya aprobada a mano no vuelve a cambiar.
    expect(estadoCajaTrasPublicar({ estado: 'aprobada' }, [{ estado: 'publicado' }])).toBeNull()
  })
})
