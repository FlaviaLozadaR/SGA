import { describe, expect, it } from 'vitest'
import {
  ESTADOS_CAJA,
  ESTADOS_DOCUMENTO,
  ESTADOS_ERROR,
  ESTADOS_LIMPIEZA,
  ESTADOS_LOTE,
  ESTADOS_ORDEN_TRANSPORTE,
  ESTADOS_PRESTAMO,
  ESTADOS_SOLICITUD,
  FORMATOS_SOLICITUD,
  NIVELES_SEGURIDAD,
  PROCESOS_ARCHIVO,
  ROLES,
  TIPOS_DE_DATO,
} from '@/modelo'
import { datos } from '.'

const ids = <T extends { id: string }>(lista: T[]) => new Set(lista.map((x) => x.id))
const HOY = '2026-11-05'

describe('claves', () => {
  it.each(Object.entries(datos).filter(([, v]) => Array.isArray(v) && typeof v[0] === 'object' && v[0] !== null && 'id' in v[0]))(
    '%s no repite ids',
    (_, lista) => {
      const elementos = lista as { id: string }[]
      expect(new Set(elementos.map((x) => x.id)).size).toBe(elementos.length)
    },
  )

  it('el código de barras es único y de 9 dígitos', () => {
    const codigos = datos.documentos.map((d) => d.codigoBarras)
    expect(new Set(codigos).size).toBe(codigos.length)
    for (const codigo of codigos) expect(codigo).toMatch(/^\d{9}$/)
  })

  it('el número de pedido se repite, así que no puede ser clave', () => {
    const pedidos = datos.documentos.flatMap((d) => d.numeroPedido ?? [])
    expect(new Set(pedidos).size).toBeLessThan(pedidos.length)
  })

  it('hay un número de caja reciclado, con identificadores internos distintos', () => {
    for (const caja of datos.cajas) expect(caja.numero).toMatch(/^\d{9}$/)
    const reciclada = datos.cajas.filter((c) => c.numero === '013000515')
    expect(reciclada.length).toBe(2)
    expect(reciclada[0]!.id).not.toBe(reciclada[1]!.id)
  })
})

describe('valores permitidos', () => {
  it('estados y enumeraciones existen en el modelo', () => {
    for (const s of datos.solicitudes) expect(ESTADOS_SOLICITUD).toContain(s.estado)
    for (const d of datos.documentos) {
      expect(ESTADOS_DOCUMENTO).toContain(d.estado)
      expect(NIVELES_SEGURIDAD).toContain(d.nivelSeguridad)
    }
    for (const c of datos.cajas) {
      expect(ESTADOS_CAJA).toContain(c.estado)
      expect(PROCESOS_ARCHIVO).toContain(c.proceso)
    }
    for (const l of datos.lotes) expect(ESTADOS_LOTE).toContain(l.estado)
    for (const p of datos.paginas) expect(ESTADOS_LIMPIEZA).toContain(p.estadoLimpieza)
    for (const p of datos.prestamos) expect(ESTADOS_PRESTAMO).toContain(p.estado)
    for (const o of datos.ordenesTransporte) expect(ESTADOS_ORDEN_TRANSPORTE).toContain(o.estado)
    for (const u of datos.usuarios) for (const r of u.roles) expect(ROLES).toContain(r)
    for (const c of datos.campos) expect(TIPOS_DE_DATO).toContain(c.tipoDato)
  })

  it('cada rol tiene al menos un usuario de demostración', () => {
    for (const rol of ROLES) expect(datos.usuarios.some((u) => u.roles.includes(rol))).toBe(true)
  })

  it('cada persona tiene un solo rol: Colaborador, Auxiliar, Usuario o Administrador', () => {
    for (const u of datos.usuarios) expect(u.roles, u.id).toHaveLength(1)
    expect(new Set(datos.usuarios.flatMap((u) => u.roles))).toEqual(new Set(['colaborador', 'auxiliar', 'usuario', 'administrador']))
  })
})

