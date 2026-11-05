# Archivo Digital (nombre provisional)

Prototipo navegable de un sistema de gestión de archivos: lleva un documento físico desde la recepción hasta quedar digitalizado, aprobado y publicado. Es un mockup: los datos son de ejemplo y no hay backend. El área de TIC podría tomar este frontend como base.

El análisis completo (proceso, entidades, pantallas, arquitectura y orden de construcción) está en [docs/contexto.md](docs/contexto.md).

## Cómo ejecutarlo

Probado con Node 24.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # pruebas
npm run build      # revisa los tipos y genera dist/
```

El selector de la barra superior cambia de perfil para recorrer la demo como cada rol. No existe inicio de sesión.

## Estado

| Parte | Contenido | Estado |
| --- | --- | --- |
| 1 | Base, datos de ejemplo, menú por rol y datos comunes | Lista |
| 2 | Inicio por rol, con bandeja, actividad, contadores y gráfico | Lista |
| 3 a 7 | Ver el orden de construcción en el contexto | Pendiente |
| 7b | Demo guiada de la solicitud a publicado, al terminar la parte 7 | Pendiente |
| 8 a 10 | Ver el orden de construcción en el contexto | Pendiente |

Las pantallas pendientes ya tienen ruta y menú, muestran en qué parte se construyen y aceptan por URL el filtro con el que se abren (por ejemplo, `/solicitudes?estado=recibida`).

## Decisión sobre el OCR: real, por etapas

- **Parte 1 (actual):** existe la interfaz `OcrService`, que recibe un archivo y devuelve los campos propuestos con su nivel de confianza. Detrás está `OcrSimulado`, que devuelve datos de ejemplo y no lee el archivo. No hace falta instalar Python ni Tesseract. Ninguna pantalla la usa todavía: la de Registro llega en la parte 4.
- **Parte 4:** se reemplaza por un servicio real en FastAPI con Tesseract o PaddleOCR, sin tocar las pantallas.

El resultado incluye `simulado` y `motor`, para que la pantalla nunca presente lo simulado como real.

Para hacer el cambio, se implementa `OcrService` en un cliente HTTP y se reemplaza `new OcrSimulado(...)` en [src/servicios/index.ts](src/servicios/index.ts). El contrato está en [src/servicios/ocr/contrato.ts](src/servicios/ocr/contrato.ts). Un servicio compatible respondería así (propuesta, a definir en la parte 4):

```
POST /api/v1/ocr   multipart/form-data: archivo, tipoDocumentalId (opcional)

200 { "nombreArchivo": "boletin.pdf", "tipoDocumentalId": "td-bm", "motor": "tesseract", "simulado": false,
      "campos": [{ "campo": "numeroPedido", "etiqueta": "Número de pedido", "valor": "4500123456", "confianza": 0.98 }] }
```

## Estructura

```
docs/contexto.md      Documento de contexto del proyecto
src/
  app/                Rutas y control de acceso por rol
  components/ui/      Componentes base de shadcn/ui
  components/layout/  Estructura: barra lateral, barra superior, selector de perfil
  components/comunes/ Piezas compartidas por las pantallas
  datos/              Datos de ejemplo en JSON, editables
  modelo/             Tipos del dominio, estados y transiciones permitidas
  navegacion/         Catálogo único de pantallas: de ahí salen menú, rutas y permisos
  servicios/          Acceso a datos y OCR: contratos e implementación simulada
  sesion/             Catálogos comunes y perfil activo
  lib/                Fechas en día/mes/año, etiquetas en español y utilidades
