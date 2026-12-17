using System.Globalization;
using System.Text;

namespace ArchivoApi;

/// <summary>
/// Registrar un documento nuevo, como la pantalla «Nuevo documento» del frontend: queda en borrador y la solicitud no se
/// mueve. Copia frontend/src/servicios/mock/documentos.ts.
/// </summary>
public class Registro(Almacen almacen, Revision revision)
{
    private static readonly string[] CamposBase = ["numeroPedido", "numeroBoletin", "detalleBoletin", "ges", "contratoMarco", "proveedorId", "fechaInicio", "fechaFinal"];

    private static readonly Dictionary<string, string> Siglas = new()
    {
        ["Administración Tributaria"] = "ATR",
        ["Proceso de Contratación"] = "PRC",
        ["Respaldos Magnéticos"] = "RMG",
        ["Correspondencia"] = "COR",
        ["Información Técnica"] = "ITE",
        ["Información Confidencial"] = "ICO",
        ["Fiscalización de Contrato"] = "FSC",
        ["Información Administrativa"] = "IAD",
        ["Comprobante RT y EPP"] = "CRE",
        ["Entrada de Material"] = "EMA",
        ["Proceso de enajenación"] = "PEN",
        ["Asiento Contable"] = "ACO",
        ["Recepción de Materiales"] = "RMA",
        ["Biblioteca JUR"] = "BJU",
        ["Salida de Mercancía"] = "SMA",
    };

    /// <summary>Los campos que pide un tipo, para armar el formulario.</summary>
    public IResult CamposDelTipo(string tipoId)
    {
        lock (almacen.Candado)
        {
            var tipo = almacen.Tipos.Find(t => t.Id == tipoId);
            if (tipo is null) return Results.NotFound();
            var base_ = tipo.CamposBase.Select(c => new
            {
                clave = c.Campo,
                nombre = c.Etiqueta ?? Revision.EtiquetasBase.GetValueOrDefault(c.Campo, c.Campo),
                obligatorio = c.Obligatorio,
                tipoDato = c.Campo.StartsWith("fecha") ? "F" : c.Campo == "proveedorId" ? "L" : "T",
                opciones = c.Campo == "proveedorId" ? almacen.Proveedores.Select(p => new[] { p.Id, p.Empresa ?? p.Nombre }).ToList() : null,
            });
            var propios = tipo.Campos.Select(c =>
            {
                var campo = almacen.Campos.Find(x => x.Id == c.CampoId);
                return new
                {
                    clave = c.CampoId,
                    nombre = campo?.Nombre ?? c.CampoId,
                    obligatorio = c.Obligatorio,
                    tipoDato = campo?.TipoDato ?? "T",
                    opciones = campo?.Opciones?.Select(o => new[] { o, o }).ToList(),
                };
            });
            return Results.Json(base_.Concat(propios).ToList());
        }
    }

