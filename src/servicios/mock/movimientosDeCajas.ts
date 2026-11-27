import { contenedorEnCaja, type Actor, type Caja, type Documento, type Id } from '@/modelo'
import type { Almacen } from './almacen'
import type { Auditor } from './escritura'

interface Lugar {
  caja: Caja | null
  /** «Caja 013000515 · Cocido 01», «Sin caja»… */
  texto: string
  contenedor: string
}

function lugarDe(documento: Documento | undefined, cajas: readonly Caja[]): Lugar {
  if (documento) {
    for (const caja of cajas) {
      const contenedor = contenedorEnCaja(caja, documento)
      if (contenedor !== null) return { caja, contenedor, texto: `${documento.despachoExterno ? 'Archivo Externo · ' : ''}Caja ${caja.numero}${contenedor ? ` · ${contenedor}` : ''}` }
    }
    const externo = documento.despachoExterno
    if (externo) return { caja: null, contenedor: externo.contenedor, texto: `Archivo Externo · Caja ${externo.cajaExterna} · ${externo.contenedor}` }
  }
  return { caja: null, contenedor: '', texto: 'Sin caja' }
}

/**
 * Anota en el historial de cada caja lo que entró, salió o cambió de cocido: compara los documentos de antes con los de ahora.
 * Se llama al final de cualquier operación que mueva documentos, dentro de su transacción. Lo de cada documento lo anota quien lo mueve.
 */
export function anotarMovimientosEnCajas(almacen: Almacen, auditor: Auditor, antes: readonly Documento[], actor: Actor): void {
  const anterior = new Map(antes.map((d) => [d.id, d]))
  const porCaja = new Map<string, { cajaId: Id; accion: string; lineas: string[] }>()
  const anotar = (caja: Caja, accion: string, linea: string) => {
    const clave = `${caja.id}|${accion}`
    const grupo = porCaja.get(clave) ?? { cajaId: caja.id, accion, lineas: [] }
    grupo.lineas.push(linea)
    porCaja.set(clave, grupo)
  }

  for (const documento of almacen.datos.documentos) {
    const previo = anterior.get(documento.id)
    if (previo === documento) continue
    const de = lugarDe(previo, almacen.datos.cajas)
    const a = lugarDe(documento, almacen.datos.cajas)
    if (de.texto === a.texto) continue
    const codigo = documento.codigoDocumento ?? documento.codigoBarras
    if (de.caja && a.caja && de.caja.id === a.caja.id) {
      anotar(de.caja, 'Cambiaron de cocido', `${codigo}: ${de.contenedor || 'sin cocido'} → ${a.contenedor || 'sin cocido'}`)
      continue
    }
    if (de.caja) anotar(de.caja, 'Salieron documentos', `${codigo} (${de.contenedor || 'sin cocido'}) → ${a.texto}`)
    if (a.caja) anotar(a.caja, 'Entraron documentos', `${codigo} (${a.contenedor || 'sin cocido'}) ← ${de.texto}`)
  }

  for (const { cajaId, accion, lineas } of porCaja.values()) {
    auditor('caja', cajaId, actor, { accion, valorAnterior: null, valorNuevo: `${lineas.length} ${lineas.length === 1 ? 'documento' : 'documentos'}`, detalle: lineas.join('\n') })
  }
}
