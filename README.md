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
npm run ocr:instalar   # una sola vez: crea servicio-ocr/.venv, instala las dependencias y baja el modelo latino (unos 300 MB)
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
| 4B | Registro de documento con OCR, caja y contenedor | Lista |
| 4C | Registro en lote: carga múltiple, cola OCR en paralelo, revisión guiada | Lista |
| 5 | Cajas y contenedores, cierre de caja temporal a definitiva, etiquetas con código de barras | Lista |
| 6 | Digitalización con limpieza automática | En curso (hay avances de esta parte aún sin subir desde otra computadora) |
| 7 | Calidad con una sola aprobación por lote: cola de lotes, vista del lote, revisión documento por documento, aprobar o devolver con motivo | Lista |
| 7b | Demo guiada de la solicitud a publicado, al terminar la parte 7 | Pendiente |
| 8 a 10 | Ver el orden de construcción en el contexto | Pendiente |

Las pantallas pendientes ya tienen ruta y menú, muestran en qué parte se construyen y aceptan por URL el filtro con el que se abren (por ejemplo, `/solicitudes?estado=recibida`).

## Decisión sobre el OCR: real, por etapas

Las pantallas solo conocen la interfaz `OcrService` ([contrato.ts](src/servicios/ocr/contrato.ts)): recibe un archivo y devuelve los campos propuestos con su confianza, si requieren revisión y su posición en la página, más el código de barras y el texto leído.

- **Parte 1:** `OcrSimulado`, con datos de ejemplo. No lee el archivo.
- **Parte 4A (hecha):** servicio real en [servicio-ocr/](servicio-ocr/README.md) (FastAPI + RapidOCR), que corre en este computador o alojado (Render, ver `render.yaml`). Lo usa `OcrReal`.
- **Parte 4B (hecha):** la pantalla de Registro ([src/modulos/documentos](src/modulos/documentos)) muestra estos campos como sugerencias con su confianza y se validan ahí. El servicio usa el modelo latino de PP-OCRv5 y corrige los proveedores con el catálogo; las cifras comparadas están en su README.

**Cómo se elige.** La variable `VITE_OCR` (ver [.env.example](.env.example)) decide en un solo lugar, [src/servicios/ocr/index.ts](src/servicios/ocr/index.ts): `real` usa el servicio y `simulado` (o vacío) usa los datos de ejemplo. `npm run dev:todo` ya usa `real`.

**Si el servicio no está activo**, con `VITE_OCR=real` el frontend cae solo al simulado y muestra un aviso discreto. La demo nunca se rompe, y el resultado dice que es simulado (`simulado: true`) para no presentar datos de ejemplo como leídos. Un archivo ilegible o un tipo desconocido **no** caen al simulado: se informan, porque no son una caída del servicio.

**Dónde corre:** por defecto escucha solo en `127.0.0.1` y los documentos no salen del computador. Alojado en Render (`OCR_HOST=0.0.0.0`, `OCR_ORIGENES` con la dirección de Vercel) los documentos viajan a ese servidor: usar solo documentos de ejemplo. Para cambiar el motor de OCR o las plantillas por tipo documental, ver el [README del servicio](servicio-ocr/README.md).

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
  datos/                   Datos de ejemplo en JSON, editables. catalogo-sga.json es el catálogo real de tipos documentales y sus campos
  hooks/                   Hooks compartidos, como la carga de datos con estados de carga y error
  lib/                     Fechas en día/mes/año, etiquetas en español, números, gerencias y retención
  modelo/                  Tipos del dominio, estados, transiciones y permisos
  modulos/<módulo>/        Cada módulo con sus pantallas, lógica, tipos y pruebas juntos
    inicio/                Pantalla 1: contadores, bandeja, actividad y gráfico por rol
    solicitudes/           Pantallas 2, 3 y 4: crear, listar y asignar, detalle
    documentos/            Pantallas 5 y 5b: registro individual y en lote (OCR en paralelo, revisión guiada)
    cajas/                 Pantallas 6, 6b y 7: lista de cajas, detalle con asistente de cierre y etiquetas
    calidad/               Pantalla 11 y sus vistas: cola de lotes y documentos, lote (resumen y aprobación) y revisión de un documento (aprobar o devolver con motivo)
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

