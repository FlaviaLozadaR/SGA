using System.Text.Json;

namespace ArchivoApi;

/// <summary>
/// Lo que se revisa en cada documento antes de dejarlo pasar de etapa. Copia frontend/src/modelo/documento.ts.
/// Cada método devuelve lo que falta, en palabras; vacío si está completo.
/// </summary>
public class Revision(Almacen almacen)
{
    private static readonly Dictionary<string, string> EtiquetasBase = new()
    {
        ["numeroPedido"] = "Número de pedido",
        ["numeroBoletin"] = "Número de boletín",
        ["detalleBoletin"] = "Detalle del boletín",
        ["ges"] = "HES",
        ["contratoMarco"] = "Contrato marco",
        ["proveedorId"] = "Proveedor",
        ["fechaInicio"] = "Fecha de inicio",
        ["fechaFinal"] = "Fecha final",
    };

    public static readonly string[] Niveles = ["publica", "corporativa", "reservada", "confidencial", "secreta"];

    public TipoDocumental? TipoDe(Documento d) => almacen.Tipos.Find(t => t.Id == d.Texto("tipoDocumentalId"));

    public List<string> Datos(Documento d)
    {
        var faltan = new List<string>();
        var tipo = TipoDe(d);
        if (tipo is null) faltan.Add("Elige el tipo documental.");
        if (Vacio(d.Texto("gerenciaId"))) faltan.Add("Elige la gerencia.");
        if (!Niveles.Contains(d.Texto("nivelSeguridad"))) faltan.Add("Elige el nivel de seguridad.");
        var (inicio, fin) = (d.Texto("fechaInicio"), d.Texto("fechaFinal"));
        if (!Vacio(inicio) && !Vacio(fin) && string.CompareOrdinal(inicio, fin) > 0) faltan.Add("La fecha de inicio no puede ser posterior a la fecha final.");
        if (Vacio(d.Texto("titulo"))) faltan.Add("Escribe el título del documento.");
        if (tipo is null) return faltan;
        foreach (var campo in tipo.CamposBase.Where(c => c.Obligatorio && Vacio(d.Texto(c.Campo))))
            faltan.Add($"Completa «{campo.Etiqueta ?? EtiquetasBase.GetValueOrDefault(campo.Campo, campo.Campo)}».");
        foreach (var campo in tipo.Campos.Where(c => c.Obligatorio && Vacio(d.ValorDe(c.CampoId))))
            faltan.Add($"Completa «{almacen.Campos.Find(x => x.Id == campo.CampoId)?.Nombre ?? campo.CampoId}».");
        return faltan;
    }

    public static List<string> Folio(string? folio)
    {
        var limpio = (folio ?? "").Trim();
        var valido = limpio.Length > 0 && limpio[0] != '0' && limpio.All(char.IsAsciiDigit);
        return valido ? [] : ["Indica el folio: cuántas hojas tiene la solicitud (un número)."];
    }

    /// <summary>La caja donde está el papel mientras se trabaja.</summary>
    public static List<string> CajaDeTrabajo(Documento d)
    {
        var caja = new[] { "trabajo", "produccion", "calidad", "digitalizacion" }
            .Select(clave => d.Anotado("cajasPorEtapa", clave)).FirstOrDefault(c => !Vacio(c));
        return Caja(caja, caja is null ? null : d.Anotado("contenedoresPorEtapa", "trabajo"), "Producción / Control de Calidad / Digitalización");
    }

    public static List<string> Caja(string? caja, string? contenedor, string donde)
    {
        var faltan = new List<string>();
        if (Vacio(caja)) faltan.Add($"Indica la caja ({donde}).");
        if (Vacio(contenedor)) faltan.Add($"Indica el contenedor, que es el número de cosido ({donde}).");
        return faltan;
    }

    /// <summary>Lo digital siempre lleva PDF; lo físico, salvo que su tipo no se digitalice.</summary>
    public List<string> Pdf(Documento d, string formato)
    {
        var exige = formato == "digital" || TipoDe(d)?.RequiereDigitalizacion != false;
        return exige && !d.TienePdf ? ["Carga el PDF del documento en la pestaña Imagen."] : [];
    }

    private static bool Vacio(string? valor) => string.IsNullOrWhiteSpace(valor);
}
