using Xunit;

namespace ArchivoApi.Pruebas;

/// <summary>Corregir la cantidad de documentos y cambiar la ubicación temporal.</summary>
public class AjustesPruebas : IDisposable
{
    private readonly Escenario _e = new();
    public void Dispose() => _e.Dispose();

    private const string Supervisor = "u-lucia";
    private const string Admin = "u-paola";
    private const string Auxiliar = "u-hever";
    private const string Usuario = "u-oscar";

    [Fact]
    public async Task El_Supervisor_y_el_Administrador_corrigen_la_cantidad_y_queda_en_el_historial()
    {
        var r = await _e.Post("/api/solicitudes/s-412/cantidad?cantidad=15", Supervisor);
        Assert.Equal(200, r.Codigo);
        Assert.Equal(15, (await _e.Get("/api/solicitudes/s-412")).Json.GetProperty("cantidadDocumentos").GetInt32());
        var ev = (await _e.Get("/api/historial/s-412")).Json.EnumerateArray().Single(x => x.GetProperty("accion").GetString() == "Corrigió la cantidad de documentos");
        Assert.Equal("14", ev.GetProperty("valorAnterior").GetString());
        Assert.Equal("15", ev.GetProperty("valorNuevo").GetString());

        Assert.Equal(200, (await _e.Post("/api/solicitudes/s-412/cantidad?cantidad=16", Admin)).Codigo);
    }

    [Fact]
    public async Task Auxiliar_y_Usuario_no_corrigen_la_cantidad()
    {
        var a = await _e.Post("/api/solicitudes/s-412/cantidad?cantidad=15", Auxiliar);
        Assert.Equal(403, a.Codigo);
        Assert.Equal("Solo el Supervisor corrige la cantidad de documentos.", a.Mensaje);
        Assert.Equal(403, (await _e.Post("/api/solicitudes/s-412/cantidad?cantidad=15", Usuario)).Codigo);
        Assert.Equal(14, (await _e.Get("/api/solicitudes/s-412")).Json.GetProperty("cantidadDocumentos").GetInt32());
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-3)]
    [InlineData(5001)]
    public async Task La_cantidad_debe_estar_entre_1_y_5000(int cantidad)
    {
        var r = await _e.Post($"/api/solicitudes/s-412/cantidad?cantidad={cantidad}", Supervisor);
        Assert.Equal(400, r.Codigo);
        Assert.Equal("La cantidad de documentos es un número entero entre 1 y 5000.", r.Mensaje);
    }

    [Fact]
    public async Task No_se_cambia_la_cantidad_de_lo_completado_ni_de_lo_cancelado()
    {
        Assert.Equal(403, (await _e.Post("/api/solicitudes/s-380/cantidad?cantidad=5", Supervisor)).Codigo);
        Assert.Equal(403, (await _e.Post("/api/solicitudes/s-404/cantidad?cantidad=5", Supervisor)).Codigo);
    }

    [Fact]
    public async Task Poner_la_misma_cantidad_no_anota_nada()
    {
        var antes = (await _e.Get("/api/historial/s-412")).Json.GetArrayLength();
        Assert.Equal(200, (await _e.Post("/api/solicitudes/s-412/cantidad?cantidad=14", Supervisor)).Codigo);
        Assert.Equal(antes, (await _e.Get("/api/historial/s-412")).Json.GetArrayLength());
    }

    [Fact]
    public async Task Con_la_cantidad_corregida_se_puede_terminar_el_ingreso()
    {
        // s-405: declara 12 y tiene 5. Al corregirla a 5, ya cumple la cantidad exacta.
        Assert.Equal(409, (await _e.Post("/api/solicitudes/s-405/enviar-a-calidad", Supervisor)).Codigo);
        await _e.Post("/api/solicitudes/s-405/cantidad?cantidad=5", Supervisor);
        var r = await _e.Post("/api/solicitudes/s-405/enviar-a-calidad", Supervisor);
        Assert.DoesNotContain("5 de", r.Mensaje ?? "");
    }

    [Fact]
    public async Task El_equipo_cambia_la_ubicacion_y_queda_en_el_historial()
    {
        var r = await _e.Post("/api/solicitudes/s-412/ubicacion?ubicacion=%20Vag%C3%B3n%205%20", Auxiliar);
        Assert.Equal(200, r.Codigo);
        Assert.Equal("Vagón 5", (await _e.Get("/api/solicitudes/s-412")).Json.GetProperty("ubicacionTemporal").GetString());
        var ev = (await _e.Get("/api/historial/s-412")).Json.EnumerateArray().Single(x => x.GetProperty("accion").GetString() == "Cambió la ubicación temporal");
        Assert.Equal("Vagón 2", ev.GetProperty("valorAnterior").GetString());
    }

    [Fact]
    public async Task La_ubicacion_no_puede_quedar_vacia_ni_cambiarla_un_Usuario()
    {
        var vacia = await _e.Post("/api/solicitudes/s-412/ubicacion?ubicacion=%20", Supervisor);
        Assert.Equal(400, vacia.Codigo);
        Assert.Equal("Indica la nueva ubicación temporal.", vacia.Mensaje);
        Assert.Equal(403, (await _e.Post("/api/solicitudes/s-412/ubicacion?ubicacion=X", Usuario)).Codigo);
        Assert.Equal("Vagón 2", (await _e.Get("/api/solicitudes/s-412")).Json.GetProperty("ubicacionTemporal").GetString());
    }

    [Fact]
    public async Task No_se_cambia_la_ubicacion_de_lo_que_ya_paso_de_Produccion()
    {
        Assert.Equal(409, (await _e.Post("/api/solicitudes/s-401/ubicacion?ubicacion=X", Supervisor)).Codigo);
        Assert.Equal(409, (await _e.Post("/api/solicitudes/s-380/ubicacion?ubicacion=X", Supervisor)).Codigo);
        Assert.Equal(409, (await _e.Post("/api/solicitudes/s-404/ubicacion?ubicacion=X", Supervisor)).Codigo);
    }
}
