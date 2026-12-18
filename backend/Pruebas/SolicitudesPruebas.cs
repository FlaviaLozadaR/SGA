using Xunit;

namespace ArchivoApi.Pruebas;

/// <summary>Nueva entrega (crear la solicitud) y cancelarla.</summary>
public class SolicitudesPruebas : IDisposable
{
    private readonly Escenario _e = new();
    public void Dispose() => _e.Dispose();

    private const string Supervisor = "u-lucia";
    private const string Auxiliar = "u-hever";
    private const string Usuario = "u-oscar";

    private static object Nueva(string formato = "fisico", string? ubicacion = "Vagón 1", int cantidad = 3, string gerencia = "g-fin", string fecha = "2026-12-01") => new
    {
        fechaRecepcion = fecha, gerenciaId = gerencia, solicitante = "Prueba", tipoDocumentalIds = new[] { "td-estados-financieros" },
        cantidadDocumentos = cantidad, formato, nivelSeguridad = "corporativa", ubicacionTemporal = ubicacion, observaciones = "  nota  ",
    };

    // ---- Crear

    [Fact]
    public async Task El_equipo_crea_lo_fisico_en_Recoleccion_y_lo_digital_ya_recibido()
    {
        var fisica = await _e.Post("/api/solicitudes", Supervisor, Nueva("fisico"));
        Assert.Equal(201, fisica.Codigo);
        Assert.Equal("enviada", fisica.Json.GetProperty("estado").GetString());

        var digital = await _e.Post("/api/solicitudes", Auxiliar, Nueva("digital", null));
        Assert.Equal(201, digital.Codigo);
        Assert.Equal("recibida", digital.Json.GetProperty("estado").GetString());
    }

    [Fact]
    public async Task Quien_pide_documentos_siempre_empieza_en_enviada_y_no_necesita_vagon()
    {
        var r = await _e.Post("/api/solicitudes", Usuario, Nueva("fisico", null));
        Assert.Equal(201, r.Codigo);
        Assert.Equal("enviada", r.Json.GetProperty("estado").GetString());
        Assert.Equal(Usuario, r.Json.GetProperty("solicitanteId").GetString());
    }

    [Fact]
    public async Task El_codigo_sigue_la_numeracion_del_anio_y_el_id_es_nuevo()
    {
        var uno = await _e.Post("/api/solicitudes", Supervisor, Nueva());
        var dos = await _e.Post("/api/solicitudes", Supervisor, Nueva());
        Assert.Equal("2026-0142", uno.Json.GetProperty("codigoGenerico").GetString());
        Assert.Equal("2026-0143", dos.Json.GetProperty("codigoGenerico").GetString());
        Assert.NotEqual(uno.Json.GetProperty("id").GetString(), dos.Json.GetProperty("id").GetString());

        var otroAnio = await _e.Post("/api/solicitudes", Supervisor, Nueva(fecha: "2027-01-05"));
        Assert.Equal("2027-0001", otroAnio.Json.GetProperty("codigoGenerico").GetString());
    }

    [Fact]
    public async Task La_solicitud_creada_se_puede_leer_y_queda_en_el_historial()
    {
        var r = await _e.Post("/api/solicitudes", Supervisor, Nueva());
        var id = r.Json.GetProperty("id").GetString();
        var leida = (await _e.Get($"/api/solicitudes/{id}")).Json;
        Assert.Equal(3, leida.GetProperty("cantidadDocumentos").GetInt32());
        Assert.Equal("nota", leida.GetProperty("observaciones").GetString());
        var historial = (await _e.Get($"/api/historial/{id}")).Json;
        Assert.Equal("Creó la solicitud", historial[0].GetProperty("accion").GetString());
    }

    [Theory]
    [InlineData("g-no-existe", 3, "fisico", "Vagón 1", "La gerencia indicada no existe.")]
    [InlineData("g-fin", 0, "fisico", "Vagón 1", "La cantidad de documentos debe ser un número entero mayor que cero.")]
    [InlineData("g-fin", -2, "fisico", "Vagón 1", "La cantidad de documentos debe ser un número entero mayor que cero.")]
    [InlineData("g-fin", 3, "fisico", null, "Indica en qué vagón quedan los documentos físicos.")]
    [InlineData("g-fin", 3, "raro", "Vagón 1", "Indica si los documentos son físicos, digitales o mixtos.")]
    public async Task Los_datos_malos_se_rechazan_sin_crear_nada(string gerencia, int cantidad, string formato, string? ubicacion, string mensaje)
    {
        var antes = (await _e.Get("/api/solicitudes")).Json.GetArrayLength();
        var r = await _e.Post("/api/solicitudes", Supervisor, Nueva(formato, ubicacion, cantidad, gerencia));
        Assert.Equal(400, r.Codigo);
        Assert.Equal(mensaje, r.Mensaje);
        Assert.Equal(antes, (await _e.Get("/api/solicitudes")).Json.GetArrayLength());
    }

