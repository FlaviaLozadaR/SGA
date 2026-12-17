using System.Text.Json;
using System.Text.Json.Serialization;

namespace ArchivoApi;

// Mismos nombres que el frontend (frontend/src/modelo). Aquí solo se declaran los campos que las reglas usan;
// los demás se conservan tal cual en `Resto`, para no perder nada al guardar.

public class Solicitud
{
    public string Id { get; set; } = "";
    public string CodigoGenerico { get; set; } = "";
    public string Estado { get; set; } = "";
    public string Formato { get; set; } = "";
    public int CantidadDocumentos { get; set; }
    public string? ResponsableId { get; set; }
    public string? ResponsableDeProduccionId { get; set; }
    public bool Repartida { get; set; }
    public Verificacion? VerificacionDeCalidad { get; set; }

    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Resto { get; set; }
}

public record Verificacion(string PorId, string Fecha);

public class Documento
{
    public string Id { get; set; } = "";
    public string SolicitudId { get; set; } = "";
    public string Estado { get; set; } = "";

    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Resto { get; set; }
}

public class Usuario
{
    public string Id { get; set; } = "";
    public string Nombre { get; set; } = "";
    public List<string> Roles { get; set; } = [];
    public bool Activo { get; set; }

    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Resto { get; set; }
}

public record Evento(string Id, string Entidad, string EntidadId, string UsuarioId, string Fecha, string Accion, string? ValorAnterior, string? ValorNuevo);
