import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  Folder,
  FolderTree,
  Filter,
  GitCompareArrows,
  List,
  Link2,
  Loader2,
  SlidersHorizontal,
  Upload,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CampoFecha } from "@/components/comunes/CampoFecha";
import { Button } from "@/components/ui/button";
import { ahoraLocalISO, fechaLocalHoy, formatearFecha } from "@/lib/fechas";
import type { Documento } from "@/modelo";
import { useSesion } from "@/sesion/sesion";
import type { DescargaHecha } from "./almacenDeDescargas";
import { Etiqueta, selectClase } from "./componentesDeDescarga";
import {
  activosDeCelda,
  alternarCandidato,
  alternarExclusion,
  camposParaCruzar,
  candidatosDeCelda,
  claveDeCelda,
  criterioEjecutado,
  columnaDeTipoDocumental,
  columnasPorDocumento,
  cruzar,
  documentosDelCruce,
  excelEnriquecido,
  leerArchivoDeExcel,
  resumenDelCruce,
  SIN_DECISIONES,
  tablaDeFaltantes,
  tipoDocumentalExiste,
  tiposQueNoExisten,
  universoDeCruce,
  UNIVERSO_COMPLETO,
  type AcotarUniverso,
  type DecisionesDeCeldas,
  type EstadoDeCruce,
  type TablaDeExcel,
} from "./cruceDeExcel";
import {
  arbolDelPaquete,
  carpetasDelPaquete,
  categoriaDelTipo,
  ESTRUCTURA_INICIAL,
  nombreDelPaquete,
  patronEnTexto,
  reglaDeNombrePorDefecto,
  rutasDelPaquete,
  subtipoDelTipo,
  type ContextoDeDescarga,
  type EstructuraDeDescarga,
  type NivelDeCarpeta,
} from "./descargaMasiva";
import {
  DESTINO_INICIAL,
  enlaceDeSharepoint,
  faltaParaElDestino,
  raizDeLaEntrega,
  rutaEnSharepoint,
  SI_YA_EXISTE,
  SITIO_OTRO,
  SITIOS_DE_SHAREPOINT,
  type DestinoDeLaEntrega,
  type SiYaExiste,
} from "./destinoDeLaEntrega";
import {
  EstructuraDeCarpetas,
  RenombradoPorTipo,
  RevisionDeArchivos,
  VistaPreviaDelZip,
  type FilaDeRevision,
  type TipoParaRenombrar,
} from "./estructuraDeExcel";
import { armarPaquete } from "./paquete";

type Paso = 1 | 2 | 3 | 4;

interface Props {
  documentos: Documento[];
  ctx: ContextoDeDescarga;
  alDescargar: (d: DescargaHecha) => void;
}

const ESTRUCTURA_DEL_EXCEL: EstructuraDeDescarga = {
  niveles: [],
  archivo: ESTRUCTURA_INICIAL.archivo,
};

/** Baja una tabla como .xlsx (la plantilla y los faltantes). */
async function bajarExcel(
  filas: (string | number)[][],
  nombre: string,
  hoja = "Hoja1",
) {
  const XLSX = await import("xlsx");
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), hoja);
  const blob = new Blob(
    [XLSX.write(libro, { type: "array", bookType: "xlsx" }) as ArrayBuffer],
    {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    },
  );
  bajarBlob(blob, nombre);
}

function bajarBlob(blob: Blob, nombre: string) {
  const enlace = document.createElement("a");
  enlace.href = URL.createObjectURL(blob);
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000);
}

