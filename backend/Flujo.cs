namespace ArchivoApi;

/// <summary>Un pedido que las reglas rechazan. El mensaje se muestra tal cual a la persona.</summary>
public class ReglaNoCumplida(string mensaje, int codigo = StatusCodes.Status409Conflict) : Exception(mensaje)
{
    public int Codigo { get; } = codigo;
}

/// <summary>
/// Las reglas para pasar una solicitud de etapa. Copian las del frontend (frontend/src/modelo y
/// frontend/src/servicios/mock/solicitudes.ts). Primero se valida todo y recién después se cambia algo.
/// </summary>
public class Flujo(Almacen almacen)
{
    private static bool EsSupervisor(Usuario u) => u.Roles.Contains("colaborador") || u.Roles.Contains("administrador");
    private static bool EsOperativo(Usuario u) => u.Roles.Contains("colaborador") || u.Roles.Contains("auxiliar");
    private static bool EsDelFlujo(Usuario u) => EsOperativo(u) || u.Roles.Contains("administrador");

    /// <summary>Supervisor, o el Auxiliar responsable de esa solicitud.</summary>
    private static bool LaTrabaja(Usuario u, Solicitud s) => EsSupervisor(u) || (u.Roles.Contains("auxiliar") && s.ResponsableId == u.Id);

    public Solicitud TerminarIngreso(string id, string? usuarioId) => Aplicar(id, usuarioId, (s, u) =>
    {
        Exigir(EsDelFlujo(u), "Tu rol no permite terminar el ingreso.");
        ExigirEstado(s, "Solo se termina el ingreso de una solicitud recibida o asignada.", "recibida", "asignada");
        ExigirCantidad(s);
        Cambiar(s, u, "en_proceso", "Comenzó el registro");
    });

    public Solicitud EnviarACalidad(string id, string? usuarioId) => Aplicar(id, usuarioId, (s, u) =>
    {
        Exigir(LaTrabaja(u, s), "La envía a Calidad su responsable o un Supervisor.");
        ExigirEstado(s, "Solo se envía a Control de Calidad una solicitud que está en Producción.", "en_proceso");
        var documentos = DocumentosDe(s);
        if (documentos.Count == 0) throw new ReglaNoCumplida($"{s.CodigoGenerico}: registra al menos un documento antes de enviarla.");
        ExigirCantidad(s);
        foreach (var d in documentos) d.Estado = "en_calidad";
        s.ResponsableDeProduccionId = s.ResponsableId;
        s.ResponsableId = null;
        s.VerificacionDeCalidad = null;
        Cambiar(s, u, "en_calidad", "Envió la solicitud a Control de Calidad");
    });

    public Solicitud Verificar(string id, string? usuarioId) => Aplicar(id, usuarioId, (s, u) =>
    {
        Exigir(EsSupervisor(u), "Solo los Supervisores verifican en Control de Calidad.");
        ExigirEstado(s, $"{s.CodigoGenerico}: no está en Control de Calidad.", "en_calidad");
        s.VerificacionDeCalidad = new Verificacion(u.Id, Ahora());
        Anotar(s, u, "Verificó la solicitud en Control de Calidad", "sin verificar", "verificada");
    });

    public Solicitud EnviarADigitalizacion(string id, string? usuarioId, string? responsableId) => Aplicar(id, usuarioId, (s, u) =>
    {
        Exigir(EsSupervisor(u), "Solo los Supervisores envían a Digitalización.");
        ExigirEstado(s, "Solo se envía a Digitalización una solicitud que está en Control de Calidad.", "en_calidad");
        var responsable = Responsable(responsableId, "Elige quién realizará la Digitalización, entre las personas activas del equipo.");
        ExigirCantidad(s);
        if (s.VerificacionDeCalidad is null) throw new ReglaNoCumplida($"{s.CodigoGenerico}: falta la verificación de Control de Calidad.");
        foreach (var d in DocumentosDe(s)) d.Estado = "por_digitalizar";
        s.ResponsableId = responsable.Id;
        Cambiar(s, u, "en_digitalizacion", "Envió la solicitud a Digitalización");
    });

    public Solicitud EnviarAlArchivo(string id, string? usuarioId, string? responsableId) => Aplicar(id, usuarioId, (s, u) =>
    {
        Exigir(LaTrabaja(u, s), "La envía al Archivo su responsable o un Supervisor.");
        ExigirEstado(s, "Solo se envía al Archivo una solicitud que está en Digitalización.", "en_digitalizacion");
        var responsable = Responsable(responsableId, "Elige quién queda como responsable del Archivo, entre las personas activas del equipo.");
        ExigirCantidad(s);
        foreach (var d in DocumentosDe(s)) d.Estado = "publicado";
        s.ResponsableId = responsable.Id;
        Cambiar(s, u, "completada", "Envió la solicitud al Archivo");
    });

    private Solicitud Aplicar(string id, string? usuarioId, Action<Solicitud, Usuario> accion)
    {
        lock (almacen.Candado)
        {
            var usuario = almacen.Usuarios.Find(u => u.Id == usuarioId && u.Activo)
                ?? throw new ReglaNoCumplida("Indica un usuario activo en la cabecera X-Usuario.", StatusCodes.Status401Unauthorized);
            var solicitud = almacen.Solicitudes.Find(s => s.Id == id)
                ?? throw new ReglaNoCumplida("No se encontró la solicitud.", StatusCodes.Status404NotFound);
            if (solicitud.Repartida) throw new ReglaNoCumplida($"{solicitud.CodigoGenerico}: está repartida en varias etapas; los envíos por documento todavía no están en este backend.");
            accion(solicitud, usuario);
            almacen.Guardar();
            return solicitud;
        }
    }

    private List<Documento> DocumentosDe(Solicitud s) => [.. almacen.Documentos.Where(d => d.SolicitudId == s.Id && d.Estado != "anulado")];

    private Usuario Responsable(string? id, string mensaje) =>
        almacen.Usuarios.Find(u => u.Id == id && u.Activo && EsOperativo(u)) ?? throw new ReglaNoCumplida(mensaje, StatusCodes.Status400BadRequest);

    private static void Exigir(bool permitido, string mensaje)
    {
        if (!permitido) throw new ReglaNoCumplida(mensaje, StatusCodes.Status403Forbidden);
    }

    private static void ExigirEstado(Solicitud s, string mensaje, params string[] estados)
    {
        if (!estados.Contains(s.Estado)) throw new ReglaNoCumplida(mensaje);
    }

    private void ExigirCantidad(Solicitud s)
    {
        var registrados = DocumentosDe(s).Count;
        if (s.CantidadDocumentos <= 0 || registrados == s.CantidadDocumentos) return;
        throw new ReglaNoCumplida($"{s.CodigoGenerico} tiene {registrados} de {s.CantidadDocumentos} documentos: para pasar de etapa deben ser exactamente {s.CantidadDocumentos}. Si la cantidad está mal, la corrige el Supervisor.");
    }

    private void Cambiar(Solicitud s, Usuario u, string estado, string accion)
    {
        var anterior = s.Estado;
        s.Estado = estado;
        Anotar(s, u, accion, anterior, estado);
    }

    private void Anotar(Solicitud s, Usuario u, string accion, string anterior, string nuevo) =>
        almacen.Historial.Add(new Evento($"h-api-{Guid.NewGuid():N}", "solicitud", s.Id, u.Id, Ahora(), accion, anterior, nuevo));

    private static string Ahora() => DateTime.Now.ToString("yyyy-MM-ddTHH:mm:ss");
}