    [Fact]
    public async Task La_fecha_debe_ser_valida()
    {
        Assert.Equal(400, (await _e.Post("/api/solicitudes", Supervisor, Nueva(fecha: "01/12/2026"))).Codigo);
        Assert.Equal(400, (await _e.Post("/api/solicitudes", Supervisor, Nueva(fecha: "2026-13-45"))).Codigo);
    }

    [Fact]
    public async Task Sin_usuario_no_se_crea()
    {
        Assert.Equal(401, (await _e.Post("/api/solicitudes", null, Nueva())).Codigo);
    }

    // ---- Cancelar

    [Fact]
    public async Task Se_cancela_con_motivo_y_queda_en_el_historial()
    {
        var r = await _e.Post("/api/solicitudes/s-412/cancelar?motivo=Se%20entreg%C3%B3%20por%20error", Supervisor);
        Assert.Equal(200, r.Codigo);
        var s = (await _e.Get("/api/solicitudes/s-412")).Json;
        Assert.Equal("cancelada", s.GetProperty("estado").GetString());
        Assert.Equal("Se entregó por error", s.GetProperty("motivoCancelacion").GetString());
        Assert.Contains((await _e.Get("/api/historial/s-412")).Json.EnumerateArray(), ev => ev.GetProperty("accion").GetString() == "Canceló la solicitud");
    }

    [Fact]
    public async Task Cancelar_pide_el_motivo()
    {
        var r = await _e.Post("/api/solicitudes/s-412/cancelar?motivo=%20%20", Supervisor);
        Assert.Equal(400, r.Codigo);
        Assert.Equal("Escribe el motivo de la cancelación.", r.Mensaje);
        Assert.Equal("recibida", (await _e.Get("/api/solicitudes/s-412")).Json.GetProperty("estado").GetString());
    }

    [Fact]
    public async Task No_se_cancela_con_documentos_ya_registrados()
    {
        var r = await _e.Post("/api/solicitudes/s-405/cancelar?motivo=x", Supervisor);
        Assert.Equal(409, r.Codigo);
        Assert.Contains("ya hay documentos registrados", r.Mensaje);
        Assert.Equal("en_proceso", (await _e.Get("/api/solicitudes/s-405")).Json.GetProperty("estado").GetString());
    }

    [Fact]
    public async Task Cancelar_anula_los_borradores_y_no_los_borra()
    {
        var r = await _e.Post("/api/solicitudes/s-414/cancelar?motivo=Duplicada", Supervisor);
        Assert.Equal(200, r.Codigo);
        var docs = (await _e.Get("/api/documentos?solicitudId=s-414")).Json;
        Assert.Equal(1, docs.GetArrayLength());
        Assert.Equal("anulado", docs[0].GetProperty("estado").GetString());
    }

    [Fact]
    public async Task No_se_cancela_lo_que_ya_termino_o_ya_esta_cancelado()
    {
        Assert.Equal(409, (await _e.Post("/api/solicitudes/s-380/cancelar?motivo=x", Supervisor)).Codigo);
        Assert.Equal(409, (await _e.Post("/api/solicitudes/s-404/cancelar?motivo=x", Supervisor)).Codigo);
        Assert.Equal(409, (await _e.Post("/api/solicitudes/s-401/cancelar?motivo=x", Supervisor)).Codigo);
    }

    [Fact]
    public async Task Quien_pidio_la_solicitud_la_retira_solo_mientras_nadie_la_recibio()
    {
        var mia = await _e.Post("/api/solicitudes", Usuario, Nueva("fisico", null));
        var id = mia.Json.GetProperty("id").GetString();

        var ajeno = await _e.Post("/api/solicitudes/s-414/cancelar?motivo=x", Usuario);
        Assert.Equal(403, ajeno.Codigo);

        await _e.Post($"/api/solicitudes/{id}/recibir?ubicacion=Vag%C3%B3n%201", Supervisor);
        Assert.Equal(403, (await _e.Post($"/api/solicitudes/{id}/cancelar?motivo=x", Usuario)).Codigo);
    }

    [Fact]
    public async Task Quien_pidio_la_solicitud_la_retira_si_sigue_enviada()
    {
        var mia = await _e.Post("/api/solicitudes", Usuario, Nueva("fisico", null));
        var id = mia.Json.GetProperty("id").GetString();
        Assert.Equal(200, (await _e.Post($"/api/solicitudes/{id}/cancelar?motivo=Ya%20no%20la%20necesito", Usuario)).Codigo);
    }
}
