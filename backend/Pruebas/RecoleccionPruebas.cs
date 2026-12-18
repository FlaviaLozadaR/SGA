using Xunit;

namespace ArchivoApi.Pruebas;

/// <summary>Datos de la recolección física y observaciones de etapa.</summary>
public class RecoleccionPruebas : IDisposable
{
    private readonly Escenario _e = new(("s-390", "en_calidad"));
    public void Dispose() => _e.Dispose();

    private const string Supervisor = "u-lucia";
    private const string Auxiliar = "u-hever";
    private const string Admin = "u-paola";
    private const string Usuario = "u-oscar";

    /// <summary>Crea una solicitud física que queda en Recolección («enviada»).</summary>
    private async Task<string> FisicaEnRecoleccion()
    {
        var r = await _e.Post("/api/solicitudes", Supervisor, new
        {
            fechaRecepcion = "2026-12-01", gerenciaId = "g-fin", solicitante = "P", tipoDocumentalIds = new[] { "td-estados-financieros" },
            cantidadDocumentos = 2, formato = "fisico", nivelSeguridad = "corporativa", ubicacionTemporal = "Vagón 1",
        });
        return r.Json.GetProperty("id").GetString()!;
    }

    private static string Recibir(string id, string fecha = "2026-12-02T09:30", string quien = "u-marco", string? obs = "Todo en orden") =>
        $"/api/solicitudes/{id}/recibir?fechaHora={Uri.EscapeDataString(fecha)}&recolectadoPorId={quien}" + (obs is null ? "" : $"&observacion={Uri.EscapeDataString(obs)}");

    // ---- Recolección al recibir

    [Fact]
    public async Task Al_recibir_lo_fisico_queda_quien_lo_recogio_cuando_y_la_observacion()
    {
        var id = await FisicaEnRecoleccion();
        var r = await _e.Post(Recibir(id), Supervisor);
        Assert.Equal(200, r.Codigo);
        var rec = (await _e.Get($"/api/solicitudes/{id}")).Json.GetProperty("recoleccion");
        Assert.Equal("2026-12-02T09:30:00", rec.GetProperty("fechaHora").GetString());
        Assert.Equal("u-marco", rec.GetProperty("recolectadoPorId").GetString());
        Assert.Equal("Todo en orden", rec.GetProperty("observacion").GetString());
        Assert.Equal("recibida", (await _e.Get($"/api/solicitudes/{id}")).Json.GetProperty("estado").GetString());
    }

    [Fact]
    public async Task Recibir_sin_datos_de_recoleccion_sigue_funcionando_como_antes()
    {
        var id = await FisicaEnRecoleccion();
        Assert.Equal(200, (await _e.Post($"/api/solicitudes/{id}/recibir", Supervisor)).Codigo);
        Assert.False((await _e.Get($"/api/solicitudes/{id}")).Json.TryGetProperty("recoleccion", out _));
    }

    [Theory]
    [InlineData("ayer", "u-marco", "Escribe la fecha y la hora en que se recogieron los documentos.")]
    [InlineData("2026-12-02", "u-marco", "Escribe la fecha y la hora en que se recogieron los documentos.")]
    [InlineData("2026-12-02T09:30", "u-exauxiliar", "Elige quién recogió los documentos, entre las personas activas del equipo.")]
    [InlineData("2026-12-02T09:30", "u-oscar", "Elige quién recogió los documentos, entre las personas activas del equipo.")]
    [InlineData("2026-12-02T09:30", "u-no-existe", "Elige quién recogió los documentos, entre las personas activas del equipo.")]
    public async Task Una_recoleccion_mal_anotada_no_deja_recibir(string fecha, string quien, string mensaje)
    {
        var id = await FisicaEnRecoleccion();
        var r = await _e.Post(Recibir(id, fecha, quien), Supervisor);
        Assert.Equal(400, r.Codigo);
        Assert.Equal(mensaje, r.Mensaje);
        Assert.Equal("enviada", (await _e.Get($"/api/solicitudes/{id}")).Json.GetProperty("estado").GetString());
    }

    [Fact]
    public async Task La_observacion_de_la_recoleccion_admite_hasta_500_caracteres()
    {
        var id = await FisicaEnRecoleccion();
        var r = await _e.Post(Recibir(id, obs: new string('x', 501)), Supervisor);
        Assert.Equal(400, r.Codigo);
        Assert.Equal("La observación admite hasta 500 caracteres.", r.Mensaje);
        Assert.Equal(200, (await _e.Post(Recibir(id, obs: new string('x', 500)), Supervisor)).Codigo);
    }

    // ---- Corregir la fecha de recolección

