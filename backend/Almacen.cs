using System.Text.Encodings.Web;
using System.Text.Json;

namespace ArchivoApi;

/// <summary>
/// Los datos en archivos JSON. `datos/` trae los de ejemplo y no se modifica; los cambios se guardan en
/// `datos-locales/`. Para usar una base de datos, se reemplaza esta clase.
/// </summary>
public class Almacen
{
    private static readonly JsonSerializerOptions Opciones = new(JsonSerializerDefaults.Web)
    {
        WriteIndented = true,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };

    private readonly string _ejemplo;
    private readonly string _locales;

    /// <summary>Toda lectura o escritura se hace con este candado: dos pedidos a la vez no se pisan.</summary>
    public Lock Candado { get; } = new();

    public List<Solicitud> Solicitudes { get; private set; } = [];
    public List<Documento> Documentos { get; private set; } = [];
    public List<Usuario> Usuarios { get; private set; } = [];
    public List<Evento> Historial { get; private set; } = [];
    public List<TipoDocumental> Tipos { get; private set; } = [];
    public List<Campo> Campos { get; private set; } = [];
    public List<Proveedor> Proveedores { get; private set; } = [];
    public List<Gerencia> Gerencias { get; private set; } = [];

    public Almacen(IWebHostEnvironment entorno)
    {
        _ejemplo = Path.Combine(entorno.ContentRootPath, "datos");
        _locales = Path.Combine(entorno.ContentRootPath, "datos-locales");
        Cargar();
    }

    private void Cargar()
    {
        Solicitudes = Leer<Solicitud>("solicitudes");
        Documentos = Leer<Documento>("documentos");
        Usuarios = Leer<Usuario>("usuarios");
        Historial = Leer<Evento>("historial");
        Tipos = Leer<TipoDocumental>("tipos");
        Campos = Leer<Campo>("campos");
        Proveedores = Leer<Proveedor>("proveedores");
        Gerencias = Leer<Gerencia>("gerencias");
    }

    private List<T> Leer<T>(string tabla)
    {
        var local = Path.Combine(_locales, $"{tabla}.json");
        var ruta = File.Exists(local) ? local : Path.Combine(_ejemplo, $"{tabla}.json");
        return JsonSerializer.Deserialize<List<T>>(File.ReadAllText(ruta), Opciones) ?? [];
    }

    public void Guardar()
    {
        Directory.CreateDirectory(_locales);
        Escribir("solicitudes", Solicitudes);
        Escribir("documentos", Documentos);
        Escribir("historial", Historial);
    }

    private void Escribir<T>(string tabla, List<T> filas) =>
        File.WriteAllText(Path.Combine(_locales, $"{tabla}.json"), JsonSerializer.Serialize(filas, Opciones));

    public void Restablecer()
    {
        if (Directory.Exists(_locales)) Directory.Delete(_locales, recursive: true);
        Cargar();
    }
}
