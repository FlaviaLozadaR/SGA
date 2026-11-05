# Archivo Digital (nombre provisional)

Prototipo navegable de un sistema de gestión de archivos: lleva un documento físico desde la recepción hasta quedar digitalizado, aprobado y publicado. Es un mockup: los datos son de ejemplo y no hay backend. El área de TIC podría tomar este frontend como base.

El análisis completo (proceso, entidades, pantallas, arquitectura y orden de construcción) está en [docs/contexto.md](docs/contexto.md).

## Cómo ejecutarlo

Probado con Node 24.

```bash
npm install
npm run dev        # http://localhost:5173, con el OCR simulado
npm test           # pruebas del frontend
npm run build      # revisa los tipos y genera dist/
```

Con el **OCR real** (requiere Python 3.10 o superior, sin permisos de administrador):

```bash
npm run ocr:instalar   # una sola vez: crea servicio-ocr/.venv e instala las dependencias (unos 300 MB)
npm run dev:todo       # frontend + servicio de OCR; Ctrl+C detiene los dos
```

Si el puerto 5173 está ocupado, `dev:todo` usa el siguiente libre y lo avisa en la consola. Otros comandos: `npm run ocr:servicio` (solo el servicio), `npm run ocr:probar` (pruebas de Python) y `npm run ocr:medir` (precisión). Detalles, endpoints y resultados medidos en [servicio-ocr/README.md](servicio-ocr/README.md).

El selector de la barra superior cambia de perfil para recorrer la demo como cada rol. No existe inicio de sesión.

## Estado

| Parte | Contenido | Estado |
| --- | --- | --- |
| 1 | Base, datos de ejemplo, menú por rol y datos comunes | Lista |
| 2 | Inicio por rol, con bandeja, actividad, contadores y gráfico | Lista |
| 3 | Nueva solicitud, listado, asignación y detalle; persistencia y auditoría | Lista |
| 4A | Servicio de OCR real, documentos de ejemplo y página de verificación `/dev/ocr` | Lista |
| 4B a 7 | Ver el orden de construcción en el contexto (4B: pantalla de Registro con el OCR) | Pendiente |
| 7b | Demo guiada de la solicitud a publicado, al terminar la parte 7 | Pendiente |
| 8 a 10 | Ver el orden de construcción en el contexto | Pendiente |

Las pantallas pendientes ya tienen ruta y menú, muestran en qué parte se construyen y aceptan por URL el filtro con el que se abren (por ejemplo, `/solicitudes?estado=recibida`).

## Decisión sobre el OCR: real, por etapas

Las pantallas solo conocen la interfaz `OcrService` ([contrato.ts](src/servicios/ocr/contrato.ts)): recibe un archivo y devuelve los campos propuestos con su confianza, si requieren revisión y su posición en la página, más el código de barras y el texto leído.

- **Parte 1:** `OcrSimulado`, con datos de ejemplo. No lee el archivo.
- **Parte 4A (hecha):** servicio real en [servicio-ocr/](servicio-ocr/README.md) (FastAPI + RapidOCR), que corre solo en este computador. Lo usa `OcrReal`.
- **Parte 4B (pendiente):** la pantalla de Registro mostrará estos campos para validarlos.

**Cómo se elige.** La variable `VITE_OCR` (ver [.env.example](.env.example)) decide en un solo lugar, [src/servicios/ocr/index.ts](src/servicios/ocr/index.ts): `real` usa el servicio y `simulado` (o vacío) usa los datos de ejemplo. `npm run dev:todo` ya usa `real`.

**Si el servicio no está activo**, con `VITE_OCR=real` el frontend cae solo al simulado y muestra un aviso discreto. La demo nunca se rompe, y el resultado dice que es simulado (`simulado: true`) para no presentar datos de ejemplo como leídos. Un archivo ilegible o un tipo desconocido **no** caen al simulado: se informan, porque no son una caída del servicio.

**Ningún documento sale del computador:** el servicio escucha solo en `127.0.0.1`, no usa la nube y no guarda los archivos. Para cambiar el motor de OCR o las plantillas por tipo documental, ver el [README del servicio](servicio-ocr/README.md).

Para verificar una lectura hay una página de desarrollo, `/dev/ocr`, que existe solo con `npm run dev` y no entra al build de producción.

## Mapa de carpetas

