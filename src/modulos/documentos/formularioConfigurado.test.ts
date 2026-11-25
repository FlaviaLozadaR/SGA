import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import type { Actor, DatosCaja, DatosDocumento } from '@/modelo'
import { filasDelTipo, type FilaDeCampos } from '@/modulos/administracion/tiposDocumentales'
import { listarTodo } from '@/servicios'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'
import { descriptoresDelTipo } from './campos'
import { crearEsquema, datosAValores, valoresADatos, type ValoresFormulario } from './formulario'

/**
 * De punta a punta (sin pantalla): el administrador cambia el tipo documental en «Tipos documentales» y el formulario de
 * Crear documento, que se arma con `descriptoresDelTipo` sobre los mismos datos, lo refleja. Se prueba también cómo
 * validan y guardan los controles N, C y F, y que quitar un campo del tipo no borre lo que un documento ya guardó.
 */

const ADMIN: Actor = { usuarioId: 'u-admin', rol: 'administrador' }
const DANIELA: Actor = { usuarioId: 'u-daniela', rol: 'auxiliar' } // Responsable de s-409
const TIPO = 'td-contrato-sap'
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

type Servicios = ReturnType<typeof serviciosDePrueba>
const nuevosServicios = () => serviciosDePrueba(structuredClone(originales))

/** El formulario del tipo, tal como lo arma la pantalla de registro con los datos de ese momento. */
async function formulario(sv: Servicios, tipoId = TIPO) {
  const { tiposDocumentales, campos } = await sv.obtenerCatalogos()
  return descriptoresDelTipo(tiposDocumentales.find((t) => t.id === tipoId), campos)
}

async function filasDe(sv: Servicios, tipoId = TIPO): Promise<FilaDeCampos[]> {
  return filasDelTipo(await sv.tiposAdministrados.obtener(tipoId), await listarTodo(sv.camposAdministrados))
}

const aEnviar = (filas: readonly FilaDeCampos[]) =>
  filas.map((f) => (f.clase === 'fijo' ? { campo: f.campo } : { campoId: f.campoId as string, obligatorio: f.obligatorio, cargaMasiva: f.cargaMasiva }))
const guardarFilas = (sv: Servicios, filas: readonly FilaDeCampos[], tipoId = TIPO) => sv.tiposAdministrados.actualizarCampos(tipoId, aEnviar(filas), ADMIN)

const propia = (campoId: string, catalogo: string, obligatorio = false): FilaDeCampos => ({
  clase: 'propio',
  clave: `propio-${campoId}`,
  catalogo,
  campoId,
  obligatorio,
  cargaMasiva: false,
})

const propias = (filas: readonly FilaDeCampos[]) => filas.flatMap((f) => (f.clase === 'propio' ? [f] : []))

/** Los valores del formulario vacío de ese tipo, con los datos mínimos para poder validar. */
function valoresVacios(descriptores: Awaited<ReturnType<typeof formulario>>, valoresCampos: Record<string, string> = {}): ValoresFormulario {
  return {
    ...datosAValores({ datos: { gerenciaId: 'g-mant', tipoDocumentalId: TIPO }, caja: null, tipoContenedorPorDefecto: 'Carpeta', descriptores }),
    titulo: 'Prueba',
    cantidadPaginas: '3',
    cajaId: 'c-1',
    numeroContenedor: '1',
    valoresCampos,
  }
}

function errores(descriptores: Awaited<ReturnType<typeof formulario>>, valores: ValoresFormulario, modo: 'borrador' | 'registro' = 'registro'): Record<string, string> {
  const resultado = crearEsquema({ modo, descriptores, exigeMotivoDuplicado: false }).safeParse(valores)
  return resultado.success ? {} : Object.fromEntries(resultado.error.issues.map((i) => [i.path.join('.'), i.message]))
}

