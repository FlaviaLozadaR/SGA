import { FileUp, ScanText } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Campo } from '@/components/comunes/Campo'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { problemasParaRegistrar, type Documento, type TipoDocumental } from '@/modelo'
import { servicios } from '@/servicios'
import { useActor } from '@/sesion/sesion'
import { datosDelAdjunto, tituloSugeridoDelAdjunto } from './adjuntos'
import { guardarArchivoDelRegistro } from './archivoDelRegistro'
import type { VistaAdjunto } from './PestanaAdjuntos'
import { useLecturaOcr } from './useLecturaOcr'

interface Props {
  /** El documento principal, ya guardado. */
  padre: Documento
  tipo: TipoDocumental | undefined
  /** Lo que el visor de la izquierda debe mostrar mientras se arma el adjunto. */
  alMostrar: (vista: VistaAdjunto | null) => void
  /** Se guardó el adjunto nuevo. */
  alGuardar: (adjunto: Documento) => void
  alCancelar: () => void
}

/**
 * «Nuevo documento» de la pestaña Adjuntos, dentro de la misma pantalla (sin ventana emergente): el archivo se ve en el visor
 * de la izquierda, el OCR propone el título y las páginas, y la persona lo revisa y lo guarda. El código de barras lo asigna el
 * sistema al guardar; nunca se escribe. El adjunto toma del principal lo que comparten (tipo, gerencia, caja, contenedor,
 * seguridad…), menos lo que identifica al documento, para no parecer un duplicado.
 */
