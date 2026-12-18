import {
  carpetaAdmiteCambios,
  ESTADOS_CARPETA,
  ETIQUETAS_ESTADO_CARPETA,
  FORMATO_PREFIJO_DE_CARPETA,
  puedeGestionarCarpetas,
  siguienteCodigoDeCarpeta,
  type Actor,
  type Carpeta,
  type TipoDeCarpeta,
  type Id,
} from '@/modelo'
import type { DatosDeTipoDeCarpeta, NuevaCarpeta, RepositorioCarpetas, RepositorioTiposDeCarpeta } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, crearAuditor, datosInvalidos, noEncontrado } from './escritura'
import { crearRepositorio, demora } from './repositorio'

const limpiar = (texto: string) => texto.replace(/\s+/g, ' ').trim()

export function crearRepositorioCarpetas(almacen: Almacen, ahora: () => string): RepositorioCarpetas {
  const auditor = crearAuditor(almacen, ahora)
  const base = crearRepositorio(() => almacen.datos.carpetas, 'la carpeta')

  const exigirPermiso = (actor: Actor) => {
    if (!puedeGestionarCarpetas(actor.rol)) throw accionNoPermitida('Solo el equipo de archivo crea y modifica carpetas de proceso.')
  }
  const buscar = (id: Id): Carpeta => {
    const carpeta = almacen.datos.carpetas.find((c) => c.id === id)
    if (!carpeta) throw noEncontrado('No se encontró la carpeta.')
    return carpeta
  }
  const exigirAbierta = (carpeta: Carpeta) => {
    if (!carpetaAdmiteCambios(carpeta)) throw accionNoPermitida(`La carpeta ${carpeta.codigo} está ${ETIQUETAS_ESTADO_CARPETA[carpeta.estado].toLowerCase()}: ya no admite cambios de documentos.`)
  }

  /** Revisa lo escrito; `propia` es la carpeta que se está editando, para no chocar con ella misma. */
  const validar = (datos: NuevaCarpeta, propia?: Id) => {
    if (!almacen.datos.tiposDeCarpeta.some((t) => t.id === datos.tipo)) throw datosInvalidos('Elige el tipo de carpeta.')
    const numeroProceso = limpiar(datos.numeroProceso)
    const nombre = limpiar(datos.nombre)
    if (numeroProceso === '') throw datosInvalidos('Indica el número de proceso o referencia.')
    if (nombre === '') throw datosInvalidos('Indica el nombre de la carpeta o asunto.')
    const repetida = almacen.datos.carpetas.find((c) => c.id !== propia && c.tipo === datos.tipo && c.numeroProceso.toLowerCase() === numeroProceso.toLowerCase())
    if (repetida) throw datosInvalidos(`Ya existe la carpeta ${repetida.codigo} con el número de proceso ${numeroProceso}.`)
    return { numeroProceso, nombre }
  }

  return {
    ...base,

    crear(datos, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['carpetas', 'historial'], () => {
          exigirPermiso(actor)
          const { numeroProceso, nombre } = validar(datos)
          const ids = almacen.datos.carpetas.map((c) => Number(/^cp-(\d+)$/.exec(c.id)?.[1] ?? 0))
          const carpeta: Carpeta = {
            id: `cp-${String(Math.max(0, ...ids) + 1).padStart(3, '0')}`,
            codigo: siguienteCodigoDeCarpeta(almacen.datos.carpetas.map((c) => c.codigo)),
            tipo: datos.tipo,
            numeroProceso,
            nombre,
            descripcion: limpiar(datos.descripcion),
            estado: 'activa',
            fechaCreacion: ahora().slice(0, 10),
            creadaPorId: actor.usuarioId,
          }
          almacen.datos.carpetas = [...almacen.datos.carpetas, carpeta]
          auditor('carpeta', carpeta.id, actor, { accion: 'Creó la carpeta', valorAnterior: null, valorNuevo: carpeta.codigo, detalle: `${carpeta.numeroProceso} · ${carpeta.nombre}` })
          return structuredClone(carpeta)
        }),
      )
    },

    cambiarEstado(id, estado, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['carpetas', 'historial'], () => {
          exigirPermiso(actor)
          if (!ESTADOS_CARPETA.includes(estado)) throw datosInvalidos('El estado no existe.')
          const carpeta = buscar(id)
          if (carpeta.estado === estado) return structuredClone(carpeta)
          const nueva: Carpeta = { ...carpeta, estado }
          almacen.datos.carpetas = almacen.datos.carpetas.map((c) => (c.id === id ? nueva : c))
          auditor('carpeta', id, actor, { accion: 'Cambió el estado de la carpeta', valorAnterior: ETIQUETAS_ESTADO_CARPETA[carpeta.estado], valorNuevo: ETIQUETAS_ESTADO_CARPETA[estado] })
          return structuredClone(nueva)
        }),
      )
    },

    editar(id, datos, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['carpetas', 'historial'], () => {
          exigirPermiso(actor)
          const carpeta = buscar(id)
          const { numeroProceso, nombre } = validar(datos, id)
          const nueva: Carpeta = { ...carpeta, tipo: datos.tipo, numeroProceso, nombre, descripcion: limpiar(datos.descripcion) }
          const cambios = (['tipo', 'numeroProceso', 'nombre', 'descripcion'] as const).filter((k) => nueva[k] !== carpeta[k])
          if (cambios.length === 0) return structuredClone(carpeta)
          almacen.datos.carpetas = almacen.datos.carpetas.map((c) => (c.id === id ? nueva : c))
          auditor('carpeta', id, actor, { accion: 'Editó la carpeta', valorAnterior: null, valorNuevo: null, detalle: `Cambió: ${cambios.map((k) => ({ tipo: 'tipo', numeroProceso: 'número de proceso', nombre: 'nombre', descripcion: 'descripción' })[k]).join(', ')}.` })
          return structuredClone(nueva)
        }),
      )
    },

    eliminar(id, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['carpetas', 'documentos', 'historial'], () => {
          exigirPermiso(actor)
          const carpeta = buscar(id)
          const suyos = almacen.datos.documentos.filter((d) => d.carpetaId === id)
          const ids = new Set(suyos.map((d) => d.id))
          almacen.datos.documentos = almacen.datos.documentos.map((d) => (ids.has(d.id) ? { ...d, carpetaId: null } : d))
          for (const d of suyos) auditor('documento', d.id, actor, { accion: 'Quitó el documento de la carpeta', valorAnterior: carpeta.codigo, valorNuevo: null, detalle: 'Se eliminó la carpeta.' })
          almacen.datos.carpetas = almacen.datos.carpetas.filter((c) => c.id !== id)
          auditor('carpeta', id, actor, { accion: 'Eliminó la carpeta', valorAnterior: carpeta.codigo, valorNuevo: null, detalle: `${carpeta.numeroProceso} · ${carpeta.nombre} · ${suyos.length} ${suyos.length === 1 ? 'documento quedó' : 'documentos quedaron'} sin carpeta.` })
        }),
      )
    },

    agregarDocumentos(id, documentoIds, actor: Actor, opciones = {}) {
      return demora(() =>
        almacen.transaccion(['documentos', 'historial'], () => {
          exigirPermiso(actor)
          const carpeta = buscar(id)
          exigirAbierta(carpeta)
          const pedidos = [...new Set(documentoIds)]
          if (pedidos.length === 0) throw datosInvalidos('Marca al menos un documento.')
          const documentos = pedidos.map((docId) => {
            const documento = almacen.datos.documentos.find((d) => d.id === docId)
            if (!documento) throw noEncontrado('Uno de los documentos no existe.')
            if (documento.estado === 'anulado') throw accionNoPermitida(`El documento ${documento.codigoDocumento ?? documento.codigoBarras} está anulado.`)
            return documento
          })
          const enOtra = documentos.filter((d) => d.carpetaId && d.carpetaId !== id)
          if (enOtra.length > 0 && !opciones.mover) {
            throw datosInvalidos(`${enOtra.length === 1 ? 'Un documento ya está' : `${enOtra.length} documentos ya están`} en otra carpeta. Confirma el cambio para moverlos.`)
          }
          const nuevos = documentos.filter((d) => d.carpetaId !== id)
          const ids = new Set(nuevos.map((d) => d.id))
          almacen.datos.documentos = almacen.datos.documentos.map((d) => (ids.has(d.id) ? { ...d, carpetaId: id } : d))
          for (const d of nuevos) {
            const anterior = d.carpetaId ? almacen.datos.carpetas.find((c) => c.id === d.carpetaId)?.codigo ?? null : null
            auditor('documento', d.id, actor, { accion: anterior ? 'Movió el documento a otra carpeta' : 'Agregó el documento a una carpeta', valorAnterior: anterior, valorNuevo: carpeta.codigo })
            auditor('carpeta', id, actor, { accion: 'Agregó un documento', valorAnterior: null, valorNuevo: d.codigoDocumento ?? d.codigoBarras, ...(anterior ? { detalle: `Venía de ${anterior}.` } : {}) })
          }
          return nuevos.length
        }),
      )
    },

    quitarDocumento(id, documentoId, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['documentos', 'historial'], () => {
          exigirPermiso(actor)
          const carpeta = buscar(id)
          exigirAbierta(carpeta)
          const documento = almacen.datos.documentos.find((d) => d.id === documentoId)
          if (!documento || documento.carpetaId !== id) throw noEncontrado('El documento no está en esta carpeta.')
          almacen.datos.documentos = almacen.datos.documentos.map((d) => (d.id === documentoId ? { ...d, carpetaId: null } : d))
          const codigo = documento.codigoDocumento ?? documento.codigoBarras
          auditor('documento', documentoId, actor, { accion: 'Quitó el documento de la carpeta', valorAnterior: carpeta.codigo, valorNuevo: null })
          auditor('carpeta', id, actor, { accion: 'Quitó un documento', valorAnterior: codigo, valorNuevo: null })
        }),
      )
    },
  }
}