describe('referencias', () => {
  const usuarios = ids(datos.usuarios)
  const gerencias = ids(datos.gerencias)
  const cajas = ids(datos.cajas)
  const lotes = ids(datos.lotes)
  const documentos = ids(datos.documentos)
  const solicitudes = ids(datos.solicitudes)
  const tipos = ids(datos.tiposDocumentales)
  const campos = ids(datos.campos)
  const proveedores = ids(datos.proveedores)

  it('documentos', () => {
    for (const d of datos.documentos) {
      expect(solicitudes).toContain(d.solicitudId)
      expect(tipos).toContain(d.tipoDocumentalId)
      expect(gerencias).toContain(d.gerenciaId)
      expect(usuarios).toContain(d.gestorId)
      if (d.cajaId) expect(cajas).toContain(d.cajaId)
      if (d.loteId) expect(lotes).toContain(d.loteId)
      if (d.proveedorId) expect(proveedores).toContain(d.proveedorId)
      if (d.documentoPadreId) expect(documentos).toContain(d.documentoPadreId)
      for (const campoId of Object.keys(d.valoresCampos)) expect(campos).toContain(campoId)
    }
  })

  it('el resto de entidades', () => {
    for (const s of datos.solicitudes) {
      expect(gerencias).toContain(s.gerenciaId)
      if (s.responsableId) expect(usuarios).toContain(s.responsableId)
    }
    for (const c of datos.cajas) {
      expect(gerencias).toContain(c.gerenciaId)
      if (c.responsableId) expect(usuarios).toContain(c.responsableId)
    }
    for (const l of datos.lotes) {
      expect(cajas).toContain(l.cajaId)
      expect(usuarios).toContain(l.usuarioId)
    }
    for (const g of datos.gerencias) if (g.padreId) expect(gerencias).toContain(g.padreId)
    for (const p of datos.paginas) expect(documentos).toContain(p.documentoId)
    for (const o of datos.observaciones) {
      expect(documentos).toContain(o.documentoId)
      expect(usuarios).toContain(o.marcadaPorId)
    }
    for (const p of datos.permisos) {
      expect(usuarios).toContain(p.usuarioId)
      expect(gerencias).toContain(p.gerenciaId)
    }
    for (const p of datos.prestamos) {
      expect(documentos).toContain(p.documentoId)
      expect(usuarios).toContain(p.solicitanteId)
    }
    for (const v of datos.vinculos) for (const id of v.documentoIds) expect(documentos).toContain(id)
    for (const o of datos.ordenesRecogida) for (const id of o.documentoIds) expect(documentos).toContain(id)
    for (const o of datos.ordenesTransporte) for (const id of o.cajaIds) expect(cajas).toContain(id)
    for (const t of datos.tiposDocumentales) {
      for (const c of t.campos) expect(campos).toContain(c.campoId)
      for (const g of t.gerenciaIds) expect(gerencias).toContain(g)
    }
    for (const r of datos.retencion) expect(tipos).toContain(r.tipoDocumentalId)
    for (const e of datos.ejemplosOcr) expect(tipos).toContain(e.tipoDocumentalId)
    for (const h of datos.historial) expect(usuarios).toContain(h.usuarioId)
  })
})

