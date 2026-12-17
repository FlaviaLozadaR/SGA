import { z } from 'zod'
import { formatearFecha, interpretarFecha } from '@/lib/fechas'
import {
  CAMPOS_BASE,
  esCampoPropio,
  formatearContenedor,
  idDeCampoPropio,
  leerContenedor,
  NIVELES_SEGURIDAD,
  type Caja,
  type CampoBase,
  type DatosDocumento,
  type Documento,
  type Id,
  type NivelSeguridad,
  type TipoDocumental,
} from '@/modelo'
import type { DescriptorCampo } from './campos'
import { problemaDelTipoContenedor } from '@/modelo/reglas/tiposContenedor'

/** Lo que muestra y escribe el formulario: todo en texto. Las fechas van como dd/mm/aaaa. */
export interface ValoresFormulario {
  codigoDocumento: string
  titulo: string
  fechaDocumento: string
  folio: string
  observaciones: string
  version: 'original' | 'copia'
  seDigitaliza: 'si' | 'no'
  seEscanea: 'si' | 'no'
  gerenciaId: string
  tipoDocumentalId: string
  numeroPedido: string
  numeroBoletin: string
  detalleBoletin: string
  ges: string
  contratoMarco: string
  proveedorId: string
  fechaInicio: string
  fechaFinal: string
  /** Por id de campo. Las casillas valen `true` o `false`; las fechas, dd/mm/aaaa. */
  valoresCampos: Record<string, string>
  tema: string
  formato: 'fisico' | 'digital'
  nivelSeguridad: NivelSeguridad
  cantidadPaginas: string
  tipoCaja: 'temporal' | 'definitiva'
  cajaId: string
  tipoContenedor: string
  numeroContenedor: string
  motivoDuplicado: string
}

export type ModoValidacion = 'borrador' | 'registro'

const FECHAS_BASE: readonly CampoBase[] = ['fechaInicio', 'fechaFinal']

export interface OpcionesEsquema {
  modo: ModoValidacion
  descriptores: readonly DescriptorCampo[]
  /** Hay un posible duplicado: para registrar hace falta el motivo. */
  exigeMotivoDuplicado: boolean
  /** Al registrar se piden las páginas. Quien cataloga sin archivo todavía puede dejarlas para después (se cuentan al adjuntar). */
  exigePaginas?: boolean
}

