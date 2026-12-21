import { exigePdf } from '@/modelo'
import { describe, expect, it } from 'vitest'
import { datos as originales, type DatosEjemplo } from '@/datos'
import type { TipoAdministrado } from '@/modelo'
import { descriptoresDelTipo } from '@/modulos/documentos/campos'
import { listarTodo } from '@/servicios'
import { ErrorServicio } from '@/servicios/errores'
import { VERSION_DATOS } from '@/servicios/mock/almacen'
import { memoria, serviciosDePrueba } from '@/servicios/mock/pruebas'
import { textoDeRango } from '@/modelo/reglas/catalogosCampos'
import {
  agruparTipos,
  consultarTipos,
  duracionEnPalabras,
  filasDelTipo,
  motivoNoSePuedeEliminarElTipo,
  moverFila,
  problemaDeLasGerencias,
  problemaDeLosCampos,
  problemaDelNombreDelTipo,
  problemaDelTiempo,
  problemasDelTipo,
  resumenDeRetencion,
} from '@/modelo/reglas/tiposDocumentales'
import { vistaDeCampos } from '@/modelo/reglas/usoDeCampos'
import { vistaDeTipos } from '@/modelo/reglas/usoDeTipos'

const ADMIN = { usuarioId: 'u-admin', rol: 'administrador' as const }
const PRODUCCION = { usuarioId: 'u-daniela', rol: 'auxiliar' as const }

const clonar = (): DatosEjemplo => JSON.parse(JSON.stringify(originales)) as DatosEjemplo
const tipos = vistaDeTipos(originales.tiposDocumentales, originales.retencion, originales.documentos, originales.solicitudes)
const conDocumentos = tipos.find((t) => t.documentos > 0) as TipoAdministrado
const sinDocumentos = tipos.find((t) => t.documentos === 0 && t.solicitudes === 0) as TipoAdministrado

describe('gerencia responsable y temporalidad', () => {
  it('guarda una sola gerencia, los años en meses y la disposición, sin tocar Custodia Externa', async () => {
    const sv = serviciosDePrueba(structuredClone(originales))
    const antes = (await listarTodo(sv.tiposAdministrados))[0]!
    const cambio = { gerenciaId: 'g-corp', aniosActivo: 5, aniosCentral: 10, disposicionFinal: 'Eliminación Controlada' as const }
    const admin = { usuarioId: 'u-mariela', rol: 'administrador' as const }
    const despues = await sv.tiposAdministrados.actualizarResponsableYTemporalidad(antes.id, cambio, admin)
    expect(despues).toMatchObject({ gerenciaIds: ['g-corp'], tiempoAI: 60, tiempoAC: 120, tiempoCE: antes.tiempoCE, disposicionFinal: 'Eliminación Controlada' })
    await expect(sv.tiposAdministrados.actualizarResponsableYTemporalidad(antes.id, { ...cambio, aniosActivo: -1 }, admin)).rejects.toThrow()
    await expect(sv.tiposAdministrados.actualizarResponsableYTemporalidad(antes.id, cambio, { usuarioId: 'u-marco', rol: 'auxiliar' })).rejects.toThrow()
  })
})

describe('requiere digitalización', () => {
  it('lo físico no exige PDF solo si su tipo dice que no; lo digital siempre', () => {
    expect([exigePdf({ requiereDigitalizacion: false }, 'fisico'), exigePdf({}, 'fisico'), exigePdf({ requiereDigitalizacion: false }, 'digital')]).toEqual([false, true, true])
  })

  it('los subtipos se juntan bajo su tipo', () => {
    const tipo = (nombre: string) => ({ nombre }) as never
    expect(agruparTipos([tipo('A'), tipo('A › x'), tipo('B › y'), tipo('A › z')]).map((g) => [g.nombre, Boolean(g.propio), g.subtipos.length])).toEqual([
      ['A', true, 2],
      ['B', false, 1],
    ])
  })
})