const quitarTildes = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** Los tipos de carpeta (plantillas): los crea, edita y elimina el administrador. */
export function crearRepositorioTiposDeCarpeta(almacen: Almacen, ahora: () => string): RepositorioTiposDeCarpeta {
  const auditor = crearAuditor(almacen, ahora)
  const base = crearRepositorio(() => almacen.datos.tiposDeCarpeta, 'el tipo de carpeta')

  const exigirAdministrador = (actor: Actor) => {
    if (actor.rol !== 'administrador') throw accionNoPermitida('Solo el administrador cambia los tipos de carpeta.')
  }
  const buscar = (id: Id): TipoDeCarpeta => {
    const tipo = almacen.datos.tiposDeCarpeta.find((t) => t.id === id)
    if (!tipo) throw noEncontrado('No se encontró el tipo de carpeta.')
    return tipo
  }
  const validar = (datos: DatosDeTipoDeCarpeta, propio?: Id): DatosDeTipoDeCarpeta => {
    const nombre = limpiar(datos.nombre)
    const prefijo = datos.prefijo.trim().toUpperCase()
    if (nombre === '') throw datosInvalidos('Indica el nombre del tipo de carpeta.')
    if (!FORMATO_PREFIJO_DE_CARPETA.test(prefijo)) throw datosInvalidos('El prefijo son de una a cuatro letras y un guion, por ejemplo «PC-».')
    const otros = almacen.datos.tiposDeCarpeta.filter((t) => t.id !== propio)
    if (otros.some((t) => t.nombre.toLowerCase() === nombre.toLowerCase())) throw datosInvalidos(`Ya existe el tipo «${nombre}».`)
    const mismoPrefijo = otros.find((t) => t.prefijo === prefijo)
    if (mismoPrefijo) throw datosInvalidos(`El prefijo ${prefijo} ya lo usa «${mismoPrefijo.nombre}».`)
    if (datos.tiposPermitidos.length === 0) throw datosInvalidos('Elige al menos un tipo documental permitido.')
    const tiposPermitidos = [...new Set(datos.tiposPermitidos)]
    if (propio) {
      const quitados = buscar(propio).tiposPermitidos.filter((t) => !tiposPermitidos.includes(t))
      const enUso = quitados.filter((t) => almacen.datos.documentos.some((d) => d.tipoDocumentalId === t && d.carpetaId && almacen.datos.carpetas.some((c) => c.id === d.carpetaId && c.tipo === propio)))
      if (enUso.length > 0) throw datosInvalidos('No puedes quitar un tipo documental que ya está en uso en una carpeta de este tipo.')
    }
    return { nombre, prefijo, descripcion: limpiar(datos.descripcion), tiposPermitidos }
  }

  return {
    ...base,

    crear(datos, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['tiposDeCarpeta', 'historial'], () => {
          exigirAdministrador(actor)
          const limpio = validar(datos)
          const base = quitarTildes(limpio.nombre).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tipo'
          let id = base
          for (let n = 2; almacen.datos.tiposDeCarpeta.some((t) => t.id === id); n++) id = `${base}-${n}`
          const tipo: TipoDeCarpeta = { id, ...limpio }
          almacen.datos.tiposDeCarpeta = [...almacen.datos.tiposDeCarpeta, tipo]
          auditor('tipo_carpeta', id, actor, { accion: 'Creó el tipo de carpeta', valorAnterior: null, valorNuevo: tipo.nombre, detalle: `Prefijo ${tipo.prefijo}` })
          return structuredClone(tipo)
        }),
      )
    },

    editar(id, datos, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['tiposDeCarpeta', 'historial'], () => {
          exigirAdministrador(actor)
          const anterior = buscar(id)
          const tipo: TipoDeCarpeta = { id, ...validar(datos, id) }
          almacen.datos.tiposDeCarpeta = almacen.datos.tiposDeCarpeta.map((t) => (t.id === id ? tipo : t))
          auditor('tipo_carpeta', id, actor, { accion: 'Editó el tipo de carpeta', valorAnterior: anterior.nombre, valorNuevo: tipo.nombre, detalle: `Prefijo ${tipo.prefijo}` })
          return structuredClone(tipo)
        }),
      )
    },

    eliminar(id, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['tiposDeCarpeta', 'historial'], () => {
          exigirAdministrador(actor)
          const tipo = buscar(id)
          const usadas = almacen.datos.carpetas.filter((c) => c.tipo === id).length
          if (usadas > 0) throw accionNoPermitida(`«${tipo.nombre}» tiene ${usadas} ${usadas === 1 ? 'carpeta' : 'carpetas'}: elimínalas o cámbiales el tipo antes.`)
          almacen.datos.tiposDeCarpeta = almacen.datos.tiposDeCarpeta.filter((t) => t.id !== id)
          auditor('tipo_carpeta', id, actor, { accion: 'Eliminó el tipo de carpeta', valorAnterior: tipo.nombre, valorNuevo: null })
        }),
      )
    },
  }
}