```
docs/contexto.md           Documento de contexto del proyecto (no se edita)
scripts/                   Comandos de npm: dev:todo y las tareas del servicio de OCR
servicio-ocr/              Servicio de OCR en Python (FastAPI), con su propio README, plantillas y ejemplos
src/
  app/                     Rutas y control de acceso por rol
  components/ui/           Componentes base de shadcn/ui (generados; no se editan a mano salvo lo mínimo)
  components/layout/       Estructura: barra lateral, barra superior, selector de perfil, restablecer datos
  components/comunes/      Piezas compartidas por las pantallas: tablas, tarjetas, campos, errores, línea de tiempo
  datos/                   Datos de ejemplo en JSON, editables
  hooks/                   Hooks compartidos, como la carga de datos con estados de carga y error
  lib/                     Fechas en día/mes/año, etiquetas en español, números, gerencias y retención
  modelo/                  Tipos del dominio, estados, transiciones y permisos
  modulos/<módulo>/        Cada módulo con sus pantallas, lógica, tipos y pruebas juntos
    inicio/                Pantalla 1: contadores, bandeja, actividad y gráfico por rol
    solicitudes/           Pantallas 2, 3 y 4: crear, listar y asignar, detalle
    dev-ocr/               Verificación del OCR (solo en desarrollo)
  navegacion/              Catálogo único de pantallas: de ahí salen menú, rutas y permisos
  servicios/               Acceso a datos y OCR: contratos y sus implementaciones
  servicios/mock/          Repositorios sobre el JSON, con persistencia, reglas y auditoría
  servicios/ocr/           Contrato del OCR, simulado, real y la caída de uno al otro
  sesion/                  Catálogos comunes y perfil activo
```

Cada módulo nuevo va en `src/modulos/<módulo>/` con el mismo patrón, y se registra en `PANTALLAS_CONSTRUIDAS` de [src/app/rutas.tsx](src/app/rutas.tsx). Lo que usan varios módulos se sube a `components/comunes` o a `lib`, sin copiarlo.

En el inicio, [pendientes.ts](src/modulos/inicio/pendientes.ts) define una sola vez cada conjunto de pendientes, y de ahí salen contadores y bandeja. Así un contador no puede contradecir a su bandeja.

## Cómo conectar una API real

Las pantallas solo conocen la interfaz `Servicios` de [src/servicios/contratos.ts](src/servicios/contratos.ts), nunca el JSON. Para conectar una API:

1. Implementar `Servicios` con llamadas HTTP (por ejemplo, en `src/servicios/http/`).
2. Cambiar la fábrica en [src/servicios/index.ts](src/servicios/index.ts).

El contrato ya refleja lo que pide la arquitectura: listas siempre paginadas, y errores en lenguaje claro con número de seguimiento (`ErrorServicio`). Las operaciones de escritura se agregan en la parte que las necesita.

**Reglas y escrituras.** Cada escritura pasa por el repositorio, que valida permiso y estado, registra el evento de auditoría y aplica el cambio a todo o nada, también en las acciones en grupo. Las pantallas no registran nada por su cuenta.

- Los estados de la solicitud, sus transiciones y quién puede hacer cada acción están en un solo lugar: [src/modelo/solicitud.ts](src/modelo/solicitud.ts). Lo consultan las pantallas, para deshabilitar, y el repositorio, para rechazar. La API real deberá aplicar las mismas reglas en el servidor.
- Cada escritura recibe un `Actor` (usuario y rol). Con la API real saldrá de la sesión, no del cliente.
- Los filtros de la lista de solicitudes se aplican en el navegador, en [filtros.ts](src/modulos/solicitudes/filtros.ts), sobre lo que entrega el repositorio. Con muchos datos deben pasar al servidor.

**Persistencia del mockup.** Los cambios se guardan en `localStorage` a través de los repositorios y sobreviven a recargar. "Restablecer datos de ejemplo", en la barra superior, vuelve al estado inicial. Si cambia la forma de los datos, hay que subir `VERSION_DATOS` en [almacen.ts](src/servicios/mock/almacen.ts); lo guardado antes se descarta.

**Compatibilidad con SQL Server.** El modelo es relacional: las referencias son ids y cada arreglo corresponde a una tabla aparte (`roles`, `documentoIds`, `cajaIds`, `gerenciaIds`, `tipoDocumentalIds`, `campos` de un tipo). `valoresCampos` de un documento corresponde a una tabla documento-campo-valor. Las fechas viajan en ISO y solo se muestran en día/mes/año.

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
| Plantillas del OCR (zonas y expresiones por campo): los formularios reales no están definidos | `servicio-ocr/plantillas/*.yaml` |

