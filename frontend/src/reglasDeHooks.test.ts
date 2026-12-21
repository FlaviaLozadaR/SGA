import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { parseSync } from 'rolldown/utils'
import { describe, expect, it } from 'vitest'

/**
 * React exige llamar a los hooks siempre en el mismo orden. Un `return` anticipado antes de un hook hace que, cuando
 * la condición cambia (por ejemplo, al terminar de registrar un documento), el componente llame a menos hooks que
 * antes y React lance «Rendered fewer hooks than expected»: la pantalla muestra «Algo salió mal».
 *
 * Esta prueba lee el código de las pantallas y busca ese patrón: un `if (...) { return ... }` al inicio de un
 * componente y, más abajo, una llamada a `useAlgo(...)`.
 */

interface Nodo {
  type: string
  start: number
  [clave: string]: unknown
}

const esNodo = (valor: unknown): valor is Nodo => typeof valor === 'object' && valor !== null && typeof (valor as Nodo).type === 'string'
const esFuncion = (n: Nodo) => ['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'].includes(n.type)
const esHook = (nombre: string) => /^use[A-Z0-9]/.test(nombre)

function hijos(nodo: Nodo): Nodo[] {
  return Object.values(nodo).flatMap((valor) => (Array.isArray(valor) ? valor.filter(esNodo) : esNodo(valor) ? [valor] : []))
}

/** Recorre un nodo sin entrar en las funciones que contiene. */
function recorrer(nodo: Nodo, visitar: (n: Nodo) => void) {
  visitar(nodo)
  for (const hijo of hijos(nodo)) if (!esFuncion(hijo)) recorrer(hijo, visitar)
}

const contiene = (nodo: Nodo, condicion: (n: Nodo) => boolean) => {
  let hallado = false
  recorrer(nodo, (n) => {
    if (condicion(n)) hallado = true
  })
  return hallado
}

function nombreDeLaLlamada(llamada: Nodo): string | null {
  const f = llamada.callee as Nodo & { name?: string; property?: Nodo & { name?: string } }
  if (f.type === 'Identifier') return f.name ?? null
  if (f.type === 'MemberExpression') return f.property?.name ?? null
  return null
}

/** Las líneas donde un hook se llama después de un `return` anticipado del mismo componente. */
export function hooksDespuesDeUnReturn(codigo: string, nombreDeArchivo = 'componente.tsx'): number[] {
  const { program, errors } = parseSync(nombreDeArchivo, codigo)
  if (errors.length > 0) throw new Error(`No se pudo leer ${nombreDeArchivo}: ${errors[0]?.message}`)
  const lineas: number[] = []
  const lineaDe = (posicion: number) => codigo.slice(0, posicion).split('\n').length

  const revisar = (funcion: Nodo) => {
    const cuerpo = funcion.body as Nodo | undefined
    if (!cuerpo || cuerpo.type !== 'BlockStatement') return
    let hayReturnAnticipado = false
    for (const sentencia of cuerpo.body as Nodo[]) {
      if (hayReturnAnticipado) {
        recorrer(sentencia, (n) => {
          if (n.type === 'CallExpression') {
            const nombre = nombreDeLaLlamada(n)
            if (nombre && esHook(nombre)) lineas.push(lineaDe(n.start))
          }
        })
      }
      if (sentencia.type === 'IfStatement' && contiene(sentencia.consequent as Nodo, (n) => n.type === 'ReturnStatement')) {
        hayReturnAnticipado = true
      }
    }
  }

  const visitar = (nodo: Nodo) => {
    if (esFuncion(nodo)) revisar(nodo)
    for (const hijo of hijos(nodo)) visitar(hijo)
  }
  visitar(program as unknown as Nodo)
  return lineas
}

function archivosTsx(carpeta: string): string[] {
  return readdirSync(carpeta).flatMap((nombre) => {
    const ruta = join(carpeta, nombre)
    if (statSync(ruta).isDirectory()) return archivosTsx(ruta)
    return ruta.endsWith('.tsx') ? [ruta] : []
  })
}

describe('reglas de los hooks de React', () => {
  it('reconoce el caso que rompía «Registrar»: un return anticipado y después un hook', () => {
    const roto = `
      function Editor({ registrado }) {
        const [a] = useState(1)
        if (registrado) {
          return <p>Registrado</p>
        }
        const panel = useMemo(() => a, [a])
        return <p>{panel}</p>
      }`
    expect(hooksDespuesDeUnReturn(roto)).toEqual([7])
  })

  it('un return anticipado sin hooks después, o con los hooks antes, está bien', () => {
    const bien = `
      function Editor({ registrado }) {
        const [a] = useState(1)
        const panel = useMemo(() => a, [a])
        if (registrado) {
          return <p>Registrado</p>
        }
        return <button onClick={() => setX(useless())}>{panel}</button>
      }`
    expect(hooksDespuesDeUnReturn(bien)).toEqual([])
  })

  it('ninguna pantalla ni componente llama a un hook después de un return anticipado', () => {
    const problemas = archivosTsx('src').flatMap((ruta) =>
      hooksDespuesDeUnReturn(readFileSync(ruta, 'utf8'), ruta).map((linea) => `${ruta.replaceAll('\\', '/')}:${linea}`),
    )
    expect(problemas).toEqual([])
  }, 30_000)
})