**Suposiciones de la Parte 5 (cajas y etiquetas):**
- El cierre de caja temporal requiere que todos los documentos se reasignen (no se pueden dejar atrás).
- La caja de destino debe ser del mismo tipo definitiva y de la misma gerencia; Producción puede cerrar cajas; Archivo Central también.
- El contenedor en destino se puede cambiar documento por documento en el asistente; si no se modifica, conserva el que tenía.
- El código de barras de las etiquetas usa el estándar Code 128 (`jsbarcode`). El tamaño de la etiqueta es configurable en mm desde la misma pantalla.
- El número visible de la caja temporal empieza con `0130` y el de las definitivas con `02` (igual que en los datos de ejemplo del SGA actual).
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
- **Completar una solicitud:** ninguna persona lo hace a mano; el sistema la cierra cuando Calidad publica su último documento (parte 7, regla en [src/modelo/calidad.ts](src/modelo/calidad.ts)).
- **Acceso al detalle:** Archivo Central ve todas; Producción, las que tiene asignadas; el usuario final, las que pidió. Calidad y Digitalización no tienen esta pantalla.
- **Pantalla 4:** se dividió en "Mis solicitudes" (lista de Producción y del usuario final) y el detalle, porque hace falta una lista desde donde llegar a él.
- **Tipos documentales del formulario:** se ofrecen los de la gerencia elegida, sus subáreas y sus áreas superiores.
- **Solicitante:** si Archivo Central escribe el nombre exacto de un usuario, la solicitud queda vinculada a esa persona.
- **Código:** `SOL-AAAA-NNNN`, con numeración por año. Las solicitudes de ejemplo pasaron de 5 a 4 cifras para seguir este formato.
- **Fecha y hora de la auditoría:** los eventos nuevos llevan la fecha y la hora reales (zona America/La_Paz), no el "hoy" fijo de la demo, que solo se usa para los contadores, los plazos y el gráfico del Inicio. Las fechas por defecto de Nueva solicitud y de la creación de cajas también son las reales. Así un evento de hoy no queda con la fecha de ayer. Los eventos guardados antes de este cambio conservan la fecha que tenían.
- **Historial de un documento:** se ve en un panel lateral al hacer clic en un documento, en el detalle de una caja (`/cajas/:id`) o en la pestaña Documentos de una solicitud (`/solicitudes/:id`). No tiene pantalla propia todavía.
- **Pantalla 10:** en el menú se llama "Subida a caja", porque la subida sustituye a la migración.
- **"Cajas por aprobar" (Archivo Central):** son las cajas con su lote en calidad. El flujo propuesto tiene una sola aprobación, la del lote, así que este contador no agrega una aprobación de caja.
- **Documentos por corregir (Producción):** cuenta borradores y observados por datos. Los observados por imagen vuelven a Digitalización, según el flujo.
- **Cambio de proceso:** el tiempo se cuenta desde la fecha final del documento, y solo para documentos publicados. Ver [src/lib/retencion.ts](src/lib/retencion.ts).
- **Cola de digitalización:** es del equipo, no de cada persona, e incluye por digitalizar, en curso y observados por imagen.
- **Actividad por rol:** son los eventos de quienes tienen ese rol. Una persona con dos roles aparece en ambos. El usuario final ve lo que hizo y lo que pasó con sus solicitudes, préstamos y vínculos.
- **Gráfico:** lotes aprobados por semana en Archivo Central y Calidad, documentos en Producción y páginas en Digitalización.
- **OCR y revisión:** el umbral para «requiere revisión» es 0,80 de confianza, y el texto libre no supera 0,75 salvo que coincida exacto con una lista conocida. Se ajustan en las plantillas. En pantalla, «Confianza alta» es 0,90 o más.
- **Número de soporte en los errores:** solo se ofrece cuando la persona no puede resolver el problema; un archivo ilegible o una acción no permitida ya dicen qué hacer.
- **"Mis solicitudes" del usuario final:** se agregó `solicitanteId` a la solicitud, porque antes el solicitante era solo un nombre. Falta confirmar si toda persona que solicita tendrá usuario en el sistema.

**Registro de documento (parte 4B).** Supuestos de este prototipo, no reglas confirmadas:

