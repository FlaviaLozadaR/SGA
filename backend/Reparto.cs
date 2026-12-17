namespace ArchivoApi;

/// <summary>
/// Envíos por documento (copia frontend/src/modelo/reparto.ts): de una solicitud pueden pasar a la siguiente etapa solo
/// algunos. Mientras estén en etapas distintas, la solicitud está «repartida» y cada documento se rige por la suya.
/// </summary>
public static class Reparto
{
    private static readonly string[] Orden = ["en_proceso", "en_calidad", "en_digitalizacion", "completada"];

    /// <summary>En qué etapa (dicho como estado de solicitud) está un documento; `null` si está anulado.</summary>
    public static string? EtapaDe(Documento d) => d.Estado switch
    {
        "borrador" or "observado_datos" => "en_proceso",
        "en_calidad" => "en_calidad",
        "por_digitalizar" or "en_digitalizacion" or "observado_imagen" => "en_digitalizacion",
        "publicado" => "completada",
        _ => null,
    };

    /// <summary>Quién tiene a su cargo un documento: el de su envío o, si no está repartida, el de la solicitud.</summary>
    public static string? ResponsableDe(Solicitud s, Documento d) =>
        s.Repartida && d.Resto is not null && d.Resto.ContainsKey("responsableDeEtapaId") ? d.Texto("responsableDeEtapaId") : s.ResponsableId;

    /// <summary>
    /// Después de un envío: la solicitud queda donde esté su documento más atrasado. Los que se movieron quedan a cargo de
    /// `responsableId` y los demás, de quien los tenía.
    /// </summary>
    public static void Acomodar(Solicitud s, List<Documento> suyos, HashSet<string> movidos, string? responsableId)
    {
        var vivos = suyos.Where(d => EtapaDe(d) is not null).ToList();
        var etapas = vivos.Select(d => EtapaDe(d)!).ToHashSet();
        var estado = Orden.First(etapas.Contains);
        var repartida = etapas.Count(e => e != "completada") > 1;
        var tenia = vivos.ToDictionary(d => d.Id, d => ResponsableDe(s, d));
        foreach (var d in vivos)
        {
            if (!repartida) d.Resto?.Remove("responsableDeEtapaId");
            else if (movidos.Contains(d.Id)) d.Poner("responsableDeEtapaId", responsableId!);
            else if (d.Resto?.ContainsKey("responsableDeEtapaId") != true) d.Poner("responsableDeEtapaId", s.ResponsableId!);
        }
        var enLaAtrasada = vivos.Where(d => EtapaDe(d) == estado).ToList();
        s.ResponsableId = enLaAtrasada.Any(d => movidos.Contains(d.Id)) ? responsableId : tenia[enLaAtrasada[0].Id];
        s.Estado = estado;
        s.Repartida = repartida;
    }
}
