import type { Campo, CampoAdministrado, Catalogo, Documento, Id, TipoDocumental } from '@/modelo'

/** Cuánto se usa un campo: no se guarda, se calcula a partir de los tipos documentales y de los documentos. */
export interface UsoDeCampo {
  tiposQueLoUsan: number
  documentos: number
}

const lleno = (valor: unknown) => valor !== undefined && valor !== null && String(valor).trim() !== ''

type DocumentoConValores = Pick<Documento, 'valoresCampos'> & Partial<Pick<Documento, 'numeroPedido' | 'contratoMarco' | 'proveedorId' | 'fechaInicio' | 'fechaFinal'>>

/**
 * «Tipos que lo usan»: los tipos documentales que tienen el campo en su lista (como campo propio o, si es un dato
 * fijo del documento, como ese dato). «Documentos»: los documentos que tienen un valor escrito en ese campo.
 */
export function usoDeCampos(
  campos: readonly Pick<Campo, 'id' | 'base'>[],
  tipos: readonly Pick<TipoDocumental, 'campos' | 'camposBase'>[],
  documentos: readonly DocumentoConValores[],
): Map<Id, UsoDeCampo> {
  const uso = new Map<Id, UsoDeCampo>()
  for (const campo of campos) {
    const base = campo.base
    uso.set(campo.id, {
      tiposQueLoUsan: tipos.filter((t) => t.campos.some((x) => x.campoId === campo.id) || (base !== undefined && t.camposBase.some((b) => b.campo === base))).length,
      documentos: documentos.filter((d) => lleno(d.valoresCampos[campo.id]) || (base !== undefined && lleno(d[base as keyof DocumentoConValores]))).length,
    })
  }
  return uso
}

/** Los campos como los ve el administrador: con su catálogo y su uso calculado. */
export function vistaDeCampos(
  campos: readonly Campo[],
  catalogos: readonly Catalogo[],
  tipos: readonly Pick<TipoDocumental, 'campos' | 'camposBase'>[],
  documentos: readonly DocumentoConValores[],
): CampoAdministrado[] {
  const uso = usoDeCampos(campos, tipos, documentos)
  const nombres = new Map(catalogos.map((c) => [c.id, c.nombre]))
  return campos.map((c) => ({
    id: c.id,
    catalogoId: c.catalogoId,
    catalogo: nombres.get(c.catalogoId) ?? c.catalogoId,
    nombre: c.nombre,
    tipoDato: c.tipoDato,
    ...(c.opciones ? { opciones: [...c.opciones] } : {}),
    ...(uso.get(c.id) as UsoDeCampo),
  }))
}