```

Las pantallas van en `src/modulos/<módulo>/` (inicio, solicitudes, documentos, cajas, digitalización, calidad, búsqueda, panel, administración), a medida que se construyen, y se registran en `PANTALLAS_CONSTRUIDAS` de [src/app/rutas.tsx](src/app/rutas.tsx).

En el inicio, [pendientes.ts](src/modulos/inicio/pendientes.ts) define una sola vez cada conjunto de pendientes, y de ahí salen contadores y bandeja. Así un contador no puede contradecir a su bandeja.

## Cómo conectar una API real

Las pantallas solo conocen la interfaz `Servicios` de [src/servicios/contratos.ts](src/servicios/contratos.ts), nunca el JSON. Para conectar una API:

1. Implementar `Servicios` con llamadas HTTP (por ejemplo, en `src/servicios/http/`).
2. Cambiar la fábrica en [src/servicios/index.ts](src/servicios/index.ts).

El contrato ya refleja lo que pide la arquitectura: listas siempre paginadas, y errores en lenguaje claro con número de seguimiento (`ErrorServicio`). Las operaciones de escritura se agregan en la parte que las necesita.

**Compatibilidad con SQL Server.** El modelo es relacional: las referencias son ids y cada arreglo corresponde a una tabla aparte (`roles`, `documentoIds`, `cajaIds`, `gerenciaIds`, `campos` de un tipo). `valoresCampos` de un documento corresponde a una tabla documento-campo-valor. Las fechas viajan en ISO y solo se muestran en día/mes/año.

## Datos de ejemplo y lo que falta confirmar

Las personas, empresas, solicitudes y documentos son ficticios. Los JSON de `src/datos/` se pueden editar a mano; `npm test` avisa si una edición rompe una referencia, un estado o un formato.

Estos puntos son de ejemplo y se cambian sin tocar reglas de negocio:

| Punto sin confirmar | Dónde se edita |
| --- | --- |
| Tipos de contenedor; el contenedor es texto libre dentro del documento | `datos/configuracion.json`, `datos/documentos.json` |
| Unidad de los tiempos de retención (meses o años) | `datos/retencion.json` |
| Significado de las columnas G y O (carga masiva y obligatorio) | `datos/tipos-documentales.json` |
| "Se digitaliza" y "se escanea" como preguntas distintas | Campos del documento |
| Campos que identifican a un documento para avisar de duplicados | `identificador` en `datos/tipos-documentales.json` |
| Diferencia entre "aprobados" y "aceptados" en los lotes | `datos/lotes.json` |
| Formato de códigos de solicitud, lote y órdenes | Datos de cada entidad |
| Nombres y roles de las personas | `datos/usuarios.json` |
| El "hoy" de la demo (`fechaReferencia`, 05/11/2026), fijo para que las cifras no cambien con el calendario | `datos/configuracion.json` |
| Anticipación del aviso de cambio de proceso (90 días), días de actividad reciente (7) y semanas del gráfico (8) | `datos/configuracion.json` |
| Errores registrados del sistema; el contexto no define esta entidad | `datos/errores.json` |

Estas decisiones son propuestas de diseño de este prototipo, no reglas confirmadas:

- **Estados y transiciones del documento:** están en `TRANSICIONES_DOCUMENTO`, en [src/modelo/flujo.ts](src/modelo/flujo.ts).
- **Qué ve cada rol:** se define en el campo `roles` de [src/navegacion/pantallas.ts](src/navegacion/pantallas.ts). El contexto dice "usuario final y operativo" para búsqueda y panel. Aquí la búsqueda es para el usuario final y los roles operativos; la búsqueda operativa, para los roles operativos y el administrador; y el panel, solo para los roles operativos.
- **Pantalla 10:** en el menú se llama "Subida a caja", porque la subida sustituye a la migración.
- **"Cajas por aprobar" (Archivo Central):** son las cajas con su lote en calidad. El flujo propuesto tiene una sola aprobación, la del lote, así que este contador no agrega una aprobación de caja.
- **Documentos por corregir (Producción):** cuenta borradores y observados por datos. Los observados por imagen vuelven a Digitalización, según el flujo.
- **Cambio de proceso:** el tiempo se cuenta desde la fecha final del documento, y solo para documentos publicados. Ver [src/lib/retencion.ts](src/lib/retencion.ts).
- **Cola de digitalización:** es del equipo, no de cada persona, e incluye por digitalizar, en curso y observados por imagen.
- **Actividad por rol:** son los eventos de quienes tienen ese rol. Una persona con dos roles aparece en ambos. El usuario final ve lo que hizo y lo que pasó con sus solicitudes, préstamos y vínculos.
- **Gráfico:** lotes aprobados por semana en Archivo Central y Calidad, documentos en Producción y páginas en Digitalización.
- **"Mis solicitudes" del usuario final:** se agregó `solicitanteId` a la solicitud, porque antes el solicitante era solo un nombre. Falta confirmar si toda persona que solicita tendrá usuario en el sistema.
