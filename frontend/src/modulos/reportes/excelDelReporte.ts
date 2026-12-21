/**
 * Arma el archivo .xlsx del reporte con presentación: título, encabezado verde, filas alternadas, bordes finos,
 * encabezado fijo y filtros. Se carga solo al exportar.
 */
export async function armarExcelDelReporte(filas: readonly (readonly string[])[], titulo: string, subtitulo: string): Promise<ArrayBuffer> {
  const { default: ExcelJS } = await import('exceljs')
  const libro = new ExcelJS.Workbook()
  const hoja = libro.addWorksheet('Reporte', { views: [{ state: 'frozen', ySplit: 4, showGridLines: false }] })
  const [encabezado = [], ...datos] = filas
  const columnas = Math.max(1, encabezado.length)
  const VERDE = 'FF008542'
  const borde = { style: 'thin' as const, color: { argb: 'FFE2E8E4' } }

  hoja.mergeCells(1, 1, 1, columnas)
  const t = hoja.getCell(1, 1)
  t.value = titulo
  t.font = { name: 'Calibri', size: 16, bold: true, color: { argb: 'FF161E1A' } }
  hoja.getRow(1).height = 26
  hoja.mergeCells(2, 1, 2, columnas)
  const s = hoja.getCell(2, 1)
  s.value = subtitulo
  s.font = { name: 'Calibri', size: 10, color: { argb: 'FF75787B' } }

  const cabecera = hoja.getRow(4)
  encabezado.forEach((texto, i) => {
    const c = cabecera.getCell(i + 1)
    c.value = texto
    c.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } }
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERDE } }
    c.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true }
    c.border = { top: borde, left: borde, bottom: borde, right: borde }
  })
  cabecera.height = 24

  datos.forEach((fila, r) => {
    const row = hoja.getRow(5 + r)
    fila.forEach((texto, i) => {
      const c = row.getCell(i + 1)
      c.value = texto
      c.numFmt = '@'
      c.font = texto === 'Disponible' ? { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF166534' } } : { name: 'Calibri', size: 10, color: { argb: 'FF161E1A' } }
      c.alignment = { vertical: 'middle', horizontal: 'left' }
      c.border = { top: borde, left: borde, bottom: borde, right: borde }
      if (r % 2 === 1) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F8F6' } }
    })
    row.height = 18
  })

  encabezado.forEach((texto, i) => {
    const mayor = datos.slice(0, 200).reduce((m, f) => Math.max(m, (f[i] ?? '').length), texto.length)
    hoja.getColumn(i + 1).width = Math.min(60, Math.max(12, mayor + 3))
  })
  hoja.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: columnas } }

  return (await libro.xlsx.writeBuffer()) as ArrayBuffer
}