/** Mensajes en español. En borrador solo se exige lo mínimo; al registrar, todo lo obligatorio. */
export function crearEsquema({ modo, descriptores, exigeMotivoDuplicado, exigePaginas }: OpcionesEsquema) {
  const registro = modo === 'registro'
  const pedirPaginas = registro && (exigePaginas ?? true)
  return z
    .object({
      codigoDocumento: z.string().max(60, 'El código del documento admite hasta 60 caracteres.'),
      titulo: z.string().max(200, 'El título admite hasta 200 caracteres.'),
      fechaDocumento: z.string(),
      folio: z.string().max(40, 'El folio admite hasta 40 caracteres.'),
      observaciones: z.string().max(500, 'Las observaciones admiten hasta 500 caracteres.'),
      version: z.enum(['original', 'copia'], 'Elige la versión: original o copia.'),
      seDigitaliza: z.enum(['si', 'no'], 'Indica si se digitaliza.'),
      seEscanea: z.enum(['si', 'no'], 'Indica si se escanea.'),
      gerenciaId: z.string().min(1, 'Elige la gerencia.'),
      tipoDocumentalId: z.string().min(1, 'Elige el tipo documental.'),
      numeroPedido: z.string(),
      numeroBoletin: z.string(),
      detalleBoletin: z.string(),
      ges: z.string(),
      contratoMarco: z.string(),
      proveedorId: z.string(),
      fechaInicio: z.string(),
      fechaFinal: z.string(),
      valoresCampos: z.record(z.string(), z.string()),
      tema: z.string().max(120, 'El tema admite hasta 120 caracteres.'),
      formato: z.enum(['fisico', 'digital'], 'Elige el formato: físico o digital.'),
      nivelSeguridad: z.enum(NIVELES_SEGURIDAD, 'Elige el nivel de seguridad.'),
      cantidadPaginas: z.string(),
      tipoCaja: z.enum(['temporal', 'definitiva']),
      cajaId: z.string(),
      tipoContenedor: z.string(),
      numeroContenedor: z.string(),
      motivoDuplicado: z.string().max(200, 'El motivo admite hasta 200 caracteres.'),
    })
    .superRefine((valores, contexto) => {
      const falla = (ruta: (string | number)[], message: string) => contexto.addIssue({ code: 'custom', path: ruta, message })

      if (registro && valores.titulo.trim() === '') falla(['titulo'], 'Escribe el título del documento.')
      if (valores.fechaDocumento.trim() !== '' && !interpretarFecha(valores.fechaDocumento)) {
        falla(['fechaDocumento'], 'Escribe una fecha real, como dd/mm/aaaa.')
      }

      for (const descriptor of descriptores) {
        const valor = leerValor(valores, descriptor.clave).trim()
        const ruta = rutaDe(descriptor.clave)
        // Una casilla obligatoria hay que marcarla: «No» (desmarcada) cuenta como no cumplida
        if (descriptor.control === 'casilla' && descriptor.obligatorio) {
          if (registro && valor !== 'true') falla(ruta, `Marca «${descriptor.etiqueta}».`)
          continue
        }
        if (valor === '') {
          if (registro && descriptor.obligatorio) falla(ruta, `Completa «${descriptor.etiqueta}».`)
          continue
        }
        if (descriptor.control === 'fecha' && !interpretarFecha(valor)) {
          falla(ruta, 'Escribe una fecha real, como dd/mm/aaaa.')
        } else if (descriptor.control === 'numero' && !/^-?\d+([.,]\d+)?$/.test(valor)) {
          falla(ruta, `«${descriptor.etiqueta}» debe ser un número.`)
        } else if (descriptor.control === 'lista' && !descriptor.opciones.includes(valor)) {
          falla(ruta, `Elige una de las opciones de «${descriptor.etiqueta}».`)
        }
      }

      const inicio = interpretarFecha(valores.fechaInicio)
      const final = interpretarFecha(valores.fechaFinal)
      if (inicio && final && inicio > final) falla(['fechaFinal'], 'La fecha final no puede ser anterior a la de inicio.')

      const paginas = valores.cantidadPaginas.trim()
      if (paginas !== '' && !/^\d+$/.test(paginas)) falla(['cantidadPaginas'], 'Escribe un número entero de páginas.')
      if (pedirPaginas && (paginas === '' || Number(paginas) < 1)) {
        falla(['cantidadPaginas'], 'Indica cuántas páginas tiene el documento.')
      }

      // Un tipo de contenedor nuevo se agrega a la lista al guardar: debe ser un nombre que sirva.
      if (valores.tipoContenedor.trim() !== '') {
        const problema = problemaDelTipoContenedor(valores.tipoContenedor)
        if (problema) falla(['tipoContenedor'], problema)
      }

      if (registro) {
        if (!valores.cajaId) falla(['cajaId'], 'Elige o crea la caja donde va el documento.')
        if (valores.tipoContenedor.trim() === '') falla(['tipoContenedor'], 'Elige el tipo de contenedor.')
        if (valores.numeroContenedor.trim() === '') falla(['numeroContenedor'], 'Escribe el número del contenedor.')
        if (exigeMotivoDuplicado && valores.motivoDuplicado.trim() === '') {
          falla(['motivoDuplicado'], 'Indica por qué se registra aunque ya exista uno igual.')
        }
      }
    })
}

export function rutaDe(clave: DescriptorCampo['clave']): string[] {
  return esCampoPropio(clave) ? ['valoresCampos', idDeCampoPropio(clave)] : [clave]
}

export function leerValor(valores: Pick<ValoresFormulario, CampoBase | 'valoresCampos'>, clave: DescriptorCampo['clave']): string {
  if (esCampoPropio(clave)) return valores.valoresCampos[idDeCampoPropio(clave)] ?? ''
  return valores[clave] ?? ''
}

const textoONulo = (texto: string) => (texto.trim() === '' ? null : texto.trim())
const fechaIso = (texto: string) => (texto.trim() === '' ? null : interpretarFecha(texto))

/** Lo que se envía al repositorio. Supone que ya pasó la validación de fechas y números. */
export function valoresADatos(
  valores: ValoresFormulario,
  contexto: { solicitudId: Id; documentoPadreId: Id | null; descriptores: readonly DescriptorCampo[] },
): DatosDocumento {
  const valoresCampos: Record<Id, string> = {}
  for (const descriptor of contexto.descriptores) {
    if (!esCampoPropio(descriptor.clave)) continue
    const id = idDeCampoPropio(descriptor.clave)
    const valor = (valores.valoresCampos[id] ?? '').trim()
    if (valor === '') continue
    valoresCampos[id] = descriptor.control === 'fecha' ? (interpretarFecha(valor) ?? valor) : descriptor.control === 'numero' ? valor.replace(',', '.') : valor
  }
  const contenedor = valores.numeroContenedor.trim() === '' && valores.tipoContenedor.trim() === ''
    ? null
    : formatearContenedor(valores.tipoContenedor, valores.numeroContenedor)

  return {
    solicitudId: contexto.solicitudId,
    documentoPadreId: contexto.documentoPadreId,
    codigoDocumento: textoONulo(valores.codigoDocumento),
    titulo: valores.titulo.trim(),
    fechaDocumento: fechaIso(valores.fechaDocumento),
    folio: textoONulo(valores.folio),
    observaciones: textoONulo(valores.observaciones),
    version: valores.version,
    seDigitaliza: valores.seDigitaliza === 'si',
    seEscanea: valores.seEscanea === 'si',
    gerenciaId: valores.gerenciaId,
    tipoDocumentalId: valores.tipoDocumentalId,
    numeroPedido: textoONulo(valores.numeroPedido),
    numeroBoletin: textoONulo(valores.numeroBoletin),
    detalleBoletin: textoONulo(valores.detalleBoletin),
    ges: textoONulo(valores.ges),
    contratoMarco: textoONulo(valores.contratoMarco),
    proveedorId: valores.proveedorId || null,
    fechaInicio: fechaIso(valores.fechaInicio),
    fechaFinal: fechaIso(valores.fechaFinal),
    valoresCampos,
    tema: textoONulo(valores.tema),
    formato: valores.formato,
    nivelSeguridad: valores.nivelSeguridad,
    cajaId: valores.cajaId || null,
    contenedor,
    cantidadPaginas: valores.cantidadPaginas.trim() === '' ? 0 : Number(valores.cantidadPaginas),
    motivoDuplicado: textoONulo(valores.motivoDuplicado),
  }
}

