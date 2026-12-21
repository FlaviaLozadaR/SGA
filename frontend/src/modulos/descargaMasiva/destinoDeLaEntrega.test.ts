import { describe, expect, it } from 'vitest'
import { DESTINO_INICIAL, enlaceDeSharepoint, faltaParaElDestino, raizDeLaEntrega, rutaEnSharepoint, SI_YA_EXISTE, SITIO_OTRO, SITIOS_DE_SHAREPOINT } from './destinoDeLaEntrega'

const PROPUESTA = 'PEB_Entrega_2026-12-21'

describe('destino de la entrega', () => {
  it('empieza en .ZIP y ofrece los sitios y opciones pedidos', () => {
    expect(DESTINO_INICIAL.tipo).toBe('zip')
    expect(SITIOS_DE_SHAREPOINT).toHaveLength(4)
    expect(SITIOS_DE_SHAREPOINT.at(-1)).toBe(SITIO_OTRO)
    expect([...SI_YA_EXISTE]).toEqual(['Sobrescribir', 'Omitir existente', 'Crear nueva versión'])
  })

  it('con .ZIP no falta nada', () => {
    expect(faltaParaElDestino({ ...DESTINO_INICIAL, sitio: SITIO_OTRO, url: '' }, PROPUESTA)).toBeNull()
  })

  it('con SharePoint en un sitio de la lista está completo', () => {
    expect(faltaParaElDestino({ ...DESTINO_INICIAL, tipo: 'sharepoint' }, PROPUESTA)).toBeNull()
  })

  it('«Otra carpeta» pide una dirección https', () => {
    const otra = { ...DESTINO_INICIAL, tipo: 'sharepoint' as const, sitio: SITIO_OTRO }
    expect(faltaParaElDestino(otra, PROPUESTA)).toMatch(/dirección/)
    expect(faltaParaElDestino({ ...otra, url: 'carpeta' }, PROPUESTA)).toMatch(/dirección/)
    expect(faltaParaElDestino({ ...otra, url: 'https://peb.sharepoint.com/sites/auditoria' }, PROPUESTA)).toBeNull()
  })

  it('la carpeta raíz propone el nombre del paquete y acepta otro, sin caracteres prohibidos', () => {
    expect(raizDeLaEntrega(DESTINO_INICIAL, PROPUESTA)).toBe(PROPUESTA)
    expect(raizDeLaEntrega({ ...DESTINO_INICIAL, raiz: '  Mi entrega ' }, PROPUESTA)).toBe('Mi entrega')
    expect(faltaParaElDestino({ ...DESTINO_INICIAL, tipo: 'sharepoint', raiz: 'a/b' }, PROPUESTA)).toMatch(/carpeta raíz/)
  })

  it('arma la ruta de la entrega', () => {
    expect(rutaEnSharepoint(DESTINO_INICIAL, PROPUESTA)).toBe(`Auditorías Externas PEB/Entregas2026/${PROPUESTA}`)
    expect(rutaEnSharepoint({ ...DESTINO_INICIAL, sitio: SITIO_OTRO, url: ' https://x.sharepoint.com/a ' }, PROPUESTA)).toBe(`https://x.sharepoint.com/a/${PROPUESTA}`)
  })
})

describe('enlace para compartir la carpeta', () => {
  it('usa la dirección del sitio y la carpeta raíz de la entrega', () => {
    const e = enlaceDeSharepoint({ ...DESTINO_INICIAL, tipo: 'sharepoint', raiz: 'Auditoria 2026' }, PROPUESTA)
    expect(e).toBe('https://petrobrasbo.sharepoint.com/sites/AuditoriasPEB/Shared%20Documents/Entregas%202026/Auditoria%202026')
  })
  it('con «Otra carpeta» usa la dirección pegada y, sin raíz escrita, la que propone el sistema', () => {
    const e = enlaceDeSharepoint({ ...DESTINO_INICIAL, tipo: 'sharepoint', sitio: SITIO_OTRO, url: 'https://x.sharepoint.com/sites/A/' }, PROPUESTA)
    expect(e).toBe(`https://x.sharepoint.com/sites/A/${PROPUESTA}`)
  })
})
