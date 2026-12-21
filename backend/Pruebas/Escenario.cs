using Microsoft.AspNetCore.Hosting;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Mvc.Testing;

namespace ArchivoApi.Pruebas;

/// <summary>
/// Arranca la API entera sobre una COPIA de `datos/` en una carpeta temporal: cada prueba parte de los datos de
/// ejemplo y nunca toca `datos/` ni `datos-locales/` de verdad.
/// </summary>
public sealed class Escenario : IDisposable
{
    private readonly string _raiz;
    private readonly WebApplicationFactory<Program> _fabrica;
    public HttpClient Cliente { get; }

    /// <param name="estados">Opcional: (id de solicitud, estado) para partir de una solicitud en el estado que la prueba necesita.</param>
    public Escenario(params (string Id, string Estado)[] estados)
    {
        _raiz = Path.Combine(Path.GetTempPath(), "archivo-api-pruebas-" + Guid.NewGuid().ToString("N"));
        CopiarCarpeta(Path.Combine(CarpetaDelBackend(), "datos"), Path.Combine(_raiz, "datos"));
        // `datos/` real arranca sin solicitudes ni documentos; las pruebas ponen encima su propio ejemplo.
        CopiarCarpeta(Path.Combine(CarpetaDelBackend(), "Pruebas", "DatosDeEjemplo"), Path.Combine(_raiz, "datos"));
        if (estados.Length > 0)
        {
            var ruta = Path.Combine(_raiz, "datos", "solicitudes.json");
            var filas = JsonNode.Parse(File.ReadAllText(ruta))!.AsArray();
            foreach (var (id, estado) in estados) filas.First(f => f!.AsObject()["id"]!.GetValue<string>() == id)!.AsObject()["estado"] = estado;
            File.WriteAllText(ruta, filas.ToJsonString());
        }
        _fabrica = new WebApplicationFactory<Program>().WithWebHostBuilder(b => b.UseContentRoot(_raiz));
        Cliente = _fabrica.CreateClient();
    }

    /// <summary>La carpeta `backend/`, buscando hacia arriba desde donde corren las pruebas.</summary>
    private static string CarpetaDelBackend()
    {
        var d = new DirectoryInfo(AppContext.BaseDirectory);
        while (d is not null && !File.Exists(Path.Combine(d.FullName, "ArchivoApi.csproj"))) d = d.Parent;
        return d?.FullName ?? throw new InvalidOperationException("No se encontró backend/ArchivoApi.csproj");
    }

    private static void CopiarCarpeta(string origen, string destino)
    {
        Directory.CreateDirectory(destino);
        foreach (var f in Directory.GetFiles(origen)) File.Copy(f, Path.Combine(destino, Path.GetFileName(f)), overwrite: true);
    }

    /// <summary>Hace un pedido POST como esa persona. Devuelve el código y el texto de la respuesta.</summary>
    public async Task<Respuesta> Post(string ruta, string? usuario = null, object? cuerpo = null)
    {
        using var pedido = new HttpRequestMessage(HttpMethod.Post, ruta);
        if (usuario is not null) pedido.Headers.Add("X-Usuario", usuario);
        if (cuerpo is not null) pedido.Content = JsonContent.Create(cuerpo);
        using var r = await Cliente.SendAsync(pedido);
        return new Respuesta((int)r.StatusCode, await r.Content.ReadAsStringAsync());
    }

    public async Task<Respuesta> Get(string ruta)
    {
        using var r = await Cliente.GetAsync(ruta);
        return new Respuesta((int)r.StatusCode, await r.Content.ReadAsStringAsync());
    }

    public void Dispose()
    {
        Cliente.Dispose();
        _fabrica.Dispose();
        try { Directory.Delete(_raiz, recursive: true); } catch { /* una carpeta temporal que no se borra no es un fallo */ }
    }
}

public record Respuesta(int Codigo, string Texto)
{
    public JsonElement Json => JsonDocument.Parse(Texto).RootElement;
    public string? Mensaje => Json.TryGetProperty("mensaje", out var m) ? m.GetString() : null;
}