describe('la vista de tipos documentales', () => {
  it('hay un tipo por cada tipo del catálogo, con sus tiempos AI / AC / CE', () => {
    expect(tipos).toHaveLength(originales.tiposDocumentales.length)
    for (const tipo of tipos) {
      const fila = originales.retencion.find((r) => r.tipoDocumentalId === tipo.id)!
      expect([tipo.tiempoAI, tipo.tiempoAC, tipo.tiempoCE, tipo.unidad]).toEqual([fila.tiempoAI, fila.tiempoAC, fila.tiempoCE, fila.unidad])
    }
  })

  it('«Campos» y «Docs» salen del modelo real, no se guardan', () => {
    for (const tipo of tipos) {
      const crudo = originales.tiposDocumentales.find((t) => t.id === tipo.id)!
      expect(tipo.cantidadCampos, tipo.nombre).toBe(crudo.campos.length + crudo.camposBase.length)
      expect(tipo.documentos, tipo.nombre).toBe(originales.documentos.filter((d) => d.tipoDocumentalId === tipo.id).length)
    }
    expect(tipos.reduce((n, t) => n + t.documentos, 0)).toBe(originales.documentos.length)
    expect(tipos.reduce((n, t) => n + t.cantidadCampos, 0)).toBe(180)
  })

  it('hay tipos con y sin documentos para probar el borrado', () => {
    expect(conDocumentos).toBeDefined()
    expect(sinDocumentos).toBeDefined()
  })
})

describe('validaciones', () => {
  it('el nombre es obligatorio, corto y no se repite (sin distinguir mayúsculas ni tildes)', () => {
    expect(problemaDelNombreDelTipo('  ', tipos)).toMatch(/Escribe el nombre/)
    expect(problemaDelNombreDelTipo('x'.repeat(81), tipos)).toMatch(/hasta 80/)
    expect(problemaDelNombreDelTipo(conDocumentos.nombre.toUpperCase(), tipos)).toMatch(/Ya existe/)
    expect(problemaDelNombreDelTipo(conDocumentos.nombre, tipos, conDocumentos.id)).toBeNull()
    expect(problemaDelNombreDelTipo('Tipo totalmente nuevo', tipos)).toBeNull()
  })

  it('un tiempo es un entero de 0 en adelante', () => {
    expect(problemaDelTiempo('')).toMatch(/Escribe un número/)
    expect(problemaDelTiempo('-3')).toMatch(/entero/)
    expect(problemaDelTiempo('2.5')).toMatch(/entero/)
    expect(problemaDelTiempo('10000')).toMatch(/máximo/)
    expect(problemaDelTiempo('0')).toBeNull()
    expect(problemaDelTiempo(' 24 ')).toBeNull()
  })

  it('un tipo necesita al menos una gerencia', () => {
    expect(problemaDeLasGerencias([])).toMatch(/al menos una/)
    expect(problemaDeLasGerencias(['g-peb'])).toBeNull()
  })

  it('los problemas se dan por cuadro', () => {
    expect(Object.keys(problemasDelTipo({ nombre: '', tiempoAI: 'a', tiempoAC: '1', tiempoCE: '' }, tipos)).sort()).toEqual(['nombre', 'tiempoAI', 'tiempoCE'])
    expect(problemasDelTipo({ nombre: 'Nuevo', tiempoAI: '1', tiempoAC: '2', tiempoCE: '0' }, tipos)).toEqual({})
  })

  it('eliminar se bloquea con el motivo si hay documentos (o solicitudes)', () => {
    expect(motivoNoSePuedeEliminarElTipo(conDocumentos)).toMatch(/No se puede eliminar: tiene \d+ documento/)
    expect(motivoNoSePuedeEliminarElTipo({ documentos: 1, solicitudes: 0 })).toBe('No se puede eliminar: tiene 1 documento.')
    expect(motivoNoSePuedeEliminarElTipo({ documentos: 0, solicitudes: 2 })).toMatch(/2 solicitudes lo piden/)
    expect(motivoNoSePuedeEliminarElTipo(sinDocumentos)).toBeNull()
  })
})

