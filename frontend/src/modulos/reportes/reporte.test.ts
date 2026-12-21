import { describe, expect, it } from 'vitest'
import {
  armarFilas,
  aCsv,
  aFilasDeTexto,
  codigosConSubareas,
  COLUMNAS,
  CRITERIOS_VACIOS,
  DISPOSICION_GENERAL,
  disposicionesVisibles,
  DISPOSICIONES_DEL_SISTEMA,
  etapaDeReporte,
  filtrarFilas,
  idDeDisposicion,
  nombreDeCsv,
  nombreDeExcel,
  ordenarFilas,
  totalDeFolios,
  type FilaDeReporte,
} from './reporte'

const fila = (cambios: Partial<FilaDeReporte>): FilaDeReporte => {
  const base = Object.fromEntries(COLUMNAS.map((c) => [c.id, '—'])) as unknown as FilaDeReporte
  return { ...base, id: 'x', concluded: 'No', hasPdf: 'No', prestamoStatus: 'Disponible', ...cambios }
}

describe('Reportes: filas', () => {
  it('armarFilas arma una fila por documento con lo de su solicitud, caja, préstamo y carpeta', () => {
    const filas = armarFilas({
      hoy: '2026-11-10',
      documentos: [
        {
          id: 'd1',
          codigoBarras: '000000123',
          solicitudId: 's1',
          titulo: 'Contrato A',
          tipoDocumentalId: 't1',
          gerenciaId: 'g1',
          formato: 'fisico',
          estado: 'publicado',
          cajaId: 'c1',
          carpetaId: 'k1',
          contenedor: '7',
          folio: '12',
          fechaDocumento: '2026-01-02',
          pdf: { nombre: 'DOC.pdf', tamano: 1, paginas: 2, subidoPorId: 'u1', fecha: '2026-02-01T10:00:00' },
          cajasPorEtapa: { archivo_intermedio: '020000001' },
        },
      ] as never,
      solicitudes: [{ id: 's1', codigoGenerico: '2026-0001', fechaRecepcion: '2026-11-01', solicitante: 'Ana', estado: 'completada', formato: 'fisico', responsableId: 'u1' }] as never,
      cajas: [{ id: 'c1', numero: '020000001', ubicacion: 'Estante 3' }] as never,
      prestamos: [{ id: 'p1', solicitanteId: 'u2', estado: 'entregado', fechaPedido: '2026-11-05', fechaEntrega: '2026-11-06T09:00:00', atendidoPorId: 'u1', items: [{ documentoId: 'd1', estado: 'listo', motivo: null }] }] as never,
      carpetas: [{ id: 'k1', codigo: 'EXP-000001', nombre: 'Auditoría 2026' }] as never,
      usuarios: [
        { id: 'u1', nombre: 'Luis', area: 'Archivo' },
        { id: 'u2', nombre: 'Rosa', area: 'Finanzas' },
      ] as never,
      gerencias: [{ id: 'g1', codigo: 'PEB/CORP/CBS', nombre: 'CBS', padreId: null, nivel: 1 }] as never,
      tiposDocumentales: [{ id: 't1', nombre: 'Contratos › Marco', grupo: 'Contratos', subtipo: 'Marco' }] as never,
    })
    expect(filas).toHaveLength(1)
    const f = filas[0]
    expect(f).toMatchObject({
      documentCode: '000000123',
      intakeCode: '2026-0001',
      gerencia: 'PEB/CORP/CBS',
      documentCategory: 'Contratos',
      documentType: 'Marco',
      stage: 'Archivo Intermedio',
      origin: 'Físico',
      boxCode: '020000001',
      physicalStorageLocation: 'Estante 3',
      assignee: 'Luis',
      hasPdf: 'Sí',
      pdfFileName: 'DOC.pdf',
      concluded: 'No',
      prestamoStatus: 'Entregado',
      prestamoRequester: 'Rosa',
      prestamoGerencia: 'Finanzas',
      prestamoDispatchedBy: 'Luis',
      expedienteCode: 'EXP-000001',
      expedienteName: 'Auditoría 2026',
      elapsedTime: '9 días',
    })
  })

  it('un documento sin préstamo está «Disponible»; el anulado y el despachado tienen su etapa', () => {
    expect(etapaDeReporte({ estado: 'anulado' } as never, undefined)).toBe('Anulado')
    expect(etapaDeReporte({ estado: 'publicado', despachoExterno: { cajaExterna: 'X' } } as never, undefined)).toBe('Archivo Final')
    expect(etapaDeReporte({ estado: 'borrador' } as never, { estado: 'enviada', formato: 'fisico' } as never)).toBe('Recolección')
    expect(etapaDeReporte({ estado: 'en_calidad' } as never, { estado: 'en_calidad', formato: 'fisico' } as never)).toBe('Control de Calidad')
  })
})

