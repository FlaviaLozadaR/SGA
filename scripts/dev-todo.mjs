// Levanta el frontend y el servicio de OCR juntos. Ctrl+C detiene los dos.
// Si el servicio no está instalado, igual arranca el frontend: el OCR cae al simulado.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { carpetaServicio, pythonDelServicio } from './ocr.mjs'

const raiz = dirname(dirname(fileURLToPath(import.meta.url)))
const procesos = []
const PUERTO_INICIAL = 5173

/**
 * El servicio de OCR solo acepta el origen del frontend, así que el puerto se decide antes de arrancar.
 * `localhost` puede ser IPv4 o IPv6 según el equipo: se prueban las dos, porque un puerto ocupado en
 * una no aparece como ocupado en la otra.
 */
function puertoLibreEn(puerto, host) {
  return new Promise((resolve) => {
    const servidor = createServer()
    servidor.once('error', (error) => {
      // Si el equipo no tiene esa familia de direcciones, no hay nada que pueda estar ocupado.
      resolve(error.code === 'EADDRNOTAVAIL' || error.code === 'EAFNOSUPPORT')
    })
    servidor.once('listening', () => servidor.close(() => resolve(true)))
    servidor.listen(puerto, host)
  })
}

async function puertoLibre(puerto) {
  return (await puertoLibreEn(puerto, '127.0.0.1')) && (await puertoLibreEn(puerto, '::1'))
}

async function elegirPuerto() {
  for (let puerto = PUERTO_INICIAL; puerto < PUERTO_INICIAL + 20; puerto++) {
    if (await puertoLibre(puerto)) return puerto
  }
  console.error(`No hay un puerto libre entre ${PUERTO_INICIAL} y ${PUERTO_INICIAL + 19}.`)
  process.exit(1)
}

function iniciar(nombre, programa, argumentos, opciones) {
  const proceso = spawn(programa, argumentos, { stdio: ['ignore', 'pipe', 'pipe'], ...opciones })
  const prefijar = (datos) => {
    for (const linea of datos.toString().split(/\r?\n/)) {
      if (linea.trim()) console.log(`[${nombre}] ${linea}`)
    }
  }
  proceso.stdout.on('data', prefijar)
  proceso.stderr.on('data', prefijar)
  procesos.push(proceso)
  return proceso
}

let deteniendo = false
function detenerTodo(codigo = 0) {
  if (deteniendo) return
  deteniendo = true
  for (const proceso of procesos) {
    if (proceso.exitCode !== null) continue
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(proceso.pid), '/t', '/f'], { stdio: 'ignore' })
    else proceso.kill('SIGTERM')
  }
  process.exit(codigo)
}
process.on('SIGINT', () => detenerTodo())
process.on('SIGTERM', () => detenerTodo())

const puerto = await elegirPuerto()
if (puerto !== PUERTO_INICIAL) {
  console.log(`[web] El puerto ${PUERTO_INICIAL} está ocupado: se usa el ${puerto}.`)
}

if (existsSync(pythonDelServicio)) {
  const ocr = iniciar('ocr', pythonDelServicio, ['-m', 'app'], {
    cwd: carpetaServicio,
    env: {
      ...process.env,
      PYTHONUTF8: '1',
      OCR_ORIGENES: `http://localhost:${puerto},http://127.0.0.1:${puerto}`,
    },
  })
  ocr.on('exit', (codigo) => {
    if (!deteniendo) console.log(`[ocr] El servicio se detuvo (${codigo}). El frontend sigue, con el OCR simulado.`)
  })
} else {
  console.log('[ocr] No está instalado: el frontend usará el OCR simulado. Para instalarlo: npm run ocr:instalar')
}

const vite = iniciar('web', process.execPath, [join(raiz, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(puerto), '--strictPort'], {
  cwd: raiz,
  env: { ...process.env, VITE_OCR: 'real' },
})
vite.on('exit', (codigo) => detenerTodo(codigo ?? 0))