- **Código de barras:** el sistema lo asigna al guardar el borrador por primera vez (el siguiente número de 9 dígitos) y nunca se escribe. Un adjunto recibe el suyo.
- **Cajas:** el número lo asigna el sistema con 9 dígitos (prefijo `0130` para temporales y `02` para definitivas) y no repite uno existente. El «código anterior» es opcional y de 9 dígitos. La clave interna es aparte (`cx-N`), porque los números se reciclan.
- **Contenedor:** es una referencia dentro de la caja (por ejemplo, «Carpeta 01»), no un estante. Sus tipos están en `datos/configuracion.json`.
- **Aprobar el registro:** «Registrar» pasa el documento de borrador o «observado por datos» a «por digitalizar», o a «en calidad» si volvió de una observación de datos. «Guardar borrador» pide solo el tipo y la gerencia.
- **Avance de la solicitud:** cuenta documentos registrados sobre el total declarado; los adjuntos y los borradores no cuentan. La solicitud pasa a «En proceso» al comenzar el registro.
- **Duplicados:** un documento es posible duplicado si otro del mismo tipo, no anulado, tiene iguales todos sus campos identificadores (sin tildes ni mayúsculas) y no vacíos. No bloquea: para registrar se pide un motivo, que queda en el historial.
- **El archivo no se guarda:** en la demo se lee con el OCR y se muestra, pero no se conserva al registrar. Con una API real se subiría al almacenamiento.
- **Quién registra:** solo la persona de Producción responsable de la solicitud.
- **Campos que se completan solos:** al escribir un número de pedido ya registrado se ofrece completar GES, contrato marco y proveedor con los de ese pedido; «Crear uno como este» copia los campos comunes y deja vacíos los identificadores.
- **Sin guardia de cambios:** salir de la pantalla con cambios sin guardar no avisa todavía.

**Suposiciones de la Parte 7 (Calidad con una sola aprobación por lote):**
- **Qué es un lote:** un registro (`datos/lotes.json`) ligado a una caja; sus documentos lo señalan con `loteId`. El prototipo no crea lotes: los de ejemplo vienen ya armados (LOTE-2026-0162, con 15 documentos, es el que está en calidad). Un documento reenviado a Calidad sin lote queda «suelto».
- **Una sola aprobación por lote:** «Aprobar lote» publica de una vez todos los documentos «En calidad» del lote. Si alguno trae avisos de limpieza, la confirmación los lista y pide confirmar. Alternativa: «Revisar documento por documento», donde se puede aprobar o devolver cada uno.
- **Si se devuelve un documento de un lote,** sale del lote (pierde su `loteId`, y el lote baja sus cifras de documentos y páginas) y queda «Observado por imagen» hasta que Digitalización lo corrija y lo reenvíe; al volver a Calidad aparece suelto, no regresa al lote. El resto del lote se puede aprobar sin esperarlo.
- **Un lote queda «Aprobado»** cuando todos sus documentos vigentes (sin los devueltos ni los anulados) están publicados, ya sea con «Aprobar lote» o aprobando uno a uno. Al aprobarse guarda la fecha real, y sus «aprobados» y «aceptados» quedan iguales a los documentos publicados (esos dos conceptos siguen sin confirmar). Los devueltos que seguían ligados al lote (los de los datos de ejemplo) salen de él en ese momento.
- **Historial:** aprobar un lote registra un evento en el lote y uno por cada documento publicado; devolver un documento registra un evento en el documento y otro en el lote («Un documento salió del lote»).
- **Quién decide:** solo el rol Calidad aprueba o devuelve. Se mantiene la matriz de pantallas existente: las pantallas de Calidad son solo para ese rol; los demás roles ven el estado en sus propias pantallas y en el historial. Aun así, el servicio rechaza la decisión de cualquier otro rol.
- **Devolver** pasa el documento a «Observado por imagen» (estado que ya existía) y crea una observación abierta con el motivo. El motivo es obligatorio (entre 10 y 300 letras) y se puede señalar una página. «Devolver a Producción» por un error de datos no se construyó: el contexto no lo define para esta parte. Aprobar deja resueltas las observaciones abiertas del documento.
- **Orden de la cola:** los lotes con más documentos con avisos van primero; entre los documentos sueltos, primero los que traen avisos, luego los de conteo de páginas distinto y al final los devueltos. Es una propuesta de ejemplo.
- **Caja:** pasa a «Aprobada» cuando todos sus documentos (menos los anulados) están publicados. Si Calidad devuelve un documento de una caja «En calidad», la caja vuelve a «En digitalización». Las cajas ya aprobadas o cerradas no cambian.
- **Solicitud:** pasa a «Completada» cuando todos sus documentos (menos los anulados) están publicados. Estas dos reglas y las del lote viven en [src/modelo/calidad.ts](src/modelo/calidad.ts) y no se modificó `flujo.ts`.
- **Documentos de ejemplo sin imagen** (la mayoría de los datos iniciales) se pueden aprobar igual para poder probar el flujo; la revisión y la confirmación del lote lo avisan.
- **Búsqueda:** no se construyó (parte 8). Un documento aprobado queda con el estado «Publicado», que es lo que la búsqueda usará.
- El módulo de Calidad reutiliza el comparador de páginas y la insignia de limpieza de `modulos/digitalizacion/` (solo se importan, no se modifican).

