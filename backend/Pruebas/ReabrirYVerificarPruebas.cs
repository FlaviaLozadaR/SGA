using Xunit;

namespace ArchivoApi.Pruebas;

/// <summary>Reabrir el registro desde Digitalización y quitar la verificación de Calidad.</summary>
public class ReabrirYVerificarPruebas : IDisposable
{
    private readonly Escenario _e = new(("s-390", "en_calidad"));
    public void Dispose() => _e.Dispose();

    private const string Supervisor = "u-lucia";
    private const string Auxiliar = "u-hever";
    private const string Usuario = "u-oscar";

    private async Task<string> Estado(string id) => (await _e.Get($"/api/solicitudes/{id}")).Json.GetProperty("estado").GetString()!;

    // ---- Reabrir el registro

    [Fact]
    public async Task Una_solicitud_en_digitalizacion_vuelve_a_Produccion_y_queda_en_el_historial()
    {
        var r = await _e.Post("/api/solicitudes/s-401/reabrir-registro", Supervisor);
        Assert.Equal(200, r.Codigo);
        Assert.Equal("en_proceso", await Estado("s-401"));
        var ev = (await _e.Get("/api/historial/s-401")).Json.EnumerateArray().Single(x => x.GetProperty("accion").GetString() == "Reabrió el registro");
        Assert.Equal("en_digitalizacion", ev.GetProperty("valorAnterior").GetString());
        Assert.Equal("en_proceso", ev.GetProperty("valorNuevo").GetString());
    }

    [Fact]
    public async Task El_Auxiliar_tambien_reabre_pero_el_Usuario_no()
    {
        Assert.Equal(403, (await _e.Post("/api/solicitudes/s-401/reabrir-registro", Usuario)).Codigo);
        Assert.Equal("en_digitalizacion", await Estado("s-401"));
        Assert.Equal(200, (await _e.Post("/api/solicitudes/s-401/reabrir-registro", Auxiliar)).Codigo);
    }

    [Theory]
    [InlineData("s-380")] // completada
    [InlineData("s-405")] // en Producción
    [InlineData("s-412")] // recibida
    [InlineData("s-404")] // cancelada
    public async Task Solo_se_reabre_lo_que_esta_en_digitalizacion(string id)
    {
        var estado = await Estado(id);
        var r = await _e.Post($"/api/solicitudes/{id}/reabrir-registro", Supervisor);
        Assert.Equal(409, r.Codigo);
        Assert.Contains("digitalización", r.Mensaje);
        Assert.Equal(estado, await Estado(id));
    }

    [Fact]
    public async Task Despues_de_reabrir_se_puede_volver_a_enviar_a_Calidad_sin_perder_lo_registrado()
    {
        await _e.Post("/api/solicitudes/s-401/reabrir-registro", Supervisor);
        var docs = (await _e.Get("/api/documentos?solicitudId=s-401")).Json;
        Assert.Equal(10, docs.GetArrayLength());
        var r = await _e.Post("/api/solicitudes/s-401/enviar-a-calidad", Supervisor);
        // No debe rechazarla por la cantidad: los 10 documentos siguen registrados.
        Assert.DoesNotContain("de 10 documentos", r.Mensaje ?? "");
    }

    // ---- Verificación de Calidad

    [Fact]
    public async Task El_Supervisor_verifica_y_despues_quita_la_verificacion()
    {
        Assert.Equal(200, (await _e.Post("/api/solicitudes/s-390/verificar", Supervisor)).Codigo);
        Assert.Equal(Supervisor, (await _e.Get("/api/solicitudes/s-390")).Json.GetProperty("verificacionDeCalidad").GetProperty("porId").GetString());

        Assert.Equal(200, (await _e.Post("/api/solicitudes/s-390/verificar?conforme=false", Supervisor)).Codigo);
        var s = (await _e.Get("/api/solicitudes/s-390")).Json;
        Assert.True(!s.TryGetProperty("verificacionDeCalidad", out var v) || v.ValueKind == System.Text.Json.JsonValueKind.Null);

        var acciones = (await _e.Get("/api/historial/s-390")).Json.EnumerateArray().Select(x => x.GetProperty("accion").GetString()).ToList();
        Assert.Contains("Verificó la solicitud en Control de Calidad", acciones);
        Assert.Contains("Quitó la verificación de Control de Calidad", acciones);
    }

    [Fact]
    public async Task Verificar_dos_veces_o_quitar_lo_que_no_esta_verificado_no_anota_nada()
    {
        var antes = (await _e.Get("/api/historial/s-390")).Json.GetArrayLength();
        Assert.Equal(200, (await _e.Post("/api/solicitudes/s-390/verificar?conforme=false", Supervisor)).Codigo);
        Assert.Equal(antes, (await _e.Get("/api/historial/s-390")).Json.GetArrayLength());

        await _e.Post("/api/solicitudes/s-390/verificar", Supervisor);
        var tras = (await _e.Get("/api/historial/s-390")).Json.GetArrayLength();
        await _e.Post("/api/solicitudes/s-390/verificar", Supervisor);
        Assert.Equal(tras, (await _e.Get("/api/historial/s-390")).Json.GetArrayLength());
    }

    [Fact]
    public async Task Solo_los_Supervisores_quitan_la_verificacion()
    {
        await _e.Post("/api/solicitudes/s-390/verificar", Supervisor);
        var r = await _e.Post("/api/solicitudes/s-390/verificar?conforme=false", Auxiliar);
        Assert.Equal(403, r.Codigo);
        Assert.NotNull((await _e.Get("/api/solicitudes/s-390")).Json.GetProperty("verificacionDeCalidad").GetProperty("porId").GetString());
    }

    [Fact]
    public async Task Sin_verificacion_no_se_envia_a_digitalizacion()
    {
        await _e.Post("/api/solicitudes/s-390/verificar", Supervisor);
        await _e.Post("/api/solicitudes/s-390/verificar?conforme=false", Supervisor);
        var r = await _e.Post("/api/solicitudes/s-390/enviar-a-digitalizacion?responsableId=u-marco", Supervisor);
        Assert.Equal(409, r.Codigo);
    }
}

public class ArranqueDesdeCeroPruebas
{
    [Fact]
    public void Los_datos_reales_arrancan_sin_solicitudes_ni_documentos_pero_con_personas()
    {
        var origen = new DirectoryInfo(AppContext.BaseDirectory);
        while (origen is not null && !File.Exists(Path.Combine(origen.FullName, "ArchivoApi.csproj"))) origen = origen.Parent;
        var datos = Path.Combine(origen!.FullName, "datos");
        foreach (var vacio in new[] { "solicitudes", "documentos", "historial" })
            Assert.Equal("[]", File.ReadAllText(Path.Combine(datos, vacio + ".json")).Trim());
        Assert.True(File.ReadAllText(Path.Combine(datos, "usuarios.json")).Length > 100);
        Assert.True(File.ReadAllText(Path.Combine(datos, "tipos.json")).Length > 100);
    }
}
