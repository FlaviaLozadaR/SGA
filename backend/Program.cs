using ArchivoApi;

var builder = WebApplication.CreateBuilder(args);
if (string.IsNullOrEmpty(builder.Configuration["urls"])) builder.WebHost.UseUrls("http://localhost:5100");
builder.Services.AddSingleton<Almacen>();
builder.Services.AddSingleton<Revision>();
builder.Services.AddSingleton<Flujo>();
builder.Services.AddSingleton<Registro>();

var app = builder.Build();

// Las reglas que no se cumplen responden con su mensaje en lenguaje claro.
app.Use(async (contexto, siguiente) =>
{
    try
    {
        await siguiente(contexto);
    }
    catch (ReglaNoCumplida e)
    {
        contexto.Response.StatusCode = e.Codigo;
        await contexto.Response.WriteAsJsonAsync(new { mensaje = e.Message });
    }
});

// La página de prueba (wwwroot/index.html).
app.UseDefaultFiles();
app.UseStaticFiles();

var api = app.MapGroup("/api");

api.MapGet("/usuarios", (Almacen a) =>
{
    lock (a.Candado) return Results.Json(a.Usuarios.Select(u => new { u.Id, u.Nombre, u.Roles, u.Activo }).ToList());
});

api.MapGet("/solicitudes", (Almacen a, string? estado) =>
{
    lock (a.Candado) return Results.Json(a.Solicitudes.Where(s => estado is null || s.Estado == estado).ToList());
});

api.MapGet("/solicitudes/{id}", (Almacen a, string id) =>
{
    lock (a.Candado) return a.Solicitudes.Find(s => s.Id == id) is { } s ? Results.Json(s) : Results.NotFound();
});

api.MapGet("/documentos", (Almacen a, string? solicitudId) =>
{
    lock (a.Candado) return Results.Json(a.Documentos.Where(d => solicitudId is null || d.SolicitudId == solicitudId).ToList());
});

api.MapGet("/historial/{entidadId}", (Almacen a, string entidadId) =>
{
    lock (a.Candado) return Results.Json(a.Historial.Where(e => e.EntidadId == entidadId).ToList());
});

api.MapGet("/solicitudes/{id}/que-falta", (Flujo f, string id, string? etapa) => f.QueFalta(id, etapa));

api.MapGet("/tipos", (Almacen a) =>
{
    lock (a.Candado) return Results.Json(a.Tipos.Select(t => new { t.Id, t.Nombre, t.Grupo }).ToList());
});

api.MapGet("/tipos/{id}/campos", (Registro r, string id) => r.CamposDelTipo(id));

// Sin inicio de sesión todavía: quién hace la acción llega en la cabecera X-Usuario.
static string? Quien(HttpRequest r) => r.Headers["X-Usuario"].FirstOrDefault();

api.MapPost("/solicitudes", (Flujo f, HttpRequest r, NuevaSolicitud nueva) => Results.Json(f.Crear(Quien(r), nueva), statusCode: StatusCodes.Status201Created));
api.MapPost("/solicitudes/{id}/cancelar", (Flujo f, HttpRequest r, string id, string? motivo) => f.Cancelar(id, Quien(r), motivo));
api.MapPost("/solicitudes/{id}/cantidad", (Flujo f, HttpRequest r, string id, int cantidad) => f.CorregirCantidad(id, Quien(r), cantidad));
api.MapPost("/solicitudes/{id}/ubicacion", (Flujo f, HttpRequest r, string id, string? ubicacion) => f.CambiarUbicacion(id, Quien(r), ubicacion));
api.MapPost("/solicitudes/{id}/recibir", (Flujo f, HttpRequest r, string id, string? ubicacion, string? fechaHora, string? recolectadoPorId, string? observacion) =>
    f.Recibir(id, Quien(r), ubicacion, fechaHora is null && recolectadoPorId is null && observacion is null ? null : new Recoleccion(fechaHora, recolectadoPorId, observacion)));
api.MapPost("/solicitudes/{id}/corregir-recoleccion", (Flujo f, HttpRequest r, string id, string? fechaHora) => f.CorregirRecoleccion(id, Quien(r), fechaHora));
api.MapPost("/solicitudes/{id}/observaciones", (Flujo f, HttpRequest r, string id, string? motivo, string? texto, string? etapa) => f.AnotarObservacion(id, Quien(r), motivo, texto, etapa));
api.MapPost("/solicitudes/{id}/asignar", (Flujo f, HttpRequest r, string id, string? responsableId) => f.Asignar(id, Quien(r), responsableId));
api.MapPost("/solicitudes/{id}/devolver-a-produccion", (Flujo f, HttpRequest r, string id, string? motivo) => f.DevolverAProduccion(id, Quien(r), motivo));
api.MapPost("/solicitudes/{id}/terminar-ingreso", (Flujo f, HttpRequest r, string id) => f.TerminarIngreso(id, Quien(r)));
api.MapPost("/solicitudes/{id}/enviar-a-calidad", (Flujo f, HttpRequest r, string id, string? documentos) => f.EnviarACalidad(id, Quien(r), documentos));
api.MapPost("/solicitudes/{id}/verificar", (Flujo f, HttpRequest r, string id, bool? conforme) => f.Verificar(id, Quien(r), conforme ?? true));
api.MapPost("/solicitudes/{id}/reabrir-registro", (Flujo f, HttpRequest r, string id) => f.ReabrirRegistro(id, Quien(r)));
api.MapPost("/solicitudes/{id}/enviar-a-digitalizacion", (Flujo f, HttpRequest r, string id, string? responsableId, string? documentos) => f.EnviarADigitalizacion(id, Quien(r), responsableId, documentos));
api.MapPost("/solicitudes/{id}/enviar-al-archivo", (Flujo f, HttpRequest r, string id, string? responsableId, string? caja, string? contenedor, string? documentos) => f.EnviarAlArchivo(id, Quien(r), responsableId, caja, contenedor, documentos));
api.MapPost("/solicitudes/{id}/documentos", (Registro reg, HttpRequest r, string id, NuevoDocumento nuevo) => reg.Registrar(id, Quien(r), nuevo));
api.MapPost("/documentos/{id}/corregir", (Registro reg, HttpRequest r, string id, NuevoDocumento datos) => reg.Corregir(id, Quien(r), datos));
api.MapPost("/documentos/{id}/anular", (Registro reg, HttpRequest r, string id, string? motivo) => reg.Anular(id, Quien(r), motivo));
api.MapPost("/documentos/{id}/datos", (Flujo f, HttpRequest r, string id, DatosDelDocumento datos) => f.GuardarDatos(id, Quien(r), datos));
api.MapPost("/documentos/{id}/pdf", (Flujo f, HttpRequest r, string id, string? nombre, int paginas) => f.AnotarPdf(id, Quien(r), nombre, paginas));

// Vuelve a los datos de ejemplo.
api.MapPost("/restablecer", (Almacen a) =>
{
    lock (a.Candado) a.Restablecer();
    return Results.NoContent();
});

app.Run();

// Para que las pruebas automáticas puedan arrancar la API completa.
public partial class Program;