describe('coherencia con el flujo', () => {
  it('fuera de borrador, todo documento tiene caja y contenedor', () => {
    for (const d of datos.documentos) {
      if (d.estado === 'borrador') continue
      expect(d.cajaId, d.id).not.toBeNull()
      expect(d.contenedor, d.id).not.toBeNull()
    }
  })

  it('un documento publicado pertenece a un lote aprobado', () => {
    for (const d of datos.documentos.filter((x) => x.estado === 'publicado')) {
      expect(datos.lotes.find((l) => l.id === d.loteId)?.estado).toBe('aprobado')
    }
  })

  it('un documento observado tiene una observación abierta del tipo que corresponde', () => {
    for (const d of datos.documentos.filter((x) => x.estado.startsWith('observado'))) {
      const tipo = d.estado === 'observado_datos' ? 'datos' : 'imagen'
      expect(datos.observaciones.some((o) => o.documentoId === d.id && o.estado === 'abierta' && o.tipoError === tipo)).toBe(true)
    }
  })

  it('los documentos de un lote coinciden con sus cifras', () => {
    for (const lote of datos.lotes) {
      const docs = datos.documentos.filter((d) => d.loteId === lote.id)
      if (docs.length === 0) continue // lote histórico: solo cifras
      expect(lote.cantidadDocumentos, lote.id).toBe(docs.length)
      expect(lote.paginas, lote.id).toBe(docs.reduce((t, d) => t + d.cantidadPaginas, 0))
    }
  })

  it('las fechas del lote van en orden y un lote aprobado tiene fecha', () => {
    for (const l of datos.lotes) {
      if (l.fechaEnviado) expect(l.fechaEnviado >= l.fechaRecibido, l.id).toBe(true)
      if (l.fechaAprobado && l.fechaEnviado) expect(l.fechaAprobado >= l.fechaEnviado, l.id).toBe(true)
      expect(l.estado === 'aprobado', l.id).toBe(l.fechaAprobado !== null)
      if (l.estado === 'aprobado') expect(l.fechaAprobado! <= HOY, l.id).toBe(true)
    }
  })

  it('una solicitud nunca tiene más documentos registrados que recibidos', () => {
    for (const s of datos.solicitudes) {
      if (s.cantidadDocumentos === 0) continue
      const registrados = datos.documentos.filter((d) => d.solicitudId === s.id).length
      expect(registrados, s.id).toBeLessThanOrEqual(s.cantidadDocumentos)
    }
  })

  it('una solicitud sin asignar no tiene responsable, y una asignada sí', () => {
    for (const s of datos.solicitudes) {
      if (s.estado === 'cancelada') continue // pudo cancelarse antes o después de asignarla
      const sinResponsable = s.estado === 'enviada' || s.estado === 'recibida'
      expect(s.responsableId === null, s.id).toBe(sinResponsable)
    }
  })

  it('las solicitudes tienen código con el formato del sistema, sin repetir', () => {
    const codigos = datos.solicitudes.map((s) => s.codigoGenerico)
    expect(new Set(codigos).size).toBe(codigos.length)
    for (const codigo of codigos) expect(codigo).toMatch(/^SOL-\d{4}-\d{4}$/)
  })

  it('una solicitud cancelada tiene motivo, y las demás no', () => {
    for (const s of datos.solicitudes) expect(s.motivoCancelacion !== null, s.id).toBe(s.estado === 'cancelada')
  })

  it('una solicitud física recibida está en un vagón', () => {
    for (const s of datos.solicitudes) {
      if (s.estado === 'recibida' && s.formato !== 'digital') expect(s.ubicacionTemporal, s.id).not.toBeNull()
    }
  })

  it('las referencias de las solicitudes existen', () => {
    const tipos = ids(datos.tiposDocumentales)
    for (const s of datos.solicitudes) {
      expect(FORMATOS_SOLICITUD).toContain(s.formato)
      expect(NIVELES_SEGURIDAD).toContain(s.nivelSeguridad)
      expect(s.tipoDocumentalIds.length, s.id).toBeGreaterThan(0)
      for (const tipo of s.tipoDocumentalIds) expect(tipos).toContain(tipo)
    }
  })

  it('cuando un documento tiene páginas de muestra, son todas las suyas', () => {
    for (const documentoId of new Set(datos.paginas.map((p) => p.documentoId))) {
      const paginas = datos.paginas.filter((p) => p.documentoId === documentoId)
      const doc = datos.documentos.find((d) => d.id === documentoId)
      expect(paginas.length, documentoId).toBe(doc?.cantidadPaginas)
    }
  })

  it('solo las páginas dudosas explican el motivo', () => {
    for (const p of datos.paginas) expect(p.motivoDuda !== null, p.id).toBe(p.estadoLimpieza === 'dudosa')
  })
})

describe('datos de la parte 2', () => {
  const hoy = datos.configuracion.fechaReferencia
  const usuarios = ids(datos.usuarios)

  it('la auditoría y los errores nunca están en el futuro de la demo', () => {
    for (const evento of datos.historial) expect(evento.fecha.slice(0, 10) <= hoy, evento.id).toBe(true)
    for (const error of datos.errores) expect(error.fecha.slice(0, 10) <= hoy, error.id).toBe(true)
  })

  it('los errores son coherentes', () => {
    const numeros = datos.errores.map((e) => e.numeroSeguimiento)
    expect(new Set(numeros).size).toBe(numeros.length)
    for (const error of datos.errores) {
      expect(ESTADOS_ERROR).toContain(error.estado)
      if (error.usuarioId) expect(usuarios).toContain(error.usuarioId)
    }
  })

  it('el solicitante del sistema existe y su nombre coincide', () => {
    for (const solicitud of datos.solicitudes) {
      if (!solicitud.solicitanteId) continue
      expect(datos.usuarios.find((u) => u.id === solicitud.solicitanteId)?.nombre).toBe(solicitud.solicitante)
    }
  })

  it('las referencias de la auditoría existen', () => {
    const conjuntos: Partial<Record<string, Set<string>>> = {
      solicitud: ids(datos.solicitudes),
      documento: ids(datos.documentos),
      caja: ids(datos.cajas),
      lote: ids(datos.lotes),
      prestamo: ids(datos.prestamos),
      vinculo: ids(datos.vinculos),
      tipo_documental: ids(datos.tiposDocumentales),
      usuario: usuarios,
    }
    for (const evento of datos.historial) expect(conjuntos[evento.entidad], evento.id).toContain(evento.entidadId)
  })

  it('hay usuarios inactivos que no cuentan como activos', () => {
    expect(datos.usuarios.some((u) => !u.activo)).toBe(true)
  })
})

describe('marca', () => {
  it('los datos no mencionan la marca', () => {
    // Única excepción: «Documento Interno Petrobras» es el nombre real de un catálogo del SGA (lista de catálogos de Administración).
    const sinElCatalogo = JSON.stringify(datos).toLowerCase().replaceAll('documento interno petrobras', '').replaceAll('documento-interno-petrobras', '')
    expect(sinElCatalogo).not.toContain('petrobras')
  })
})