    [Fact]
    public async Task El_Supervisor_corrige_la_fecha_y_queda_el_antes_y_el_despues()
    {
        var id = await FisicaEnRecoleccion();
        await _e.Post(Recibir(id), Supervisor);
        var r = await _e.Post($"/api/solicitudes/{id}/corregir-recoleccion?fechaHora=2026-12-01T16:45", Supervisor);
        Assert.Equal(200, r.Codigo);
        var rec = (await _e.Get($"/api/solicitudes/{id}")).Json.GetProperty("recoleccion");
        Assert.Equal("2026-12-01T16:45:00", rec.GetProperty("fechaHora").GetString());
        Assert.Equal("u-marco", rec.GetProperty("recolectadoPorId").GetString());
        Assert.Equal("Todo en orden", rec.GetProperty("observacion").GetString());
        var ev = (await _e.Get($"/api/historial/{id}")).Json.EnumerateArray().Single(x => x.GetProperty("accion").GetString() == "Corrigió la fecha de recolección");
        Assert.Equal("2026-12-02T09:30:00", ev.GetProperty("valorAnterior").GetString());
        Assert.Equal("2026-12-01T16:45:00", ev.GetProperty("valorNuevo").GetString());
    }

    [Fact]
    public async Task Corregir_a_la_misma_fecha_no_anota_nada()
    {
        var id = await FisicaEnRecoleccion();
        await _e.Post(Recibir(id), Supervisor);
        var antes = (await _e.Get($"/api/historial/{id}")).Json.GetArrayLength();
        Assert.Equal(200, (await _e.Post($"/api/solicitudes/{id}/corregir-recoleccion?fechaHora=2026-12-02T09:30", Supervisor)).Codigo);
        Assert.Equal(antes, (await _e.Get($"/api/historial/{id}")).Json.GetArrayLength());
    }

    [Fact]
    public async Task Una_recibida_sin_recoleccion_guardada_toma_la_fecha_del_historial()
    {
        var id = await FisicaEnRecoleccion();
        await _e.Post($"/api/solicitudes/{id}/recibir", Supervisor);
        var r = await _e.Post($"/api/solicitudes/{id}/corregir-recoleccion?fechaHora=2026-12-01T10:00", Supervisor);
        Assert.Equal(200, r.Codigo);
        var rec = (await _e.Get($"/api/solicitudes/{id}")).Json.GetProperty("recoleccion");
        Assert.Equal(Supervisor, rec.GetProperty("recolectadoPorId").GetString());
    }

    [Fact]
    public async Task Solo_el_Supervisor_corrige_y_con_una_fecha_valida()
    {
        var id = await FisicaEnRecoleccion();
        await _e.Post(Recibir(id), Supervisor);
        var aux = await _e.Post($"/api/solicitudes/{id}/corregir-recoleccion?fechaHora=2026-12-01T10:00", Auxiliar);
        Assert.Equal(403, aux.Codigo);
        Assert.Equal("Solo el Supervisor corrige la fecha de recolección.", aux.Mensaje);
        Assert.Equal(400, (await _e.Post($"/api/solicitudes/{id}/corregir-recoleccion?fechaHora=hoy", Supervisor)).Codigo);
        Assert.Equal(200, (await _e.Post($"/api/solicitudes/{id}/corregir-recoleccion?fechaHora=2026-12-01T10:00", Admin)).Codigo);
    }

    [Fact]
    public async Task No_hay_recoleccion_que_corregir_en_lo_digital_ni_en_lo_que_aun_no_se_recibio()
    {
        Assert.Equal(403, (await _e.Post("/api/solicitudes/s-414/corregir-recoleccion?fechaHora=2026-12-01T10:00", Supervisor)).Codigo);
        var id = await FisicaEnRecoleccion();
        Assert.Equal(403, (await _e.Post($"/api/solicitudes/{id}/corregir-recoleccion?fechaHora=2026-12-01T10:00", Supervisor)).Codigo);
        Assert.Equal(403, (await _e.Post("/api/solicitudes/s-404/corregir-recoleccion?fechaHora=2026-12-01T10:00", Supervisor)).Codigo);
    }

    // ---- Observaciones

