using System.Text.Json;
using System.Text.Json.Serialization;

namespace ArchivoApi;

// Mismos nombres que el frontend (frontend/src/modelo). Aquí solo se declaran los campos que las reglas usan;
// los demás se conservan tal cual en `Resto`, para no perder nada al guardar.

public class Solicitud
{
    private static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);

    public string Id { get; set; } = "";
    public string CodigoGenerico { get; set; } = "";
    public string Estado { get; set; } = "";
    public string Formato { get; set; } = "";
    public int CantidadDocumentos { get; set; }
    public string? ResponsableId { get; set; }
    public string? ResponsableDeProduccionId { get; set; }
    public bool Repartida { get; set; }
    public Verificacion? VerificacionDeCalidad { get; set; }
    public string? UbicacionTemporal { get; set; }

    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Resto { get; set; }

    public void Poner(string nombre, object? valor) => (Resto ??= [])[nombre] = JsonSerializer.SerializeToElement(valor, Web);
}

public record Verificacion(string PorId, string Fecha);

/// <summary>Lo que se puede guardar de un documento. Todo es opcional.</summary>
public record DatosDelDocumento(string? NivelSeguridad, string? Folio, string? Caja, string? Contenedor);

public class Documento
{
    private static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);

    public string Id { get; set; } = "";
    public string SolicitudId { get; set; } = "";
    public string Estado { get; set; } = "";

    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Resto { get; set; }

    /// <summary>Un dato de texto del documento, o `null` si no lo tiene.</summary>
    public string? Texto(string nombre) =>
        Resto is not null && Resto.TryGetValue(nombre, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    /// <summary>Un texto dentro de un grupo, como `cajasPorEtapa.trabajo`.</summary>
    public string? Anotado(string grupo, string clave) =>
        Resto is not null && Resto.TryGetValue(grupo, out var g) && g.ValueKind == JsonValueKind.Object
        && g.TryGetProperty(clave, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    public string? ValorDe(string campoId) => Anotado("valoresCampos", campoId);

    public bool TienePdf => Resto is not null && Resto.TryGetValue("pdf", out var p) && p.ValueKind == JsonValueKind.Object;

    public int? PaginasDelPdf => TienePdf && Resto!["pdf"].TryGetProperty("paginas", out var n) && n.ValueKind == JsonValueKind.Number ? n.GetInt32() : null;

    public void Poner(string nombre, object valor) => (Resto ??= [])[nombre] = JsonSerializer.SerializeToElement(valor, Web);

    public void Anotar(string grupo, string clave, string valor)
    {
        var actual = Resto is not null && Resto.TryGetValue(grupo, out var g) && g.ValueKind == JsonValueKind.Object
            ? g.Deserialize<Dictionary<string, string>>() ?? []
            : [];
        actual[clave] = valor;
        Poner(grupo, actual);
    }
}

public class TipoDocumental
{
    public string Id { get; set; } = "";
    public string Nombre { get; set; } = "";
    public string? Grupo { get; set; }
    public string? Clase { get; set; }
    public bool? RequiereDigitalizacion { get; set; }
    public List<CampoBaseDeTipo> CamposBase { get; set; } = [];
    public List<CampoDeTipo> Campos { get; set; } = [];
}

public record CampoBaseDeTipo(string Campo, bool Obligatorio, string? Etiqueta, bool Identificador);

public record CampoDeTipo(string CampoId, bool Obligatorio, bool Identificador);

public record Campo(string Id, string Nombre, string? TipoDato, List<string>? Opciones);

public record Gerencia(string Id, string Nombre, string? Sigla);

public record Proveedor(string Id, string Nombre, string? Empresa);

public record NuevoDocumento(string? TipoDocumentalId, string? Titulo, string? NivelSeguridad, Dictionary<string, string>? Campos, string? MotivoDuplicado);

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

/// <summary>Lo que se pide al crear una solicitud (Nueva entrega).</summary>
public record NuevaSolicitud(
    string? FechaRecepcion, string? GerenciaId, string? Solicitante, string? SolicitanteId, List<string>? TipoDocumentalIds,
    int CantidadDocumentos, string? Formato, string? NivelSeguridad, string? UbicacionTemporal, string? Observaciones);

/// <summary>Quién recogió los documentos físicos, cuándo (año-mes-díaThora:min) y una observación opcional.</summary>
public record Recoleccion(string? FechaHora, string? RecolectadoPorId, string? Observacion);

/// <summary>Una incidencia anotada en una etapa. Solo se agregan.</summary>
public record Incidencia(string Id, string Etapa, string Motivo, string Texto, string PorId, string Fecha);
