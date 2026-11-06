import { SelectorConBuscador, filtrarOpciones } from './SelectorConBuscador'

export interface DocumentoElegible {
  id: string
  codigoBarras: string
  titulo: string
  numeroPedido: string | null
}

interface Props {
  id?: string
  documentos: readonly DocumentoElegible[]
  /** Código de barras del documento elegido; vacío si no hay ninguno. */
  valor: string
  alCambiar: (codigoBarras: string) => void
  className?: string
}

const textoBusqueda = (d: DocumentoElegible) => `${d.codigoBarras} ${d.titulo} ${d.numeroPedido ?? ''}`
const codigoExacto = (d: DocumentoElegible) => d.codigoBarras

/**
 * Los documentos que coinciden con lo escrito: cada palabra tiene que aparecer en el código, el título o el
 * pedido. Un código completo (pegado o leído con el lector) va primero.
 */
export function filtrarDocumentos(documentos: readonly DocumentoElegible[], consulta: string): DocumentoElegible[] {
  return filtrarOpciones(documentos, consulta, textoBusqueda, codigoExacto)
}

/** Elegir un documento escribiendo parte de su código, título o pedido, o pegando o escaneando su código. */
export function SelectorDocumento({ id, documentos, valor, alCambiar, className }: Props) {
  return (
    <SelectorConBuscador
      id={id}
      className={className}
      opciones={documentos}
      valor={valor}
      alCambiar={(codigoBarras) => alCambiar(codigoBarras)}
      valorDe={codigoExacto}
      textoBusqueda={textoBusqueda}
      codigoExacto={codigoExacto}
      etiqueta={(d) => `${d.codigoBarras} — ${d.titulo}`}
      renderOpcion={(d) => (
        <>
          <span className="block truncate">
            <span className="font-medium tabular-nums">{d.codigoBarras}</span>
            <span className="text-muted-foreground"> — {d.titulo}</span>
          </span>
          {d.numeroPedido && <span className="block truncate text-xs text-muted-foreground">Pedido {d.numeroPedido}</span>}
        </>
      )}
      placeholder="Buscar documento…"
      placeholderBusqueda="Código, título o pedido…"
      etiquetaBusqueda="Buscar documento por código, título o pedido"
      etiquetaDialogo="Elegir documento"
      textoVacio="No hay documentos con ese código, título o pedido."
      pistaAcotar="Escribe más del código, el título o el pedido para acotar."
    />
  )
}
