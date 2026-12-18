using System.Text.Json;
using System.Text.RegularExpressions;

namespace ArchivoApi;

// Recolección física y observaciones de etapa.
// Copia frontend/src/servicios/mock/solicitudes.ts (`recibir` con recolección, `corregirRecoleccion`, `anotarObservacion`).
public partial class Flujo
{
    private static readonly string[] MotivosDeDemora = ["Documento deteriorado", "Caja mal etiquetada", "Faltan páginas", "Información incompleta", "Sistema caído", "Otro"];
    private static readonly string[] EtapasFisicas = ["recoleccion", "ingreso", "produccion", "calidad", "digitalizacion", "archivo"];
    private static readonly Dictionary<string, string> TitulosDeEtapa = new()
    {
        ["recoleccion"] = "Recolección", ["ingreso"] = "Ingreso", ["produccion"] = "Producción",
        ["calidad"] = "Control de Calidad", ["digitalizacion"] = "Digitalización", ["archivo"] = "Archivo",
    };

    private static bool FechaHoraValida(string? f) =>
        f is not null && Regex.IsMatch(f, @"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}") && DateTime.TryParse(f, out _);

    private static string SinZona(string f) => f.Length == 16 ? $"{f}:00" : f[..19];

    /// <summary>Valida lo que se anota al recibir lo físico y lo deja listo para guardar.</summary>
    private object AnotarRecoleccion(Recoleccion r)
    {
        if (!FechaHoraValida(r.FechaHora)) Rechazar("Escribe la fecha y la hora en que se recogieron los documentos.");
        if (almacen.Usuarios.Find(x => x.Id == r.RecolectadoPorId && x.Activo && EsOperativo(x)) is null)
            Rechazar("Elige quién recogió los documentos, entre las personas activas del equipo.");
        var observacion = string.IsNullOrWhiteSpace(r.Observacion) ? null : r.Observacion.Trim();
        if (observacion is { Length: > 500 }) Rechazar("La observación admite hasta 500 caracteres.");
        return new { fechaHora = SinZona(r.FechaHora!), recolectadoPorId = r.RecolectadoPorId, observacion };
    }

    /// <summary>Solo el Supervisor. La recolección anterior que no se guardó aparte se lee del historial («Recibió la solicitud»).</summary>
    public Solicitud CorregirRecoleccion(string id, string? usuarioId, string? fechaHora) => Aplicar(id, usuarioId, (s, u) =>
    {
        Exigir(EsSupervisor(u), "Solo el Supervisor corrige la fecha de recolección.");
        var sinRecoleccion = $"{s.CodigoGenerico}: no tiene una recolección que corregir.";
        if (s.Formato == "digital" || s.Estado is "enviada" or "cancelada") throw new ReglaNoCumplida(sinRecoleccion, StatusCodes.Status403Forbidden);
        if (!FechaHoraValida(fechaHora)) Rechazar("Escribe la fecha y la hora en que se recogieron los documentos.");

        string? anteriorFecha = null, recolector = null, observacion = null;
        if (s.Resto is not null && s.Resto.TryGetValue("recoleccion", out var rec) && rec.ValueKind == JsonValueKind.Object)
        {
            anteriorFecha = rec.GetProperty("fechaHora").GetString();
            recolector = rec.GetProperty("recolectadoPorId").GetString();
            observacion = rec.TryGetProperty("observacion", out var o) && o.ValueKind == JsonValueKind.String ? o.GetString() : null;
        }
        else if (almacen.Historial.Find(e => e.Entidad == "solicitud" && e.EntidadId == s.Id && e.Accion == "Recibió la solicitud") is { } recibida)
            (anteriorFecha, recolector) = (recibida.Fecha[..19], recibida.UsuarioId);
        if (anteriorFecha is null) throw new ReglaNoCumplida(sinRecoleccion, StatusCodes.Status403Forbidden);

        var nueva = SinZona(fechaHora!);
        if (nueva == anteriorFecha) return;
        s.Poner("recoleccion", new { fechaHora = nueva, recolectadoPorId = recolector, observacion });
        Anotar(s, u, "Corrigió la fecha de recolección", anteriorFecha, nueva);
    });

    /// <summary>Quien procesa la solicitud anota qué la demoró, en la etapa actual o en una por la que ya pasó.</summary>
    public Solicitud AnotarObservacion(string id, string? usuarioId, string? motivo, string? texto, string? etapa) => Aplicar(id, usuarioId, (s, u) =>
    {
        Exigir(EsOperativo(u), "Solo quien procesa la solicitud anota observaciones.");
        var actual = EtapaActual(s) ?? throw new ReglaNoCumplida($"{s.CodigoGenerico} no está en ninguna etapa.");
        var posibles = EtapasFisicas.Where(e => s.Formato != "digital" || e != "recoleccion").ToList();
        var recorridas = posibles.Take(posibles.IndexOf(actual) + 1).ToList();
        var elegida = string.IsNullOrWhiteSpace(etapa) ? actual : recorridas.Find(e => e == etapa);
        if (elegida is null) Rechazar("La solicitud todavía no pasó por esa etapa.");
        var m = (motivo ?? "").Trim();
        var t = (texto ?? "").Trim();
        if (!MotivosDeDemora.Contains(m)) Rechazar("Elige el motivo de la observación.");
        if (m == "Otro" && t.Length == 0) Rechazar("Explica qué pasó.");

        var anteriores = s.Resto is not null && s.Resto.TryGetValue("incidencias", out var lista) && lista.ValueKind == JsonValueKind.Array
            ? lista.Deserialize<List<Incidencia>>(new JsonSerializerOptions(JsonSerializerDefaults.Web)) ?? [] : [];
        anteriores.Add(new Incidencia($"{s.Id}-obs-{anteriores.Count + 1}", elegida!, m, t, u.Id, Ahora()));
        s.Poner("incidencias", anteriores);
        Anotar(s, u, "Anotó una observación", "", m);
    });

    /// <summary>La etapa del panel en la que está la solicitud; `null` si no está en ninguna (cancelada).</summary>
    private string? EtapaActual(Solicitud s) => s.Estado switch
    {
        "enviada" => s.Formato == "digital" ? "ingreso" : "recoleccion",
        "recibida" or "asignada" => "ingreso",
        "en_proceso" => "produccion",
        "en_calidad" => "calidad",
        "en_digitalizacion" => DocumentosDe(s).Any(d => d.Estado == "en_calidad") ? "calidad" : "digitalizacion",
        "completada" => "archivo",
        _ => null,
    };
}