**Catálogo real del SGA (parte 8c):**
- **Un solo archivo:** [src/datos/catalogo-sga.json](src/datos/catalogo-sga.json) trae los 27 tipos documentales con sus campos, las listas reutilizables (Nivel PTD y Tipo de Proceso) y los campos comunes. Dice «catálogo real del SGA, se irá completando». Reemplaza a `tipos-documentales.json` y `campos.json`. [src/datos/catalogo.ts](src/datos/catalogo.ts) lo convierte a lo que usa el sistema y rechaza errores con un mensaje claro.
- **Cómo ampliarlo:** copiar un bloque de `tipos` y cambiar `id`, `nombre` y `campos`. Cada campo lleva `etiqueta`, `control` (`texto`, `fecha`, `lista`, `casilla`), `obligatorio` y, si hace falta, `porDefecto`. Con `lista` usa una de las listas reutilizables. El id de un campo sale de su etiqueta: el mismo nombre en dos tipos es el mismo campo.
- **Pendiente:** los 18 tipos sin campos confirmados (1 y 11 a 27) llevan 4 campos provisionales (Nivel PTD, Fecha de Inicio, Fecha Fin, RefGestión) y el comentario `PENDIENTE: campos reales de este tipo`; otra herramienta los completará. También son pendientes las opciones del tipo de proceso de «Cartas» y las listas del clasificador y del dossier, que pueden seguir.
- **Proveedor:** es el mismo selector en todos los tipos que lo tienen; «Código de Proveedor» es un campo de texto aparte. «Solicitud de Pedido», «Contrato Marco/Pedido», «Proveedor» y las fechas de inicio y fin se guardan en los datos fijos del documento (los que usan la búsqueda y el OCR); el resto, en `valoresCampos`.
- **Gerencias y clase:** los 27 tipos aplican a todas las gerencias (el catálogo real no las restringe). La clase queda como dato de ejemplo editable: fiscalización (Fiscalización de Contratos Administrativos y Migración Boletín de Medición) y contrato (Contrato SAP, Proceso de Contratación y Respaldos Adenda).
- **Duplicados:** solo «Contrato SAP» define identificadores (Solicitud de Pedido y Contrato Marco/Pedido); ningún otro tipo avisa de duplicados.
- **Formulario:** al elegir el tipo, los campos aparecen solos (no hay «Traer campos»), en el orden del catálogo. Los obligatorios se resaltan en amarillo con borde rojo, bloquean «Registrar» y no «Guardar borrador». Al cambiar de tipo se reemplazan los campos y se avisa de los datos escritos que se perderían. «Se digitaliza» y «Se escanea» empiezan en «No».
- **OCR:** `servicio-ocr/` no cambió. Cada tipo dice con `plantillaOcr` qué plantilla del servicio lo lee (Migración Boletín de Medición, Anexos Procesos, Contrato SAP y PAGO A PROVEEDORES - CONTRATACION DIRECTA); el front traduce los ids ([ocr-con-catalogo.ts](src/servicios/ocr/ocr-con-catalogo.ts)). Los demás tipos no se leen con OCR. El relleno solo llena los campos que tienen equivalente.
- **Datos de ejemplo:** los 107 documentos pasaron a tipos reales (Boletín de medición → Migración Boletín de Medición, Pedido de compra → Anexos Procesos, Informe de fiscalización → Fiscalización de Contratos Administrativos, Factura de proveedor → PAGO A PROVEEDORES - CONTRATACION DIRECTA, Contrato de servicios → Contrato SAP, Adenda de contrato → Respaldos Adenda, Libro contable → Información Financiera, Legajo de personal → FILE DEL PERSONAL) y 12 se reasignaron a Cartas, Clasificador, CORRESPONDENCIA, Comprobante RT y EPP y Datos del Personal PEB, con valores ficticios. Los tiempos de retención de los tipos nuevos son de ejemplo.