describe('Reportes: criterios', () => {
  const filas = [
    fila({ id: '1', documentCode: '000000001', intakeCode: '2026-0001', intakeDate: '2026-01-10', boxCode: '020000010', gerencia: 'PEB/CORP/CBS', stage: 'Ingreso', origin: 'Físico', assignee: 'Luis', title: 'Informe de Auditoría' }),
    fila({ id: '2', documentCode: '000000005', intakeCode: '2026-0002', intakeDate: '2026-02-10', boxCode: '020000050', gerencia: 'PEB/CORP/CAS', stage: 'Archivo Final', origin: 'Digital', concluded: 'Sí', hasPdf: 'Sí', collectedBy: 'Rosa' }),
    fila({ id: '3', documentCode: '000000009', intakeCode: '2026-0003', intakeDate: '2026-03-10', boxCode: '—', gerencia: 'PEB/CORP/CBS', prestamoStatus: 'Entregado', documentCategory: 'Contratos', documentType: 'Marco' }),
  ]
  const ids = (r: FilaDeReporte[]) => r.map((f) => f.id)

  it('sin criterios deja todo', () => {
    expect(filtrarFilas(filas, CRITERIOS_VACIOS)).toHaveLength(3)
  })
  it('filtra por rango de código de documento, de solicitud y de caja (sin caja no entra si hay rango)', () => {
    expect(ids(filtrarFilas(filas, { ...CRITERIOS_VACIOS, docCodeFrom: '000000002', docCodeTo: '000000009' }))).toEqual(['2', '3'])
    expect(ids(filtrarFilas(filas, { ...CRITERIOS_VACIOS, intakeTo: '2026-0002' }))).toEqual(['1', '2'])
    expect(ids(filtrarFilas(filas, { ...CRITERIOS_VACIOS, boxFrom: '020000001' }))).toEqual(['1', '2'])
  })
  it('filtra por fecha de ingreso, etapa, origen, concluido, PDF y préstamo', () => {
    expect(ids(filtrarFilas(filas, { ...CRITERIOS_VACIOS, dateFrom: '2026-02-01', dateTo: '2026-02-28' }))).toEqual(['2'])
    expect(ids(filtrarFilas(filas, { ...CRITERIOS_VACIOS, stage: 'Ingreso' }))).toEqual(['1'])
    expect(ids(filtrarFilas(filas, { ...CRITERIOS_VACIOS, origin: 'Digital' }))).toEqual(['2'])
    expect(ids(filtrarFilas(filas, { ...CRITERIOS_VACIOS, concluded: 'Sí' }))).toEqual(['2'])
    expect(ids(filtrarFilas(filas, { ...CRITERIOS_VACIOS, hasPdf: 'Sí' }))).toEqual(['2'])
    expect(ids(filtrarFilas(filas, { ...CRITERIOS_VACIOS, prestamoStatus: 'Entregado' }))).toEqual(['3'])
  })
  it('filtra por gerencia con sus subáreas, por categoría y tipo', () => {
    const gerencias = [
      { id: 'a', codigo: 'PEB/CORP/CBS', nombre: '', padreId: null, nivel: 1 },
      { id: 'b', codigo: 'PEB/CORP/CBS/ARCH', nombre: '', padreId: 'a', nivel: 2 },
    ] as never
    expect([...codigosConSubareas(gerencias, 'PEB/CORP/CBS')].sort()).toEqual(['PEB/CORP/CBS', 'PEB/CORP/CBS/ARCH'])
    expect(ids(filtrarFilas(filas, { ...CRITERIOS_VACIOS, gerencia: 'PEB/CORP/CAS' }))).toEqual(['2'])
    expect(ids(filtrarFilas(filas, { ...CRITERIOS_VACIOS, category: 'Contratos', docType: 'Marco' }))).toEqual(['3'])
  })
  it('el responsable puede ser el actual o quien recolectó', () => {
    expect(ids(filtrarFilas(filas, { ...CRITERIOS_VACIOS, assignee: 'Luis' }))).toEqual(['1'])
    expect(ids(filtrarFilas(filas, { ...CRITERIOS_VACIOS, assignee: 'Rosa' }))).toEqual(['2'])
  })
  it('busca por palabras sin importar tildes ni mayúsculas', () => {
    expect(ids(filtrarFilas(filas, { ...CRITERIOS_VACIOS, searchSubject: 'auditoria' }))).toEqual(['1'])
  })
})