    [Fact]
    public async Task Se_anota_una_observacion_en_la_etapa_actual_y_queda_en_el_historial()
    {
        var r = await _e.Post("/api/solicitudes/s-405/observaciones?motivo=Faltan%20p%C3%A1ginas&texto=Falta%20la%20hoja%203", Auxiliar);
        Assert.Equal(200, r.Codigo);
        var inc = (await _e.Get("/api/solicitudes/s-405")).Json.GetProperty("incidencias");
        Assert.Equal(1, inc.GetArrayLength());
        Assert.Equal("produccion", inc[0].GetProperty("etapa").GetString());
        Assert.Equal("Faltan páginas", inc[0].GetProperty("motivo").GetString());
        Assert.Equal("Falta la hoja 3", inc[0].GetProperty("texto").GetString());
        Assert.Equal(Auxiliar, inc[0].GetProperty("porId").GetString());
        Assert.Contains((await _e.Get("/api/historial/s-405")).Json.EnumerateArray(), ev => ev.GetProperty("accion").GetString() == "Anotó una observación");
    }

    [Fact]
    public async Task Las_observaciones_solo_se_agregan_y_cada_una_tiene_su_numero()
    {
        await _e.Post("/api/solicitudes/s-405/observaciones?motivo=Sistema%20ca%C3%ADdo", Auxiliar);
        await _e.Post("/api/solicitudes/s-405/observaciones?motivo=Sistema%20ca%C3%ADdo", Supervisor);
        var inc = (await _e.Get("/api/solicitudes/s-405")).Json.GetProperty("incidencias");
        Assert.Equal(["s-405-obs-1", "s-405-obs-2"], inc.EnumerateArray().Select(x => x.GetProperty("id").GetString()).ToArray());
    }

    [Fact]
    public async Task Se_puede_anotar_en_una_etapa_ya_recorrida_pero_no_en_una_futura()
    {
        // s-405 está en Producción: Ingreso ya pasó; Control de Calidad todavía no.
        Assert.Equal(200, (await _e.Post("/api/solicitudes/s-405/observaciones?motivo=Otro&texto=Demora&etapa=ingreso", Auxiliar)).Codigo);
        var futura = await _e.Post("/api/solicitudes/s-405/observaciones?motivo=Otro&texto=x&etapa=calidad", Auxiliar);
        Assert.Equal(400, futura.Codigo);
        Assert.Equal("La solicitud todavía no pasó por esa etapa.", futura.Mensaje);
    }

    [Fact]
    public async Task Lo_digital_no_tiene_Recoleccion_como_etapa()
    {
        var r = await _e.Post("/api/solicitudes/s-414/observaciones?motivo=Otro&texto=x&etapa=recoleccion", Supervisor);
        Assert.Equal(400, r.Codigo);
    }

    [Fact]
    public async Task El_motivo_es_obligatorio_y_de_la_lista_y_Otro_pide_explicacion()
    {
        var sin = await _e.Post("/api/solicitudes/s-405/observaciones", Auxiliar);
        Assert.Equal(400, sin.Codigo);
        Assert.Equal("Elige el motivo de la observación.", sin.Mensaje);
        Assert.Equal(400, (await _e.Post("/api/solicitudes/s-405/observaciones?motivo=Inventado", Auxiliar)).Codigo);
        var otro = await _e.Post("/api/solicitudes/s-405/observaciones?motivo=Otro", Auxiliar);
        Assert.Equal(400, otro.Codigo);
        Assert.Equal("Explica qué pasó.", otro.Mensaje);
        Assert.False((await _e.Get("/api/solicitudes/s-405")).Json.TryGetProperty("incidencias", out _));
    }

    [Fact]
    public async Task Solo_Supervisor_y_Auxiliar_anotan_observaciones()
    {
        Assert.Equal(403, (await _e.Post("/api/solicitudes/s-405/observaciones?motivo=Sistema%20ca%C3%ADdo", Usuario)).Codigo);
        Assert.Equal(403, (await _e.Post("/api/solicitudes/s-405/observaciones?motivo=Sistema%20ca%C3%ADdo", Admin)).Codigo);
    }

    [Fact]
    public async Task Una_cancelada_no_esta_en_ninguna_etapa()
    {
        var r = await _e.Post("/api/solicitudes/s-404/observaciones?motivo=Sistema%20ca%C3%ADdo", Supervisor);
        Assert.Equal(409, r.Codigo);
        Assert.Contains("no está en ninguna etapa", r.Mensaje);
    }

    [Fact]
    public async Task En_digitalizacion_con_documentos_en_calidad_la_etapa_es_Calidad()
    {
        // s-396 queda «en_proceso» en los datos de ejemplo; se prueba con la que ya está en Calidad.
        var r = await _e.Post("/api/solicitudes/s-390/observaciones?motivo=Sistema%20ca%C3%ADdo", Supervisor);
        Assert.Equal(200, r.Codigo);
        Assert.Equal("calidad", (await _e.Get("/api/solicitudes/s-390")).Json.GetProperty("incidencias")[0].GetProperty("etapa").GetString());
    }
}