    public Documento Registrar(string solicitudId, string? usuarioId, NuevoDocumento nuevo)
    {
        lock (almacen.Candado)
        {
            var usuario = almacen.Usuarios.Find(u => u.Id == usuarioId && u.Activo)
                ?? throw new ReglaNoCumplida("Indica un usuario activo en la cabecera X-Usuario.", StatusCodes.Status401Unauthorized);
            var s = almacen.Solicitudes.Find(x => x.Id == solicitudId)
                ?? throw new ReglaNoCumplida("No se encontró la solicitud.", StatusCodes.Status404NotFound);
            ExigirQuePuedaRegistrar(usuario, s);

            var suyos = almacen.Documentos.Where(d => d.SolicitudId == s.Id && d.Estado != "anulado").ToList();
            if (s.CantidadDocumentos > 0 && suyos.Count >= s.CantidadDocumentos)
                throw new ReglaNoCumplida($"{s.CodigoGenerico} ya tiene registrados los {s.CantidadDocumentos} documentos de la entrega: no se pueden agregar más. Si son más, el Supervisor corrige la cantidad.");

            var tipo = almacen.Tipos.Find(t => t.Id == nuevo.TipoDocumentalId)
                ?? throw new ReglaNoCumplida("Elige el tipo documental.", StatusCodes.Status400BadRequest);
            var valores = (nuevo.Campos ?? []).Where(c => !string.IsNullOrWhiteSpace(c.Value)).ToDictionary(c => c.Key, c => c.Value.Trim());
            var delTipo = tipo.CamposBase.Select(c => c.Campo).ToHashSet();
            var propios = tipo.Campos.Select(c => c.CampoId).ToHashSet();

            var documento = new Documento
            {
                Id = $"d-{almacen.Documentos.Select(d => Numero(d.Id.Replace("d-", ""))).DefaultIfEmpty().Max() + 1:0000}",
                SolicitudId = s.Id,
                Estado = "borrador",
            };
            documento.Poner("tipoDocumentalId", tipo.Id);
            // El título es opcional: si no llega, se arma como en el frontend.
            var titulo = (nuevo.Titulo ?? "").Trim();
            if (titulo.Length == 0)
            {
                var boletin = valores.GetValueOrDefault("numeroBoletin");
                var pedido = valores.GetValueOrDefault("numeroPedido");
                titulo = tipo.Nombre + (boletin is null ? "" : $" {boletin}") + (pedido is null ? "" : $" – pedido {pedido}");
            }
            documento.Poner("titulo", titulo);
            documento.Poner("gerenciaId", s.Resto?.GetValueOrDefault("gerenciaId").ToString() ?? "");
            documento.Poner("nivelSeguridad", nuevo.NivelSeguridad ?? "");
            // Los datos que el tipo no pide no se guardan.
            foreach (var campo in CamposBase) documento.Poner(campo, delTipo.Contains(campo) ? valores.GetValueOrDefault(campo)! : null!);
            documento.Poner("valoresCampos", valores.Where(v => propios.Contains(v.Key)).ToDictionary(v => v.Key, v => v.Value));

            var faltan = revision.Datos(documento);
            if (faltan.Count > 0) throw new ReglaNoCumplida(string.Join(" ", faltan), StatusCodes.Status400BadRequest);

            var duplicados = Duplicados(documento, tipo);
            var motivo = nuevo.MotivoDuplicado?.Trim();
            if (duplicados.Count > 0 && string.IsNullOrEmpty(motivo))
                throw new ReglaNoCumplida($"Ya existe un documento con los mismos datos identificadores ({string.Join(", ", duplicados.Take(3))}). Indica el motivo para registrarlo igual.");

            var sigla = Siglas.GetValueOrDefault(tipo.Grupo ?? tipo.Nombre) ?? Sigla(tipo.Grupo ?? tipo.Nombre);
            var ultimo = almacen.Documentos.Select(d => d.Texto("codigoDocumento")).Where(c => c?.StartsWith($"DOC-{sigla}-") == true)
                .Select(c => Numero(c![$"DOC-{sigla}-".Length..])).DefaultIfEmpty().Max();
            documento.Poner("codigoDocumento", $"DOC-{sigla}-{ultimo + 1:0000}");
            // El código de barras lo asigna el sistema: el siguiente de 9 dígitos.
            documento.Poner("codigoBarras", $"{almacen.Documentos.Select(d => Numero(d.Texto("codigoBarras"))).DefaultIfEmpty().Max() + 1:000000000}");

            documento.Poner("clase", tipo.Clase!);
            documento.Poner("formato", s.Formato);
            documento.Poner("version", "original");
            documento.Poner("seDigitaliza", true);
            documento.Poner("seEscanea", true);
            documento.Poner("cantidadPaginas", 0);
            documento.Poner("gestorId", usuario.Id);
            documento.Poner("fechaRegistro", DateTime.Now.ToString("yyyy-MM-dd"));
            if (duplicados.Count > 0) documento.Poner("motivoDuplicado", motivo!);

            // La caja, el cosido y el folio son de la solicitud: el documento nuevo los hereda.
            foreach (var grupo in new[] { "cajasPorEtapa", "contenedoresPorEtapa" })
                if (suyos.Select(d => d.Anotado(grupo, "trabajo")).FirstOrDefault(v => v is not null) is { } valor)
                    documento.Anotar(grupo, "trabajo", valor);
            if (s.Formato == "digital") foreach (var d in suyos.Append(documento)) d.Poner("folio", (suyos.Count + 1).ToString());
            else if (suyos.Select(d => d.Texto("folio")).FirstOrDefault(f => f is not null) is { } folio) documento.Poner("folio", folio);

            almacen.Documentos.Add(documento);
            almacen.Historial.Add(new Evento($"h-api-{Guid.NewGuid():N}", "documento", documento.Id, usuario.Id,
                DateTime.Now.ToString("yyyy-MM-ddTHH:mm:ss"), "Creó el borrador", null, "borrador"));
            almacen.Guardar();
            return documento;
        }
    }

    private static void ExigirQuePuedaRegistrar(Usuario u, Solicitud s)
    {
        ReglaNoCumplida Prohibido(string m) => new(m, StatusCodes.Status403Forbidden);
        var admin = u.Roles.Contains("administrador");
        var supervisor = admin || u.Roles.Contains("colaborador");
        if (!supervisor && !u.Roles.Contains("auxiliar")) throw Prohibido("Solo un Supervisor, un Auxiliar o el Administrador puede crear documentos.");
        if (s.Estado == "en_calidad") throw new ReglaNoCumplida($"{s.CodigoGenerico} está en Control de Calidad: ya no admite documentos nuevos.");
        if (s.Estado == "en_digitalizacion") throw new ReglaNoCumplida($"{s.CodigoGenerico} está en Digitalización: ya no admite documentos nuevos.");
        if (s.Estado == "cancelada" || (!admin && s.Estado is not ("recibida" or "asignada" or "en_proceso")))
            throw new ReglaNoCumplida($"{s.CodigoGenerico}: en la etapa en la que está no admite documentos nuevos.");
    }

    /// <summary>Los códigos de los documentos del mismo tipo que coinciden en todos los datos identificadores.</summary>
    private List<string> Duplicados(Documento nuevo, TipoDocumental tipo)
    {
        var claves = tipo.CamposBase.Where(c => c.Identificador).Select(c => (Func<Documento, string?>)(d => d.Texto(c.Campo)))
            .Concat(tipo.Campos.Where(c => c.Identificador).Select(c => (Func<Documento, string?>)(d => d.ValorDe(c.CampoId))))
            .ToList();
        var valores = claves.Select(clave => Normalizar(clave(nuevo))).ToList();
        if (claves.Count == 0 || valores.Contains("")) return [];
        return [.. almacen.Documentos
            .Where(d => d.Estado != "anulado" && d.Texto("tipoDocumentalId") == tipo.Id && claves.Select((clave, i) => Normalizar(clave(d)) == valores[i]).All(x => x))
            .Select(d => d.Texto("codigoBarras") ?? d.Id)];
    }

    private static string Normalizar(string? texto) =>
        new([.. (texto ?? "").Trim().ToLowerInvariant().Normalize(NormalizationForm.FormD)
            .Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)]);

    private static string Sigla(string grupo)
    {
        var letras = new string([.. Normalizar(grupo).Where(char.IsAsciiLetter).Take(3)]).ToUpperInvariant();
        return letras.PadRight(3, 'X');
    }

    private static long Numero(string? texto) => long.TryParse(texto, out var n) ? n : 0;
}
