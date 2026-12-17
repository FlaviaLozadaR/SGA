/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest'

// Todo el código de las capas de abajo, como texto.
const archivos = import.meta.glob(['./modelo/**/*.{ts,tsx}', './servicios/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './datos/**/*.{ts,tsx}'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>

describe('las capas del sistema', () => {
  it('las reglas, los servicios y las piezas comunes no dependen de las pantallas', () => {
    expect(Object.keys(archivos).length).toBeGreaterThan(50)
    const culpables = Object.entries(archivos)
      .filter(([ruta, texto]) => !ruta.includes('.test.') && /(from\s+|import\(\s*)['"][^'"]*modulos\//.test(texto))
      .map(([ruta]) => ruta)
    expect(culpables).toEqual([])
  })
})