export function NuevoAdjunto({ padre, tipo, alMostrar, alGuardar, alCancelar }: Props) {
  const actor = useActor()
  const entrada = useRef<HTMLInputElement>(null)
  const lectura = useLecturaOcr()
  const [archivo, setArchivo] = useState<File | null>(null)
  const [titulo, setTitulo] = useState('')
  const [paginas, setPaginas] = useState('')
  const [propuestoPorOcr, setPropuestoPorOcr] = useState(false)
  const [codigoImpreso, setCodigoImpreso] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [intentado, setIntentado] = useState(false)

  const vistaVacia: VistaAdjunto = {
    archivo: null,
    etiqueta: 'Nuevo adjunto (todavía sin archivo)',
    vacio: 'Elige el archivo del adjunto: se verá aquí, con el principal intacto.',
  }
  // Al abrir, el visor deja de mostrar el principal y espera el archivo del adjunto.
  useEffect(() => {
    alMostrar(vistaVacia)
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function elegir(nuevo: File | null) {
    setArchivo(nuevo)
    setTitulo('')
    setPaginas('')
    setPropuestoPorOcr(false)
    setCodigoImpreso(null)
    setError(null)
    if (!nuevo) {
      alMostrar(vistaVacia)
      return
    }
    alMostrar({ archivo: nuevo, etiqueta: 'Nuevo adjunto (sin guardar)', alCargar: (n) => setPaginas((actual) => actual || String(n)) })
    const terminada = await lectura.leer(nuevo, { tipoDocumentalId: padre.tipoDocumentalId })
    if (terminada) {
      const { resultado } = terminada
      setTitulo((actual) => actual || tituloSugeridoDelAdjunto(resultado.paginas, nuevo.name))
      setPropuestoPorOcr(true)
      if (resultado.paginas.length > 0) setPaginas((actual) => actual || String(resultado.paginas.length))
      setCodigoImpreso(resultado.codigoBarras?.formatoValido ? resultado.codigoBarras.codigo : null)
    } else {
      // Sin lectura (el servicio no responde o el tipo no tiene plantilla): se propone el nombre del archivo y se sigue a mano.
      setTitulo((actual) => actual || tituloSugeridoDelAdjunto([], nuevo.name))
    }
  }

  const tituloLimpio = titulo.trim()
  const numeroPaginas = Number(paginas)
  const problemaTitulo = tituloLimpio === '' ? 'Escribe el título del adjunto.' : null
  const problemaPaginas = !/^\d+$/.test(paginas.trim()) || numeroPaginas < 1 ? 'Indica cuántas páginas tiene (un número desde 1).' : null
  const leyendo = lectura.estado.fase === 'leyendo'

  async function guardar() {
    setIntentado(true)
    if (!archivo || problemaTitulo || problemaPaginas || enviando) return
    setEnviando(true)
    setError(null)
    try {
      const datos = datosDelAdjunto(padre, tipo, { titulo: tituloLimpio, cantidadPaginas: numeroPaginas })
      const faltante = problemasParaRegistrar(datos, tipo)
      // Si el adjunto ya está completo se registra; si falta algo del tipo, queda como borrador para completarlo con «Editar».
      const guardado = faltante.length === 0 ? await servicios.documentos.registrar(datos, actor) : await servicios.documentos.guardar(datos, actor)
      await guardarArchivoDelRegistro(guardado.id, archivo)
      toast.success(
        faltante.length === 0
          ? `Adjunto registrado · código de barras ${guardado.codigoBarras}`
          : `Adjunto guardado como borrador · código de barras ${guardado.codigoBarras}. Falta: ${faltante[0]?.toLowerCase()} Usa «Editar» para completarlo.`,
      )
      alGuardar(guardado)
    } catch (e) {
      setError(e)
      setEnviando(false)
    }
  }

  return (
    <section aria-labelledby="nuevo-adjunto" className="space-y-4 rounded-md border border-primary/40 bg-primary/5 p-4">
      <h3 id="nuevo-adjunto" className="text-sm font-semibold">
        Nuevo documento adjunto
      </h3>
      <p className="text-xs text-muted-foreground">
        Es un documento aparte: el archivo del documento principal ({padre.codigoBarras}) no cambia. El archivo que elijas se ve a la izquierda.
      </p>

      <input
        ref={entrada}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff"
        className="sr-only"
        aria-label="Archivo del adjunto"
        onChange={(e) => {
          const elegido = e.target.files?.[0] ?? null
          e.target.value = ''
          if (elegido) void elegir(elegido)
        }}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" disabled={enviando} onClick={() => entrada.current?.click()}>
          <FileUp aria-hidden />
          {archivo ? 'Elegir otro archivo' : 'Elegir el archivo del adjunto'}
        </Button>
        {archivo && <span className="min-w-0 truncate text-sm text-muted-foreground" title={archivo.name}>{archivo.name}</span>}
      </div>

      {archivo && (
        <div className="space-y-4">
          {leyendo ? (
            <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <ScanText className="size-4 animate-pulse" aria-hidden />
              Leyendo el archivo… {lectura.estado.fase === 'leyendo' ? `${lectura.estado.segundos} s` : ''}
            </p>
          ) : lectura.estado.fase === 'error' ? (
            <p role="status" className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
              No se pudo leer el archivo automáticamente. Escribe el título tú.
            </p>
          ) : propuestoPorOcr ? (
            <p role="status" className="rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-950">
              El título y las páginas los propuso la lectura automática. Revísalos y corrígelos si hace falta.
            </p>
          ) : null}

          <Campo etiqueta="Código de barras" ayuda="Lo asigna el sistema al guardar; nunca se escribe.">
            {(c) => <Input {...c} value="Se genera al guardar" disabled readOnly className="bg-muted text-muted-foreground" />}
          </Campo>
          {codigoImpreso && <p className="-mt-2 text-xs text-muted-foreground">Código impreso en la hoja: {codigoImpreso} (solo informativo).</p>}
          <Campo etiqueta="Título" obligatorio error={intentado ? (problemaTitulo ?? undefined) : undefined}>
            {(c) => <Input {...c} autoComplete="off" value={titulo} onChange={(e) => setTitulo(e.target.value)} />}
          </Campo>
          <Campo etiqueta="Cantidad de páginas" obligatorio error={intentado ? (problemaPaginas ?? undefined) : undefined}>
            {(c) => <Input {...c} inputMode="numeric" value={paginas} onChange={(e) => setPaginas(e.target.value)} />}
          </Campo>
        </div>
      )}

      {error != null && <MensajeError error={error} />}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" disabled={enviando} onClick={alCancelar}>
          Cancelar
        </Button>
        <Button type="button" disabled={!archivo || leyendo || enviando} onClick={() => void guardar()}>
          Guardar adjunto
        </Button>
      </div>
    </section>
  )
}