Estas decisiones son propuestas de diseño de este prototipo, no reglas confirmadas:

- **Estados y transiciones del documento:** están en `TRANSICIONES_DOCUMENTO`, en [src/modelo/flujo.ts](src/modelo/flujo.ts).
- **Qué ve cada rol:** se define en el campo `roles` de [src/navegacion/pantallas.ts](src/navegacion/pantallas.ts). El contexto dice "usuario final y operativo" para búsqueda y panel. Aquí la búsqueda es para el usuario final y los roles operativos; la búsqueda operativa, para los roles operativos y el administrador; y el panel, solo para los roles operativos.
- **Quién crea una solicitud:** el usuario final (queda enviada) y Archivo Central (queda recibida).
- **Estado "enviada":** se agregó para lo que pide un usuario final. Archivo Central la recibe e indica el vagón, y recién entonces se puede asignar. El contador "Solicitudes por asignar" del Inicio incluye enviadas y recibidas.
- **Vagón:** lo define Archivo Central, no quien pide, y es obligatorio salvo en solicitudes solo digitales.
- **Cancelar:** se puede hasta antes de comenzar el registro. Con el registro en marcha ya hay documentos, así que no se cancela la solicitud entera. Quien la pidió puede cancelarla solo mientras está enviada. Reemplaza al estado "anulada" de la parte 1.
- **Reasignar:** Archivo Central puede cambiar de responsable también con el registro en marcha.
- **Completar una solicitud:** ninguna persona lo hace a mano; la regla existe para cuando el sistema la cierre al publicarse el último documento.
- **Acceso al detalle:** Archivo Central ve todas; Producción, las que tiene asignadas; el usuario final, las que pidió. Calidad y Digitalización no tienen esta pantalla.
- **Pantalla 4:** se dividió en "Mis solicitudes" (lista de Producción y del usuario final) y el detalle, porque hace falta una lista desde donde llegar a él.
- **Tipos documentales del formulario:** se ofrecen los de la gerencia elegida, sus subáreas y sus áreas superiores.
- **Solicitante:** si Archivo Central escribe el nombre exacto de un usuario, la solicitud queda vinculada a esa persona.
- **Código:** `SOL-AAAA-NNNN`, con numeración por año. Las solicitudes de ejemplo pasaron de 5 a 4 cifras para seguir este formato.
- **Hora de la auditoría:** los eventos nuevos usan el "hoy" fijo de la demo con la hora real del equipo.
- **Pantalla 10:** en el menú se llama "Subida a caja", porque la subida sustituye a la migración.
- **"Cajas por aprobar" (Archivo Central):** son las cajas con su lote en calidad. El flujo propuesto tiene una sola aprobación, la del lote, así que este contador no agrega una aprobación de caja.
- **Documentos por corregir (Producción):** cuenta borradores y observados por datos. Los observados por imagen vuelven a Digitalización, según el flujo.
- **Cambio de proceso:** el tiempo se cuenta desde la fecha final del documento, y solo para documentos publicados. Ver [src/lib/retencion.ts](src/lib/retencion.ts).
- **Cola de digitalización:** es del equipo, no de cada persona, e incluye por digitalizar, en curso y observados por imagen.
- **Actividad por rol:** son los eventos de quienes tienen ese rol. Una persona con dos roles aparece en ambos. El usuario final ve lo que hizo y lo que pasó con sus solicitudes, préstamos y vínculos.
- **Gráfico:** lotes aprobados por semana en Archivo Central y Calidad, documentos en Producción y páginas en Digitalización.
- **OCR y revisión:** el umbral para «requiere revisión» es 0,80 de confianza, y el texto libre siempre la pide porque el motor pierde tildes y espacios con seguridad falsa. Ambos se ajustan en las plantillas.
- **Número de soporte en los errores:** solo se ofrece cuando la persona no puede resolver el problema; un archivo ilegible o una acción no permitida ya dicen qué hacer.
- **"Mis solicitudes" del usuario final:** se agregó `solicitanteId` a la solicitud, porque antes el solicitante era solo un nombre. Falta confirmar si toda persona que solicita tendrá usuario en el sistema.