describe('el formulario sigue la configuración del tipo documental', () => {
  it('el tipo de prueba tiene campos propios para probar', async () => {
    expect(propias(await filasDe(nuevosServicios())).length).toBeGreaterThanOrEqual(1)
  })

  it('cambiar el orden en «Tipos documentales» cambia el orden del formulario', async () => {
    const sv = nuevosServicios()
    const antes = await formulario(sv)
    const filas = await filasDe(sv)
    await guardarFilas(sv, [...filas].reverse())
    const despues = await formulario(sv)
    expect(despues.map((d) => d.clave)).toEqual([...antes.map((d) => d.clave)].reverse())
    // Moverlo de vuelta lo deja como estaba.
    await guardarFilas(sv, (await filasDe(sv)).reverse())
    expect((await formulario(sv)).map((d) => d.clave)).toEqual(antes.map((d) => d.clave))
  })

  it('marcar o desmarcar «obligatorio» cambia lo que el formulario exige al registrar', async () => {
    const sv = nuevosServicios()
    const filas = await filasDe(sv)
    const objetivo = propias(filas)[0]!
    const clave = `valoresCampos.${objetivo.campoId}`
    const poner = (obligatorio: boolean) => filas.map((f) => (f === objetivo ? { ...objetivo, obligatorio } : f))

    await guardarFilas(sv, poner(true))
    let descriptores = await formulario(sv)
    expect(descriptores.find((d) => d.clave === clave)?.obligatorio).toBe(true)
    expect(errores(descriptores, valoresVacios(descriptores))[clave]).toMatch(/^Completa «/)
    expect(errores(descriptores, valoresVacios(descriptores), 'borrador')[clave]).toBeUndefined() // En borrador no se exige

    await guardarFilas(sv, poner(false))
    descriptores = await formulario(sv)
    expect(descriptores.find((d) => d.clave === clave)?.obligatorio).toBe(false)
    expect(errores(descriptores, valoresVacios(descriptores))[clave]).toBeUndefined()
  })

  it('agregar un campo lo muestra al final, con su control; quitarlo lo oculta', async () => {
    const sv = nuevosServicios()
    const campo = await sv.camposAdministrados.crear({ catalogo: 'Importaciones', nombre: 'Peso bruto', tipoDato: 'N', lista: '' }, ADMIN)
    const filas = await filasDe(sv)
    await guardarFilas(sv, [...filas, propia(campo.id, 'Importaciones', true)])
    let descriptores = await formulario(sv)
    expect(descriptores.at(-1)).toMatchObject({ clave: `valoresCampos.${campo.id}`, etiqueta: 'Peso bruto', control: 'numero', obligatorio: true })

    await guardarFilas(sv, filas)
    descriptores = await formulario(sv)
    expect(descriptores.map((d) => d.clave)).not.toContain(`valoresCampos.${campo.id}`)
  })

  it('quitar un campo propio lo saca del formulario', async () => {
    const sv = nuevosServicios()
    const filas = await filasDe(sv)
    const quitado = propias(filas)[0]!
    await guardarFilas(sv, filas.filter((f) => f !== quitado))
    expect((await formulario(sv)).map((d) => d.clave)).not.toContain(`valoresCampos.${quitado.campoId}`)
  })

  it('los datos fijos siguen donde estaban cuando se reordenan los campos propios', async () => {
    const sv = nuevosServicios()
    const antes = (await formulario(sv)).filter((d) => !d.clave.startsWith('valoresCampos.')).map((d) => d.clave)
    await guardarFilas(sv, await filasDe(sv))
    expect((await formulario(sv)).filter((d) => !d.clave.startsWith('valoresCampos.')).map((d) => d.clave)).toEqual(antes)
  })
})

