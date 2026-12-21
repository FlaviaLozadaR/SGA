namespace ArchivoApi;

// Correcciones de una solicitud ya creada: la cantidad de documentos y la ubicación temporal.
// Copia frontend/src/servicios/mock/solicitudes.ts (`corregirCantidad` y `cambiarUbicacion`).
public partial class Flujo
{
    private static readonly string[] EstadosConUbicacion = ["enviada", "recibida", "asignada", "en_proceso"];

    /// <summary>Solo el Supervisor (y el Administrador). Queda en el historial; sin cambio, no se anota nada.</summary>
    public Solicitud CorregirCantidad(string id, string? usuarioId, int cantidad) => Aplicar(id, usuarioId, (s, u) =>
    {
        Exigir(EsSupervisor(u), "Solo el Supervisor corrige la cantidad de documentos.");
        if (s.Estado is "cancelada" or "completada") throw new ReglaNoCumplida($"{s.CodigoGenerico}: ya no se cambia su cantidad de documentos.", StatusCodes.Status403Forbidden);
        if (cantidad is < 1 or > 5000) Rechazar("La cantidad de documentos es un número entero entre 1 y 5000.");
        if (cantidad == s.CantidadDocumentos) return;
        var anterior = s.CantidadDocumentos;
        s.CantidadDocumentos = cantidad;
        Anotar(s, u, "Corrigió la cantidad de documentos", anterior.ToString(), cantidad.ToString());
    });

    /// <summary>El equipo de archivo cambia dónde están los documentos físicos mientras la solicitud no pasa de Producción.</summary>
    public Solicitud CambiarUbicacion(string id, string? usuarioId, string? ubicacion) => Aplicar(id, usuarioId, (s, u) =>
    {
        Exigir(EsDelFlujo(u), $"{s.CodigoGenerico}: Tu rol no permite hacer esta acción en esta solicitud.");
        if (!EstadosConUbicacion.Contains(s.Estado)) throw new ReglaNoCumplida($"{s.CodigoGenerico}: No se cambia la ubicación de una solicitud en digitalización, completada o cancelada.");
        var nueva = (ubicacion ?? "").Trim();
        if (nueva.Length == 0) Rechazar("Indica la nueva ubicación temporal.");
        if (s.UbicacionTemporal == nueva) return;
        var anterior = s.UbicacionTemporal ?? "";
        s.UbicacionTemporal = nueva;
        Anotar(s, u, "Cambió la ubicación temporal", anterior, nueva);
    });

    /// <summary>Digitalización → Producción: se vuelve a abrir el registro. Lo hace el equipo de archivo; una completada ya no se reabre.</summary>
    public Solicitud ReabrirRegistro(string id, string? usuarioId) => Aplicar(id, usuarioId, (s, u) =>
    {
        Exigir(EsDelFlujo(u), $"{s.CodigoGenerico}: Tu rol no permite hacer esta acción en esta solicitud.");
        ExigirEstado(s, $"{s.CodigoGenerico}: Solo se puede reabrir el registro de una solicitud que está en digitalización: si ya está completada, no se reabre.", "en_digitalizacion");
        Cambiar(s, u, "en_proceso", "Reabrió el registro");
    });
}
