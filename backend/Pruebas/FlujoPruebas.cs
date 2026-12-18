using Xunit;

namespace ArchivoApi.Pruebas;

/// <summary>Las reglas de pasar de etapa, probadas contra la API completa con los datos de ejemplo.</summary>
public class FlujoPruebas : IDisposable
{
    private readonly Escenario _e = new(("s-390", "en_calidad"));
    public void Dispose() => _e.Dispose();

    private const string Supervisor = "u-lucia";
    private const string Auxiliar = "u-hever";
    private const string Usuario = "u-oscar";

    [Fact]
    public async Task Lista_usuarios_y_solicitudes_de_ejemplo()
    {
        var usuarios = await _e.Get("/api/usuarios");
        Assert.Equal(200, usuarios.Codigo);
        Assert.Equal(11, usuarios.Json.GetArrayLength());

        var solicitudes = await _e.Get("/api/solicitudes");
        Assert.Equal(13, solicitudes.Json.GetArrayLength());
        var enProceso = await _e.Get("/api/solicitudes?estado=en_proceso");
        Assert.All(enProceso.Json.EnumerateArray(), s => Assert.Equal("en_proceso", s.GetProperty("estado").GetString()));
    }

    [Fact]
    public async Task Una_solicitud_que_no_existe_da_404()
    {
        Assert.Equal(404, (await _e.Get("/api/solicitudes/s-no-existe")).Codigo);
        var r = await _e.Post("/api/solicitudes/s-no-existe/terminar-ingreso", Supervisor);
        Assert.Equal(404, r.Codigo);
        Assert.Equal("No se encontró la solicitud.", r.Mensaje);
    }

    [Fact]
    public async Task Sin_usuario_o_con_uno_inactivo_no_se_puede_actuar()
    {
        var sin = await _e.Post("/api/solicitudes/s-412/terminar-ingreso");
        Assert.Equal(401, sin.Codigo);
        var inactivo = await _e.Post("/api/solicitudes/s-412/terminar-ingreso", "u-exauxiliar");
        Assert.Equal(401, inactivo.Codigo);
    }

    [Fact]
    public async Task No_se_termina_el_ingreso_sin_la_cantidad_exacta_de_documentos()
    {
        var r = await _e.Post("/api/solicitudes/s-412/terminar-ingreso", Supervisor);
        Assert.Equal(409, r.Codigo);
        Assert.Contains("0 de 14", r.Mensaje);
        Assert.Equal("recibida", (await _e.Get("/api/solicitudes/s-412")).Json.GetProperty("estado").GetString());
    }

    [Fact]
    public async Task Un_Usuario_no_mueve_solicitudes()
    {
        var r = await _e.Post("/api/solicitudes/s-412/terminar-ingreso", Usuario);
        Assert.Equal(403, r.Codigo);
        Assert.Equal("Tu rol no permite terminar el ingreso.", r.Mensaje);
    }

    [Fact]
    public async Task Solo_el_Supervisor_asigna()
    {
        var auxiliar = await _e.Post("/api/solicitudes/s-412/asignar?responsableId=u-marco", Auxiliar);
        Assert.Equal(403, auxiliar.Codigo);

        var supervisor = await _e.Post("/api/solicitudes/s-412/asignar?responsableId=u-marco", Supervisor);
        Assert.Equal(200, supervisor.Codigo);
        var s = (await _e.Get("/api/solicitudes/s-412")).Json;
        Assert.Equal("u-marco", s.GetProperty("responsableId").GetString());
        Assert.Equal("asignada", s.GetProperty("estado").GetString());
    }

    [Fact]
    public async Task No_se_asigna_a_alguien_inactivo_ni_que_no_es_del_equipo()
    {
        Assert.Equal(400, (await _e.Post("/api/solicitudes/s-412/asignar?responsableId=u-exauxiliar", Supervisor)).Codigo);
        Assert.Equal(400, (await _e.Post("/api/solicitudes/s-412/asignar?responsableId=u-oscar", Supervisor)).Codigo);
    }

    [Fact]
    public async Task No_se_envia_a_calidad_con_documentos_de_menos()
    {
        var r = await _e.Post("/api/solicitudes/s-405/enviar-a-calidad", "u-marco");
        Assert.Equal(409, r.Codigo);
        Assert.Contains("5 de 12", r.Mensaje);
    }

