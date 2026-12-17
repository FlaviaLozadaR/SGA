import contenidosDeEjemplo from '@/datos/contenidos.json'
import { siglaDelTipo, siguienteCodigoDeDocumento } from '@/lib/tiposDocumentales'
import { formatearFecha } from '@/lib/fechas'
import {
  motivoCajaDeOtraGerencia,
  contenedorEnCaja,
  cajasDelDocumento,
  ETIQUETAS_PROCESO_DE_CAJA,
  problemasDelNumero,
  puedeEnCajas,
  esOperativo,
  compartidoDeLaSolicitud,
  conFolioDeLosPdf,
  CAMPOS_BASE,
  DEFINICION_CAMPOS_BASE,
  ESTADOS_DE_CORRECCION,
  encontrarDuplicados,
  estadoTras,
  estadoTrasRegistrar,
  motivoNoPermitidoDocumento,
  motivoSinCupo,
  ACCION_TRANSCRIBIR,
  codigoParaElPdf,
  pdfEsDelDocumento,
  solicitudSegunDocumento,
  normalizarContenedor,
  problemasParaGuardar,
  esArchivoIntermedio,
  problemasDeLosDatos,
  problemasParaRegistrar,
  siguienteRemesa,
  siguienteCodigoBarras,
  transicionDeRegistroValida,
  type Actor,
  type DatosDocumento,
  type Documento,
  type Id,
  type Solicitud,
  type TipoDocumental,
  esSupervisor,
  prestamoActivoDe,
} from '@/modelo'
import type { RepositorioDocumentos } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, crearAuditor, datosInvalidos, noEncontrado } from './escritura'
import { asegurarContenedor } from './contenedores'
import { anotarMovimientosEnCajas } from './movimientosDeCajas'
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
      almacen.transaccion(['documentos', 'solicitudes', 'historial', 'observaciones', 'contenedores', 'cajas'], () => {
        const antesDeMover = almacen.datos.documentos
        const solicitud = almacen.datos.solicitudes.find((s) => s.id === datosCrudos.solicitudId)
        if (!solicitud) throw noEncontrado('No se encontró la solicitud.')
        const existente = id ? almacen.datos.documentos.find((d) => d.id === id) : undefined
        if (id && !existente) throw noEncontrado('No se encontró el documento.')

        const motivo = motivoNoPermitidoDocumento(existente ?? null, solicitud, actor)
        if (motivo) throw accionNoPermitida(motivo)
        // No entran más documentos de los que tiene la entrega; corregir uno que ya existe sí se puede.
        const sinCupo = existente ? null : motivoSinCupo(solicitud, almacen.datos.documentos.filter((d) => d.solicitudId === solicitud.id && d.estado !== 'anulado').length)
        if (sinCupo) throw accionNoPermitida(sinCupo)
        // Una solicitud es de una sola gerencia, y su caja no puede mezclar gerencias.
        const deOtraGerencia = motivoCajaDeOtraGerencia(almacen.datos.cajas, Object.values(datosCrudos.cajasPorEtapa ?? {}).map(String), solicitud.gerenciaId)
        if (deOtraGerencia) throw datosInvalidos(deOtraGerencia)

        const tipo = buscarTipo(datosCrudos.tipoDocumentalId)
        const datosLimpios = limpiar(datosCrudos, tipo)
        // El documento principal y sus adjuntos van juntos, en el mismo cosido y la misma caja: el adjunto toma los del principal.
        const principal = datosLimpios.documentoPadreId ? almacen.datos.documentos.find((d) => d.id === datosLimpios.documentoPadreId) : undefined
        const datos = principal ? { ...datosLimpios, cajaId: principal.cajaId, contenedor: principal.contenedor } : datosLimpios
        const nombreCampo = (campoId: Id) => almacen.datos.campos.find((c) => c.id === campoId)?.nombre ?? campoId
        // Un documento ya registrado (por digitalizar o en digitalización) se corrige sin cambiar de estado, pero debe seguir completo.
        const esCorreccion = existente !== undefined && ESTADOS_DE_CORRECCION.includes(existente.estado)
        const exigeCompleto = registrar || esCorreccion
        // En Control de Calidad y Digitalización no se piden caja real, contenedor ni páginas: la caja de cada etapa se anota aparte y las páginas llegan con el PDF.
        const etapaNueva = solicitud.estado === 'en_calidad' || solicitud.estado === 'en_digitalizacion'
        const problemas = exigeCompleto ? (etapaNueva ? problemasDeLosDatos(datos, tipo, nombreCampo) : problemasParaRegistrar(datos, tipo, nombreCampo)) : problemasParaGuardar(datos, tipo)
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

        // El sistema le da su código DOC-AAA-0000 al crearlo, salvo que quien lo registró ya le haya puesto uno propio. Un adjunto no lleva.
        const codigoDocumento = datos.codigoDocumento ?? existente?.codigoDocumento ?? (tipo && !datos.documentoPadreId ? siguienteCodigoDeDocumento(siglaDelTipo(tipo), documentos.map((d) => d.codigoDocumento)) : null)
        const nuevo: Documento = {
          ...datos,
          codigoDocumento,
          pdf: existente?.pdf ?? null,
          destinoDeArchivo: existente?.destinoDeArchivo ?? null,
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

        // La caja, el contenedor y el folio son de la solicitud: lo anotado aquí vale para todos sus documentos, y uno nuevo lo hereda.
        const hermanos = documentos.filter((d) => d.solicitudId === nuevo.solicitudId && d.id !== nuevo.id && d.estado !== 'anulado' && d.estado !== 'publicado')
        // Se juntan las anotaciones de todas las etapas; lo que se acaba de escribir manda.
        const enOrden = [...hermanos, ...(existente ? [existente] : []), nuevo]
        const cajasPorEtapa: Record<string, string> = Object.assign({}, ...enOrden.map((d) => d.cajasPorEtapa ?? {}))
        const contenedoresPorEtapa: Record<string, string> = Object.assign({}, ...enOrden.map((d) => d.contenedoresPorEtapa ?? {}))
        // En lo digital el folio es la cantidad de documentos de la solicitud; en lo físico, el que se anota.
        const folioComun =
          solicitud.formato === 'digital' ? (solicitud.folioCorregido ?? String(documentos.filter((d) => d.solicitudId === nuevo.solicitudId && d.id !== nuevo.id && d.estado !== 'anulado').length + 1)) : (compartidoDeLaSolicitud([nuevo]).folio ?? compartidoDeLaSolicitud(existente ? [existente, ...hermanos] : hermanos).folio)
        if (Object.keys(cajasPorEtapa).length > 0 || Object.keys(contenedoresPorEtapa).length > 0) Object.assign(nuevo, { cajasPorEtapa, contenedoresPorEtapa })
        if (folioComun) nuevo.folio = folioComun
        const conLoComun = (d: Documento): Documento => ({
          ...d,
          ...(nuevo.cajasPorEtapa ? { cajasPorEtapa: nuevo.cajasPorEtapa, contenedoresPorEtapa: nuevo.contenedoresPorEtapa ?? {} } : {}),
          ...(folioComun ? { folio: folioComun } : {}),
        })
        const idsHermanos = new Set(hermanos.map((d) => d.id))

        almacen.datos.documentos = existente
          ? documentos.map((d) => (d.id === nuevo.id ? nuevo : idsHermanos.has(d.id) ? conLoComun(d) : d))
          : [...documentos.map((d) => (idsHermanos.has(d.id) ? conLoComun(d) : d)), nuevo]
        // Con PDF cargados, el folio es la suma de sus páginas: manda sobre lo escrito.
        almacen.datos.documentos = conFolioDeLosPdf(almacen.datos.documentos, [solicitud])
        nuevo.folio = almacen.datos.documentos.find((d) => d.id === nuevo.id)?.folio ?? nuevo.folio

        // El cosido donde queda el documento recibe su registro y su código, si todavía no los tenía.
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

        // Guardar no mueve la solicitud: sigue en Ingreso hasta que se termina de registrar. Registrarlo sí la pone en marcha.
        if (registrar) iniciarRegistroDeLaSolicitud(solicitud, actor)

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
        anotarMovimientosEnCajas(almacen, auditor, antesDeMover, actor)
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
    contenidos: () => Promise.resolve({ ...contenidosDeEjemplo } as Record<string, string>),
    guardar: (datos, actor, id) => escribir(datos, actor, id, false),
    moverEnArchivoIntermedio(ids, destino, actor) {
      return demora(() =>
        almacen.transaccion(['documentos', 'contenedores', 'historial', 'cajas', 'solicitudes'], () => {
          const antesDeMover = almacen.datos.documentos
          if (!puedeEnCajas('modificar', actor.rol, actor.esReemplazo)) throw accionNoPermitida('Tu rol no permite organizar las cajas.')
          const pedidos = [...new Set(ids)]
          if (pedidos.length === 0) throw datosInvalidos('Marca al menos un documento.')
          const elegidos = pedidos.map((id) => {
            const documento = almacen.datos.documentos.find((d) => d.id === id)
            if (!documento) throw noEncontrado('No se encontró el documento.')
            if (!esArchivoIntermedio(documento)) throw accionNoPermitida(`${documento.codigoDocumento ?? documento.codigoBarras}: solo se organizan documentos que están en Archivo Intermedio.`)
            if (almacen.datos.solicitudes.find((s) => s.id === documento.solicitudId)?.formato === 'digital') throw accionNoPermitida('Los documentos digitales no van en cajas.')
            return documento
          })
          const caja = destino ? almacen.datos.cajas.find((c) => c.id === destino.cajaId) : undefined
          const contenedor = destino?.contenedor.trim() ?? ''
          if (destino) {
            if (!caja) throw noEncontrado('La caja indicada no existe.')
            if (caja.estado === 'cerrada') throw accionNoPermitida(`La caja ${caja.numero} está cerrada.`)
            const problema = problemasDelNumero(contenedor, 'el cosido')[0]
            if (problema) throw datosInvalidos(problema)
            if (elegidos.some((d) => d.gerenciaId !== caja.gerenciaId)) throw datosInvalidos(`La caja ${caja.numero} es de otra gerencia: una caja no puede mezclar gerencias.`)
            asegurarContenedor(almacen, ahora, caja.id, contenedor)
          }
          const dondeEstaba = (d: Documento) => {
            for (const c of almacen.datos.cajas) {
              const suyo = contenedorEnCaja(c, d)
              if (suyo !== null) return `Caja ${c.numero}${suyo ? ` · ${suyo}` : ''}`
            }
            return 'Sin caja'
          }
          const antes = new Map(elegidos.map((d) => [d.id, dondeEstaba(d)]))
          const porId = new Set(pedidos)
          almacen.datos.documentos = almacen.datos.documentos.map((d) => {
            if (!porId.has(d.id)) return d
            if (!caja) return { ...d, cajaId: null, contenedor: null, sinCaja: true }
            return {
              ...d,
              cajaId: caja.id,
              contenedor,
              sinCaja: false,
              cajasPorEtapa: { ...d.cajasPorEtapa, archivo_intermedio: caja.numero },
              contenedoresPorEtapa: { ...d.contenedoresPorEtapa, archivo_intermedio: contenedor },
            }
          })
          const despues = caja ? `Caja ${caja.numero} · ${contenedor}` : 'Sin caja'
          for (const documento of elegidos) {
            auditor('documento', documento.id, actor, { accion: caja ? 'Movido de caja' : 'Sacado de su caja', valorAnterior: antes.get(documento.id)!, valorNuevo: despues })
          }
          anotarMovimientosEnCajas(almacen, auditor, antesDeMover, actor)
          return structuredClone(almacen.datos.documentos.filter((d) => porId.has(d.id)))
        }),
      )
    },
    despacharAArchivoExterno(ids, datos, actor) {
      return demora(() =>
        almacen.transaccion(['documentos', 'cajas', 'historial', 'solicitudes'], () => {
          const antesDeMover = almacen.datos.documentos
          if (!puedeEnCajas('modificar', actor.rol, actor.esReemplazo)) {
            throw accionNoPermitida('Solo el Supervisor, el Administrador o un Auxiliar reemplazante envía a Archivo Final.')
          }
          const responsableId = datos.responsableId ?? actor.usuarioId
          const responsable = almacen.datos.usuarios.find((u) => u.id === responsableId)
          if (datos.responsableId && (!responsable?.activo || !responsable.roles.some(esOperativo))) throw datosInvalidos('Elige quién hace el traslado, entre las personas activas del equipo.')
          // Cada documento sale en la caja indicada o, si no se indica, en la suya; y conserva su cosido salvo que se indique otro.
          const lugarDe = (d: Documento) => {
            for (const caja of almacen.datos.cajas) {
              const contenedor = contenedorEnCaja(caja, d)
              if (contenedor !== null) return { caja: caja.numero, contenedor }
            }
            const anotada = cajasDelDocumento(d).archivo_intermedio
            return { caja: anotada?.caja ?? '', contenedor: anotada?.contenedor ?? '' }
          }
          const pedidos = [...new Set(ids)]
          if (pedidos.length === 0) throw datosInvalidos('Elige al menos un documento de Archivo Intermedio.')
          const documentos = pedidos.map((id) => {
            const documento = almacen.datos.documentos.find((d) => d.id === id)
            if (!documento) throw noEncontrado('No se encontró el documento.')
            if (!esArchivoIntermedio(documento)) throw accionNoPermitida(`${documento.codigoDocumento ?? documento.codigoBarras}: solo se despachan documentos que están en Archivo Intermedio.`)
            const prestado = prestamoActivoDe(documento.id, almacen.datos.prestamos)
            if (prestado) throw accionNoPermitida(`${documento.codigoDocumento ?? documento.codigoBarras}: está prestado (${prestado.codigo}). Recibe su devolución antes de despacharlo.`)
            return documento
          })
          const destinos = new Map(
            documentos.map((d) => {
              const lugar = lugarDe(d)
              const cajaExterna = datos.cajaExterna !== undefined ? datos.cajaExterna.trim() : lugar.caja.trim()
              const contenedor = datos.contenedor !== undefined ? datos.contenedor.trim() : lugar.contenedor.trim()
              if (cajaExterna === '' || contenedor === '') throw datosInvalidos(`${d.codigoDocumento ?? d.codigoBarras}: indica la Caja de Archivo Final y su contenedor para despachar.`)
              return [d.id, { cajaExterna, contenedor }]
            }),
          )
          // Una caja de custodia no puede tener cosas de gerencias diferentes, ni ahora ni sumando a un envío anterior.
          const gerenciaDe = (solicitudId: Id) => almacen.datos.solicitudes.find((s) => s.id === solicitudId)?.gerenciaId
          const numeros = new Set([...destinos.values()].map((x) => x.cajaExterna.toLowerCase()))
          for (const numero of numeros) {
            const enEsaCaja = [...documentos.filter((d) => destinos.get(d.id)!.cajaExterna.toLowerCase() === numero), ...almacen.datos.documentos.filter((d) => d.despachoExterno?.cajaExterna.toLowerCase() === numero)]
            if (new Set(enEsaCaja.map((d) => gerenciaDe(d.solicitudId))).size > 1) {
              throw datosInvalidos(`La caja ${numero.toUpperCase()} no puede tener documentos de gerencias diferentes: usa una caja por gerencia.`)
            }
          }
          const fecha = ahora().slice(0, 19)
          const remesa = siguienteRemesa(fecha.slice(0, 4), almacen.datos.documentos.map((d) => d.despachoExterno?.remesa))
          const porId = new Set(documentos.map((d) => d.id))
          almacen.datos.documentos = almacen.datos.documentos.map((d) => (porId.has(d.id) ? { ...d, despachoExterno: { ...destinos.get(d.id)!, remesa, fecha, porId: actor.usuarioId, responsableId } } : d))
          anotarMovimientosEnCajas(almacen, auditor, antesDeMover, actor)
          // La caja que recibe queda en custodia externa.
          for (const caja of almacen.datos.cajas) {
            const recibe = documentos.some((d) => d.gerenciaId === caja.gerenciaId && destinos.get(d.id)!.cajaExterna.toLowerCase() === caja.numero.toLowerCase())
            if (!recibe || caja.estado === 'cerrada' || caja.proceso === 'CE') continue
            almacen.datos.cajas = almacen.datos.cajas.map((c) => (c.id === caja.id ? { ...c, proceso: 'CE' as const, procesoAnterior: c.proceso } : c))
            auditor('caja', caja.id, actor, { accion: 'Cambió el proceso', valorAnterior: ETIQUETAS_PROCESO_DE_CAJA[caja.proceso], valorNuevo: ETIQUETAS_PROCESO_DE_CAJA.CE })
          }
          for (const documento of documentos) {
            const destino = destinos.get(documento.id)!
            auditor('documento', documento.id, actor, {
              accion: 'Despachó a Archivo Final',
              valorAnterior: 'Archivo Intermedio',
              valorNuevo: 'Archivo Final',
              detalle: `Traslado: ${responsable?.nombre ?? responsableId}. Caja de Archivo Final ${destino.cajaExterna}, contenedor ${destino.contenedor}, remesa ${remesa}.`,
            })
          }
          return structuredClone(almacen.datos.documentos.filter((d) => porId.has(d.id)))
        }),
      )
    },

    quitarPdf(id, actor) {
      return demora(() =>
        almacen.transaccion(['documentos', 'historial'], () => {
          const documento = almacen.datos.documentos.find((d) => d.id === id)
          if (!documento) throw noEncontrado('No se encontró el documento.')
          const entera = almacen.datos.solicitudes.find((s) => s.id === documento.solicitudId)
          const solicitud = entera && solicitudSegunDocumento(entera, documento)
          if (!solicitud || solicitud.estado !== 'en_digitalizacion' || !['por_digitalizar', 'en_digitalizacion'].includes(documento.estado)) {
            throw accionNoPermitida('El PDF solo se quita mientras el documento está en Digitalización.')
          }
          if (!esSupervisor(actor.rol) && !(actor.rol === 'auxiliar' && solicitud.responsableId === actor.usuarioId)) {
            throw accionNoPermitida('Solo quien digitaliza esta solicitud, o el Supervisor, quita el PDF.')
          }
          if (!documento.pdf) throw datosInvalidos('Este documento no tiene un PDF cargado.')
          const sinPdf: Documento = { ...documento, estado: 'por_digitalizar', pdf: null }
          almacen.datos.documentos = almacen.datos.documentos.map((d) => (d.id === id ? sinPdf : d))
          // El folio se vuelve a sumar con los que quedan; sin ninguno, la física lo pide otra vez y la digital cuenta documentos.
          const suyos = () => almacen.datos.documentos.filter((d) => d.solicitudId === documento.solicitudId && d.estado !== 'anulado')
          if (suyos().some((d) => d.pdf)) almacen.datos.documentos = conFolioDeLosPdf(almacen.datos.documentos, [entera])
          else {
            const folio = entera.formato === 'digital' ? (entera.folioCorregido ?? String(suyos().length)) : null
            almacen.datos.documentos = almacen.datos.documentos.map((d) => (d.solicitudId === documento.solicitudId && d.estado !== 'anulado' ? { ...d, folio } : d))
          }
          const nuevo = almacen.datos.documentos.find((d) => d.id === id)!
          auditor('documento', id, actor, { accion: 'Quitó el PDF', valorAnterior: documento.pdf.nombre, valorNuevo: null })
          return structuredClone(nuevo)
        }),
      )
    },

    cargarPdf(id, pdf, actor) {
      return demora(() =>
        almacen.transaccion(['documentos', 'historial'], () => {
          const documento = almacen.datos.documentos.find((d) => d.id === id)
          if (!documento) throw noEncontrado('No se encontró el documento.')
          const entera = almacen.datos.solicitudes.find((s) => s.id === documento.solicitudId)
          // En una repartida manda la etapa de este documento.
          const solicitud = entera && solicitudSegunDocumento(entera, documento)
          if (!solicitud || solicitud.estado !== 'en_digitalizacion') throw accionNoPermitida('El PDF se carga cuando la solicitud está en Digitalización.')
          if (!['por_digitalizar', 'en_digitalizacion'].includes(documento.estado)) throw accionNoPermitida('Este documento ya no admite un PDF nuevo.')
          if (!esSupervisor(actor.rol) && !(actor.rol === 'auxiliar' && solicitud.responsableId === actor.usuarioId)) {
            throw accionNoPermitida('Solo quien digitaliza esta solicitud, o el Supervisor, carga el PDF.')
          }
          if (!/\.pdf$/i.test(pdf.nombre)) throw datosInvalidos('Solo se admiten archivos PDF.')
          if (!pdfEsDelDocumento(pdf.nombre, documento)) throw datosInvalidos(`${pdf.nombre} rechazado: el PDF debe llamarse ${codigoParaElPdf(documento)}.pdf, como el código del documento.`)
          if (pdf.tamano <= 0) throw datosInvalidos('El archivo está vacío.')
          const anterior = documento.pdf
          const nuevo: Documento = {
            ...documento,
            estado: 'en_digitalizacion',
            pdf: { nombre: pdf.nombre, tamano: pdf.tamano, paginas: pdf.paginas, subidoPorId: actor.usuarioId, fecha: ahora().slice(0, 19) },
          }
          almacen.datos.documentos = conFolioDeLosPdf(almacen.datos.documentos.map((d) => (d.id === id ? nuevo : d)), [entera])
          auditor('documento', id, actor, {
            accion: anterior ? 'Reemplazó el PDF' : 'Cargó el PDF',
            valorAnterior: anterior?.nombre ?? null,
            valorNuevo: pdf.nombre,
            ...(pdf.paginas ? { detalle: `${pdf.paginas} ${pdf.paginas === 1 ? 'página' : 'páginas'}.` } : {}),
          })
          return structuredClone(almacen.datos.documentos.find((d) => d.id === id)!)
        }),
      )
    },

    registrar: (datos, actor, id) => escribir(datos, actor, id, true),
    buscarDuplicados(datos, excluirId) {
      return demora(() => {
        const tipo = buscarTipo(datos.tipoDocumentalId)
        if (!tipo) return []
        return structuredClone(encontrarDuplicados(datos, almacen.datos.documentos, tipo, excluirId))
      })
    },
    guardarTranscripcion(id, pdf, transcripcion, actor) {
      return demora(() =>
        almacen.transaccion(['documentos', 'historial'], () => {
          if (!esOperativo(actor.rol)) throw accionNoPermitida('Solo el equipo de archivo transcribe un PDF.')
          const documento = almacen.datos.documentos.find((d) => d.id === id)
          if (!documento) throw noEncontrado('No se encontró el documento.')
          if (documento.pdf?.nombre !== pdf.nombre || documento.pdf.fecha !== pdf.fecha) return
          // Se guarda en el navegador: de un PDF muy largo, solo lo que entra.
          let quedan = MAXIMO_DE_LETRAS_TRANSCRITAS
          const paginas = transcripcion.paginas.map((texto) => {
            const cabe = texto.slice(0, quedan)
            quedan -= cabe.length
            return cabe
          })
          almacen.datos.documentos = almacen.datos.documentos.map((d) => (d.id === id ? { ...d, pdf: { ...d.pdf!, transcripcion: { paginas, origen: transcripcion.origen } } } : d))
          auditor('documento', id, actor, { accion: ACCION_TRANSCRIBIR, valorAnterior: null, valorNuevo: pdf.nombre, detalle: transcripcion.origen === 'ocr' ? 'Leído con OCR.' : 'Texto del propio PDF.' })
        }),
      )
    },

    imprimirEtiqueta(id, actor) {
      return demora(() =>
        almacen.transaccion(['historial'], () => {
          const doc = almacen.datos.documentos.find((d) => d.id === id)
          if (!doc) throw noEncontrado('El documento no existe.')
          if (doc.formato === 'digital') throw accionNoPermitida('Las etiquetas son solo para documentos físicos.')
          auditor('documento', id, actor, { accion: 'Imprimió etiqueta', valorAnterior: null, valorNuevo: doc.codigoBarras })
        }),
      )
    },
  }
}

const MAXIMO_DE_LETRAS_TRANSCRITAS = 60_000

function siguienteId(documentos: readonly Documento[]): Id {
  const numeros = documentos.map((d) => Number(/^d-(\d+)$/.exec(d.id)?.[1] ?? 0))
  return `d-${String(Math.max(0, ...numeros) + 1).padStart(4, '0')}`
}