describe('la lista de campos de un tipo', () => {
  const campos = vistaDeCampos(originales.campos, originales.catalogos, originales.tiposDocumentales, originales.documentos)

  it('las filas salen en el mismo orden que el formulario', () => {
    for (const tipo of originales.tiposDocumentales) {
      const filas = filasDelTipo(tipo, campos)
      const etiquetas = descriptoresDelTipo(tipo, originales.campos).map((d) => d.etiqueta)
      expect(filas, tipo.nombre).toHaveLength(etiquetas.length)
      const propias = filas.flatMap((f) => (f.clase === 'propio' ? [campos.find((c) => c.id === f.campoId)!.nombre] : []))
      expect(propias.every((n) => etiquetas.includes(n)), tipo.nombre).toBe(true)
    }
  })

  it('mover una fila intercambia con su vecina y no sale de la lista', () => {
    expect(moverFila(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c'])
    expect(moverFila(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b'])
    expect(moverFila(['a', 'b'], 0, -1)).toEqual(['a', 'b'])
    expect(moverFila(['a', 'b'], 1, 1)).toEqual(['a', 'b'])
  })

  it('no admite una fila sin campo ni un campo repetido', () => {
    const fila = (campoId: string) => ({ clase: 'propio' as const, clave: campoId || 'v', catalogo: 'X', campoId, obligatorio: false, cargaMasiva: false })
    expect(problemaDeLosCampos([fila('a'), fila('')])).toMatch(/Elige el catálogo y el campo/)
    expect(problemaDeLosCampos([fila('a'), fila('a')])).toMatch(/dos veces/)
    expect(problemaDeLosCampos([fila('a'), fila('b')])).toBeNull()
  })
})

describe('la tabla: búsqueda, filtro, orden y páginas', () => {
  it('busca por nombre sin tildes ni mayúsculas', () => {
    const r = consultarTipos(tipos, { texto: 'RESPALDOS', porPagina: 100 })
    expect(r.total).toBeGreaterThan(0)
    expect(r.filas.every((t) => t.nombre.toLowerCase().includes('respaldos'))).toBe(true)
  })

  it('filtra por gerencia', () => {
    const gerenciaId = tipos[0]!.gerenciaIds[0]!
    const r = consultarTipos(tipos, { gerenciaId, porPagina: 100 })
    expect(r.filas.every((t) => t.gerenciaIds.includes(gerenciaId))).toBe(true)
    expect(consultarTipos(tipos, { gerenciaId: 'g-no-existe' }).total).toBe(0)
  })

  it('ordena por cualquier columna, y por nombre si empatan', () => {
    const asc = consultarTipos(tipos, { orden: { columna: 'documentos', direccion: 'asc' }, porPagina: 100 }).filas.map((t) => t.documentos)
    expect(asc).toEqual([...asc].sort((a, b) => a - b))
    const desc = consultarTipos(tipos, { orden: { columna: 'tiempoAC', direccion: 'desc' }, porPagina: 100 }).filas.map((t) => t.tiempoAC)
    expect(desc).toEqual([...desc].sort((a, b) => b - a))
    const nombres = consultarTipos(tipos, { orden: { columna: 'nombre', direccion: 'desc' }, porPagina: 100 }).filas.map((t) => t.nombre)
    expect(nombres[0]!.localeCompare(nombres.at(-1)!, 'es')).toBeGreaterThan(0)
  })

  it('pagina y dice qué registros muestra', () => {
    const p1 = consultarTipos(tipos, { porPagina: 10, pagina: 1 })
    expect(p1.filas).toHaveLength(10)
    expect(p1.totalPaginas).toBe(Math.ceil(tipos.length / 10))
    expect(textoDeRango(p1)).toBe(`Mostrando 1 al 10 de ${tipos.length} registros`)
    expect(consultarTipos(tipos, { porPagina: 10, pagina: 99 }).pagina).toBe(p1.totalPaginas)
    expect(textoDeRango(consultarTipos(tipos, { texto: 'zzzz' }))).toBe('Mostrando 0 registros')
  })
})

describe('el servicio de tipos documentales', () => {
  const lista = async (sv: ReturnType<typeof serviciosDePrueba>) => listarTodo(sv.tiposAdministrados)
  const rechaza = async (promesa: Promise<unknown>, codigo: string) => {
    const error = await promesa.then(
      () => null,
      (e: unknown) => e,
    )
    expect(error).toBeInstanceOf(ErrorServicio)
    expect((error as ErrorServicio).codigo).toBe(codigo)
  }

  it('solo el administrador cambia algo', async () => {
    const sv = serviciosDePrueba(clonar())
    await rechaza(sv.tiposAdministrados.crear({ nombre: 'Nuevo', gerenciaIds: ['g-peb'], tiempoAI: 1, tiempoAC: 1, tiempoCE: 0 }, PRODUCCION), 'accion_no_permitida')
    await rechaza(sv.tiposAdministrados.actualizarTipo(sinDocumentos.id, { nombre: 'X', tiempoAI: 1, tiempoAC: 1, tiempoCE: 1 }, PRODUCCION), 'accion_no_permitida')
    await rechaza(sv.tiposAdministrados.actualizarGerencias(sinDocumentos.id, ['g-peb'], PRODUCCION), 'accion_no_permitida')
    await rechaza(sv.tiposAdministrados.actualizarCampos(sinDocumentos.id, [], PRODUCCION), 'accion_no_permitida')
    await rechaza(sv.tiposAdministrados.eliminar(sinDocumentos.id, PRODUCCION), 'accion_no_permitida')
    expect(await lista(sv)).toHaveLength(tipos.length)
  })

  it('crea un tipo sin campos, con sus tiempos y su evento de auditoría', async () => {
    const dato = clonar()
    const sv = serviciosDePrueba(dato)
    const nuevo = await sv.tiposAdministrados.crear({ nombre: 'Informe de visita', gerenciaIds: ['g-peb', 'g-corp'], tiempoAI: 12, tiempoAC: 36, tiempoCE: 0 }, ADMIN)
    expect(nuevo).toMatchObject({ id: 'td-informe-de-visita', cantidadCampos: 0, documentos: 0, tiempoAI: 12, tiempoAC: 36, tiempoCE: 0, unidad: 'meses', gerenciaIds: ['g-peb', 'g-corp'] })
    expect((await sv.tiposDocumentales.obtener(nuevo.id)).campos).toEqual([])
    expect((await sv.retencion.obtener(nuevo.id)).tiempoAC).toBe(36)
    const eventos = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'tipo_documental' && e.entidadId === nuevo.id)
    expect(eventos.map((e) => e.accion)).toEqual(['Creó el tipo documental'])
    await rechaza(sv.tiposAdministrados.crear({ nombre: 'informe DE visita', gerenciaIds: ['g-peb'], tiempoAI: 1, tiempoAC: 1, tiempoCE: 1 }, ADMIN), 'datos_invalidos')
    await rechaza(sv.tiposAdministrados.crear({ nombre: 'Otro', gerenciaIds: [], tiempoAI: 1, tiempoAC: 1, tiempoCE: 1 }, ADMIN), 'datos_invalidos')
    await rechaza(sv.tiposAdministrados.crear({ nombre: 'Otro', gerenciaIds: ['g-peb'], tiempoAI: -1, tiempoAC: 1, tiempoCE: 1 }, ADMIN), 'datos_invalidos')
  })

  it('cambia el nombre y los tiempos del tipo', async () => {
    const sv = serviciosDePrueba(clonar())
    const cambiado = await sv.tiposAdministrados.actualizarTipo(conDocumentos.id, { nombre: 'Nombre renovado', tiempoAI: 1, tiempoAC: 2, tiempoCE: 3 }, ADMIN)
    expect(cambiado).toMatchObject({ nombre: 'Nombre renovado', tiempoAI: 1, tiempoAC: 2, tiempoCE: 3, documentos: conDocumentos.documentos })
    expect((await sv.tiposDocumentales.obtener(conDocumentos.id)).nombre).toBe('Nombre renovado')
    expect((await sv.retencion.obtener(conDocumentos.id)).tiempoCE).toBe(3)
    const otro = tipos.find((t) => t.id !== conDocumentos.id)!
    await rechaza(sv.tiposAdministrados.actualizarTipo(otro.id, { nombre: 'nombre RENOVADO', tiempoAI: 1, tiempoAC: 1, tiempoCE: 1 }, ADMIN), 'datos_invalidos')
  })

  it('cambia las gerencias, siempre con al menos una', async () => {
    const sv = serviciosDePrueba(clonar())
    expect((await sv.tiposAdministrados.actualizarGerencias(sinDocumentos.id, ['g-cas'], ADMIN)).gerenciaIds).toEqual(['g-cas'])
    await rechaza(sv.tiposAdministrados.actualizarGerencias(sinDocumentos.id, [], ADMIN), 'datos_invalidos')
    await rechaza(sv.tiposAdministrados.actualizarGerencias(sinDocumentos.id, ['g-no-existe'], ADMIN), 'datos_invalidos')
    expect((await sv.tiposDocumentales.obtener(sinDocumentos.id)).gerenciaIds).toEqual(['g-cas'])
  })

  it('agregar o quitar un campo cambia «Campos» y los «TipoDocs» de Catálogo de campos', async () => {
    const sv = serviciosDePrueba(clonar())
    const vacio = await sv.tiposAdministrados.crear({ nombre: 'Tipo de prueba', gerenciaIds: ['g-peb'], tiempoAI: 1, tiempoAC: 1, tiempoCE: 1 }, ADMIN)
    const sinUso = (await listarTodo(sv.camposAdministrados)).find((c) => c.tiposQueLoUsan === 0 && c.documentos === 0)!

    const con = await sv.tiposAdministrados.actualizarCampos(vacio.id, [{ campoId: sinUso.id, obligatorio: true, cargaMasiva: true }], ADMIN)
    expect(con.cantidadCampos).toBe(1)
    expect(con.campos[0]).toMatchObject({ campoId: sinUso.id, orden: 1, obligatorio: true, cargaMasiva: true })
    expect((await sv.camposAdministrados.obtener(sinUso.id)).tiposQueLoUsan).toBe(1)
    // Ahora el campo está en uso: ya no se puede eliminar.
    await rechaza(sv.camposAdministrados.eliminar(sinUso.id, ADMIN), 'accion_no_permitida')

    const sin = await sv.tiposAdministrados.actualizarCampos(vacio.id, [], ADMIN)
    expect(sin.cantidadCampos).toBe(0)
    expect((await sv.camposAdministrados.obtener(sinUso.id)).tiposQueLoUsan).toBe(0)
    await sv.camposAdministrados.eliminar(sinUso.id, ADMIN)
  })

  it('reordenar cambia el orden del formulario y conserva los datos fijos y los identificadores', async () => {
    const dato = clonar()
    const sv = serviciosDePrueba(dato)
    const tipo = tipos.find((t) => t.campos.length >= 2 && t.camposBase.length >= 1)!
    const filas = filasDelTipo(tipo, vistaDeCampos(dato.campos, dato.catalogos, dato.tiposDocumentales, dato.documentos))
    const alReves = [...filas].reverse()
    const guardado = await sv.tiposAdministrados.actualizarCampos(
      tipo.id,
      alReves.map((f) => (f.clase === 'fijo' ? { campo: f.campo } : { campoId: f.campoId as string, obligatorio: f.obligatorio, cargaMasiva: f.cargaMasiva })),
      ADMIN,
    )
    expect(guardado.cantidadCampos).toBe(tipo.cantidadCampos)
    const crudo = await sv.tiposDocumentales.obtener(tipo.id)
    const etiquetasPropias = descriptoresDelTipo(crudo, dato.campos).map((d) => d.etiqueta)
    const esperadas = alReves.map((f) => (f.clase === 'fijo' ? f.etiqueta : dato.campos.find((c) => c.id === f.campoId)!.nombre))
    expect(etiquetasPropias).toEqual(esperadas)
    for (const antes of tipo.campos) {
      expect(crudo.campos.find((c) => c.campoId === antes.campoId)?.identificador).toBe(antes.identificador)
    }
    expect(crudo.camposBase.map((b) => b.campo).sort()).toEqual(tipo.camposBase.map((b) => b.campo).sort())
  })

  it('no deja quitar un dato fijo ni repetir o inventar un campo', async () => {
    const sv = serviciosDePrueba(clonar())
    const tipo = tipos.find((t) => t.camposBase.length >= 1 && t.campos.length >= 1)!
    const propia = { campoId: tipo.campos[0]!.campoId, obligatorio: false, cargaMasiva: false }
    await rechaza(sv.tiposAdministrados.actualizarCampos(tipo.id, [propia], ADMIN), 'datos_invalidos')
    const fijas = tipo.camposBase.map((b) => ({ campo: b.campo }))
    await rechaza(sv.tiposAdministrados.actualizarCampos(tipo.id, [...fijas, propia, propia], ADMIN), 'datos_invalidos')
    await rechaza(sv.tiposAdministrados.actualizarCampos(tipo.id, [...fijas, { ...propia, campoId: 'c-no-existe' }], ADMIN), 'datos_invalidos')
    expect((await sv.tiposAdministrados.obtener(tipo.id)).cantidadCampos).toBe(tipo.cantidadCampos)
  })

  it('elimina un tipo sin documentos y su fila de retención; con documentos lo rechaza', async () => {
    const sv = serviciosDePrueba(clonar())
    await rechaza(sv.tiposAdministrados.eliminar(conDocumentos.id, ADMIN), 'accion_no_permitida')
    const nuevo = await sv.tiposAdministrados.crear({ nombre: 'Para borrar', gerenciaIds: ['g-peb'], tiempoAI: 1, tiempoAC: 1, tiempoCE: 1 }, ADMIN)
    await sv.tiposAdministrados.eliminar(nuevo.id, ADMIN)
    await rechaza(sv.tiposAdministrados.obtener(nuevo.id), 'no_encontrado')
    await rechaza(sv.retencion.obtener(nuevo.id), 'no_encontrado')
    expect((await lista(sv)).map((t) => t.id)).not.toContain(nuevo.id)
  })

  it('los cambios sobreviven a una recarga sin subir VERSION_DATOS', async () => {
    const almacenamiento = memoria()
    const sv = serviciosDePrueba(clonar(), almacenamiento)
    await sv.tiposAdministrados.actualizarTipo(sinDocumentos.id, { nombre: 'Guardado', tiempoAI: 5, tiempoAC: 6, tiempoCE: 7 }, ADMIN)
    expect(VERSION_DATOS).toBe(6)
    const recargado = serviciosDePrueba(clonar(), almacenamiento)
    expect(await recargado.tiposAdministrados.obtener(sinDocumentos.id)).toMatchObject({ nombre: 'Guardado', tiempoAI: 5, tiempoAC: 6, tiempoCE: 7 })
  })

  describe('retención en palabras', () => {
    it('escribe la duración en años cuando son justos y en meses si no', () => {
      expect(duracionEnPalabras(12)).toBe('1 año')
      expect(duracionEnPalabras(60)).toBe('5 años')
      expect(duracionEnPalabras(18)).toBe('18 meses')
      expect(duracionEnPalabras(1)).toBe('1 mes')
      expect(duracionEnPalabras(0)).toBe('0 meses')
    })

    it('resume el recorrido del documento y el total', () => {
      expect(resumenDeRetencion({ tiempoAI: 24, tiempoAC: 60, tiempoCE: 120 })).toBe(
        '2 años en el Archivo Intermedio, luego 5 años en el Archivo Central, luego 10 años en Custodia Externa. En total: 17 años.',
      )
      expect(resumenDeRetencion({ tiempoAI: 18, tiempoAC: 6, tiempoCE: 0 })).toBe(
        '18 meses en el Archivo Intermedio, luego 6 meses en el Archivo Central, luego no pasa a Custodia Externa. En total: 2 años.',
      )
    })
  })
})