    [Fact]
    public async Task Solo_su_responsable_o_un_Supervisor_envia_a_calidad()
    {
        var r = await _e.Post("/api/solicitudes/s-405/enviar-a-calidad", Auxiliar);
        Assert.Equal(403, r.Codigo);
        Assert.Equal("La envía a Calidad su responsable o un Supervisor.", r.Mensaje);
    }

    [Fact]
    public async Task Solo_los_Supervisores_verifican_en_calidad()
    {
        var auxiliar = await _e.Post("/api/solicitudes/s-390/verificar", "u-daniela");
        Assert.Equal(403, auxiliar.Codigo);
        Assert.Equal("Solo los Supervisores verifican en Control de Calidad.", auxiliar.Mensaje);

        var ok = await _e.Post("/api/solicitudes/s-390/verificar", Supervisor);
        Assert.Equal(200, ok.Codigo);
        Assert.Equal(Supervisor, (await _e.Get("/api/solicitudes/s-390")).Json.GetProperty("verificacionDeCalidad").GetProperty("porId").GetString());
    }

    [Fact]
    public async Task Verificar_una_solicitud_que_no_esta_en_calidad_se_rechaza()
    {
        var r = await _e.Post("/api/solicitudes/s-412/verificar", Supervisor);
        Assert.Equal(409, r.Codigo);
        Assert.Contains("no está en Control de Calidad", r.Mensaje);
    }

    [Fact]
    public async Task Devolver_a_produccion_pide_un_motivo()
    {
        var sinMotivo = await _e.Post("/api/solicitudes/s-390/devolver-a-produccion", Supervisor);
        Assert.Equal(400, sinMotivo.Codigo);
        Assert.Equal("Escribe qué hay que corregir.", sinMotivo.Mensaje);

        var largo = await _e.Post("/api/solicitudes/s-390/devolver-a-produccion?motivo=" + new string('x', 501), Supervisor);
        Assert.Equal(400, largo.Codigo);

        var auxiliar = await _e.Post("/api/solicitudes/s-390/devolver-a-produccion?motivo=corregir", "u-daniela");
        Assert.Equal(403, auxiliar.Codigo);
    }

    [Fact]
    public async Task No_se_envia_a_digitalizacion_sin_verificar()
    {
        var r = await _e.Post("/api/solicitudes/s-390/enviar-a-digitalizacion?responsableId=u-marco", Supervisor);
        Assert.Equal(409, r.Codigo);
    }

    [Fact]
    public async Task Una_accion_que_se_hace_queda_en_el_historial()
    {
        await _e.Post("/api/solicitudes/s-412/asignar?responsableId=u-marco", Supervisor);
        var historial = await _e.Get("/api/historial/s-412");
        Assert.True(historial.Json.GetArrayLength() >= 1);
        Assert.All(historial.Json.EnumerateArray(), ev => Assert.Equal(Supervisor, ev.GetProperty("usuarioId").GetString()));
    }

    [Fact]
    public async Task Una_regla_que_falla_no_deja_rastro()
    {
        var antes = (await _e.Get("/api/historial/s-412")).Json.GetArrayLength();
        await _e.Post("/api/solicitudes/s-412/terminar-ingreso", Supervisor);
        Assert.Equal(antes, (await _e.Get("/api/historial/s-412")).Json.GetArrayLength());
    }

    [Fact]
    public async Task Restablecer_vuelve_a_los_datos_de_ejemplo()
    {
        await _e.Post("/api/solicitudes/s-412/asignar?responsableId=u-marco", Supervisor);
        Assert.Equal(204, (await _e.Post("/api/restablecer")).Codigo);
        var s = (await _e.Get("/api/solicitudes/s-412")).Json;
        Assert.Equal("recibida", s.GetProperty("estado").GetString());
    }

    [Fact]
    public async Task El_PDF_debe_llamarse_como_el_documento()
    {
        var docs = (await _e.Get("/api/documentos?solicitudId=s-401")).Json;
        var id = docs[0].GetProperty("id").GetString();
        var r = await _e.Post($"/api/documentos/{id}/pdf?nombre=otro.pdf&paginas=3", Auxiliar);
        Assert.Equal(400, r.Codigo);
        Assert.Contains(".pdf", r.Mensaje);
    }
}