/** «Desde Excel de Auditoría»: carga el Excel del auditor, cruza (BUSCARX) contra el sistema, arma carpetas con sus columnas y baja el .ZIP. */
export function DescargaDesdeExcel({ documentos, ctx, alDescargar }: Props) {
  const { usuario } = useSesion();
  const [paso, setPaso] = useState<Paso>(1);
  const [tabla, setTabla] = useState<TablaDeExcel | null>(null);
  const [nombreArchivo, setNombreArchivo] = useState("");
  const [columna, setColumna] = useState(0);
  const [campo, setCampo] = useState("codigo");
  const [flexible, setFlexible] = useState(true);
  const [acotar, setAcotar] = useState<AcotarUniverso>(UNIVERSO_COMPLETO);
  const [decisiones, setDecisiones] =
    useState<DecisionesDeCeldas>(SIN_DECISIONES);
  const [celdaAbierta, setCeldaAbierta] = useState<string | null>(null);
  const [estructura, setEstructura] =
    useState<EstructuraDeDescarga>(ESTRUCTURA_DEL_EXCEL);
  // Como en el prototipo del cliente: el paquete se llama «output», sin motivo escrito, y siempre lleva la matriz y la carátula.
  const conIndice = false;
  const conCaratula = true;
  const conEnriquecido = true;
  const motivo = "";
  const [bajando, setBajando] = useState(false);
  const [progreso, setProgreso] = useState({ porcentaje: 0, mensaje: "" });
  const [enlaceCopiado, setEnlaceCopiado] = useState(false);
  const [ajustes, setAjustes] = useState(false);
  const [porTipo, setPorTipo] = useState<
    Record<string, { archivo?: NivelDeCarpeta; niveles?: number }>
  >({});
  const [nombres, setNombres] = useState<Record<string, string>>({});
  const [excluidos, setExcluidos] = useState<string[]>([]);
  const [verSolo, setVerSolo] = useState<"todos" | EstadoDeCruce>("todos");
  const [destino, setDestino] = useState<DestinoDeLaEntrega>(DESTINO_INICIAL);
  const [resultadoFinal, setResultadoFinal] = useState<{
    incluidos: number;
    total: number;
    bytes: number;
    carpetas: number;
    faltantes: number;
  } | null>(null);

  const columnasDeTipo = useMemo(
    () =>
      acotar.tiposIds.length > 0
        ? ctx.tipos
            .filter((t) => acotar.tiposIds.includes(t.id))
            .sort((a, b) =>
              subtipoDelTipo(a).localeCompare(subtipoDelTipo(b), "es"),
            )
        : [null],
    [acotar.tiposIds, ctx.tipos],
  );
  const camposDeCruce = useMemo(() => camposParaCruzar(ctx), [ctx]);
  const universo = useMemo(
    () => universoDeCruce(documentos, acotar, ctx),
    [documentos, acotar, ctx],
  );
  const columnaDeTipo = useMemo(
    () => (tabla ? columnaDeTipoDocumental(tabla) : null),
    [tabla],
  );
  const resultados = useMemo(
    () =>
      tabla
        ? cruzar(tabla, columna, campo, universo, ctx, flexible, columnaDeTipo)
        : [],
    [tabla, columna, campo, universo, ctx, flexible, columnaDeTipo],
  );
  const resumen = useMemo(() => resumenDelCruce(resultados), [resultados]);
  const tiposInexistentes = useMemo(
    () => (tabla ? tiposQueNoExisten(tabla, columnaDeTipo, ctx) : []),
    [tabla, columnaDeTipo, ctx],
  );
  useEffect(() => {
    setDecisiones(SIN_DECISIONES);
    setCeldaAbierta(null);
  }, [resultados]);
  const idsDeColumnas = useMemo(
    () => columnasDeTipo.map((t) => t?.id ?? null),
    [columnasDeTipo],
  );
  const elegidosCruce = useMemo(
    () => documentosDelCruce(resultados, idsDeColumnas, decisiones),
    [resultados, idsDeColumnas, decisiones],
  );
  // Los que de verdad van al paquete: los del cruce menos los que se desmarcan en la revisión (paso 3).
  const elegidos = useMemo(
    () => elegidosCruce.filter((e) => !excluidos.includes(e.documento.id)),
    [elegidosCruce, excluidos],
  );
  const documentosElegidos = useMemo(
    () => elegidos.map((e) => e.documento),
    [elegidos],
  );
  const columnas = useMemo(
    () =>
      tabla
        ? columnasPorDocumento(tabla, elegidosCruce)
        : new Map<string, Record<string, string>>(),
    [tabla, elegidosCruce],
  );
  // Cada tipo documental parte con su nombre automático (AC_, FISC_, CONTRATO_…); lo que se cambie a mano manda.
  const porTipoEfectivo = useMemo(() => {
    const usados = estructura.niveles.filter((n) => n.partes.length > 0);
    const resultado: Record<
      string,
      { archivo?: NivelDeCarpeta; niveles?: number }
    > = {};
    for (const id of new Set(
      elegidosCruce.map((e) => e.documento.tipoDocumentalId),
    )) {
      const tipo = ctx.tipos.find((t) => t.id === id);
      if (!tipo || !tabla) continue;
      const camposDelTipo = (tipo.campos ?? [])
        .map((c) => ctx.campos?.find((x) => x.id === c.campoId))
        .filter((c): c is { id: string; nombre: string } => !!c);
      resultado[id] = {
        ...reglaDeNombrePorDefecto(
          subtipoDelTipo(tipo),
          tabla.columnas,
          camposDelTipo,
          usados,
        ),
        ...porTipo[id],
      };
    }
    return resultado;
  }, [
    elegidosCruce,
    ctx.tipos,
    ctx.campos,
    tabla,
    estructura.niveles,
    porTipo,
  ]);
  const rutas = useMemo(
    () =>
      rutasDelPaquete(documentosElegidos, estructura, ctx, columnas, {
        porTipo: porTipoEfectivo,
        nombres,
      }),
    [documentosElegidos, estructura, ctx, columnas, porTipoEfectivo, nombres],
  );
  const rutasTodas = useMemo(
    () =>
      rutasDelPaquete(
        elegidosCruce.map((e) => e.documento),
        estructura,
        ctx,
        columnas,
        { porTipo: porTipoEfectivo, nombres },
      ),
    [elegidosCruce, estructura, ctx, columnas, porTipoEfectivo, nombres],
  );
  const gerenciaDe = (d: Documento) =>
    ctx.gerencias.find((g) => g.id === d.gerenciaId)?.codigo ?? "";
  const celdaInspeccionada = useMemo(() => {
    if (!tabla || celdaAbierta === null) return null;
    for (const r of resultados) {
      for (const t of columnasDeTipo) {
        const tipoId = t?.id ?? null;
        const clave = claveDeCelda(r.fila, tipoId);
        if (clave !== celdaAbierta) continue;
        const candidatos = candidatosDeCelda(r, tipoId);
        const pedidoTexto =
          columnaDeTipo === null
            ? ""
            : (tabla.filas[r.fila]![columnaDeTipo] ?? "").trim();
        const tipoNoExiste =
          candidatos.length === 0 &&
          pedidoTexto !== "" &&
          !tipoDocumentalExiste(pedidoTexto, ctx);
        const criterio = criterioEjecutado(
          camposDeCruce.find((c) => c.id === campo)?.etiqueta ?? campo,
          tabla.filas[r.fila]![columna] ?? "",
          pedidoTexto,
        );
        return {
          r,
          clave,
          candidatos,
          activos: activosDeCelda(r, tipoId, decisiones),
          excluida: decisiones.excluidas.includes(clave),
          nombre: t
            ? subtipoDelTipo(t)
            : (tabla.columnas[columna] ?? "Documento SGA"),
          pedidoTexto,
          tipoNoExiste,
          criterio,
        };
      }
    }
    return null;
  }, [
    tabla,
    celdaAbierta,
    resultados,
    columnasDeTipo,
    columnaDeTipo,
    ctx,
    camposDeCruce,
    campo,
    columna,
    decisiones,
  ]);
  const paquete = "output";
  // La carpeta raíz que propone el sistema para SharePoint (el .ZIP siempre se llama «output»).
  const raizPropuesta = nombreDelPaquete("PEB", fechaLocalHoy());

  const categorias = [
    ...new Set(
      ctx.tipos
        .filter((t) => t.visibleEnSelector !== false)
        .map(categoriaDelTipo),
    ),
  ].sort((a, b) => a.localeCompare(b, "es"));
  const tiposDeLaCategoria = ctx.tipos.filter(
    (t) =>
      t.visibleEnSelector !== false &&
      (!acotar.categoria || categoriaDelTipo(t) === acotar.categoria),
  );

  function cargar(nueva: TablaDeExcel, nombre: string) {
    const guess = nueva.columnas.findIndex((c) => /c[oó]d/i.test(c));
    setTabla(nueva);
    setNombreArchivo(nombre);
    setColumna(guess >= 0 ? guess : 0);
    setCampo("codigo");
    // Como en el modelo del cliente: arranca con un nivel con la columna clave del Excel.
    setEstructura({
      ...ESTRUCTURA_DEL_EXCEL,
      niveles: [
        {
          partes: [
            {
              tipo: "columna",
              columna: nueva.columnas[guess >= 0 ? guess : 0]!,
            },
          ],
          separador: "guion_bajo",
        },
      ],
    });
    setResultadoFinal(null);
    setPorTipo({});
    setNombres({});
    setExcluidos([]);
    setVerSolo("todos");
  }

  async function avanzar(porcentaje: number, mensaje: string, espera = 0) {
    setProgreso({ porcentaje, mensaje });
    await new Promise((r) => setTimeout(r, espera));
  }

  async function descargar() {
    if (!tabla) return;
    setBajando(true);
    setEnlaceCopiado(false);
    try {
      const enSharepoint = destino.tipo === "sharepoint";
      const nCarpetas = carpetasDelPaquete(rutas.values());
      if (enSharepoint) {
        await avanzar(8, "Conectando con la biblioteca de SharePoint…", 180);
        await avanzar(
          20,
          `Creando ${nCarpetas || 1} carpeta(s) sin comprimir en «${raizDeLaEntrega(destino, raizPropuesta)}»…`,
          200,
        );
      } else {
        await avanzar(10, "Preparando carpetas y archivos renombrados…", 30);
      }
      await avanzar(
        45,
        enSharepoint
          ? `Publicando ${documentosElegidos.length} archivo(s) sin comprimir…`
          : `Empaquetando y renombrando respaldos (${documentosElegidos.length})…`,
        30,
      );
      const r = await armarPaquete(documentosElegidos, rutas, ctx, {
        nombre: paquete,
        motivo,
        quien: usuario.nombre,
        fecha: formatearFecha(fechaLocalHoy()),
        conIndice,
        conCaratula,
        excelEnriquecido: conEnriquecido
          ? (conPdf) =>
              excelEnriquecido(tabla, resultados, elegidos, rutas, conPdf)
          : undefined,
      });
      await avanzar(
        92,
        enSharepoint
          ? "Publicando la matriz y la carátula en la carpeta raíz…"
          : "Comprimiendo paquete .ZIP…",
        120,
      );
      // SharePoint es una maqueta: no hay conexión real; se anota la entrega y no se baja nada.
      if (!enSharepoint) bajarBlob(r.zip, `${paquete}.zip`);
      alDescargar({
        id: `d-${Date.now()}`,
        fecha: ahoraLocalISO(),
        paquete: enSharepoint
          ? raizDeLaEntrega(destino, raizPropuesta)
          : paquete,
        motivo,
        quien: usuario.nombre,
        total: r.total,
        incluidos: r.incluidos,
        modo: enSharepoint ? "sharepoint" : "zip",
        destino: enSharepoint
          ? rutaEnSharepoint(destino, raizPropuesta)
          : `${paquete}.zip`,
        estructura:
          estructura.niveles.length > 0
            ? estructura.niveles.map(patronEnTexto).join(" / ")
            : "Raíz",
        nombres: `${patronEnTexto(estructura.archivo)}.pdf`,
        filas: tabla.filas.length,
        carpetas: nCarpetas,
        faltantes: resumen.noEncontrados,
      });
      setResultadoFinal({
        incluidos: r.incluidos,
        total: r.total,
        bytes: r.zip.size,
        carpetas: nCarpetas,
        faltantes: resumen.noEncontrados,
      });
      setProgreso({ porcentaje: 100, mensaje: "" });
      toast.success(
        enSharepoint
          ? "Entrega guardada en SharePoint (simulado)."
          : "Paquete descargado.",
      );
    } catch {
      toast.error("No se pudo armar el paquete. Inténtalo otra vez.");
    } finally {
      setBajando(false);
    }
  }

  async function descargarFaltantes() {
    if (!tabla) return;
    const f = tablaDeFaltantes(tabla, resultados);
    await bajarExcel(
      [f.columnas, ...f.filas],
      "Faltantes_del_Cruce.xlsx",
      "Faltantes",
    );
  }

  function copiarEnlace() {
    void navigator.clipboard?.writeText(
      enlaceDeSharepoint(destino, raizPropuesta),
    );
    setEnlaceCopiado(true);
    setTimeout(() => setEnlaceCopiado(false), 3000);
  }

  async function descargarReporte() {
    if (!tabla) return;
    const conPdf = new Set(
      documentosElegidos.filter((d) => d.pdf).map((d) => d.id),
    );
    await bajarExcel(
      excelEnriquecido(tabla, resultados, elegidos, rutas, conPdf),
      "00_Matriz_Auditoria_Respuesta.xlsx",
      "Matriz",
    );
  }

  function descargarZip() {
    setResultadoFinal(null);
    setPaso(4);
    void descargar();
  }

  const nivelesUsados = estructura.niveles.filter((n) => n.partes.length > 0);
  const tiposParaRenombrar: TipoParaRenombrar[] = useMemo(() => {
    const ids = [
      ...new Set(elegidosCruce.map((e) => e.documento.tipoDocumentalId)),
    ];
    return ids
      .map((id) => {
        const tipo = ctx.tipos.find((t) => t.id === id);
        const primero = elegidosCruce.find(
          (e) => e.documento.tipoDocumentalId === id,
        )!.documento;
        const ruta = rutas.get(primero.id) ?? rutasTodas.get(primero.id) ?? "";
        const efectivo = porTipoEfectivo[id];
        return {
          id,
          nombre: subtipoDelTipo(tipo),
          ejemplo: ruta.split("/").at(-1) ?? "",
          niveles: efectivo?.niveles ?? nivelesUsados.length,
          archivo: efectivo?.archivo ?? estructura.archivo,
          conCambios: !!porTipo[id],
        };
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }, [
    elegidosCruce,
    ctx.tipos,
    rutas,
    rutasTodas,
    porTipo,
    porTipoEfectivo,
    nivelesUsados.length,
    estructura.archivo,
  ]);
  const filasDeRevision: FilaDeRevision[] = useMemo(
    () =>
      elegidosCruce.map((e) => {
        const incluido = !excluidos.includes(e.documento.id);
        const partes = (
          (incluido ? rutas : rutasTodas).get(e.documento.id) ?? ""
        ).split("/");
        return {
          documento: e.documento,
          fila: e.fila,
          tipo: subtipoDelTipo(
            ctx.tipos.find((t) => t.id === e.documento.tipoDocumentalId),
          ),
          carpeta: partes.slice(0, -1).join("/"),
          nombre: (partes.at(-1) ?? "").replace(/\.pdf$/i, ""),
          incluido,
        };
      }),
    [elegidosCruce, excluidos, rutas, rutasTodas, ctx.tipos],
  );

  const pasos = [
    { n: 1, titulo: "Carga de Requerimiento", Icono: FileSpreadsheet },
    { n: 2, titulo: "Validación de Documentos", Icono: GitCompareArrows },
    { n: 3, titulo: "Carpetas y Renombrado", Icono: FolderTree },
    {
      n: 4,
      titulo:
        destino.tipo === "sharepoint"
          ? "Publicar en SharePoint"
          : "Ejecutar Descarga",
      Icono: destino.tipo === "sharepoint" ? Cloud : Download,
    },
  ] as const;

  return (
    <>
      <ol
        className="grid gap-3 rounded-xl border bg-card p-3 md:grid-cols-4"
        aria-label="Pasos"
      >
        {pasos.map(({ n, titulo, Icono }) => (
          <li
            key={n}
            className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${paso === n ? "border-primary/50 bg-primary/5" : "bg-card"}`}
          >
            <span
              className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${paso === n ? "bg-primary text-primary-foreground" : paso > n ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}
            >
              {paso > n ? (
                <Check className="size-4" aria-hidden />
              ) : (
                <Icono className="size-4" aria-hidden />
              )}
            </span>
            <span className="min-w-0">
              <span
                className={`block text-sm font-semibold ${paso === n ? "text-primary" : ""}`}
              >
                {n}. {titulo}
              </span>
            </span>
          </li>
        ))}
      </ol>

      {paso === 1 && (
        <DestinoDeLaEntregaBloque
          destino={destino}
          setDestino={setDestino}
          propuesta={raizPropuesta}
        />
      )}

      {paso === 1 && (
        <PasoCargar
          alPlantilla={() =>
            void bajarExcel(
              [
                [
                  "Código de Documento",
                  "Tipo Documental",
                  "Descripción",
                  "Carpeta",
                ],
              ],
              "Plantilla_Requerimiento_Auditoria.xlsx",
              "Requerimiento",
            )
          }
          tabla={tabla}
          columnaDeTipo={columnaDeTipo}
          tiposInexistentes={tiposInexistentes}
          tipoExiste={(v) => tipoDocumentalExiste(v, ctx)}
          tipos={ctx.tipos
            .filter((t) => t.visibleEnSelector !== false)
            .map((t) => ({ id: t.id, nombre: subtipoDelTipo(t) }))
            .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))}
          tiposElegidos={acotar.tiposIds}
          alElegirTipos={(tiposIds) => setAcotar({ ...acotar, tiposIds })}
          nombreArchivo={nombreArchivo}
          alCargar={cargar}
          alContinuar={() => setPaso(2)}
        />
      )}

      {paso === 2 && tabla && (
        <>
          {ajustes && (
            <section
              className="space-y-4 rounded-xl border bg-card p-4"
              aria-label="Configuración del cruce"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-semibold">
                  <GitCompareArrows
                    className="size-4 text-primary"
                    aria-hidden
                  />{" "}
                  Validación de Documentos: cruce automático (tipo BUSCARX)
                </h2>
                <span className="text-xs text-muted-foreground">
                  Universo evaluado: <strong>{universo.length}</strong>{" "}
                  documento(s) en SGA
                </span>
              </div>
              <div className="grid items-end gap-3 md:grid-cols-[1fr_auto_1fr]">
                <Etiqueta texto="1. Columna clave en tu Excel de Auditoría">
                  <select
                    className={selectClase}
                    value={columna}
                    onChange={(e) => setColumna(Number(e.target.value))}
                  >
                    {tabla.columnas.map((c, i) => (
                      <option key={i} value={i}>
                        Excel: {c}
                      </option>
                    ))}
                  </select>
                </Etiqueta>
                <GitCompareArrows
                  className="mb-2 hidden size-5 text-primary md:block"
                  aria-hidden
                />
                <Etiqueta texto="2. Cruzar contra campo del SGA">
                  <select
                    className={selectClase}
                    value={campo}
                    onChange={(e) => setCampo(e.target.value)}
                  >
                    {camposDeCruce.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.etiqueta}
                      </option>
                    ))}
                  </select>
                </Etiqueta>
              </div>
              <div className="space-y-3 border-t pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    Acotar universo de búsqueda en SGA (opcional)
                  </p>
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={flexible}
                      onChange={(e) => setFlexible(e.target.checked)}
                    />{" "}
                    Coincidencia flexible (ignora espacios y ceros a la
                    izquierda)
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <Etiqueta texto="Categoría Documental">
                    <select
                      className={selectClase}
                      value={acotar.categoria}
                      onChange={(e) =>
                        setAcotar({
                          ...acotar,
                          categoria: e.target.value,
                          tipoId: "",
                        })
                      }
                    >
                      <option value="">Todas las Categorías</option>
                      {categorias.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </Etiqueta>
                  <Etiqueta texto="Tipo Documental">
                    <select
                      className={selectClase}
                      value={acotar.tipoId}
                      onChange={(e) =>
                        setAcotar({ ...acotar, tipoId: e.target.value })
                      }
                    >
                      <option value="">Todos los Tipos</option>
                      {tiposDeLaCategoria.map((t) => (
                        <option key={t.id} value={t.id}>
                          {subtipoDelTipo(t)}
                        </option>
                      ))}
                    </select>
                  </Etiqueta>
                  <Etiqueta texto="Ingreso Desde">
                    <CampoFecha
                      valor={acotar.desde}
                      alCambiar={(v) => setAcotar({ ...acotar, desde: v })}
                      vaciarSiEsInvalida
                    />
                  </Etiqueta>
                  <Etiqueta texto="Ingreso Hasta">
                    <CampoFecha
                      valor={acotar.hasta}
                      alCambiar={(v) => setAcotar({ ...acotar, hasta: v })}
                      vaciarSiEsInvalida
                    />
                  </Etiqueta>
                  <label className="flex items-center gap-2 self-end pb-2 text-xs">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={acotar.soloConcluidos}
                      onChange={(e) =>
                        setAcotar({
                          ...acotar,
                          soloConcluidos: e.target.checked,
                        })
                      }
                    />{" "}
                    Solo concluidos
                  </label>
                </div>
              </div>
            </section>
          )}

          {tiposInexistentes.length > 0 && (
            <section
              role="alert"
              className="space-y-1.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800"
              aria-label="Tipos que no existen"
            >
              <p className="flex items-center gap-2 font-bold text-red-700">
                <AlertCircle className="size-4 shrink-0" aria-hidden /> Se
                detectaron {tiposInexistentes.length} tipo(s) documental(es) en
                el Excel que no existen en el SGA:
              </p>
              <p className="flex flex-wrap gap-1.5 pl-6">
                {tiposInexistentes.map((t) => (
                  <span
                    key={t}
                    className="rounded border border-red-300 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-red-700"
                  >
                    «{t}» — No existe en el SGA
                  </span>
                ))}
              </p>
              <p className="pl-6 text-[11px]">
                Es obligatorio escribir cada tipo documental tal como está
                registrado en el SGA. Estas celdas se marcarán como{" "}
                <strong>Tipo no existe</strong> en la tabla.
              </p>
            </section>
          )}

          <div className="space-y-2.5 rounded-xl border bg-muted/30 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <Filter className="size-4 text-primary" aria-hidden /> Filtrar
                la tabla por estado
              </p>
              <p className="text-xs text-muted-foreground" aria-live="polite">
                {verSolo === "todos" ? (
                  "Toca un estado para ver solo esas filas."
                ) : (
                  <>
                    Mostrando solo las filas{" "}
                    <strong className="text-foreground">
                      {
                        {
                          encontrado: "encontradas",
                          multiple: "con múltiples coincidencias",
                          no_encontrado: "faltantes",
                        }[verSolo]
                      }
                    </strong>
                    .{" "}
                    <button
                      type="button"
                      className="font-semibold text-primary underline-offset-2 hover:underline"
                      onClick={() => setVerSolo("todos")}
                    >
                      Quitar filtro
                    </button>
                  </>
                )}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Tarjeta
                titulo="Solicitados"
                valor={resumen.total}
                tono="neutro"
                Icono={List}
                activa={verSolo === "todos"}
                alTocar={() => setVerSolo("todos")}
              />
              <Tarjeta
                titulo="Encontrados"
                valor={resumen.encontrados}
                tono="verde"
                Icono={CheckCircle2}
                activa={verSolo === "encontrado"}
                alTocar={() =>
                  setVerSolo(verSolo === "encontrado" ? "todos" : "encontrado")
                }
              />
              <Tarjeta
                titulo="Múltiples"
                valor={resumen.multiples}
                tono="ambar"
                Icono={AlertTriangle}
                activa={verSolo === "multiple"}
                alTocar={() =>
                  setVerSolo(verSolo === "multiple" ? "todos" : "multiple")
                }
              />
              <Tarjeta
                titulo={
                  tiposInexistentes.length > 0
                    ? "Faltantes / No existen"
                    : "Faltantes"
                }
                valor={resumen.noEncontrados}
                tono="rojo"
                Icono={XCircle}
                activa={verSolo === "no_encontrado"}
                alTocar={() =>
                  setVerSolo(
                    verSolo === "no_encontrado" ? "todos" : "no_encontrado",
                  )
                }
              />
            </div>
          </div>

          <section
            className="overflow-hidden rounded-xl border bg-card"
            aria-label="Resultado del cruce"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
              <div>
                <h2 className="font-semibold">
                  Documentos Encontrados —{" "}
                  <span className="font-mono text-primary">
                    {elegidosCruce.length} archivos únicos
                  </span>
                </h2>
                <p className="text-xs text-muted-foreground">
                  Haz clic en cualquier celda para inspeccionar el documento,
                  excluirlo o elegir entre múltiples coincidencias.
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-expanded={ajustes}
                  onClick={() => setAjustes((v) => !v)}
                >
                  <SlidersHorizontal aria-hidden /> Ajustes de búsqueda
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-red-200 text-red-700 hover:bg-red-50"
                  disabled={resumen.noEncontrados === 0}
                  onClick={() => {
                    const f = tablaDeFaltantes(tabla, resultados);
                    void bajarExcel(
                      [f.columnas, ...f.filas],
                      "Faltantes_del_Cruce.xlsx",
                      "Faltantes",
                    );
                  }}
                >
                  <Download aria-hidden /> Descargar Faltantes (
                  {resumen.noEncontrados})
                </Button>
              </div>
            </div>
            <div className="max-h-[26rem] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10">
                  <tr className="border-b text-left text-xs font-semibold text-muted-foreground">
                    <th className="bg-amber-50 px-4 py-2.5">#</th>
                    {tabla.columnas.map((c, i) => (
                      <th
                        key={i}
                        className={`bg-amber-50 px-3 py-2.5 ${i === columna ? "text-foreground" : ""}`}
                      >
                        {c}
                      </th>
                    ))}
                    {columnasDeTipo.map((t) => (
                      <th
                        key={t?.id ?? "todos"}
                        className="bg-emerald-50 px-3 py-2.5 text-emerald-800"
                      >
                        {t ? subtipoDelTipo(t) : "Documento SGA"}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {resultados
                    .filter((r) => verSolo === "todos" || r.estado === verSolo)
                    .map((r) => {
                      return (
                        <tr key={r.fila}>
                          <td className="px-4 py-3 text-xs text-muted-foreground">
                            {r.fila + 1}
                          </td>
                          {tabla.filas[r.fila]!.map((v, i) => (
                            <td key={i} className="px-3 py-3 font-mono text-xs">
                              {v}
                            </td>
                          ))}
                          {columnasDeTipo.map((t) => {
                            const tipoId = t?.id ?? null;
                            const clave = claveDeCelda(r.fila, tipoId);
                            const candidatos = candidatosDeCelda(r, tipoId);
                            const activos = activosDeCelda(
                              r,
                              tipoId,
                              decisiones,
                            );
                            const abierta = celdaAbierta === clave;
                            const excluida =
                              decisiones.excluidas.includes(clave);
                            const nombre = t
                              ? subtipoDelTipo(t)
                              : "Sin coincidencia";
                            const pedidoTexto =
                              columnaDeTipo === null
                                ? ""
                                : (
                                    tabla.filas[r.fila]![columnaDeTipo] ?? ""
                                  ).trim();
                            const alAbrir = () =>
                              setCeldaAbierta(abierta ? null : clave);
                            const base =
                              "w-full max-w-64 rounded-md border px-2.5 py-1.5 text-left text-xs";
                            if (
                              candidatos.length === 0 &&
                              pedidoTexto !== "" &&
                              !tipoDocumentalExiste(pedidoTexto, ctx)
                            )
                              return (
                                <td key={clave} className="px-3 py-2">
                                  <button
                                    type="button"
                                    aria-pressed={abierta}
                                    aria-label={`Ver la celda de la fila ${r.fila + 1}: el tipo no existe`}
                                    onClick={alAbrir}
                                    className={`${base} ${abierta ? "border-rose-500 bg-rose-100 ring-1 ring-rose-300" : "border-rose-300 bg-rose-50 hover:bg-rose-100"} text-rose-800`}
                                  >
                                    <span className="flex items-center gap-1 font-bold">
                                      <AlertCircle
                                        className="size-3"
                                        aria-hidden
                                      />{" "}
                                      Tipo no existe
                                    </span>
                                    <span
                                      className="block max-w-36 truncate text-[11px]"
                                      title={pedidoTexto}
                                    >
                                      {pedidoTexto}
                                    </span>
                                  </button>
                                </td>
                              );
                            if (candidatos.length === 0)
                              return (
                                <td key={clave} className="px-3 py-2">
                                  <button
                                    type="button"
                                    aria-pressed={abierta}
                                    aria-label={`Ver la celda de la fila ${r.fila + 1}: faltante`}
                                    onClick={alAbrir}
                                    className={`${base} ${abierta ? "border-red-500 bg-red-100" : "border-red-200 bg-red-50 hover:bg-red-100"} text-red-700`}
                                  >
                                    <span className="flex items-center gap-1 font-medium">
                                      <XCircle className="size-3" aria-hidden />{" "}
                                      Faltante
                                    </span>
                                    <span className="block truncate text-[11px] opacity-80">
                                      {nombre}
                                    </span>
                                  </button>
                                </td>
                              );
                            if (candidatos.length > 1)
                              return (
                                <td key={clave} className="px-3 py-2">
                                  <button
                                    type="button"
                                    aria-pressed={abierta}
                                    aria-label={`Ver los ${candidatos.length} documentos de la fila ${r.fila + 1}`}
                                    onClick={alAbrir}
                                    className={`${base} ${excluida ? "border-neutral-200 bg-neutral-50 opacity-50" : abierta ? "border-amber-500 bg-amber-100 ring-1 ring-amber-300" : "border-amber-300 bg-amber-50 hover:bg-amber-100"} text-amber-800`}
                                  >
                                    <span className="flex items-center gap-1 font-bold">
                                      <AlertTriangle
                                        className="size-3"
                                        aria-hidden
                                      />{" "}
                                      {activos.length}/{candidatos.length} docs
                                    </span>
                                    <span className="block truncate text-[11px] opacity-80">
                                      {t ? nombre : "Varias coincidencias"}
                                    </span>
                                  </button>
                                </td>
                              );
                            const d = candidatos[0]!;
                            return (
                              <td key={clave} className="px-3 py-2">
                                <button
                                  type="button"
                                  aria-pressed={abierta}
                                  aria-label={`Ver el documento de la fila ${r.fila + 1}`}
                                  onClick={alAbrir}
                                  className={`${base} ${excluida ? "border-neutral-200 bg-neutral-50 text-neutral-500 line-through opacity-60" : abierta ? "border-emerald-500 bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300" : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"}`}
                                >
                                  <span className="flex items-center gap-1 font-mono font-semibold">
                                    <CheckCircle2
                                      className="size-3"
                                      aria-hidden
                                    />{" "}
                                    {d.codigoDocumento ?? d.codigoBarras}
                                  </span>
                                  <span className="block truncate text-[11px] opacity-80">
                                    {excluida
                                      ? "Excluido"
                                      : t
                                        ? nombre
                                        : d.titulo}
                                  </span>
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                </tbody>
              </table>
              {verSolo !== "todos" &&
                !resultados.some((r) => r.estado === verSolo) && (
                  <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                    Ninguna fila está en ese estado.
                  </p>
                )}
            </div>
            {celdaInspeccionada && (
              <div
                className="space-y-3 border-t bg-muted/30 px-6 py-4"
                aria-label="Detalle de la celda"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold">
                      Fila #{celdaInspeccionada.r.fila + 1} ·{" "}
                      {celdaInspeccionada.nombre}
                      {celdaInspeccionada.tipoNoExiste
                        ? ` (${celdaInspeccionada.pedidoTexto} — No existe en el SGA)`
                        : ""}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {celdaInspeccionada.tipoNoExiste ? (
                        <span className="font-medium text-rose-700">
                          {celdaInspeccionada.criterio}
                        </span>
                      ) : (
                        <>
                          Criterio ejecutado:{" "}
                          <span className="font-mono">
                            {celdaInspeccionada.criterio}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {celdaInspeccionada.candidatos.length > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setDecisiones((d) =>
                            alternarExclusion(d, celdaInspeccionada.clave),
                          )
                        }
                      >
                        {celdaInspeccionada.excluida
                          ? "Volver a incluir celda"
                          : "Excluir esta celda"}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setCeldaAbierta(null)}
                    >
                      Cerrar
                    </Button>
                  </div>
                </div>
                {celdaInspeccionada.tipoNoExiste ? (
                  <p className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800">
                    El tipo documental{" "}
                    <strong>«{celdaInspeccionada.pedidoTexto}»</strong> no
                    existe en el catálogo del SGA. Corrige el nombre en tu
                    archivo Excel usando el nombre oficial exacto del SGA y
                    vuelve a cargarlo.
                  </p>
                ) : celdaInspeccionada.candidatos.length === 0 ? (
                  <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                    No se encontró ningún documento de tipo{" "}
                    <strong>{celdaInspeccionada.nombre}</strong> con{" "}
                    <strong>{celdaInspeccionada.criterio}</strong>. Puedes
                    ajustar la búsqueda o descargar el Excel de faltantes.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {celdaInspeccionada.candidatos.map((c) => {
                      const marcado = celdaInspeccionada.activos.some(
                        (a) => a.id === c.id,
                      );
                      return (
                        <li key={c.id}>
                          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border bg-card p-2.5 text-xs">
                            <span className="flex min-w-0 items-center gap-2.5">
                              {celdaInspeccionada.candidatos.length > 1 && (
                                <input
                                  type="checkbox"
                                  className="size-3.5 accent-primary"
                                  checked={marcado}
                                  aria-label={`Incluir ${c.codigoDocumento ?? c.codigoBarras}`}
                                  onChange={() =>
                                    setDecisiones((d) =>
                                      alternarCandidato(
                                        d,
                                        celdaInspeccionada.clave,
                                        celdaInspeccionada.candidatos.map(
                                          (x) => x.id,
                                        ),
                                        c.id,
                                      ),
                                    )
                                  }
                                />
                              )}
                              <span className="font-mono font-bold text-primary">
                                {c.codigoDocumento ?? c.codigoBarras}
                              </span>
                              <span className="truncate font-medium">
                                {c.titulo}
                              </span>
                            </span>
                            <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                              {gerenciaDe(c)}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </section>
          <div className="flex justify-between">
            <Button type="button" variant="outline" onClick={() => setPaso(1)}>
              <ArrowLeft aria-hidden /> Volver al Excel
            </Button>
            <Button
              type="button"
              disabled={elegidosCruce.length === 0}
              onClick={() => setPaso(3)}
            >
              Siguiente: Carpetas y Renombrado ({elegidosCruce.length}){" "}
              <ArrowRight aria-hidden />
            </Button>
          </div>
        </>
      )}

      {paso === 3 && tabla && (
        <>
          <div className="grid items-start gap-4 lg:grid-cols-[1.25fr_1fr]">
            <div className="space-y-4">
              <EstructuraDeCarpetas
                niveles={estructura.niveles}
                columnas={tabla.columnas}
                archivo={estructura.archivo}
                alCambiar={(niveles) =>
                  setEstructura({ ...estructura, niveles })
                }
              />
              <RenombradoPorTipo
                tipos={tiposParaRenombrar}
                nivelesDelPaquete={estructura.niveles.filter(
                  (n) => n.partes.length > 0,
                )}
                columnas={tabla.columnas}
                alCambiarNiveles={(id, niveles) =>
                  setPorTipo((p) => ({ ...p, [id]: { ...p[id], niveles } }))
                }
                alCambiarArchivo={(id, archivo) =>
                  setPorTipo((p) => ({ ...p, [id]: { ...p[id], archivo } }))
                }
                alRestablecer={(id) =>
                  setPorTipo((p) => {
                    const { [id]: _quitado, ...resto } = p;
                    return resto;
                  })
                }
              />
            </div>
            <div className="lg:sticky lg:top-4">
              <VistaPreviaDelZip
                raiz={`${paquete}.zip`}
                extras={[
                  conEnriquecido && "00_Matriz_Auditoria_Respuesta.xlsx",
                  conIndice && "00_Indice_Maestro_Documentos.xlsx",
                  conCaratula && "00_Caratula_Entrega_Auditoria.txt",
                ].filter((x): x is string => !!x)}
                arbol={arbolDelPaquete(rutas.values())}
                archivos={elegidos.length}
                carpetas={carpetasDelPaquete(rutas.values())}
              />
            </div>
          </div>

          <RevisionDeArchivos
            filas={filasDeRevision}
            editados={nombres}
            alAlternar={(id) =>
              setExcluidos((l) =>
                l.includes(id) ? l.filter((x) => x !== id) : [...l, id],
              )
            }
            alEditar={(id, nombre) =>
              setNombres((n) => ({ ...n, [id]: nombre }))
            }
            alRestablecer={(id) =>
              setNombres((n) => {
                const { [id]: _quitado, ...resto } = n;
                return resto;
              })
            }
            alRestablecerTodos={() => setNombres({})}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-4">
            <Button type="button" variant="outline" onClick={() => setPaso(2)}>
              <ArrowLeft aria-hidden /> Volver a Validación
            </Button>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={elegidos.length === 0}
                onClick={() => void descargarReporte()}
              >
                <FileText aria-hidden /> Descargar Reporte Excel
              </Button>
              <Button
                type="button"
                disabled={
                  elegidos.length === 0 ||
                  faltaParaElDestino(destino, raizPropuesta) !== null
                }
                onClick={descargarZip}
              >
                <Download aria-hidden />{" "}
                {destino.tipo === "sharepoint"
                  ? "Guardar en SharePoint"
                  : "Descargar .ZIP"}
              </Button>
            </div>
          </div>
        </>
      )}

      {paso === 4 && tabla && (
        <section
          className="mx-auto max-w-2xl space-y-6 rounded-xl border bg-card p-8 text-center"
          aria-label="Resultado"
        >
          {bajando ? (
            <>
              <span
                className={`mx-auto flex size-14 items-center justify-center rounded-2xl ${destino.tipo === "sharepoint" ? "bg-sky-100 text-sky-700" : "bg-primary/10 text-primary"}`}
              >
                <Loader2 className="size-7 animate-spin" aria-hidden />
              </span>
              <div className="space-y-1">
                <h2 className="text-base font-bold">
                  {destino.tipo === "sharepoint"
                    ? "Publicando carpetas y archivos en SharePoint…"
                    : "Generando Paquete de Auditoría…"}
                </h2>
                <p
                  role="status"
                  className="text-xs break-all text-muted-foreground"
                >
                  {progreso.mensaje}
                </p>
              </div>
              <div className="mx-auto max-w-md space-y-2">
                <div
                  className="h-2.5 overflow-hidden rounded-full bg-muted"
                  role="progressbar"
                  aria-valuenow={progreso.porcentaje}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${destino.tipo === "sharepoint" ? "bg-sky-600" : "bg-primary"}`}
                    style={{ width: `${progreso.porcentaje}%` }}
                  />
                </div>
                <p
                  className={`font-mono text-xs font-bold ${destino.tipo === "sharepoint" ? "text-sky-700" : "text-primary"}`}
                >
                  {progreso.porcentaje}%
                </p>
              </div>
            </>
          ) : !resultadoFinal ? (
            <p role="status" className="py-10 text-sm text-muted-foreground">
              No se pudo armar el paquete.
            </p>
          ) : destino.tipo === "sharepoint" ? (
            <>
              <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-sky-100 text-sky-700">
                <Cloud className="size-7" aria-hidden />
              </span>
              <div className="space-y-1">
                <h2 className="text-base font-bold">
                  Documentos publicados en SharePoint (sin comprimir)
                </h2>
                <p className="text-xs text-muted-foreground">
                  Se crearon las carpetas y se depositaron los PDFs renombrados,
                  listos para compartir con auditoría. (Maqueta: aún sin
                  conexión real a SharePoint.)
                </p>
              </div>
              <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50 p-4 text-left">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[11px] font-bold text-sky-900">
                    <Link2 className="size-3.5" aria-hidden /> Carpeta creada en
                    SharePoint
                  </span>
                  <span className="rounded border border-sky-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                    Sin comprimir
                  </span>
                </div>
                <p className="font-mono text-xs font-semibold break-all">
                  {rutaEnSharepoint(destino, raizPropuesta)}/
                </p>
                <p className="font-mono text-[11px] break-all text-sky-700">
                  {enlaceDeSharepoint(destino, raizPropuesta)}
                </p>
              </div>
              <ResumenDeLaEntrega
                r={resultadoFinal}
                etiquetas={[
                  "PDFs Publicados",
                  "Carpetas Creadas",
                  "Volumen Total",
                  "Faltantes",
                ]}
              />
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  type="button"
                  className="bg-sky-700 text-white hover:bg-sky-800"
                  onClick={copiarEnlace}
                >
                  {enlaceCopiado ? <Check aria-hidden /> : <Copy aria-hidden />}{" "}
                  {enlaceCopiado
                    ? "Enlace copiado al portapapeles"
                    : "Copiar enlace de SharePoint"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void descargarReporte()}
                >
                  <FileSpreadsheet aria-hidden /> Descargar Matriz Respuesta
                  (.xlsx)
                </Button>
                {resumen.noEncontrados > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    className="border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                    onClick={() => void descargarFaltantes()}
                  >
                    <FileText aria-hidden /> Descargar Faltantes (.xlsx)
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPaso(3)}
                >
                  <FolderTree aria-hidden /> Ajustar Carpetas / Renombrado
                </Button>
              </div>
            </>
          ) : (
            <>
              <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <CheckCircle2 className="size-7" aria-hidden />
              </span>
              <div className="space-y-1">
                <h2 className="text-base font-bold">
                  Paquete .ZIP generado y descargado correctamente
                </h2>
                <p className="text-xs text-muted-foreground">
                  Archivo:{" "}
                  <span className="font-mono font-semibold text-primary">
                    {paquete}.zip
                  </span>
                </p>
              </div>
              <ResumenDeLaEntrega
                r={resultadoFinal}
                etiquetas={[
                  "PDFs Empaquetados",
                  "Carpetas Creadas",
                  "Tamaño .ZIP",
                  "Faltantes",
                ]}
              />
              <div className="flex flex-wrap justify-center gap-2">
                <Button type="button" onClick={() => void descargar()}>
                  <Download aria-hidden /> Volver a descargar .ZIP
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void descargarReporte()}
                >
                  <FileSpreadsheet aria-hidden /> Descargar Matriz Respuesta
                  (.xlsx)
                </Button>
                {resumen.noEncontrados > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    className="border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                    onClick={() => void descargarFaltantes()}
                  >
                    <FileText aria-hidden /> Descargar Faltantes (.xlsx)
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPaso(3)}
                >
                  <FolderTree aria-hidden /> Ajustar Carpetas / Renombrado
                </Button>
              </div>
            </>
          )}
        </section>
      )}
    </>
  );
}

function ResumenDeLaEntrega({
  r,
  etiquetas,
}: {
  r: { incluidos: number; carpetas: number; bytes: number; faltantes: number };
  etiquetas: [string, string, string, string];
}) {
  const valores = [
    String(r.incluidos),
    String(r.carpetas || 1),
    `${Math.max(1, Math.round(r.bytes / 1024))} KB`,
    String(r.faltantes),
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {etiquetas.map((k, i) => (
        <div key={k} className="rounded-xl border bg-muted/30 p-3">
          <dt className="text-[11px] text-muted-foreground">{k}</dt>
          <dd
            className={`mt-0.5 font-mono text-lg font-bold ${i === 3 ? (r.faltantes > 0 ? "text-red-600" : "text-primary") : ""}`}
          >
            {valores[i]}
          </dd>
        </div>
      ))}
    </dl>
  );
}

type TonoDeTarjeta = "neutro" | "verde" | "ambar" | "rojo";

const TONOS: Record<
  TonoDeTarjeta,
  { activa: string; texto: string; punto: string }
> = {
  neutro: {
    activa: "border-neutral-400 bg-neutral-100/70 ring-1 ring-neutral-300",
    texto: "text-foreground",
    punto: "bg-neutral-600",
  },
  verde: {
    activa: "border-emerald-400 bg-emerald-50 ring-1 ring-emerald-200",
    texto: "text-emerald-700",
    punto: "bg-emerald-600",
  },
  ambar: {
    activa: "border-amber-400 bg-amber-50 ring-1 ring-amber-200",
    texto: "text-amber-600",
    punto: "bg-amber-500",
  },
  rojo: {
    activa: "border-red-400 bg-red-50 ring-1 ring-red-200",
    texto: "text-red-600",
    punto: "bg-red-500",
  },
};

/** Cada tarjeta es también un filtro de la tabla: al tocarla solo se ven las filas de ese estado, y se tiñe de su color. */
function Tarjeta({
  titulo,
  valor,
  tono,
  Icono,
  activa,
  alTocar,
}: {
  titulo: string;
  valor: number;
  tono: TonoDeTarjeta;
  Icono?: typeof CheckCircle2;
  activa: boolean;
  alTocar: () => void;
}) {
  const t = TONOS[tono];
  return (
    <button
      type="button"
      aria-pressed={activa}
      aria-label={`Ver ${titulo.toLowerCase()}: ${valor}`}
      onClick={alTocar}
      className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-4 py-3 text-left shadow-xs transition-all outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${activa ? `${t.activa} shadow-sm` : "bg-card hover:border-neutral-300 hover:shadow-sm"}`}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span
          aria-hidden
          className={`flex size-4 shrink-0 items-center justify-center rounded-full border-2 ${activa ? `${t.punto} border-transparent` : "border-neutral-300 bg-card"}`}
        >
          {activa && <span className="size-1.5 rounded-full bg-white" />}
        </span>
        <span
          className={`flex items-center gap-1.5 text-sm ${tono === "neutro" ? "text-muted-foreground" : t.texto} ${activa ? "font-semibold" : ""}`}
        >
          {Icono && <Icono className="size-3.5" aria-hidden />} {titulo}
        </span>
      </span>
      <span
        className={`font-mono text-2xl font-bold ${tono === "neutro" ? "" : t.texto} ${valor === 0 && !activa ? "opacity-50" : ""}`}
      >
        {valor}
      </span>
    </button>
  );
}

function PasoCargar({
  alPlantilla,
  tabla,
  columnaDeTipo,
  tiposInexistentes,
  tipoExiste,
  tipos,
  tiposElegidos,
  alElegirTipos,
  nombreArchivo,
  alCargar,
  alContinuar,
}: {
  alPlantilla: () => void;
  tabla: TablaDeExcel | null;
  columnaDeTipo: number | null;
  tiposInexistentes: string[];
  tipoExiste: (valor: string) => boolean;
  tipos: { id: string; nombre: string }[];
  tiposElegidos: string[];
  alElegirTipos: (ids: string[]) => void;
  nombreArchivo: string;
  alCargar: (t: TablaDeExcel, nombre: string) => void;
  alContinuar: () => void;
}) {
  const [leyendo, setLeyendo] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);

  async function recibir(archivo: File | undefined) {
    if (!archivo) return;
    if (!/\.(xlsx|xls|csv)$/i.test(archivo.name)) {
      toast.error("Usa un archivo .xlsx, .xls o .csv.");
      return;
    }
    setLeyendo(true);
    try {
      alCargar(await leerArchivoDeExcel(archivo), archivo.name);
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "No se pudo leer el archivo.",
      );
    } finally {
      setLeyendo(false);
    }
  }

  return (
    <>
      <section
        className="overflow-hidden rounded-xl border bg-card"
        aria-label="Cargar Excel"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          <h2 className="flex items-center gap-2 font-semibold">
            <FileSpreadsheet className="size-4 text-primary" aria-hidden /> 2.
            Cargar Matriz de Requerimiento de Auditoría
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={alPlantilla}
          >
            <Download aria-hidden /> Descargar Plantilla Excel (.xlsx)
          </Button>
        </div>
        <div className="space-y-4 p-4">
          <div
            role="button"
            tabIndex={0}
            aria-label="Soltar o elegir el Excel"
            onClick={() => entrada.current?.click()}
            onKeyDown={(e) =>
              (e.key === "Enter" || e.key === " ") && entrada.current?.click()
            }
            onDragOver={(e) => {
              e.preventDefault();
              setArrastrando(true);
            }}
            onDragLeave={() => setArrastrando(false)}
            onDrop={(e) => {
              e.preventDefault();
              setArrastrando(false);
              void recibir(e.dataTransfer.files[0]);
            }}
            className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center ${arrastrando ? "border-primary bg-primary/10" : "border-slate-300 bg-[#F8FAF9]"}`}
          >
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Upload className="size-5" aria-hidden />
            </span>
            <p className="font-semibold">
              {leyendo
                ? "Leyendo el archivo…"
                : "Arrastra tu archivo Excel aquí o haz clic para seleccionarlo"}
            </p>
            <p className="max-w-xl text-xs text-muted-foreground">
              Formatos admitidos: <strong>.xlsx</strong>, <strong>.xls</strong>,{" "}
              <strong>.csv</strong>. Los tipos documentales deben escribirse con
              su nombre oficial exacto del SGA. La primera fila debe tener los
              encabezados.
            </p>
            <input
              ref={entrada}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              aria-label="Archivo de Excel"
              onChange={(e) =>
                void recibir(e.target.files?.[0]).then(
                  () => (e.target.value = ""),
                )
              }
            />
          </div>
        </div>
      </section>

      {tabla && (
        <section
          className="overflow-hidden rounded-xl border bg-card"
          aria-label="Matriz cargada"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
            <div>
              <h2 className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="size-4 text-primary" aria-hidden />{" "}
                Matriz cargada: {nombreArchivo}
              </h2>
              <p className="text-xs text-muted-foreground">
                {tabla.filas.length} fila(s) ·{" "}
                {tabla.columnas.length - (columnaDeTipo === null ? 0 : 1)}{" "}
                campo(s) de búsqueda · {columnaDeTipo === null ? 0 : 1}{" "}
                columna(s) de tipo documental
              </p>
            </div>
            <Button type="button" onClick={alContinuar}>
              Ejecutar Búsqueda Multi-Tipo <ArrowRight aria-hidden />
            </Button>
          </div>
          <div className="space-y-2 border-b px-4 py-3 text-sm">
            {columnaDeTipo === null ? (
              <>
                <p className="font-medium">
                  Tu Excel no incluye columnas de Tipo Documental — Selecciona
                  los Tipos Documentales a buscar para cada fila:
                </p>
                <div
                  className="flex flex-wrap gap-2"
                  role="group"
                  aria-label="Tipos documentales a buscar"
                >
                  {tipos.map((t) => {
                    const marcado = tiposElegidos.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        aria-pressed={marcado}
                        onClick={() =>
                          alElegirTipos(
                            marcado
                              ? tiposElegidos.filter((x) => x !== t.id)
                              : [...tiposElegidos, t.id],
                          )
                        }
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${marcado ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/40"}`}
                      >
                        {t.nombre}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-muted-foreground">
                  Si no marcas ninguno, se busca en todos los tipos.
                </p>
              </>
            ) : (
              <p className="font-medium">
                Tu Excel incluye la columna «{tabla.columnas[columnaDeTipo]}»:
                cada fila se busca solo en su tipo documental.
              </p>
            )}
            {tiposInexistentes.length > 0 && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  <strong>Tipos documentales no encontrados en el SGA:</strong>{" "}
                  {tiposInexistentes.map((t) => `«${t}»`).join(", ")}. Deben
                  escribirse exactamente como figuran en el SGA; al ejecutar el
                  cruce aparecerán marcados como <strong>Tipo no existe</strong>
                  .
                </span>
              </p>
            )}
          </div>
          <div className="max-h-[280px] overflow-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 border-b bg-[#FAFBFB] text-[11px] font-semibold text-[#75787B]">
                <tr>
                  <th className="w-10 px-3 py-2.5 text-center">#</th>
                  {tabla.columnas.map((c, j) => (
                    <th
                      key={c}
                      className={`whitespace-nowrap px-3 py-2.5 ${j === columnaDeTipo ? "bg-[#F0FDF4] text-[#166534]" : "bg-[#FEFCE8] text-[#854D0E]"}`}
                    >
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F3F1]">
                {tabla.filas.slice(0, 100).map((f, i) => (
                  <tr key={i}>
                    <td className="px-3 py-2 text-center font-mono text-[#75787B]">
                      {i + 1}
                    </td>
                    {f.map((v, j) => {
                      const malEscrito =
                        j === columnaDeTipo &&
                        v.trim() !== "" &&
                        !tipoExiste(v);
                      return (
                        <td
                          key={j}
                          className={`whitespace-nowrap px-3 py-2 ${malEscrito ? "bg-[#FFF1F2] font-semibold text-[#9F1239]" : j === columnaDeTipo ? "text-[#006B35]" : "font-mono font-medium text-[#161E1A]"}`}
                          title={
                            malEscrito
                              ? `El tipo documental «${v}» no existe en el SGA`
                              : undefined
                          }
                        >
                          {malEscrito ? (
                            <span className="inline-flex items-center gap-1">
                              <AlertCircle
                                className="size-3 shrink-0"
                                aria-hidden
                              />{" "}
                              {v}{" "}
                              <span className="text-[10px] font-normal">
                                (No existe)
                              </span>
                            </span>
                          ) : (
                            v.trim() || "—"
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            {tabla.filas.length > 100 && (
              <p className="px-4 py-2 text-center text-xs text-muted-foreground">
                Se muestran las primeras 100 de {tabla.filas.length} filas.
              </p>
            )}
          </div>
        </section>
      )}
    </>
  );
}

/** Bloque «1. ¿Cómo deseas recibir los documentos?»: .ZIP o, sin comprimir, una carpeta de SharePoint (maqueta). */
function DestinoDeLaEntregaBloque({
  destino,
  setDestino,
  propuesta,
}: {
  destino: DestinoDeLaEntrega;
  setDestino: (d: DestinoDeLaEntrega) => void;
  propuesta: string;
}) {
  const falta = faltaParaElDestino(destino, propuesta);
  const cambiar = (parte: Partial<DestinoDeLaEntrega>) =>
    setDestino({ ...destino, ...parte });
  return (
    <section
      className="overflow-hidden rounded-xl border bg-card"
      aria-label="Cómo recibir los documentos"
    >
      <div className="border-b px-5 py-4">
        <h2 className="font-semibold">
          1. ¿Cómo deseas recibir los documentos?
        </h2>
        <p className="text-sm text-muted-foreground">
          Elige si deseas descargar un archivo comprimido{" "}
          <span className="font-mono">.ZIP</span> o guardar directamente todas
          las carpetas y archivos sin comprimir en{" "}
          <strong className="text-foreground">SharePoint</strong>.
        </p>
      </div>
      <div
        className="grid gap-4 p-5 md:grid-cols-2"
        role="radiogroup"
        aria-label="Cómo recibir los documentos"
      >
        {(
          [
            ["zip", "Descargar paquete comprimido (.ZIP)", FolderArchive],
            ["sharepoint", "Guardar en SharePoint (sin comprimir)", Cloud],
          ] as const
        ).map(([id, texto, Icono]) => {
          const activo = destino.tipo === id;
          const azul = id === "sharepoint";
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={activo}
              onClick={() => cambiar({ tipo: id })}
              className={`flex items-center gap-4 rounded-xl border-2 px-4 py-5 text-left transition-colors ${activo ? (azul ? "border-[#0369A1] bg-[#F0F9FF]" : "border-primary bg-primary/5") : azul ? "bg-card hover:border-[#0369A1]/40" : "bg-card hover:border-primary/30"}`}
            >
              <span
                className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${activo ? (azul ? "bg-[#0369A1] text-white" : "bg-primary text-primary-foreground") : "bg-muted text-muted-foreground"}`}
              >
                <Icono className="size-5" aria-hidden />
              </span>
              <span className="flex-1 font-semibold">{texto}</span>
              {activo && (
                <span
                  className={`rounded px-2 py-0.5 text-[11px] font-semibold text-white ${azul ? "bg-[#0369A1]" : "bg-primary"}`}
                >
                  Seleccionado
                </span>
              )}
            </button>
          );
        })}
      </div>

      {destino.tipo === "sharepoint" && (
        <div
          className="mx-5 mb-5 space-y-3 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] p-4"
          aria-label="Destino en SharePoint"
        >
          <div className="grid gap-3 md:grid-cols-12">
            <div className="space-y-1 md:col-span-5">
              <label className="block text-[11px] font-bold text-[#0C4A6E]">
                Sitio / Biblioteca de SharePoint
              </label>
              <select
                aria-label="Sitio o biblioteca en SharePoint"
                className="h-9 w-full rounded-lg border border-[#7DD3FC] bg-white px-3 text-xs focus:border-[#0369A1] focus:outline-none"
                value={destino.sitio}
                onChange={(e) => cambiar({ sitio: e.target.value })}
              >
                {SITIOS_DE_SHAREPOINT.map((sitio) => (
                  <option key={sitio} value={sitio}>
                    {sitio}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1 md:col-span-4">
              <label className="block text-[11px] font-bold text-[#0C4A6E]">
                Carpeta raíz de esta entrega
              </label>
              <input
                aria-label="Carpeta raíz de esta entrega"
                className="h-9 w-full rounded-lg border border-[#7DD3FC] bg-white px-3 font-mono text-xs focus:border-[#0369A1] focus:outline-none"
                placeholder={propuesta}
                value={destino.raiz}
                onChange={(e) => cambiar({ raiz: e.target.value })}
              />
            </div>
            <div className="space-y-1 md:col-span-3">
              <label className="block text-[11px] font-bold text-[#0C4A6E]">
                Si ya existe el archivo
              </label>
              <select
                aria-label="Si ya existe el archivo"
                className="h-9 w-full rounded-lg border border-[#7DD3FC] bg-white px-3 text-xs focus:border-[#0369A1] focus:outline-none"
                value={destino.siYaExiste}
                onChange={(e) =>
                  cambiar({ siYaExiste: e.target.value as SiYaExiste })
                }
              >
                {SI_YA_EXISTE.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {destino.sitio === SITIO_OTRO && (
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-[#0C4A6E]">
                URL de la carpeta destino en SharePoint
              </label>
              <input
                aria-label="Dirección de la carpeta en SharePoint"
                className="h-9 w-full rounded-lg border border-[#7DD3FC] bg-white px-3 font-mono text-xs focus:border-[#0369A1] focus:outline-none"
                placeholder="https://…sharepoint.com/sites/…"
                value={destino.url}
                onChange={(e) => cambiar({ url: e.target.value })}
              />
            </div>
          )}
          {falta && (
            <p role="alert" className="text-sm text-amber-800">
              {falta}
            </p>
          )}
          <div className="flex items-center gap-2 border-t border-[#BAE6FD]/70 pt-1 text-[11px] text-[#0369A1]">
            <Folder className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">
              Ruta destino sin comprimir:{" "}
              <strong className="font-mono">
                {rutaEnSharepoint(destino, propuesta)}/
              </strong>
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
