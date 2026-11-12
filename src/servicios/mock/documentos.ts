import { formatearFecha } from '@/lib/fechas'
import {
  CAMPOS_BASE,
  DEFINICION_CAMPOS_BASE,
  ESTADOS_DE_CORRECCION,
  encontrarDuplicados,
  estadoTras,
  estadoTrasRegistrar,
  motivoNoPermitidoDocumento,
  normalizarContenedor,
  problemasParaGuardar,
  problemasParaRegistrar,
  siguienteCodigoBarras,
  transicionDeRegistroValida,
  type Actor,
  type DatosDocumento,
  type Documento,
  type Id,
  type Solicitud,
  type TipoDocumental,
} from '@/modelo'
import type { RepositorioDocumentos } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, crearAuditor, datosInvalidos, noEncontrado } from './escritura'
import { asegurarContenedor } from './contenedores'
import { crearRepositorio, demora } from './repositorio'

const MAXIMO_RESUMEN = 400

/** Texto con `''` pasado a `null`, para que "vacío" signifique una sola cosa. */
const texto = (valor: string | null | undefined): string | null => {
  const limpio = (valor ?? '').trim()
  return limpio === '' ? null : limpio
}

/** Quita espacios sobrantes y descarta lo que no pertenece al tipo documental. */
function limpiar(datos: DatosDocumento, tipo: TipoDocumental | undefined): DatosDocumento {
  const idsPropios = new Set(tipo?.campos.map((c) => c.campoId))
  const camposBaseDelTipo = new Set(tipo?.camposBase.map((c) => c.campo))
  const valoresCampos: Record<Id, string> = {}
  for (const [id, valor] of Object.entries(datos.valoresCampos)) {
    const limpio = valor.trim()
    if (limpio !== '' && (!tipo || idsPropios.has(id))) valoresCampos[id] = limpio
  }
  const limpio: DatosDocumento = {
    ...datos,
    titulo: datos.titulo.trim(),
    codigoDocumento: texto(datos.codigoDocumento),
    folio: texto(datos.folio),
    observaciones: texto(datos.observaciones),
    tema: texto(datos.tema),
    contenedor: normalizarContenedor(datos.contenedor),
    motivoDuplicado: texto(datos.motivoDuplicado),
    cajaId: datos.cajaId || null,
    valoresCampos,
  }
  // Los datos de la contratación que el tipo no pide no se guardan.
  for (const campo of CAMPOS_BASE) {
    const valor = campo === 'proveedorId' || campo === 'fechaInicio' || campo === 'fechaFinal' ? (datos[campo] || null) : texto(datos[campo])
    Object.assign(limpio, { [campo]: tipo && !camposBaseDelTipo.has(campo) ? null : valor })
  }
  return limpio
}

