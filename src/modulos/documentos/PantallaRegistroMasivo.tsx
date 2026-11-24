import { CheckCircle2, Download, FileSpreadsheet, Plus, Trash2, TriangleAlert, Upload } from 'lucide-react'
import { useMemo, useRef, useState, type ClipboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { SelectorDeSubtipo, SelectorDeTipo, useSelectoresDeTipo } from '@/components/comunes/SelectoresDeTipo'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { rutaGerencia, tipoAplicaAGerencia } from '@/lib/gerencias'
import { motivoNoPuedeRegistrarEn, type Solicitud } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { ESTADOS_SOLICITUD_POR_REGISTRAR } from '../inicio/accesoRegistro'
import {
  aplicarPegado,
  columnasDelTipo,
  columnasQueNoTraeElArchivo,
  filasDesdeMatriz,
  matrizDePlantilla,
  parsearPegado,
  resumirFilas,
  validarFilas,
  type ContextoMasivo,
} from './registroMasivo'

const FILAS_INICIALES = 5
const filaVacia = (columnas: number) => Array<string>(columnas).fill('')
const tablaVacia = (columnas: number) => Array.from({ length: FILAS_INICIALES }, () => filaVacia(columnas))

/**
 * Registro masivo: se elige la solicitud y el tipo documental, y se pegan desde Excel las filas de los documentos.
 * Cada celda se valida al momento con las mismas reglas del formulario de «Crear documento»; las malas se marcan en rosado con
 * el motivo. «Subir» solo se activa cuando todo está bien, y deja los documentos como borrador en «Mis pendientes».
 */
export function PantallaRegistroMasivo() {
  const actor = useActor()
  const navegar = useNavigate()
  const { gerencias, proveedores, campos, tiposDocumentales } = useDatosComunes()
  const archivo = useRef<HTMLInputElement>(null)

  const consulta = useConsulta(async () => {
    const [solicitudes, documentos] = await Promise.all([listarTodo(servicios.solicitudes), listarTodo(servicios.documentos)])
    return { solicitudes, documentos }
  }, 'registro-masivo')

  const [solicitudId, setSolicitudId] = useState('')
  const [tipoId, setTipoId] = useState('')
  const [filas, setFilas] = useState<string[][]>([])
  const [soloErrores, setSoloErrores] = useState(false)
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [sinColumnas, setSinColumnas] = useState<string[]>([])

  const solicitudes = useMemo(
    () => (consulta.datos?.solicitudes ?? []).filter((s) => (ESTADOS_SOLICITUD_POR_REGISTRAR as readonly string[]).includes(s.estado) && motivoNoPuedeRegistrarEn(s, actor) === null),
    [consulta.datos, actor],
  )
  const solicitud: Solicitud | undefined = solicitudes.find((s) => s.id === solicitudId)
  const tiposDisponibles = useMemo(() => {
    if (!solicitud) return []
    const aplican = tiposDocumentales.filter((t) => tipoAplicaAGerencia(t.gerenciaIds, solicitud.gerenciaId, gerencias))
    // Siempre en el orden del SGA, sin subir primero los que pidió la solicitud.
    return aplican
  }, [solicitud, tiposDocumentales, gerencias])
  const tipo = tiposDisponibles.find((t) => t.id === tipoId)
  const selectoresDeTipo = useSelectoresDeTipo(tiposDisponibles, tipoId, (id) => elegirTipo(id))

  const columnas = useMemo(() => columnasDelTipo(tipo, campos), [tipo, campos])
  const tabla = filas.length > 0 ? filas : tablaVacia(columnas.length)

  const contexto: ContextoMasivo | null = useMemo(
    () => (solicitud && tipo ? { solicitud, tipo, campos, proveedores, existentes: consulta.datos?.documentos ?? [] } : null),
    [solicitud, tipo, campos, proveedores, consulta.datos],
  )
  const validadas = useMemo(() => (contexto ? validarFilas(tabla, columnas, contexto) : []), [contexto, tabla, columnas])
  const resumen = resumirFilas(validadas)
  const listo = contexto !== null && resumen.conDatos > 0 && resumen.conErrores === 0

  // Todo lo que impide subir, dicho en claro. Si no hay nada que avisar, se puede subir.
  const faltantes: { texto: string }[] = []
  if (!solicitud) {
    faltantes.push({ texto: solicitudes.length === 0 ? 'No hay solicitudes por registrar: una solicitud aparece aquí cuando está asignada o en proceso.' : 'Elige la solicitud.' })
  } else if (!tipo) {
    faltantes.push({ texto: 'Elige el tipo documental.' })
  } else if (resumen.conDatos === 0) {
    faltantes.push({ texto: 'Pega o sube al menos una fila con datos.' })
  } else if (resumen.conErrores > 0) {
    faltantes.push({ texto: `Corrige ${resumen.conErrores} ${resumen.conErrores === 1 ? 'fila con errores' : 'filas con errores'}: están marcadas en rosado.` })
  }

  const problemas = useMemo(
    () =>
      validadas.flatMap((fila, i) =>
        Object.entries(fila.errores).map(([columna, mensaje]) => `Fila ${i + 1} · ${columnas.find((c) => c.id === columna)?.etiqueta ?? 'General'}: ${mensaje}`),
      ),
    [validadas, columnas],
  )

  function elegirSolicitud(id: string) {
    setSolicitudId(id)
    setTipoId('')
    setSinColumnas([])
    setFilas([])
  }
  function elegirTipo(id: string) {
    setTipoId(id)
    setSinColumnas([])
    setFilas([])
  }
  function cambiarCelda(fila: number, columna: number, valor: string) {
    setFilas(() => tabla.map((f, i) => (i === fila ? f.map((c, j) => (j === columna ? valor : c)) : f)))
  }
  function pegar(evento: ClipboardEvent<HTMLInputElement>, fila: number, columna: number) {
    const texto = evento.clipboardData.getData('text')
    // Un valor suelto se pega normal; varias celdas o filas (como las copia Excel) se reparten por la tabla.
    if (!/[\t\n]/.test(texto.replace(/\n$/, ''))) return
    evento.preventDefault()
    setFilas(aplicarPegado(tabla, parsearPegado(texto), fila, columna, columnas.length))
  }

  async function leerExcel(archivoElegido: File | undefined) {
    if (!archivoElegido || !tipo) return
    try {
      const XLSX = await import('xlsx')
      const libro = XLSX.read(await archivoElegido.arrayBuffer())
      const hoja = libro.Sheets[libro.SheetNames[0] ?? '']
      if (!hoja) throw new Error('El archivo no tiene hojas.')
      const matriz = XLSX.utils.sheet_to_json<unknown[]>(hoja, { header: 1, raw: false, dateNF: 'dd/mm/yyyy', defval: '' })
      const nuevas = filasDesdeMatriz(matriz, columnas).filter((f) => f.some((c) => c !== ''))
      if (nuevas.length === 0) throw new Error('No encontré filas con datos en el archivo.')
      setFilas([...nuevas, filaVacia(columnas.length)])
      setSinColumnas(columnasQueNoTraeElArchivo(matriz, columnas).map((c) => c.etiqueta))
      toast.success(`Se leyeron ${nuevas.length} filas del archivo.`)
    } catch (e) {
      setError(e)
    }
    if (archivo.current) archivo.current.value = ''
  }

  async function descargarPlantilla() {
    const XLSX = await import('xlsx')
    const hoja = XLSX.utils.aoa_to_sheet(matrizDePlantilla(columnas))
    const libro = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(libro, hoja, 'Documentos')
    XLSX.writeFile(libro, `plantilla_${(tipo?.nombre ?? 'registro').toLowerCase().replace(/\s+/g, '_')}.xlsx`)
  }

  async function subir() {
    if (!listo) return
    setError(null)
    setSubiendo(true)
    const subidas = new Set<number>()
    try {
      for (const [i, fila] of validadas.entries()) {
        if (!fila.datos) continue
        await servicios.documentos.guardar(fila.datos, actor)
        subidas.add(i)
      }
      toast.success(`Se crearon ${subidas.size} documentos como borrador. Los verás en «Mis pendientes».`)
      navegar(rutaDe({ pantallaId: 'inicio' }))
    } catch (e) {
      // Lo que ya se subió sale de la tabla: lo que queda es lo que falta.
      setFilas(tabla.filter((_, i) => !subidas.has(i)))
      setError(e)
    } finally {
      setSubiendo(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          Registro masivo
        </h1>
        <p className="text-sm text-muted-foreground">Registra muchos documentos de una vez: pégalos desde Excel y corrige lo que se marque en rosado.</p>
      </div>

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-40 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {() => (
          <>
            <section className="grid gap-5 rounded-xl border bg-card p-5 sm:grid-cols-3" aria-label="Qué se va a registrar">
              <div className="space-y-2">
                <Label htmlFor="masivo-solicitud" className="flex items-center gap-2">
                  <span className="flex size-5 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">1</span>
                  Solicitud
                </Label>
                <Select value={solicitudId} onValueChange={elegirSolicitud}>
                  <SelectTrigger id="masivo-solicitud" className="h-11 w-full bg-background">
                    <SelectValue placeholder="Elige la solicitud" />
                  </SelectTrigger>
                  <SelectContent>
                    {solicitudes.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        <span className="font-medium">{s.codigoGenerico}</span>
                        <span className="text-muted-foreground"> · {rutaGerencia(s.gerenciaId, gerencias)}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Las que están asignadas o en proceso.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="masivo-tipo" className="flex items-center gap-2">
                  <span className="flex size-5 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">2</span>
                  Tipo documental
                </Label>
                <SelectorDeTipo selectores={selectoresDeTipo} id="masivo-tipo" className="h-11 w-full bg-background" deshabilitado={!solicitud} textoVacio={solicitud ? 'Elige el tipo' : 'Primero elige la solicitud'} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="masivo-subtipo" className="flex items-center gap-2">
                  <span className="flex size-5 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">3</span>
                  Subtipo documental
                </Label>
                <SelectorDeSubtipo selectores={selectoresDeTipo} id="masivo-subtipo" className="h-11 w-full bg-background" deshabilitado={!solicitud} />
                <p className="text-xs text-muted-foreground">Decide qué columnas tiene la tabla.</p>
              </div>
            </section>

            {faltantes.length > 0 && !subiendo && (
              <div role="alert" className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                <div>
                  <p className="font-medium">Para poder subir los documentos falta:</p>
                  <ul className="mt-1 list-disc pl-5">
                    {faltantes.map((f) => (
                      <li key={f.texto}>{f.texto}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {tipo && (
              <section className="space-y-4 rounded-xl border bg-card p-5" aria-label="Documentos a registrar">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold">{tipo.nombre}</h2>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => void descargarPlantilla()}>
                      <Download aria-hidden />
                      Descargar plantilla
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => archivo.current?.click()}>
                      <Upload aria-hidden />
                      Subir Excel
                    </Button>
                    <input ref={archivo} type="file" accept=".xlsx,.xls,.csv" className="sr-only" aria-label="Archivo de Excel" onChange={(e) => void leerExcel(e.target.files?.[0])} />
                  </div>
                </div>
                {sinColumnas.length > 0 && (
                  <div role="alert" className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
                    <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <p>
                      El archivo no trae estas columnas de «{tipo.nombre}»: <strong>{sinColumnas.join(', ')}</strong>. Parece hecho para otro tipo documental. Pulsa «Descargar plantilla» para obtener la de este tipo.
                    </p>
                  </div>
                )}
                <p className="text-sm text-muted-foreground">
                  Copia las filas desde Excel y pégalas en la primera celda. Las columnas con * son obligatorias. Si dejas el título vacío, el sistema arma uno. Los documentos quedan como borrador: la caja y el contenedor los eliges al revisar cada uno.
                </p>

                {/* El resumen cambia solo, sin botón «Validar». */}
                <div
                  role="status"
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-sm ${
                    !contexto || resumen.conDatos === 0 ? 'bg-muted/40' : resumen.conErrores > 0 ? 'border-destructive/40 bg-destructive/5' : 'border-primary/40 bg-primary/5'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    {contexto && resumen.conDatos > 0 && (resumen.conErrores > 0 ? <TriangleAlert className="size-4 text-destructive" aria-hidden /> : <CheckCircle2 className="size-4 text-primary" aria-hidden />)}
                    {!contexto
                      ? 'Elige la solicitud y el tipo para empezar a validar.'
                      : resumen.conDatos === 0
                        ? 'Pega o escribe los documentos.'
                        : resumen.conErrores > 0
                          ? `${resumen.conErrores} ${resumen.conErrores === 1 ? 'fila con errores' : 'filas con errores'}. Corrígelas para continuar.`
                          : `${resumen.validas} ${resumen.validas === 1 ? 'fila lista' : 'filas listas'}.`}
                  </span>
                  <span className="flex items-center gap-3 text-muted-foreground">
                    {resumen.conDatos > 0 && (
                      <span>
                        {resumen.conDatos} con datos · {resumen.validas} válidas · {resumen.conErrores} con errores
                      </span>
                    )}
                    {resumen.conErrores > 0 && (
                      <label className="inline-flex items-center gap-1.5 text-foreground">
                        <input type="checkbox" checked={soloErrores} onChange={(e) => setSoloErrores(e.target.checked)} />
                        Ver solo las filas con errores
                      </label>
                    )}
                  </span>
                </div>

                <div className="overflow-x-auto rounded-lg border">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-muted/60 text-left text-xs font-semibold">
                        <th scope="col" className="w-10 px-2 py-2 text-center text-muted-foreground">
                          #
                        </th>
                        {columnas.map((c) => (
                          <th key={c.id} scope="col" className="min-w-36 px-2 py-2">
                            {c.etiqueta}
                            {c.obligatoria && <span className="text-destructive"> *</span>}
                          </th>
                        ))}
                        <th scope="col" className="w-10 px-2 py-2">
                          <span className="sr-only">Quitar</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {tabla.map((fila, i) => {
                        const validada = validadas[i]
                        if (soloErrores && (!validada || validada.vacia || Object.keys(validada.errores).length === 0)) return null
                        return (
                          <tr key={i} className="border-t">
                            <td className="px-2 py-1 text-center text-xs text-muted-foreground">{i + 1}</td>
                            {columnas.map((c, j) => {
                              const mensaje = validada?.errores[c.id]
                              const listaId = c.opciones.length > 0 ? `lista-${c.id}` : c.control === 'proveedor' ? 'lista-proveedores' : undefined
                              return (
                                <td key={c.id} className="p-0.5">
                                  <input
                                    value={fila[j] ?? ''}
                                    onChange={(e) => cambiarCelda(i, j, e.target.value)}
                                    onPaste={(e) => pegar(e, i, j)}
                                    list={listaId}
                                    aria-label={`${c.etiqueta}, fila ${i + 1}`}
                                    aria-invalid={mensaje ? true : undefined}
                                    title={mensaje}
                                    placeholder={c.control === 'fecha' ? 'dd/mm/aaaa' : undefined}
                                    className={`h-9 w-full rounded border px-2 outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                      mensaje ? 'border-destructive bg-destructive/10' : 'border-transparent hover:border-input'
                                    }`}
                                  />
                                </td>
                              )
                            })}
                            <td className="px-1 text-center">
                              <button
                                type="button"
                                aria-label={`Quitar la fila ${i + 1}`}
                                className="rounded p-1 text-muted-foreground hover:text-destructive"
                                onClick={() => setFilas(tabla.filter((_, k) => k !== i))}
                              >
                                <Trash2 className="size-4" aria-hidden />
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                  {columnas.filter((c) => c.opciones.length > 0).map((c) => (
                    <datalist key={c.id} id={`lista-${c.id}`}>
                      {c.opciones.map((o) => (
                        <option key={o} value={o} />
                      ))}
                    </datalist>
                  ))}
                  <datalist id="lista-proveedores">
                    {proveedores.map((p) => (
                      <option key={p.id} value={p.nombre} />
                    ))}
                  </datalist>
                </div>

                {problemas.length > 0 && (
                  <ul className="space-y-1 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm" aria-label="Qué corregir">
                    {problemas.slice(0, 8).map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                    {problemas.length > 8 && <li className="text-muted-foreground">…y {problemas.length - 8} más.</li>}
                  </ul>
                )}

                {error != null && <MensajeError error={error} />}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => setFilas([...tabla, filaVacia(columnas.length)])}>
                      <Plus aria-hidden />
                      Agregar fila
                    </Button>
                    <Button type="button" variant="ghost" size="sm" disabled={resumen.conDatos === 0} onClick={() => setFilas([])}>
                      Limpiar todo
                    </Button>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-3">
                    {!listo && !subiendo && faltantes[0] && <span className="text-sm text-muted-foreground">Falta: {faltantes[0].texto.replace(/\.$/, '').toLowerCase()}</span>}
                    <Button type="button" disabled={!listo || subiendo} onClick={() => void subir()}>
                      <FileSpreadsheet aria-hidden />
                      {subiendo ? 'Subiendo…' : listo ? `Subir ${resumen.validas} ${resumen.validas === 1 ? 'documento' : 'documentos'}` : 'Subir documentos'}
                    </Button>
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </EstadoBloque>
    </div>
  )
}
