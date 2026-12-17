// Tareas del servicio de OCR, iguales en cualquier sistema: instalar, servicio, probar y medir.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = dirname(dirname(fileURLToPath(import.meta.url)))
// El servicio está junto a `frontend/`, en la raíz del repositorio.
export const carpetaServicio = join(raiz, '..', 'servicio-ocr')
export const pythonDelServicio =
  process.platform === 'win32'
    ? join(carpetaServicio, '.venv', 'Scripts', 'python.exe')
    : join(carpetaServicio, '.venv', 'bin', 'python')

const ejecutar = (programa, argumentos) =>
  spawnSync(programa, argumentos, { cwd: carpetaServicio, stdio: 'inherit', env: { ...process.env, PYTHONUTF8: '1' } }).status ?? 1

function exigirInstalado() {
  if (existsSync(pythonDelServicio)) return
  console.error('El servicio de OCR no está instalado. Corre primero: npm run ocr:instalar')
  process.exit(1)
}

function instalar() {
  if (!existsSync(pythonDelServicio)) {
    const programa = process.platform === 'win32' ? 'python' : 'python3'
    const version = spawnSync(programa, ['-c', 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)'])
    if (version.status !== 0) {
      console.error('Hace falta Python 3.10 o superior. No se instaló nada.')
      return 1
    }
    const creado = ejecutar(programa, ['-m', 'venv', '.venv'])
    if (creado !== 0) return creado
  }
  const dependencias = ejecutar(pythonDelServicio, ['-m', 'pip', 'install', '-r', 'requirements-dev.txt'])
  if (dependencias !== 0) return dependencias
  // El modelo latino mejora las tildes. Si no se puede bajar, el servicio sigue con el modelo del paquete.
  if (ejecutar(pythonDelServicio, ['descargar_modelo.py']) !== 0) {
    console.warn('Aviso: sigue sin el modelo latino. Vuelve a intentarlo con: npm run ocr:instalar')
  }
  return 0
}

const tareas = {
  instalar,
  servicio() {
    exigirInstalado()
    return ejecutar(pythonDelServicio, ['-m', 'app'])
  },
  probar() {
    exigirInstalado()
    return ejecutar(pythonDelServicio, ['-m', 'pytest', '-q'])
  },
  medir() {
    exigirInstalado()
    return ejecutar(pythonDelServicio, ['-W', 'ignore', 'medir.py'])
  },
  'medir-limpieza'() {
    exigirInstalado()
    return ejecutar(pythonDelServicio, ['-W', 'ignore', 'medir_limpieza.py'])
  },
  escaneos() {
    exigirInstalado()
    return ejecutar(pythonDelServicio, ['generar_escaneos.py', '--ejemplo'])
  },
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const tarea = tareas[process.argv[2]]
  if (!tarea) {
    console.error(`Uso: node scripts/ocr.mjs <${Object.keys(tareas).join('|')}>`)
    process.exit(1)
  }
  process.exit(tarea())
}

export { spawn }
