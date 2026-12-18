using System.Text.RegularExpressions;

namespace ArchivoApi;

// Crear y cancelar una solicitud. Copia frontend/src/servicios/mock/solicitudes.ts (`crear` y `cancelar`)
// y las reglas de frontend/src/modelo/solicitud.ts.
public partial class Flujo
{
    private static readonly string[] FormatosValidos = ["fisico", "digital", "mixto"];
    private static readonly string[] EstadosQueSeCancelan = ["enviada", "recibida", "asignada", "en_proceso"];

    private static bool PideDocumentos(Usuario u) => u.Roles.Contains("gestor") || u.Roles.Contains("usuario");

    /// <summary>Quien pide empieza en «enviada»; el equipo crea lo físico en «enviada» (Recolección) y lo digital ya «recibida».</summary>
    private static string? EstadoInicial(Usuario u, string formato)
    {
        if (PideDocumentos(u)) return "enviada";
        if (!EsDelFlujo(u)) return null;
        return formato == "fisico" ? "enviada" : "recibida";
    }

    public Solicitud Crear(string? usuarioId, NuevaSolicitud nueva)
    {
        lock (almacen.Candado)
        {
            var u = Usuario(usuarioId);
            var formato = nueva.Formato ?? "";
            var estado = EstadoInicial(u, formato) ?? throw new ReglaNoCumplida("Este rol no puede crear solicitudes.", StatusCodes.Status403Forbidden);
            if (!FormatosValidos.Contains(formato)) Rechazar("Indica si los documentos son físicos, digitales o mixtos.");
            if (!almacen.Gerencias.Any(g => g.Id == nueva.GerenciaId)) Rechazar("La gerencia indicada no existe.");
            if (nueva.CantidadDocumentos < 1) Rechazar("La cantidad de documentos debe ser un número entero mayor que cero.");
            if (nueva.FechaRecepcion is null || !Regex.IsMatch(nueva.FechaRecepcion, @"^\d{4}-\d{2}-\d{2}$") || !DateOnly.TryParse(nueva.FechaRecepcion, out _))
                Rechazar("Escribe la fecha de recepción (año-mes-día).");
            if (!PideDocumentos(u) && formato != "digital" && string.IsNullOrWhiteSpace(nueva.UbicacionTemporal))
                Rechazar("Indica en qué vagón quedan los documentos físicos.");

            var anio = nueva.FechaRecepcion![..4];
            var solicitud = new Solicitud
            {
                Id = $"s-{almacen.Solicitudes.Select(s => int.TryParse(s.Id.AsSpan(2), out var n) ? n : 0).DefaultIfEmpty(0).Max() + 1}",
                CodigoGenerico = SiguienteCodigo(anio),
                Estado = estado,
                Formato = formato,
                CantidadDocumentos = nueva.CantidadDocumentos,
                UbicacionTemporal = string.IsNullOrWhiteSpace(nueva.UbicacionTemporal) ? null : nueva.UbicacionTemporal.Trim(),
            };
            solicitud.Poner("fechaRecepcion", nueva.FechaRecepcion);
            solicitud.Poner("gerenciaId", nueva.GerenciaId);
            solicitud.Poner("solicitante", nueva.Solicitante ?? u.Nombre);
            solicitud.Poner("solicitanteId", nueva.SolicitanteId ?? (PideDocumentos(u) ? u.Id : null));
            solicitud.Poner("tipoDocumentalIds", nueva.TipoDocumentalIds ?? []);
            solicitud.Poner("nivelSeguridad", nueva.NivelSeguridad ?? "corporativa");
            solicitud.Poner("observaciones", nueva.Observaciones?.Trim());
            solicitud.Poner("motivoCancelacion", null);
            almacen.Solicitudes.Insert(0, solicitud);
            Anotar(solicitud, u, "Creó la solicitud", "", estado);
            almacen.Guardar();
            return solicitud;
        }
    }

    private string SiguienteCodigo(string anio)
    {
        var mayor = almacen.Solicitudes
            .Select(s => Regex.Match(s.CodigoGenerico, @"^(?:SOL-)?(\d{4})-(\d{4})$"))
            .Where(m => m.Success && m.Groups[1].Value == anio)
            .Select(m => int.Parse(m.Groups[2].Value))
            .DefaultIfEmpty(0).Max();
        return $"{anio}-{mayor + 1:D4}";
    }

    /// <summary>
    /// Se cancela antes de que termine el registro. Con documentos registrados solo si todos siguen en borrador:
    /// esos borradores se anulan con ella (no se borran).
    /// </summary>
    public Solicitud Cancelar(string id, string? usuarioId, string? motivo) => Aplicar(id, usuarioId, (s, u) =>
    {
        var propia = PideDocumentos(u) && s.Resto?.GetValueOrDefault("solicitanteId") is { ValueKind: System.Text.Json.JsonValueKind.String } sol && sol.GetString() == u.Id && s.Estado == "enviada";
        if (!EsDelFlujo(u) && !propia) throw new ReglaNoCumplida($"{s.CodigoGenerico}: Tu rol no permite hacer esta acción en esta solicitud.", StatusCodes.Status403Forbidden);
        if (!EstadosQueSeCancelan.Contains(s.Estado)) throw new ReglaNoCumplida($"{s.CodigoGenerico}: Solo se puede cancelar antes de que termine el registro.");
        var limpio = (motivo ?? "").Trim();
        if (limpio.Length == 0) Rechazar("Escribe el motivo de la cancelación.");
        var vigentes = DocumentosDe(s);
        if (vigentes.Any(d => d.Estado != "borrador"))
            throw new ReglaNoCumplida("No se puede cancelar: ya hay documentos registrados en esta solicitud. Solo se cancela si todos siguen como borrador.");
        foreach (var d in vigentes)
        {
            d.Estado = "anulado";
            almacen.Historial.Add(new Evento($"h-api-{Guid.NewGuid():N}", "documento", d.Id, u.Id, Ahora(), "Anuló el borrador porque se canceló la solicitud", "borrador", "anulado"));
        }
        var anterior = s.Estado;
        s.Estado = "cancelada";
        s.Poner("motivoCancelacion", limpio);
        Anotar(s, u, "Canceló la solicitud", anterior, "cancelada");
    });
}