describe('Reportes: tabla y descarga', () => {
  it('ordena como número cuando son códigos numéricos y como texto si no', () => {
    const filas = [fila({ id: 'a', documentCode: '000000010', title: 'beta' }), fila({ id: 'b', documentCode: '000000002', title: 'Alfa' })]
    expect(ordenarFilas(filas, 'documentCode', 'asc').map((f) => f.id)).toEqual(['b', 'a'])
    expect(ordenarFilas(filas, 'documentCode', 'desc').map((f) => f.id)).toEqual(['a', 'b'])
    expect(ordenarFilas(filas, 'title', 'asc').map((f) => f.id)).toEqual(['b', 'a'])
  })
  it('suma los folios que son número', () => {
    expect(totalDeFolios([fila({ folio: '10' }), fila({ folio: '5' }), fila({ folio: '—' })])).toBe(15)
  })
  it('el CSV lleva marca de bytes, «;», comillas donde hacen falta y fechas día/mes/año', () => {
    const csv = aCsv([fila({ documentCode: '000000001', title: 'Dice "hola"; adiós', intakeDate: '2026-03-05' })], ['documentCode', 'title', 'intakeDate'])
    expect(csv.startsWith('\uFEFF')).toBe(true)
    const [cabecera, linea] = csv.slice(1).split('\r\n')
    expect(cabecera).toBe('Cód. Documento;Documento / Descripción;Fecha Ingreso')
    expect(linea).toBe('000000001;"Dice ""hola""; adiós";05/03/2026')
  })
  it('el Excel lleva los títulos y cada fila como texto, con el código sin perder ceros', () => {
    const filas = aFilasDeTexto([fila({ documentCode: '000000001', title: 'Contrato', intakeDate: '2026-03-05' })], ['documentCode', 'title', 'intakeDate'])
    expect(filas).toEqual([['Cód. Documento', 'Documento / Descripción', 'Fecha Ingreso'], ['000000001', 'Contrato', '05/03/2026']])
    expect(nombreDeExcel('Vista General', '2026-11-05')).toBe('Reporte_Documentos_Vista_General_20261105.xlsx')
  })
  it('el nombre del archivo no lleva tildes ni espacios', () => {
    expect(nombreDeCsv('Cajas y Ubicación Física', '2026-11-05')).toBe('Reporte_Documentos_Cajas_y_Ubicacion_Fisica_20261105.csv')
  })
})

describe('Reportes: disposiciones (layouts)', () => {
  it('solo una es la de por defecto: la elegida, o «Vista General»', () => {
    expect(disposicionesVisibles([], null).filter((d) => d.porDefecto).map((d) => d.id)).toEqual(['/DEFAULT'])
    expect(disposicionesVisibles([], '/DIGITAL').filter((d) => d.porDefecto).map((d) => d.id)).toEqual(['/DIGITAL'])
    expect(disposicionesVisibles([], 'no-existe').filter((d) => d.porDefecto).map((d) => d.id)).toEqual(['/DEFAULT'])
  })
  it('una guardada se suma, y con el mismo id reemplaza a la del sistema', () => {
    const propia = { id: 'custom-mia', nombre: 'Mía', descripcion: '', porDefecto: false, columnas: ['title' as const] }
    expect(disposicionesVisibles([propia], 'custom-mia')).toHaveLength(DISPOSICIONES_DEL_SISTEMA.length + 1)
    const cambiada = { ...DISPOSICION_GENERAL, nombre: 'Otra', columnas: ['title' as const] }
    const lista = disposicionesVisibles([cambiada], null)
    expect(lista).toHaveLength(DISPOSICIONES_DEL_SISTEMA.length)
    expect(lista.find((d) => d.id === '/DEFAULT')?.nombre).toBe('Otra')
  })
  it('las disposiciones del sistema solo usan columnas que existen', () => {
    const ids = new Set(COLUMNAS.map((c) => c.id))
    for (const d of DISPOSICIONES_DEL_SISTEMA) for (const c of d.columnas) expect(ids.has(c)).toBe(true)
  })
  it('el id de una disposición sale de su nombre y no se repite', () => {
    expect(idDeDisposicion('Mi vista de Contratos', [])).toBe('custom-mi-vista-de-contratos')
    expect(idDeDisposicion('Mi vista', ['custom-mi-vista'])).toBe('custom-mi-vista-2')
  })
})
