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
public class Flujo(Almacen almacen, Revision revision)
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
        // En lo digital el folio no se pide: se anota solo.
        var folio = s.Formato == "digital" ? FolioAutomatico(s, documentos) : null;
        Revisar(documentos, d => AntesDeCalidad(s, d, folio));
        foreach (var d in documentos)
        {
            d.Estado = "en_calidad";
            if (folio is not null) d.Poner("folio", folio);
        }
        s.ResponsableDeProduccionId = s.ResponsableId;
        s.ResponsableId = null;
        s.VerificacionDeCalidad = null;
        s.Poner("devolucionDeCalidad", null);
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
        var documentos = DocumentosDe(s);
        Revisar(documentos, d => AntesDeDigitalizacion(s, d));
        if (s.VerificacionDeCalidad is null) throw new ReglaNoCumplida($"{s.CodigoGenerico}: falta la verificación de Control de Calidad.");
        foreach (var d in documentos) d.Estado = "por_digitalizar";
        s.ResponsableId = responsable.Id;
        Cambiar(s, u, "en_digitalizacion", "Envió la solicitud a Digitalización");
    });

    public Solicitud EnviarAlArchivo(string id, string? usuarioId, string? responsableId, string? caja, string? contenedor) => Aplicar(id, usuarioId, (s, u) =>
    {
        Exigir(LaTrabaja(u, s), "La envía al Archivo su responsable o un Supervisor.");
        ExigirEstado(s, "Solo se envía al Archivo una solicitud que está en Digitalización.", "en_digitalizacion");
        var responsable = Responsable(responsableId, "Elige quién queda como responsable del Archivo, entre las personas activas del equipo.");
        ExigirCantidad(s);
        var documentos = DocumentosDe(s);
        // La caja y el cosido de Archivo Intermedio se pueden indicar al enviar; valen para todos.
        var fisica = s.Formato == "fisico";
        var alEnviar = fisica && !string.IsNullOrWhiteSpace(caja);
        Revisar(documentos, d =>
        [
            .. AntesDelArchivo(s, d),
            .. fisica
                ? Revision.Caja(
                    alEnviar ? caja : d.Anotado("cajasPorEtapa", "archivo_intermedio"),
                    alEnviar ? contenedor : d.Anotado("contenedoresPorEtapa", "archivo_intermedio"),
                    "Archivo Intermedio")
                : [],
        ]);
        foreach (var d in documentos)
        {
            d.Estado = "publicado";
            if (!alEnviar) continue;
            d.Anotar("cajasPorEtapa", "archivo_intermedio", caja!.Trim());
            d.Anotar("contenedoresPorEtapa", "archivo_intermedio", contenedor!.Trim());
        }
        s.ResponsableId = responsable.Id;
        Cambiar(s, u, "completada", "Envió la solicitud al Archivo");
    });

    /// <summary>Lo físico pasa de Recolección a Ingreso cuando se recoge; lo digital solo se recibe.</summary>
    public Solicitud Recibir(string id, string? usuarioId, string? ubicacion) => Aplicar(id, usuarioId, (s, u) =>
    {
        Exigir(EsDelFlujo(u), "Tu rol no permite recibir solicitudes.");
        ExigirEstado(s, "Solo se puede recibir una solicitud enviada.", "enviada");
        if (s.Formato != "digital")
        {
            var donde = string.IsNullOrWhiteSpace(ubicacion) ? s.UbicacionTemporal : ubicacion.Trim();
            if (string.IsNullOrEmpty(donde)) throw new ReglaNoCumplida($"{s.CodigoGenerico}: indica en qué vagón quedan los documentos físicos.", StatusCodes.Status400BadRequest);
            s.UbicacionTemporal = donde;
        }
        Cambiar(s, u, "recibida", "Recibió la solicitud");
    });

    public Solicitud Asignar(string id, string? usuarioId, string? responsableId) => Aplicar(id, usuarioId, (s, u) =>
    {
        Exigir(EsSupervisor(u), "Solo el Supervisor puede asignar o cambiar responsables.");
        ExigirEstado(s, $"{s.CodigoGenerico}: solo se puede asignar una solicitud recibida o en curso.", "enviada", "recibida", "asignada", "en_proceso");
        var responsable = Responsable(responsableId, "El responsable debe ser una persona activa del equipo.");
        if (s.ResponsableId == responsable.Id) return;
        var (antes, estadoAntes) = (s.ResponsableId, s.Estado);
        // Lo digital no se recoge: asignarlo solo lo deja recibido.
        if (s.Estado == "recibida") s.Estado = "asignada";
        else if (s.Estado == "enviada" && s.Formato == "digital") s.Estado = "recibida";
        s.ResponsableId = responsable.Id;
        Anotar(s, u, antes is null ? "Asignó la solicitud" : "Reasignó la solicitud", antes ?? estadoAntes, responsable.Id);
    });

    public Solicitud DevolverAProduccion(string id, string? usuarioId, string? motivo) => Aplicar(id, usuarioId, (s, u) =>
    {
        Exigir(EsSupervisor(u), "Solo los Supervisores devuelven una solicitud a Producción.");
        ExigirEstado(s, "Solo se puede devolver una solicitud que está en Control de Calidad.", "en_calidad");
        var limpio = (motivo ?? "").Trim();
        if (limpio.Length == 0) throw new ReglaNoCumplida("Escribe qué hay que corregir.", StatusCodes.Status400BadRequest);
        if (limpio.Length > 500) throw new ReglaNoCumplida("El motivo admite hasta 500 caracteres.", StatusCodes.Status400BadRequest);
        var documentos = DocumentosDe(s).Where(d => d.Estado == "en_calidad").ToList();
        s.ResponsableId = s.ResponsableDeProduccionId ?? documentos.FirstOrDefault()?.Texto("gestorId") ?? s.ResponsableId;
        s.VerificacionDeCalidad = null;
        s.Poner("atendidaEnCalidadPorIds", new[] { u.Id });
        s.Poner("devolucionDeCalidad", new { motivo = limpio, porId = u.Id, fecha = Ahora() });
        foreach (var d in documentos) d.Estado = "observado_datos";
        Cambiar(s, u, "en_proceso", "Devolvió la solicitud a Producción");
    });

    /// <summary>Lo que le falta a la solicitud para el siguiente paso, en palabras. Vacío si puede avanzar.</summary>
    public List<string> QueFalta(string id)
    {
        lock (almacen.Candado)
        {
            var s = almacen.Solicitudes.Find(x => x.Id == id)
                ?? throw new ReglaNoCumplida("No se encontró la solicitud.", StatusCodes.Status404NotFound);
            var faltan = new List<string>();
            if (s.Estado is "enviada" or "completada" or "cancelada") return faltan;
            var documentos = DocumentosDe(s);
            if (s.CantidadDocumentos > 0 && documentos.Count != s.CantidadDocumentos)
                faltan.Add($"Hay {documentos.Count} documentos registrados y deben ser {s.CantidadDocumentos}.");
            var folio = s.Formato == "digital" ? FolioAutomatico(s, documentos) : null;
            var porDocumento = documentos.SelectMany(d => s.Estado switch
            {
                "en_proceso" => AntesDeCalidad(s, d, folio),
                "en_calidad" => AntesDeDigitalizacion(s, d),
                "en_digitalizacion" => AntesDelArchivo(s, d),
                _ => [],
            });
            faltan.AddRange(porDocumento.GroupBy(m => m).Select(g => $"{g.Key} ({g.Count()} de {documentos.Count} documentos)"));
            return faltan;
        }
    }

    private string[] AntesDeCalidad(Solicitud s, Documento d, string? folio) =>
    [
        .. revision.Datos(d),
        .. Revision.Folio(folio ?? d.Texto("folio")),
        .. s.Formato == "fisico" ? Revision.CajaDeTrabajo(d) : [],
    ];

    private string[] AntesDeDigitalizacion(Solicitud s, Documento d) =>
    [
        .. revision.Datos(d),
        .. s.Formato == "fisico" ? [.. Revision.CajaDeTrabajo(d), .. Revision.Folio(d.Texto("folio"))] : Array.Empty<string>(),
    ];

    /// <summary>Sin la caja de Archivo Intermedio, que se puede indicar al enviar.</summary>
    private string[] AntesDelArchivo(Solicitud s, Documento d) =>
    [
        .. revision.Datos(d),
        .. revision.Pdf(d, s.Formato),
        .. s.Formato == "fisico" ? Revision.CajaDeTrabajo(d) : [],
    ];

    /// <summary>
    /// Guarda el nivel de seguridad, el folio, la caja y el cosido. Lo que no llega se deja como estaba.
    /// El folio, la caja y el cosido son de la solicitud: valen para todos sus documentos sin archivar.
    /// </summary>
    public Documento GuardarDatos(string documentoId, string? usuarioId, DatosDelDocumento datos)
    {
        lock (almacen.Candado)
        {
            var usuario = Usuario(usuarioId);
            var documento = BuscarDocumento(documentoId);
            var solicitud = almacen.Solicitudes.Find(s => s.Id == documento.SolicitudId)
                ?? throw new ReglaNoCumplida("No se encontró la solicitud.", StatusCodes.Status404NotFound);
            ExigirQuePuedaEditar(usuario, solicitud, documento);

            var (nivel, folio) = (datos.NivelSeguridad?.Trim(), datos.Folio?.Trim());
            var (caja, contenedor) = (datos.Caja?.Trim(), datos.Contenedor?.Trim());
            if (string.IsNullOrEmpty(nivel)) nivel = null;
            if (string.IsNullOrEmpty(folio)) folio = null;
            if (string.IsNullOrEmpty(caja)) caja = null;
            if (string.IsNullOrEmpty(contenedor)) contenedor = null;

            var fisica = solicitud.Formato == "fisico";
            if (nivel is not null && !Revision.Niveles.Contains(nivel)) Rechazar($"El nivel de seguridad debe ser uno de: {string.Join(", ", Revision.Niveles)}.");
            if (folio is not null)
            {
                if (!fisica) Rechazar("En lo digital el folio se pone solo.");
                if (Revision.Folio(folio) is [var problema]) Rechazar(problema);
                if (FolioDeLosPdf(DocumentosDe(solicitud)) is not null) Rechazar("Con PDF cargados, el folio es la suma de sus páginas: no se escribe.");
            }
            if (!fisica && (caja ?? contenedor) is not null) Rechazar("Los documentos digitales no van en cajas.");
            if (caja?.Length > 20) Rechazar("El número de la caja admite hasta 20 caracteres.");
            if (contenedor?.Length > 20) Rechazar("El número de el cosido admite hasta 20 caracteres.");

            if (nivel is not null) documento.Poner("nivelSeguridad", nivel);
            var comparten = DocumentosDe(solicitud).Where(d => d.Id == documento.Id || d.Estado != "publicado");
            foreach (var d in comparten)
            {
                if (folio is not null) d.Poner("folio", folio);
                if (caja is not null) d.Anotar("cajasPorEtapa", "trabajo", caja);
                if (contenedor is not null) d.Anotar("contenedoresPorEtapa", "trabajo", contenedor);
            }
            almacen.Historial.Add(new Evento($"h-api-{Guid.NewGuid():N}", "documento", documento.Id, usuario.Id, Ahora(), "Guardó los datos del documento", null, null));
            almacen.Guardar();
            return documento;
        }
    }

    /// <summary>Copia `motivoNoPermitidoDocumento` del frontend (frontend/src/modelo/documento.ts).</summary>
    private static void ExigirQuePuedaEditar(Usuario u, Solicitud s, Documento d)
    {
        Exigir(EsDelFlujo(u), "Solo un Supervisor, un Auxiliar o el Administrador puede editar documentos.");
        if (s.Repartida) throw new ReglaNoCumplida($"{s.CodigoGenerico}: está repartida en varias etapas; eso todavía no está en este backend.");
        Exigir(s.Estado != "en_calidad" || EsSupervisor(u), $"{s.CodigoGenerico} está en Control de Calidad: solo la revisan los Supervisores.");
        var admite = u.Roles.Contains("administrador")
            ? s.Estado != "cancelada"
            : s.Estado is "recibida" or "asignada" or "en_proceso" or "en_calidad" or "en_digitalizacion";
        if (!admite) throw new ReglaNoCumplida($"{s.CodigoGenerico}: en la etapa en la que está ya no se editan sus documentos.");
        var editable = d.Estado is "borrador" or "observado_datos" or "por_digitalizar" or "en_digitalizacion"
            || (d.Estado == "en_calidad" && EsSupervisor(u));
        if (!editable) throw new ReglaNoCumplida("Este documento ya no se puede editar.");
    }

    /// <summary>
    /// Anota que un documento ya tiene su PDF. Solo guarda el nombre y las páginas: este backend todavía no recibe el archivo.
    /// </summary>
    public Documento AnotarPdf(string documentoId, string? usuarioId, string? nombre, int paginas)
    {
        lock (almacen.Candado)
        {
            var usuario = Usuario(usuarioId);
            Exigir(EsDelFlujo(usuario), "Tu rol no permite cargar el PDF.");
            var documento = BuscarDocumento(documentoId);
            var codigo = documento.Texto("codigoDocumento") ?? documento.Texto("codigoBarras");
            if (!string.Equals(nombre, $"{codigo}.pdf", StringComparison.OrdinalIgnoreCase))
                throw new ReglaNoCumplida($"El PDF debe llamarse {codigo}.pdf.", StatusCodes.Status400BadRequest);
            if (paginas < 1) throw new ReglaNoCumplida("Indica cuántas páginas tiene el PDF.", StatusCodes.Status400BadRequest);
            documento.Poner("pdf", new { nombre, paginas });
            ActualizarFolio(documento.SolicitudId);
            almacen.Guardar();
            return documento;
        }
    }

    /// <summary>En lo digital: el folio corregido a mano, o la suma de páginas de los PDF, o la cantidad de documentos.</summary>
    private static string FolioAutomatico(Solicitud s, List<Documento> documentos)
    {
        if (s.Resto is not null && s.Resto.TryGetValue("folioCorregido", out var f) && f.GetString() is { Length: > 0 } corregido) return corregido;
        return FolioDeLosPdf(documentos) ?? documentos.Count.ToString();
    }

    /// <summary>La suma de las páginas de los PDF; `null` si no hay ninguno o alguno no se pudo contar.</summary>
    private static string? FolioDeLosPdf(List<Documento> documentos)
    {
        var paginas = documentos.Where(d => d.TienePdf).Select(d => d.PaginasDelPdf ?? 0).ToList();
        return paginas.Count > 0 && paginas.All(n => n > 0) ? paginas.Sum().ToString() : null;
    }

    /// <summary>Con PDF cargados, el folio de todos los documentos es la suma de páginas. En lo digital manda el corregido a mano.</summary>
    private void ActualizarFolio(string solicitudId)
    {
        var solicitud = almacen.Solicitudes.Find(s => s.Id == solicitudId);
        if (solicitud is null || (solicitud.Formato == "digital" && solicitud.Resto?.TryGetValue("folioCorregido", out var f) == true && f.ValueKind == System.Text.Json.JsonValueKind.String)) return;
        var documentos = DocumentosDe(solicitud);
        if (FolioDeLosPdf(documentos) is not { } folio) return;
        foreach (var d in documentos) d.Poner("folio", folio);
    }

    private Documento BuscarDocumento(string id) =>
        almacen.Documentos.Find(d => d.Id == id) ?? throw new ReglaNoCumplida("No se encontró el documento.", StatusCodes.Status404NotFound);

    private static void Rechazar(string mensaje) => throw new ReglaNoCumplida(mensaje, StatusCodes.Status400BadRequest);

    /// <summary>Se rechaza en el primer documento al que le falte algo, diciendo cuál y qué.</summary>
    private static void Revisar(List<Documento> documentos, Func<Documento, string[]> loQueFalta)
    {
        foreach (var d in documentos)
        {
            var faltan = loQueFalta(d);
            if (faltan.Length > 0) throw new ReglaNoCumplida($"{d.Texto("codigoDocumento") ?? d.Texto("codigoBarras")}: {string.Join(" ", faltan)}");
        }
    }

    private Usuario Usuario(string? id) =>
        almacen.Usuarios.Find(u => u.Id == id && u.Activo)
        ?? throw new ReglaNoCumplida("Indica un usuario activo en la cabecera X-Usuario.", StatusCodes.Status401Unauthorized);

    private Solicitud Aplicar(string id, string? usuarioId, Action<Solicitud, Usuario> accion)
    {
        lock (almacen.Candado)
        {
            var usuario = Usuario(usuarioId);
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