export function crearRepositorioDocumentos(almacen: Almacen, ahora: () => string): RepositorioDocumentos {
  const base = crearRepositorio(() => almacen.datos.documentos, 'el documento')
  const auditor = crearAuditor(almacen, ahora)

  const buscarTipo = (id: Id) => almacen.datos.tiposDocumentales.find((t) => t.id === id)

  /** Cómo se muestra el valor de un campo en el resumen de cambios de la bitácora. */
  function mostrar(clave: string, valor: unknown): string {
    if (valor === null || valor === undefined || valor === '') return 'vacío'
    if (typeof valor === 'boolean') return valor ? 'Sí' : 'No'
    const cadena = String(valor)
    switch (clave) {
      case 'gerenciaId':
        return almacen.datos.gerencias.find((g) => g.id === cadena)?.codigo ?? cadena
      case 'tipoDocumentalId':
        return buscarTipo(cadena)?.nombre ?? cadena
      case 'proveedorId':
        return almacen.datos.proveedores.find((p) => p.id === cadena)?.empresa ?? cadena
      case 'cajaId':
        return almacen.datos.cajas.find((c) => c.id === cadena)?.numero ?? cadena
      case 'fechaDocumento':
      case 'fechaInicio':
      case 'fechaFinal':
        return formatearFecha(cadena)
      default:
        return cadena
    }
  }

  const ETIQUETAS: Record<string, string> = {
    titulo: 'Título',
    codigoDocumento: 'Código del documento',
    fechaDocumento: 'Fecha del documento',
    folio: 'Folio',
    observaciones: 'Observaciones',
    version: 'Versión',
    seDigitaliza: 'Se digitaliza',
    seEscanea: 'Se escanea',
    gerenciaId: 'Gerencia',
    tipoDocumentalId: 'Tipo documental',
    tema: 'Tema',
    formato: 'Formato',
    nivelSeguridad: 'Nivel de seguridad',
    cajaId: 'Caja',
    contenedor: 'Contenedor',
    cantidadPaginas: 'Páginas',
    motivoDuplicado: 'Motivo del posible duplicado',
    ...Object.fromEntries(CAMPOS_BASE.map((c) => [c, DEFINICION_CAMPOS_BASE[c].etiqueta])),
  }

  /** Qué cambió entre dos versiones, con el valor de antes y el de después. */
  function resumirCambios(antes: Documento, despues: Documento) {
    const filas: { etiqueta: string; antes: string; despues: string }[] = []
    for (const clave of Object.keys(ETIQUETAS)) {
      const a = (antes as unknown as Record<string, unknown>)[clave]
      const d = (despues as unknown as Record<string, unknown>)[clave]
      if (a !== d) filas.push({ etiqueta: ETIQUETAS[clave] as string, antes: mostrar(clave, a), despues: mostrar(clave, d) })
    }
    const ids = new Set([...Object.keys(antes.valoresCampos), ...Object.keys(despues.valoresCampos)])
    for (const id of ids) {
      const a = antes.valoresCampos[id]
      const d = despues.valoresCampos[id]
      if (a !== d) {
        const nombre = almacen.datos.campos.find((c) => c.id === id)?.nombre ?? id
        filas.push({ etiqueta: nombre, antes: mostrar(id, a), despues: mostrar(id, d) })
      }
    }
    const unir = (clave: 'antes' | 'despues') =>
      filas.map((f) => `${f.etiqueta}: ${f[clave]}`).join(' · ').slice(0, MAXIMO_RESUMEN)
    return { filas, antes: unir('antes'), despues: unir('despues') }
  }

  function comprobarRelaciones(datos: DatosDocumento, existente: Documento | undefined, esRegistro: boolean) {
    if (!almacen.datos.gerencias.some((g) => g.id === datos.gerenciaId)) throw datosInvalidos('La gerencia indicada no existe.')
    if (datos.proveedorId && !almacen.datos.proveedores.some((p) => p.id === datos.proveedorId)) {
      throw datosInvalidos('El proveedor indicado no existe.')
    }
    if (datos.cajaId) {
      const caja = almacen.datos.cajas.find((c) => c.id === datos.cajaId)
      if (!caja) throw datosInvalidos('La caja indicada no existe.')
      if (caja.gerenciaId !== datos.gerenciaId) throw datosInvalidos(`La caja ${caja.numero} es de otra gerencia.`)
      // Una caja que ya salió de armado no admite documentos nuevos; uno ya guardado en ella sí puede editarse.
      if (caja.estado !== 'abierta' && !(existente && existente.cajaId === caja.id)) {
        throw datosInvalidos(`La caja ${caja.numero} ya no admite documentos: no está abierta.`)
      }
    }
    if (datos.documentoPadreId) {
      const padre = almacen.datos.documentos.find((d) => d.id === datos.documentoPadreId)
      if (!padre) throw datosInvalidos('El documento principal no existe: guárdalo antes de agregar adjuntos.')
      if (padre.solicitudId !== datos.solicitudId) throw datosInvalidos('El adjunto debe ser de la misma solicitud que su documento principal.')
      if (padre.documentoPadreId) throw datosInvalidos('Un adjunto no puede tener a su vez otros adjuntos.')
      if (existente && padre.id === existente.id) throw datosInvalidos('Un documento no puede ser adjunto de sí mismo.')
    }
    if (esRegistro && datos.version !== 'original' && datos.version !== 'copia') throw datosInvalidos('Elige la versión: original o copia.')
  }

  function escribir(datosCrudos: DatosDocumento, actor: Actor, id: Id | undefined, registrar: boolean): Promise<Documento> {
    return demora(() =>
      almacen.transaccion(['documentos', 'solicitudes', 'historial', 'observaciones', 'contenedores'], () => {
        const solicitud = almacen.datos.solicitudes.find((s) => s.id === datosCrudos.solicitudId)
        if (!solicitud) throw noEncontrado('No se encontró la solicitud.')
        const existente = id ? almacen.datos.documentos.find((d) => d.id === id) : undefined
        if (id && !existente) throw noEncontrado('No se encontró el documento.')

        const motivo = motivoNoPermitidoDocumento(existente ?? null, solicitud, actor)
        if (motivo) throw accionNoPermitida(motivo)

        const tipo = buscarTipo(datosCrudos.tipoDocumentalId)
        const datosLimpios = limpiar(datosCrudos, tipo)
        // El documento principal y sus adjuntos van juntos, en el mismo cocido y la misma caja: el adjunto toma los del principal.
        const principal = datosLimpios.documentoPadreId ? almacen.datos.documentos.find((d) => d.id === datosLimpios.documentoPadreId) : undefined
        const datos = principal ? { ...datosLimpios, cajaId: principal.cajaId, contenedor: principal.contenedor } : datosLimpios
        const nombreCampo = (campoId: Id) => almacen.datos.campos.find((c) => c.id === campoId)?.nombre ?? campoId
        // Un documento ya registrado (por digitalizar o en digitalización) se corrige sin cambiar de estado, pero debe seguir completo.
        const esCorreccion = existente !== undefined && ESTADOS_DE_CORRECCION.includes(existente.estado)
        const exigeCompleto = registrar || esCorreccion
        const problemas = exigeCompleto ? problemasParaRegistrar(datos, tipo, nombreCampo) : problemasParaGuardar(datos, tipo)
        if (problemas.length > 0) throw datosInvalidos(problemas.join(' '))
        comprobarRelaciones(datos, existente, exigeCompleto)

        const documentos = almacen.datos.documentos
        const duplicados = tipo ? encontrarDuplicados(datos, documentos, tipo, existente?.id) : []
        if (exigeCompleto && duplicados.length > 0 && !datos.motivoDuplicado) {
          const codigos = duplicados.slice(0, 3).map((d) => d.codigoBarras).join(', ')
          throw datosInvalidos(`Ya existe un documento con los mismos datos identificadores (${codigos}). Indica el motivo para registrarlo igual.`)
        }

        const estadoAnterior = existente?.estado ?? null
        let estado = existente?.estado ?? 'borrador'
        if (registrar) {
          if (!transicionDeRegistroValida(estado)) throw accionNoPermitida('Este documento no se puede registrar desde su estado actual.')
          estado = estadoTrasRegistrar(estado) as Documento['estado']
        }

        // Un campo que el tipo ya no tiene deja de verse, pero lo que el documento guardó se conserva (y reaparece si el campo vuelve).
        // Solo mientras el documento siga siendo del mismo tipo: si una persona lo cambia de tipo, lo que no corresponde se descarta.
        const ocultos: Record<Id, string> =
          existente && tipo && existente.tipoDocumentalId === datos.tipoDocumentalId
            ? Object.fromEntries(Object.entries(existente.valoresCampos).filter(([campoId]) => !tipo.campos.some((c) => c.campoId === campoId)))
            : {}

        const nuevo: Documento = {
          ...datos,
          valoresCampos: { ...ocultos, ...datos.valoresCampos },
          id: existente?.id ?? siguienteId(documentos),
          codigoBarras: existente?.codigoBarras ?? siguienteCodigoBarras(documentos.map((d) => d.codigoBarras)),
          clase: tipo?.clase ?? null,
          estado,
          loteId: existente?.loteId ?? null,
          gestorId: existente?.gestorId ?? actor.usuarioId,
          fechaRegistro: existente?.fechaRegistro ?? ahora().slice(0, 10),
          // El motivo solo tiene sentido mientras haya un posible duplicado.
          motivoDuplicado: duplicados.length > 0 ? datos.motivoDuplicado : null,
        }

        almacen.datos.documentos = existente
          ? documentos.map((d) => (d.id === nuevo.id ? nuevo : d))
          : [...documentos, nuevo]

        // El cocido donde queda el documento recibe su registro y su código, si todavía no los tenía.
        if (nuevo.cajaId && nuevo.contenedor) asegurarContenedor(almacen, ahora, nuevo.cajaId, nuevo.contenedor)

        // Si cambia la caja o el contenedor de un documento principal, sus adjuntos lo siguen: siguen juntos.
        if (existente && !nuevo.documentoPadreId && (existente.cajaId !== nuevo.cajaId || existente.contenedor !== nuevo.contenedor)) {
          const hijos = almacen.datos.documentos.filter((d) => d.documentoPadreId === nuevo.id && (d.cajaId !== nuevo.cajaId || d.contenedor !== nuevo.contenedor))
          if (hijos.length > 0) {
            const ids = new Set(hijos.map((h) => h.id))
            almacen.datos.documentos = almacen.datos.documentos.map((d) => (ids.has(d.id) ? { ...d, cajaId: nuevo.cajaId, contenedor: nuevo.contenedor } : d))
            for (const hijo of hijos) {
              auditor('documento', hijo.id, actor, {
                accion: 'Siguió a su documento principal',
                valorAnterior: hijo.contenedor,
                valorNuevo: nuevo.contenedor,
                detalle: `Caja y contenedor igual que ${nuevo.codigoBarras}${detalleDeCaja(nuevo)}`,
              })
            }
          }
        }

        // El primer documento de una solicitud asignada la pone en marcha, con su propio registro.
        iniciarRegistroDeLaSolicitud(solicitud, actor)

        const cambios = existente ? resumirCambios(existente, nuevo) : null
        if (!existente) {
          auditor('documento', nuevo.id, actor, {
            accion: registrar ? 'Registró el documento' : 'Creó el borrador',
            valorAnterior: null,
            valorNuevo: nuevo.estado,
            detalle: `Código de barras ${nuevo.codigoBarras}${detalleDeCaja(nuevo)}${detalleDeDuplicado(nuevo)}`,
          })
          // Historial del principal cuando se le agrega un adjunto.
          if (nuevo.documentoPadreId) {
            auditor('documento', nuevo.documentoPadreId, actor, {
              accion: 'Se agregó un adjunto',
              valorAnterior: null,
              valorNuevo: nuevo.codigoBarras,
              detalle: nuevo.titulo,
            })
          }
        } else {
          if (cambios && cambios.filas.length > 0) {
            auditor('documento', nuevo.id, actor, {
              accion: estadoAnterior === 'borrador' ? 'Actualizó el borrador' : 'Corrigió el documento',
              valorAnterior: cambios.antes,
              valorNuevo: cambios.despues,
              detalle: `Cambió ${cambios.filas.length === 1 ? '1 campo' : `${cambios.filas.length} campos`}: ${cambios.filas.map((f) => f.etiqueta).join(', ')}`,
            })
          }
          if (registrar) {
            const resueltas = resolverObservacionesDeDatos(nuevo.id)
            auditor('documento', nuevo.id, actor, {
              accion: 'Registró el documento',
              valorAnterior: estadoAnterior,
              valorNuevo: nuevo.estado,
              detalle: `${detalleDeCaja(nuevo).slice(3)}${detalleDeDuplicado(nuevo)}${resueltas > 0 ? ` · Resolvió ${resueltas === 1 ? '1 observación' : `${resueltas} observaciones`} de datos` : ''}`.replace(/^ · /, ''),
            })
          }
        }
        return structuredClone(nuevo)
      }),
    )
  }

  function detalleDeCaja(documento: Documento): string {
    if (!documento.cajaId) return ''
    const caja = almacen.datos.cajas.find((c) => c.id === documento.cajaId)
    return ` · Caja ${caja?.numero ?? documento.cajaId}, ${documento.contenedor ?? 'sin contenedor'}`
  }

  const detalleDeDuplicado = (documento: Documento) =>
    documento.motivoDuplicado ? ` · Posible duplicado: ${documento.motivoDuplicado}` : ''

  function iniciarRegistroDeLaSolicitud(solicitud: Solicitud, actor: Actor) {
    const nuevoEstado = estadoTras('comenzar_registro', solicitud.estado)
    if (!nuevoEstado || nuevoEstado === solicitud.estado) return
    almacen.datos.solicitudes = almacen.datos.solicitudes.map((s) => (s.id === solicitud.id ? { ...s, estado: nuevoEstado } : s))
    auditor('solicitud', solicitud.id, actor, {
      accion: 'Comenzó el registro',
      valorAnterior: solicitud.estado,
      valorNuevo: nuevoEstado,
    })
  }

  /** Al volver a registrar un documento devuelto por un error de datos, esa observación queda resuelta. */
  function resolverObservacionesDeDatos(documentoId: Id): number {
    let resueltas = 0
    almacen.datos.observaciones = almacen.datos.observaciones.map((o) => {
      if (o.documentoId !== documentoId || o.tipoError !== 'datos' || o.estado !== 'abierta') return o
      resueltas += 1
      return { ...o, estado: 'resuelta' as const }
    })
    return resueltas
  }

  return {
    ...base,
    guardar: (datos, actor, id) => escribir(datos, actor, id, false),
    registrar: (datos, actor, id) => escribir(datos, actor, id, true),
    buscarDuplicados(datos, excluirId) {
      return demora(() => {
        const tipo = buscarTipo(datos.tipoDocumentalId)
        if (!tipo) return []
        return structuredClone(encontrarDuplicados(datos, almacen.datos.documentos, tipo, excluirId))
      })
    },
    imprimirEtiqueta(id, actor) {
      return demora(() =>
        almacen.transaccion(['historial'], () => {
          const doc = almacen.datos.documentos.find((d) => d.id === id)
          if (!doc) throw noEncontrado('El documento no existe.')
          auditor('documento', id, actor, { accion: 'Imprimió etiqueta', valorAnterior: null, valorNuevo: doc.codigoBarras })
        }),
      )
    },
  }
}

function siguienteId(documentos: readonly Documento[]): Id {
  const numeros = documentos.map((d) => Number(/^d-(\d+)$/.exec(d.id)?.[1] ?? 0))
  return `d-${String(Math.max(0, ...numeros) + 1).padStart(4, '0')}`
}