describe('los controles N, C y F validan y guardan su valor', () => {
  async function conCamposNuevos() {
    const sv = nuevosServicios()
    const numero = await sv.camposAdministrados.crear({ catalogo: 'Importaciones', nombre: 'Peso bruto', tipoDato: 'N', lista: '' }, ADMIN)
    const casilla = await sv.camposAdministrados.crear({ catalogo: 'Importaciones', nombre: 'Es urgente', tipoDato: 'C', lista: '' }, ADMIN)
    const fecha = await sv.camposAdministrados.crear({ catalogo: 'Importaciones', nombre: 'Fecha de revisión', tipoDato: 'F', lista: '' }, ADMIN)
    const filas = await filasDe(sv)
    await guardarFilas(sv, [...filas, propia(numero.id, 'Importaciones'), propia(casilla.id, 'Importaciones'), propia(fecha.id, 'Importaciones')])
    return { sv, ids: { numero: numero.id, casilla: casilla.id, fecha: fecha.id } }
  }

  it('cada tipo de dato dibuja su control', async () => {
    const { sv, ids } = await conCamposNuevos()
    const descriptores = await formulario(sv)
    const control = (id: string) => descriptores.find((d) => d.clave === `valoresCampos.${id}`)?.control
    expect([control(ids.numero), control(ids.casilla), control(ids.fecha)]).toEqual(['numero', 'casilla', 'fecha'])
  })

  it('N: rechaza lo que no es un número y acepta decimales con coma o punto', async () => {
    const { sv, ids } = await conCamposNuevos()
    const descriptores = await formulario(sv)
    const clave = `valoresCampos.${ids.numero}`
    expect(errores(descriptores, valoresVacios(descriptores, { [ids.numero]: 'abc' }))[clave]).toBe('«Peso bruto» debe ser un número.')
    expect(errores(descriptores, valoresVacios(descriptores, { [ids.numero]: '12,5' }))[clave]).toBeUndefined()
    expect(errores(descriptores, valoresVacios(descriptores, { [ids.numero]: '-3.25' }))[clave]).toBeUndefined()
  })

  it('F: rechaza una fecha que no existe y acepta dd/mm/aaaa', async () => {
    const { sv, ids } = await conCamposNuevos()
    const descriptores = await formulario(sv)
    const clave = `valoresCampos.${ids.fecha}`
    expect(errores(descriptores, valoresVacios(descriptores, { [ids.fecha]: '31/02/2026' }))[clave]).toBe('Escribe una fecha real, como dd/mm/aaaa.')
    expect(errores(descriptores, valoresVacios(descriptores, { [ids.fecha]: '15/03/2026' }))[clave]).toBeUndefined()
  })

  it('C: una casilla marcada o sin marcar es válida', async () => {
    const { sv, ids } = await conCamposNuevos()
    const descriptores = await formulario(sv)
    const clave = `valoresCampos.${ids.casilla}`
    for (const valor of ['true', 'false']) expect(errores(descriptores, valoresVacios(descriptores, { [ids.casilla]: valor }))[clave]).toBeUndefined()
  })

  it('se guardan en su formato y vuelven al formulario como se escribieron', async () => {
    const { sv, ids } = await conCamposNuevos()
    const descriptores = await formulario(sv)
    const caja = await sv.cajas.crear(CAJA, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    const valores = {
      ...valoresVacios(descriptores, { [ids.numero]: '12,5', [ids.casilla]: 'true', [ids.fecha]: '15/03/2026' }),
      cajaId: caja.id,
      proveedorId: 'pr-1',
      numeroPedido: '4599990001',
      contratoMarco: 'CM-2026-900',
    }
    const aGuardar: DatosDocumento = valoresADatos(valores, { solicitudId: 's-409', documentoPadreId: null, descriptores })
    expect(aGuardar.valoresCampos).toMatchObject({ [ids.numero]: '12.5', [ids.casilla]: 'true', [ids.fecha]: '2026-03-15' })

    const guardado = await sv.documentos.guardar(aGuardar, DANIELA)
    expect(guardado.valoresCampos).toMatchObject({ [ids.numero]: '12.5', [ids.casilla]: 'true', [ids.fecha]: '2026-03-15' })

    const releido = datosAValores({
      datos: (await sv.documentos.obtener(guardado.id)) as DatosDocumento,
      caja,
      tipoContenedorPorDefecto: 'Carpeta',
      descriptores,
    })
    expect(releido.valoresCampos).toMatchObject({ [ids.numero]: '12.5', [ids.casilla]: 'true', [ids.fecha]: '15/03/2026' })
  })
})

describe('quitar un campo del tipo no borra lo que los documentos ya guardaron', () => {
  const ID_CAMPO = 'c-codigo-de-proveedor'

  async function conDocumento() {
    const sv = nuevosServicios()
    const caja = await sv.cajas.crear(CAJA, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    const descriptores = await formulario(sv)
    const base = valoresADatos(
      { ...valoresVacios(descriptores, { [ID_CAMPO]: '100234' }), cajaId: caja.id, proveedorId: 'pr-1', numeroPedido: '4599990001', contratoMarco: 'CM-2026-900' },
      { solicitudId: 's-409', documentoPadreId: null, descriptores },
    )
    expect(base.valoresCampos[ID_CAMPO]).toBe('100234')
    const documento = await sv.documentos.guardar(base, DANIELA)
    return { sv, caja, documento, base }
  }

  it('al guardar de nuevo, el valor del campo quitado se conserva, oculto', async () => {
    const { sv, documento, base } = await conDocumento()
    const filas = await filasDe(sv)
    await guardarFilas(sv, filas.filter((f) => !(f.clase === 'propio' && f.campoId === ID_CAMPO)))
    const descriptores = await formulario(sv)
    expect(descriptores.map((d) => d.clave)).not.toContain(`valoresCampos.${ID_CAMPO}`)

    // El formulario ya no tiene el campo, así que no lo manda.
    const sinElCampo = { ...base, valoresCampos: {}, folio: '15' }
    const guardado = await sv.documentos.guardar(sinElCampo, DANIELA, documento.id)
    expect(guardado.folio).toBe('15')
    expect(guardado.valoresCampos[ID_CAMPO]).toBe('100234')
  })

  it('si el campo vuelve al tipo, el valor reaparece en el formulario', async () => {
    const { sv, caja, documento, base } = await conDocumento()
    const filas = await filasDe(sv)
    await guardarFilas(sv, filas.filter((f) => !(f.clase === 'propio' && f.campoId === ID_CAMPO)))
    await sv.documentos.guardar({ ...base, valoresCampos: {} }, DANIELA, documento.id)
    await guardarFilas(sv, filas)

    const descriptores = await formulario(sv)
    const valores = datosAValores({ datos: (await sv.documentos.obtener(documento.id)) as DatosDocumento, caja, tipoContenedorPorDefecto: 'Carpeta', descriptores })
    expect(valores.valoresCampos[ID_CAMPO]).toBe('100234')
  })

  it('mientras el valor siga guardado, el campo cuenta como usado por documentos', async () => {
    const { sv } = await conDocumento()
    const filas = await filasDe(sv)
    await guardarFilas(sv, filas.filter((f) => !(f.clase === 'propio' && f.campoId === ID_CAMPO)))
    const campo = await sv.camposAdministrados.obtener(ID_CAMPO)
    expect(campo.documentos).toBeGreaterThan(0)
  })

  it('no cambia lo que pasa al cambiar el tipo del documento: lo que no corresponde se descarta', async () => {
    const { sv, documento, base } = await conDocumento()
    const otro = originales.tiposDocumentales.find((t) => t.id !== TIPO && !t.campos.some((c) => c.campoId === ID_CAMPO))!
    const cambiado = await sv.documentos.guardar({ ...base, tipoDocumentalId: otro.id, valoresCampos: {} }, DANIELA, documento.id)
    expect(cambiado.tipoDocumentalId).toBe(otro.id)
    expect(cambiado.valoresCampos[ID_CAMPO]).toBeUndefined()
  })

  it('un valor que llega de afuera para un campo que el tipo no pide sigue descartándose', async () => {
    const { sv, caja, base } = await conDocumento()
    const nuevo = await sv.documentos.guardar({ ...base, cajaId: caja.id, valoresCampos: { 'c-matricula': 'F-1' } }, DANIELA)
    expect(nuevo.valoresCampos['c-matricula']).toBeUndefined()
  })
})