interface OrigenValores {
  datos: Partial<DatosDocumento> & Pick<DatosDocumento, 'gerenciaId' | 'tipoDocumentalId'>
  caja: Pick<Caja, 'tipo'> | null
  tipoContenedorPorDefecto: string
  descriptores: readonly DescriptorCampo[]
}

/** Lo que muestra el formulario a partir de datos ya guardados (o de una plantilla). */
export function datosAValores({ datos, caja, tipoContenedorPorDefecto, descriptores }: OrigenValores): ValoresFormulario {
  const contenedor = leerContenedor(datos.contenedor ?? null)
  const valoresCampos: Record<string, string> = {}
  for (const descriptor of descriptores) {
    if (!esCampoPropio(descriptor.clave)) continue
    const id = idDeCampoPropio(descriptor.clave)
    const guardado = datos.valoresCampos?.[id]
    if (guardado === undefined) {
      // Un documento nuevo empieza con el valor por defecto del campo, si lo tiene.
      if (descriptor.porDefecto !== undefined) valoresCampos[id] = descriptor.porDefecto
      continue
    }
    valoresCampos[id] = descriptor.control === 'fecha' ? formatearFecha(guardado).replace('—', '') : guardado
  }
  const texto = (valor: string | null | undefined) => valor ?? ''
  const fecha = (valor: string | null | undefined) => (valor ? formatearFecha(valor) : '')
  return {
    codigoDocumento: texto(datos.codigoDocumento),
    titulo: texto(datos.titulo),
    fechaDocumento: fecha(datos.fechaDocumento),
    folio: texto(datos.folio),
    observaciones: texto(datos.observaciones),
    version: datos.version ?? 'original',
    // Sin dato (un documento nuevo), ambos empiezan en «No».
    seDigitaliza: datos.seDigitaliza === true ? 'si' : 'no',
    seEscanea: datos.seEscanea === true ? 'si' : 'no',
    gerenciaId: datos.gerenciaId,
    tipoDocumentalId: datos.tipoDocumentalId,
    ...Object.fromEntries(CAMPOS_BASE.map((campo) => [campo, FECHAS_BASE.includes(campo) ? fecha(datos[campo]) : texto(datos[campo])])),
    valoresCampos,
    tema: texto(datos.tema),
    formato: datos.formato ?? 'fisico',
    nivelSeguridad: datos.nivelSeguridad ?? 'corporativa',
    cantidadPaginas: datos.cantidadPaginas ? String(datos.cantidadPaginas) : '',
    tipoCaja: caja?.tipo ?? 'temporal',
    cajaId: datos.cajaId ?? '',
    tipoContenedor: contenedor.tipo || tipoContenedorPorDefecto,
    numeroContenedor: contenedor.numero,
    motivoDuplicado: texto(datos.motivoDuplicado),
  } as ValoresFormulario
}

export function documentoADatos(documento: Documento): DatosDocumento {
  const { id: _id, codigoBarras: _codigo, clase: _clase, estado: _estado, loteId: _lote, gestorId: _gestor, fechaRegistro: _fecha, ...datos } = documento
  return datos
}

/** Un título razonable para empezar, que la persona puede cambiar. */
export function tituloSugerido(tipo: TipoDocumental | undefined, valores: Pick<ValoresFormulario, 'numeroBoletin' | 'numeroPedido'>): string {
  if (!tipo) return ''
  const partes = [tipo.nombre]
  if (valores.numeroBoletin.trim()) partes[0] = `${tipo.nombre} ${valores.numeroBoletin.trim()}`
  return valores.numeroPedido.trim() ? `${partes[0]} – pedido ${valores.numeroPedido.trim()}` : (partes[0] as string)
}
