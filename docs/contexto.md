# Sistema de gestión de archivos – estructura para el prototipo

Nov 4, 2026 · @Flavia

## Resumen

El sistema lleva un documento físico desde que llega a Archivo Central hasta que queda digitalizado, aprobado y visible en el SGA. Hoy el proceso tiene muchos pasos manuales y repetidos; el prototipo (solo mockup) debe mostrar el mismo recorrido con menos pasos.

La idea central, en simple:

**Solicitud → Documento → Caja → Digitalización → Lote → Aprobación → Publicado en SGA**

- **Solicitud:** un código genérico que agrupa cualquier cantidad de documentos. Es la "carpeta de trabajo" que se asigna a una persona.
- **Documento:** cada expediente, con su código de barras y sus datos (pedido, boletín, GES, contrato, proveedor).
- **Caja y contenedor:** dónde se guarda el documento. La caja puede ser temporal (vagones) o definitiva; el contenedor es una referencia dentro de la caja (ver "Lo que se vio explorando el SGA real").
- **Lote:** conjunto de documentos digitalizados de una caja que se migra y se aprueba junto.
- **Observación:** error marcado en rojo que hay que corregir antes de aprobar.

Alcance: solo mockup. No hay base de datos real, pero el OCR sí debe funcionar en el mockup: se sube un documento de ejemplo y el sistema propone los campos para validarlos. El resto de las pantallas usa datos de ejemplo.

## Actores y roles

Los nombres pueden estar incompletos o mal escritos: hay que confirmarlos con ellos.

| Área | Personas encargadas | Qué hace en el proceso |
| --- | --- | --- |
| Archivo Central | ---- | Recibe y filtra solicitudes, valida y coordina con el usuario solicitante |
| Producción | ----- | Organiza el documento físico, lo registra en el SGA, crea la caja |
| Digitalización | ----- | Escanea, limpia las imágenes y migra |
| Control de calidad | ----- | Revisa imagen por imagen y aprueba antes de pasar al SGA |
| Usuario final / gerencias | ----- | Pide el documento y lo busca ya publicado |

## Flujo actual (como lo hacen hoy)

Son seis fases. Cada una tiene un responsable distinto y varias pantallas del SGA.

**Fase 1 – Recepción (Archivo Central)**

1. El usuario llena un formulario con el número de solicitud y los campos que se encuentran en el formulario.
2. Archivo Central tiene una vista predeterminada por gerencia y registra todo en una planilla.
3. Los documentos quedan en una ubicación temporal en los vagones, porque ese día no se guardan en caja.
4. Al día siguiente se asigna la solicitud a un responsable (quien registra). Al asignarla, pasa sola a la lista de Producción.
5. Sean o no, muchos documentos, van como una sola solicitud, con un código genérico.

**Fase 2 – Organización (Producción)**

6. Se recupera la documentación física o digital.
7. Si es física: se clasifica, se ordena, se cuentan las páginas y se anotan atrás de la hoja (en digital se cuentan las imágenes).

**Fase 3 – Registro en el SGA (Producción)**

8. Se crea una caja (reusan números de caja viejos) y se elige la ubicación temporal.
9. Se elige la gerencia y aparece un formulario: tipo (fiscalización o contrato), proveedor (código, empresa, nombre), número de pedido, GES, contrato marco, boletín (número y detalle). El sistema recuerda lo registrado antes; la persona solo valida o actualiza. Se pone fecha de inicio y fecha final.
10. Al guardar sale un panel para el número de caja. Si es físico, se imprime la etiqueta y queda registrado.
11. El documento se envía a "archivo intermedio" (una verificación: Archivo compara el papel con el registro y puede rechazarlo). Luego hay que volver a entrar solo para aprobar caja y contenedor, y guardar y salir.
12. Pasa a una caja temporal: a los vagones de producción si hay más registros de esa gerencia, o a control de calidad y luego a digitalización. Se hace una verificación macro de los datos más relevantes (pedidos, boletines, GES).

**Fase 4 – Digitalización (Digitalización)**

13. Se escanea. Luego se limpian las imágenes (manchas de grapa, bordes negros) con un programa, y otro programa endereza los PDF. Los documentos de más de 100 páginas se dividen en partes de 50 al convertir las imágenes en PDF (programa de renderización), y después hay que unirlas a mano para migrar.
14. Migración (PaperPort): se copia la documentación a una carpeta temporal, se elige la carpeta de la caja creada, se marca en verde si está bien, y se descarga el PDF e importa el archivo. La caja debe existir en el sistema, el documento solo se migra a su propia caja, y debe estar en estado "digitalización". Los errores salen en rojo.

**Fase 5 – Control de calidad (Juan Carlos)**

15. Revisa imagen por imagen que el código de barras coincida y aprueba cada documento uno por uno. Después aprueba el lote, hace otra confirmación en "estado de caja → aprobar caja", y recién ahí el documento aparece en el SGA.

**Fase 6 – Cierre**

16. Se descargan las planillas. Los documentos vuelven a los vagones de Archivo Central. Al juntar cierta cantidad, pasan de caja temporal a caja definitiva: se cambia el número de caja y contenedor (hoy con una macro en Excel, antes documento por documento).

## Qué se puede simplificar

Estos son los pasos que ellos mismos calificaron de innecesarios o lentos. Para el prototipo, cada uno se vuelve una decisión de diseño.

| Problema hoy | Propuesta para el sistema nuevo |
| --- | --- |
| "Archivo intermedio" es una verificación aparte: Archivo compara el papel con el registro y puede rechazarlo | Mantener esa verificación del papel contra el registro, pero dentro de Calidad, sin bandeja aparte ni reingreso |
| Hay que reingresar al documento solo para aprobar caja y contenedor | Definir caja y contenedor al registrar; sin aprobación aparte |
| Aprobar documento por documento (1000 docs = 1000 entradas) antes de aprobar el lote | Aprobar el lote completo y revisar solo los que tengan observaciones |
| Después de aprobar el lote hay otra confirmación (aprobar caja) | Una sola aprobación final |
| Solo se puede migrar si el documento está en "digitalización" (regla pensada para un equipo grande) | Estados más simples; el equipo ahora es chico |
| La persona crea el documento a mano desde cero | OCR: el sistema lee el pedido o boletín y propone los campos; la persona solo valida |
| Cambiar caja y contenedor en el SGA se hizo con macro de Excel | Seleccionar varios documentos y asignar "caja 1, contenedor 5" de una vez |
| Documentos de más de 100 páginas se dividen en 50 y hay que volver a unirlos | Procesar sin dividir, o unir automáticamente |
| Limpiar imágenes una por una, con otro programa para enderezar | Atajos de teclado y limpieza/enderezado automáticos |
| La búsqueda pide muchos campos para encontrar algo | Búsqueda simple tipo buscador con filtros |
| Documentos con muchas imágenes tardan mucho en descargar | Carga por páginas y miniaturas |

Dos cosas a tener en cuenta de los datos: el número de pedido se repite (mismo contrato en varios documentos), así que **no puede ser clave única**; y la búsqueda ya no se basa en pedido o BM, sino en el **código de barras del documento**.

## Flujo propuesto

El recorrido baja a cinco pasos y una sola aprobación: desaparecen el archivo intermedio, la aprobación documento por documento y la confirmación doble de caja.

&#91;embedded content: flujo propuesto · 5 pasos, 1 decisión\]

Si el control de calidad encuentra observaciones, el documento vuelve al paso 2 o al 3, según dónde esté el error; si no, queda publicado y se puede buscar. La migración deja de ser un paso aparte: es la subida del archivo digitalizado a su caja.

Los cinco pasos del flujo propuesto, en texto:

1. **Recepción** (Archivo Central): se recibe la solicitud con su código genérico y se asigna a un responsable.
2. **Registro** (Producción): se registra cada documento con OCR y validación, y se asigna directo a su caja y contenedor.
3. **Escaneo y digitalización** (Digitalización): se escanea o sube el archivo a su caja, y el sistema limpia y endereza las imágenes; la persona revisa solo las páginas dudosas.
4. **Calidad** (Control de calidad): verifica el papel contra el registro y las imágenes, y da una sola aprobación del lote.
5. **Publicado:** el documento queda visible y se puede buscar.

Si Calidad deja observaciones, el documento vuelve al paso 2 (error de datos) o al paso 3 (error de imagen).

## Datos que necesita el sistema

Estas son las "cosas" que el sistema debe guardar y los campos que mencionaron. Los formularios reales (boletín, pedido, GES) los van a mandar después; esta lista sirve para armar el mockup y luego comparar.

| Entidad | Para qué sirve | Campos principales |
| --- | --- | --- |
| Solicitud | Agrupa varios documentos que llegan juntos | Código genérico, fecha de recepción, gerencia, solicitante, responsable asignado, estado, ubicación temporal (vagón), cantidad de documentos |
| Documento | Es lo que se registra, digitaliza y busca | Código de barras, solicitud, tipo (fiscalización o contrato), gerencia, número de pedido, número de boletín, detalle del boletín, GES, contrato marco, proveedor, fecha inicio, fecha final, formato (físico o digital), cantidad de páginas/imágenes, estado, caja |
| Proveedor | Se repite en muchos documentos | Código de proveedor, empresa, nombre |
| Caja | Donde se guarda el documento | Número de caja, tipo (temporal o definitiva), contenedor, ubicación, gerencia, estado, persona que la trabaja |
| Imagen / página | Cada hoja digitalizada | Documento, número de página, archivo, estado de limpieza |
| Lote de migración | Conjunto que se migra y aprueba junto | Caja, documentos incluidos, fecha, resultado (verde o rojo), usuario |
| Observación | Errores marcados en rojo | Documento, tipo de error, descripción, estado (abierta o resuelta), quién la marcó |
| Usuario | Quién hace cada cosa | Nombre, roles (puede tener varios), área |
| Historial | Trazabilidad | Quién, qué hizo, cuándo, sobre qué documento o caja |

Tres decisiones de datos importantes:

- **El número de pedido se repite.** Hay varios documentos con el mismo número de contrato, así que la clave del documento debe ser su código de barras.
- **Los números de caja se reciclan.** Una caja necesita un identificador interno aparte de su número visible, para no mezclar historiales.
- **Los datos se recuerdan.** Proveedor y datos de boletín ya registrados se autocompletan; la persona solo valida o corrige.

## Lo que muestra el manual del SGA actual

El manual (Ayuda SGA 3.1, 26 diapositivas) describe lo que ve el usuario en el SGA. Cambia o agrega esto a lo que ya teníamos:

- **Archivo intermedio es una verificación, no solo una bandeja.** El registro nace como *borrador*. Al cambiarlo a "Enviar a Archivo Intermedio" y salvar, queda *pendiente* mientras ese archivo verifica. Si el documento físico no es igual al registro, pasa a *rechazado*, vuelve a quien lo registró y debe corregirlo. Corrijo lo que expliqué antes: no es solo un paso tonto, cumple la función de comprobar que el papel y el sistema coinciden.
- **Tres estados de entrega en el inicio:** borradores, pendientes y rechazados, con contador y enlace "Ver documentos".
- **Préstamo de documentos (no lo mencionaron en el audio).** Desde la búsqueda se pide prestado un documento físico; los estados son *sin enviar*, *en proceso* y *en mi poder*, y hay una pantalla "Mis solicitudes de préstamo". Conviene preguntar si entra en el prototipo.
- **Iconos en los resultados:** adjunto, documento, sin imagen, con imagen, y una bandera con 4 estados (disponible, solicitud pendiente, pendiente de atención en archivo, en mi poder).
- **Carpeta virtual:** en los resultados se puede "agregar a carpeta virtual" para juntar documentos.
- **Adjuntos:** un documento puede tener adjuntos, que se crean igual que un documento nuevo.
- **Tres pestañas al registrar:** datos del documento, datos adicionales (sirven para las búsquedas) y adjuntos. Los campos con asterisco son obligatorios.
- **Los campos cambian según gerencia y tipo documental.** Por ejemplo, el tipo "Libro contable" pide volumen/tomo, sociedad y ejercicio. Entonces el formulario debe ser dinámico, no uno fijo.
- **Entrega masiva:** se elige gerencia y tipo, se pegan filas desde Excel, se "valida" (las filas con error salen en rosado) y se "suben documentos" (todo queda verde). Esto ya cubre parte de lo que hace la macro de Excel.
- **Búsqueda actual:** título/tema/gestor, código de documento, código de caja, gerencia, tipo documental, fecha inicio y fin, más filtro por campos del tipo elegido. Todos los datos llenos deben coincidir a la vez, por eso resulta tan rígido. Cada resultado muestra proceso, ubicación de caja, contenedor, código de caja, código de barras, gerencia, gestor y total de documentos encontrados.

## Lo que se vio explorando el SGA real

Con las capturas y los documentos (manual con imágenes, Configuraciones, Creación de tipo documental, Catálogo v20) se completó esto. Lo marcado como "lectura mía" no está confirmado.

- **Menú principal:** Inicio, Configuración, Documentos, Operaciones y Reportes. En Inicio hay tres botones: Buscar, Buscar por campos y Nuevo documento.
- **Menú Documentos:** Entrega de documentos, Búsqueda, Mis solicitudes de préstamos, Tabla de retención y Vínculos.
- **Menú Operaciones:** Admin Cajas; Digitalización (Calidad de imágenes, Estado de cajas, Resumen de migraciones) y Préstamos. Es decir, la digitalización y la calidad ya existen como pantallas, pero escondidas en submenús y separadas.
- **Formulario Nuevo documento:** código del documento, título, fecha del documento, folio, observaciones, versión (original o copia), "se digitaliza" y "se escanea" (cada uno Sí/No), gerencia y tipo documental con "Traer campos". Después se agregan los campos propios del tipo.
- **Datos que el sistema llena solo (salen en gris):** código de barras, referencia de contenedor, fecha de registro y gestor. El código de barras nunca se escribe a mano.
- **Seguridad:** cinco niveles: pública, corporativa, reservada, confidencial y secreta. También hay formato físico o digital y un campo "tema".
- **Se digitaliza / se escanea:** son dos preguntas distintas. Lectura mía: "escanear" es pasar el papel por el escáner y "digitalizar" es el proceso completo de dejar la imagen en el sistema. Hay que confirmarlo.
- **Tipos documentales y campos:** unos 130 tipos y unos 397 campos reutilizables en 26 catálogos. Cada tipo tiene su lista de campos con orden, si sirve para carga masiva (G) y si es obligatorio (O); esa lectura de G y O es mía. Cada tipo guarda tres tiempos (activo, semiactivo y pasivo) que deciden cuándo pasa de Archivo Intermedio a Archivo Central y a Custodia Externa; un tiempo de 0 en custodia externa significa que ese tipo no llega allí. Las unidades (meses o años) están sin confirmar.
- **Gerencias:** forman un árbol de hasta cuatro niveles (por ejemplo PEB / CORP / CAS) y los permisos se dan por gerencia con cinco iconos: Principal, Entregar, Buscar, Ver imagen y Prestar.
- **Roles vistos en reportes:** AC (Archivo Central), DIG (digitalización), CE (custodia externa), Reciclaje y varios con prefijo AA, AI o AT por área. Qué significa cada uno está por confirmar.
- **Cajas:** tienen código y código anterior (por eso a veces se ven dos códigos), ubicación, precintos 1 y 2, proceso (AI, AC o CE), gerencia y descripción. "Caja RANSA" sugiere que la empresa de custodia externa numera sus propias cajas (inferencia mía).
- **Contenedor:** lectura mía: es una referencia dentro de la caja (carpeta, anillado, sobre, CD, etc.), no un estante. Corrijo lo que dije antes.
- **Préstamos:** pestañas por estado (por enviar, en proceso, en mi poder); desde "en mi poder" se pide la devolución. El manual viejo dice que la devolución se coordinaba por teléfono o correo.
- **Vínculos:** grupos con nombre y descripción para juntar documentos (la "carpeta virtual").
- **Órdenes:** al enviar a Archivo Intermedio se genera una orden de recogida, con formulario físico firmado, y existe una orden de trabajo para transportar cajas de un proceso a otro (transferir, anular, verificar).
- **Fallos vistos:** una consulta grande en Tabla de retención colgó el sistema (error 503) y la pantalla de Admin Cajas mostró un error técnico crudo de .NET. El sistema nuevo debe paginar los resultados y mostrar mensajes claros.
- **Estado de cajas ("Aprobar cajas"):** tabla con código de caja, fecha de recepción, fecha de inicio y cantidad de documentos, aprobados, rechazados, pendientes y aceptados. Es la confirmación extra de caja que mencionaron en la reunión; en la captura estaba vacía.
- **Resumen de migraciones:** el ítem existe en el menú pero al hacer clic no abre ninguna pantalla (no se pudo ver). Lectura mía: resumir lo migrado por caja o por fecha; hay que preguntar si está sin terminar, sin permiso o roto.
- **Histórico de estados (Operaciones):** da error porque falta la tabla de auditoría (dbo.AUDIT\_LOG\_DATA) en el servidor consultado, que parece distinto del primero que se vio. Confirma que existe un historial de estados; en el sistema nuevo conviene mostrarlo como pestaña "Historial" dentro de cada documento y de cada caja.
- **Solicitudes canceladas (Operaciones → Préstamos):** pantalla de Archivo con filtro por proceso, botón "Procesar cancelados" y acciones Historial de transferencias, Ver documentos, Validar caja y Ver reporte. En la captura estaba vacía y el filtro solo ofrecía "Todos".
- **Reporte "Lotes aprobados por mes" (Reportes → Digitalización → Aprobados por mes):** se abre en otra página del servidor de reportes, con selector de mes, exportar e imprimir. Columnas: caja, lote, recibido, enviado, aprobado, docs, aprobados, aceptados y páginas. Es la fuente natural para el panel de productividad del sistema nuevo (lotes, documentos y páginas por mes, y días desde que se recibe una caja hasta que se aprueba).

## Entidades nuevas que faltaban

Se suman a la tabla de "Datos que necesita el sistema":

| Entidad | Para qué sirve | Campos principales |
| --- | --- | --- |
| Tipo documental | Define qué campos pide y cuánto tiempo se guarda | Nombre, gerencias que lo usan, lista de campos (orden, obligatorio, carga masiva), tiempos AI/AC/CE |
| Campo | Pieza reutilizable de formulario | Nombre, tipo (texto, número, casilla, lista, fecha), catálogo |
| Gerencia | Árbol de áreas | Código, nombre, gerencia padre, nivel |
| Permiso | Qué puede hacer cada usuario en cada gerencia | Usuario, gerencia, principal, entregar, buscar, ver imagen, prestar |
| Seguridad | Nivel de acceso del documento | Pública, corporativa, reservada, confidencial, secreta |
| Documento padre e hijo | Expediente con sus adjuntos | Padre, hijos, tipo de relación |
| Préstamo | Pedir un documento físico | Solicitante, documento, estado, fecha de envío, fecha de devolución |
| Vínculo | Carpeta virtual | Nombre, descripción, documentos, dueño |
| Orden de recogida | Respaldo al enviar a Archivo Intermedio | Número, gestor, documentos, firma de entrega |
| Orden de transporte | Mover cajas entre procesos | Origen, destino, cajas, estado (transferida, anulada, verificada) |
| Tabla de retención | Cuándo pasa un tipo de AI a AC y a CE | Tipo documental, tiempos de cada proceso, unidad |

Ajustes a lo anterior: la caja lleva además código anterior y dos precintos; el contenedor es una referencia dentro de la caja; y cada documento lleva nivel de seguridad y puede tener padre.

## Mejoras propuestas a partir del SGA real

- **OCR con validación lado a lado:** imagen a la izquierda, formulario con los campos propuestos a la derecha.
- **Datos comunes del lote:** lo que se repite (gerencia, tipo, proveedor, fechas) se escribe una vez para todos.
- **Atajos de llenado:** autocompletar, "crear uno como este" y generar series (por ejemplo del boletín 10 al 25).
- **Tabla editable dentro del sistema** con "rellenar hacia abajo", para no pasar por Excel; pegar desde Excel queda como opción.
- **Aviso de posibles duplicados, sin bloquear:** por cada tipo documental, el administrador marca cuáles campos lo identifican y el sistema avisa si otro documento coincide en todos. Las versiones y copias son legítimas, por eso solo avisa. El código de barras no sirve para esto porque se asigna al registrar.
- **Asignar caja y contenedor a muchos documentos a la vez.**
- **Calidad como verificación única:** compara el papel con el registro y aprueba el lote entero.
- **Alertas de tiempos:** el sistema avisa cuando un documento ya debe pasar de AI a AC o a custodia externa.
- **Resultados paginados y errores en lenguaje claro**, a diferencia de lo visto en el SGA actual.

## Pantallas del mockup

Propongo 18 pantallas, ordenadas como las usaría cada rol. Para el prototipo bastan las 6 primeras del flujo principal más la búsqueda.

| # | Pantalla | Quién | Qué muestra |
| --- | --- | --- | --- |
| 1 | Inicio por rol | Todos | Bandeja con lo pendiente de cada persona y contadores |
| 2 | Nueva solicitud | Archivo Central | Formulario con número de solicitud, gerencia y campos del documento |
| 3 | Solicitudes y asignación | Archivo Central | Lista por gerencia; asignar responsable pasa la solicitud a Producción |
| 4 | Detalle de solicitud | Producción | Documentos de la solicitud, estado de cada uno |
| 5 | Registro de documento | Producción | Formulario con campos sugeridos por OCR, para validar; caja temporal o definitiva en la misma pantalla |
| 6 | Cajas y contenedores | Producción | Crear o elegir caja, ver quién la trabaja, mover varios documentos de caja o contenedor a la vez |
| 7 | Etiqueta | Producción | Vista previa e impresión de la etiqueta con código de barras |
| 8 | Cola de digitalización | Digitalización | Documentos con caja y código asignados |
| 9 | Limpieza automática y revisión | Digitalización | Antes y después de la limpieza automática (manchas de grapa, bordes negros, enderezado); lista de páginas dudosas con atajos para corregirlas a mano |
| 10 | Migración | Digitalización | Cargar archivos de una caja; verde si está bien, rojo con observación |
| 11 | Control de calidad | Control de calidad | Revisión por página, código de barras, observaciones, una sola aprobación del lote |
| 12 | Búsqueda y panel | Usuario final y operativo | Filtros, resultados y contadores (ver la sección siguiente) |
| 13 | Préstamos y solicitudes | Usuario final y Archivo Central | Pedir un documento físico, ver su estado y pedir la devolución; Archivo ve las solicitudes canceladas (filtro por proceso, procesar, validar caja) |
| 14 | Vínculos (carpeta virtual) | Todos | Crear grupos de documentos con nombre y descripción, y agregar desde la búsqueda |
| 15 | Tabla de retención | Archivo Central | Tiempos AI/AC/CE por tipo documental y documentos próximos a pasar de proceso, con paginación |
| 16 | Administración | Administrador | Campos, tipos documentales (con campos identificadores y tiempos), gerencias, usuarios y permisos |
| 17 | Órdenes de recogida y transporte | Archivo Central | Generar, transferir, anular y verificar órdenes de movimiento de cajas |
| 18 | Estado de cajas y resumen | Archivo Central y Calidad | Cajas por proceso y estado, con los contadores y gráficos dentro del sistema |

## Búsquedas: usuario final y operativa

Hay dos tipos de búsqueda con públicos distintos. Hoy piden demasiados campos para encontrar algo; la idea es una caja de texto que se pueda afinar con filtros.

|  | Búsqueda de usuario final | Búsqueda operativa |
| --- | --- | --- |
| Para quién | Quien consulta docu<https://claude.ai/artifact/VyaXGcj9oELB9L64TveRVz>mentos ya publicados | Quien registra, digitaliza o aprueba |
| Cómo se busca | Un solo cuadro de texto tipo buscador (nombre, descripción) | Campos exactos |
| Filtros | Tipo, área, gerencia, empresa, rango de fechas o años | Caja, contenedor, código de barras, número de pedido, solicitud, estado, responsable |
| Resultado | Lista con contador de documentos por filtro | Lista de trabajo con estado y acción siguiente |
| Referencia | Los paneles de Power BI que armaron como solución rápida; el sistema nuevo debe traer todo esto incluido | Pantalla actual del SGA |

Detalles que mencionaron y conviene reflejar:

- El contador de documentos por filtro (como en el Power BI) va dentro del sistema, no en una herramienta aparte.
- Desde Centralización de Servicios (CAS), un campo de "caja temporal" permite ver qué personas están trabajando en qué cajas, para no buscar la caja física ni la digital.
- El código de barras es el identificador principal para buscar un documento físico.

## Tecnologías sugeridas

Para el prototipo basta una interfaz con datos de ejemplo. Lo de abajo es para saber hacia dónde crecer; son sugerencias mías, no algo que ellos hayan pedido.

**Qué es la migración (PaperPort) y cómo cambiaría.** Hoy el escaneo sale en un programa (PaperPort), se convierte a PDF y después se "importa" al SGA eligiendo la carpeta de la caja. En el sistema nuevo ese paso desaparece: se escanea o sube el archivo directo al documento, ya asociado a su caja, y el sistema valida solo que el código de barras coincida.

| Necesidad | Opciones | Comentario |
| --- | --- | --- |
| Mockup | Figma, o React + Vite con datos falsos | React ya lo usas; Figma es más rápido para mostrar pantallas |
| Aplicación real (a futuro) | React + FastAPI + PostgreSQL | Mismo stack que ya manejas |
| OCR para leer pedido, boletín, GES | Tesseract o PaddleOCR (gratis); Azure Document Intelligence o Google Document AI (de pago, extraen campos) | Si son formularios con formato fijo, se pueden leer por zonas |
| Código de barras | ZXing, pyzbar | Validar que coincida con el documento |
| Limpieza y enderezado | OpenCV, unpaper, OCRmyPDF | Quitan manchas de grapa, bordes negros y enderezan solos; evita borrar uno por uno |
| Revisión y corrección manual | Visor propio con teclas (ej. 3 = eliminar mancha, 4 = cambiar página), solo para las páginas que la limpieza automática no resolvió bien | La limpieza y el enderezado los hace el sistema solo al subir el escaneo; la persona solo revisa las páginas que el sistema marca como dudosas, en vez de usar un programa aparte |
| Documentos de más de 100 páginas | Procesar en segundo plano (Celery + Redis) y unir automáticamente | Evita dividir en 50 y volver a unir |
| Descargas lentas | Cargar por páginas, miniaturas, PDF optimizado para web, visor con pdf.js | No descargar todo el documento para ver una página |
| Búsqueda tipo buscador | PostgreSQL full-text search; Meilisearch u OpenSearch si crece | Cubre texto libre, filtros y contadores |
| Paneles | Gráficos y contadores propios dentro del sistema | Los paneles de Power BI fueron una solución rápida de ellos; todo debe quedar en el mismo programa |
| Archivos | Servidor de archivos interno o almacenamiento tipo S3 (MinIO) | Depende de si deben quedar dentro de la empresa |

El escáner también puede ayudar: muchos permiten enderezar y quitar bordes al escanear. Vale la pena preguntar qué modelo usan.

**OCR en el mockup.** El OCR sí debe funcionar en el prototipo: se sube la foto o el PDF de un documento de ejemplo, un backend pequeño (FastAPI) lo lee con Tesseract, PaddleOCR o un modelo de IA que lee imágenes, y la pantalla de Registro muestra los campos propuestos (pedido, boletín, GES) para que la persona los valide. Hacen falta documentos de ejemplo reales o parecidos, y hay que confirmar si pueden salir de la red de la empresa por confidencialidad.

## Preguntas por validar con ellos

- [ ] ¿Cómo se llaman exactamente las personas y los roles?
- [ ] ¿Pueden mandar los formularios de boletín, pedido y GES con todos sus campos?
- [ ] ¿Por qué el control de calidad ocurre antes de digitalización y de nuevo antes del SGA? ¿Se pueden unir?
- [ ] ¿Se puede aprobar un lote completo y revisar solo los documentos con observaciones?
- [ ] ¿El OCR debe leer solo fiscalización (por número de pedido) o también contratos y otros tipos?
- [ ] ¿Qué pasa con la ubicación temporal en vagones: se registra en el sistema o seguirá siendo física?
- [ ] ¿Las cajas recicladas conservan historial o se borran?
- [ ] ¿Qué escáner y qué programa de limpieza usan hoy?
- [ ] ¿El sistema nuevo reemplaza al SGA o se conecta con él?
- [ ] ¿Los documentos digitales de origen (sin escaneo) siguen el mismo flujo?
- [ ] ¿Quién puede ver qué (por gerencia o por rol)?
- [ ] ¿Quién registra los documentos: el gestor de cada área (como dice el manual) o el equipo de Archivo (como en la reunión)?
- [ ] ¿En qué unidad están los tiempos AI, AC y CE (meses o años)?
- [ ] ¿Qué significan G y O en los campos, y los roles AA, AI, AT y Reciclaje?
- [ ] ¿"Se digitaliza" y "se escanea" son lo mismo? ¿Cuándo es cada uno Sí?
- [ ] ¿Qué es exactamente el contenedor, y por qué una caja puede tener dos códigos?
- [ ] ¿El préstamo tiene plazo y quién lo aprueba? ¿Es lo mismo que "solicitud"?
- [ ] ¿El permiso sobre una gerencia (ej. PEB/CORP) cubre sus subáreas?
- [ ] ¿Los datos de pedido salen de SAP y se podrían integrar?
- [ ] ¿Qué campos se repiten en una misma entrega para poder cargarlos una vez?
- [ ] ¿Qué campos identifican a un documento de cada tipo, para avisar de duplicados?

## Contexto para construir el mockup

**Objetivo y alcance.** Prototipo navegable (solo mockup, sin sistema real) de un sistema que reemplaza o simplifica el SGA actual de Petrobras Bolivia. Usa datos de ejemplo y una sola cosa real: el OCR. Lo desarrollará después el área de TIC, que podría tomar el frontend como base, así que debe ser ordenado y legible.

**Stack acordado.** React + TypeScript + Vite; Tailwind y shadcn/ui; React Router; TanStack Table para tablas editables; Recharts para el panel; pdf.js para el visor; datos de ejemplo en JSON local. El OCR es un servicio aparte en Python (FastAPI + Tesseract o PaddleOCR) que recibe una imagen y devuelve los campos. El SGA actual es ASP.NET con SQL Server, así que el modelo de datos debe ser compatible con SQL Server por si TIC desarrolla en .NET (por confirmar).

**Reglas de diseño.**

- Que se vea como un producto terminado: sobrio, limpio, acento verde discreto, sin copiar el logo ni la marca de Petrobras.
- Idioma de la interfaz: español. Fechas en día/mes/año: los campos muestran `dd/mm/aaaa` y agregan las barras al escribir solo los dígitos (los reportes actuales usan mes/día/año).
- Una demo guiada que recorra todo el flujo, de la solicitud a quedar publicado.
- El código de barras (9 dígitos) lo asigna el sistema y nunca se escribe a mano. Los códigos de caja también son de 9 dígitos (por ejemplo 013000515).
- Los datos de ejemplo deben parecer reales: gerencias como PEB / CORP / CAS, cajas, lotes, páginas y fechas como las del reporte de lotes aprobados.
- Todo lo que sea inferencia o esté sin confirmar debe quedar como dato de ejemplo editable, no como regla fija.

**Orden de construcción, parte por parte.**

1. Base del proyecto, datos de ejemplo, menú por rol y datos comunes de las pantallas.
2. Inicio por rol, con bandeja y contadores.
3. Nueva solicitud y su asignación a un responsable.
4. Registro de documento con OCR real: imagen a un lado, campos propuestos al otro, campos dinámicos según gerencia y tipo, tabla editable, aviso de duplicados, caja y contenedor en la misma pantalla.
5. Cajas y contenedores, y etiqueta con código de barras.
6. Cola de digitalización, limpieza automática con revisión de páginas dudosas y subida del archivo a su caja (sustituye a la migración).
7. Control de calidad: revisión por página, observaciones y una sola aprobación del lote.
8. Búsqueda de usuario final y operativa, con contadores por filtro y resultados paginados.
9. Panel de productividad dentro del sistema (lotes, documentos, páginas y días desde recepción hasta aprobación), con exportar a PDF, Excel y CSV.
10. Pantallas secundarias: préstamos y canceladas, vínculos, tabla de retención, administración, órdenes de recogida y transporte, estado de cajas, e historial por documento y caja.

## Arquitectura propuesta

La arquitectura debe ser escalable, trazable y segura. Parte de un **monolito modular**: una sola aplicación dividida en módulos que solo se comunican por interfaces claras (solicitudes, documentos, cajas, digitalización, calidad, búsqueda, panel y administración). Es lo adecuado para un equipo chico, datos muy ligados entre sí y decenas de usuarios; si algún día un módulo debe separarse, sale sin reescribir todo. Esto es una recomendación mía y depende de datos por confirmar con TIC (cuántos usuarios, cuántos equipos lo mantendrán).

**Capas**

| Capa | Qué hace | Tecnología |
| --- | --- | --- |
| Interfaz | Pantallas por rol, sin lógica de negocio | React + TypeScript (el mockup) |
| API | Reglas de negocio, permisos y estados, por REST y versionada (/api/v1) | Por decidir según el framework de backend |
| Base de datos | Datos y auditoría | PostgreSQL o SQL Server |
| Archivos | Imágenes y PDF, aparte de la base | MinIO/S3 o servidor de archivos |
| Segundo plano | OCR, limpieza de imágenes, unir PDF, reportes | Cola de tareas |
| Búsqueda | Texto libre, filtros y contadores | Búsqueda de texto de la base; OpenSearch si crece |
| Identidad | Inicio de sesión | Directorio de la empresa (Active Directory o Entra ID), por confirmar |

**Escalabilidad.** API sin estado (se pueden poner varias copias); lo pesado va a la cola y no bloquea a nadie; listas siempre paginadas y consultas con límite de tiempo; archivos separados de la base, con miniaturas y carga por página; todo en contenedores.

**Trazabilidad.** Bitácora de auditoría que solo se agrega y nunca se edita (quién, qué, cuándo, sobre qué, valor antes y después); historial de movimientos físicos de cada caja y documento (cadena de custodia, órdenes de recogida y transporte); huella digital (hash) de cada archivo; sin borrado real, solo anulación y versiones de imágenes; estados controlados por reglas (un documento solo pasa a un estado permitido); número de seguimiento en cada error.

**Seguridad.** Roles más permisos por gerencia, y los cinco niveles de seguridad del documento aplicados al buscar; migraciones de base versionadas para que ningún servidor quede con tablas faltantes, como pasó con la tabla de auditoría del SGA actual.

**El framework decide los detalles.** La arquitectura es la misma, pero cambian las herramientas:

| Parte | Si TIC usa .NET | Si no hay restricción |
| --- | --- | --- |
| Frontend | React + TypeScript (igual en ambos casos) | React + TypeScript |
| Backend | ASP.NET Core | FastAPI (Python) |
| Base de datos | SQL Server | PostgreSQL |
| Cola de tareas | Hangfire | Celery + Redis |
| Migraciones | Entity Framework | Alembic |
| OCR y limpieza | Servicio aparte en Python (en ambos casos) | Servicio aparte en Python |

Para el frontend se usa React con Vite (una aplicación de una sola página) y no Next.js, porque el backend será aparte y así TIC puede conectarlo a lo que use. **Decisión pendiente:** el framework de backend y la base de datos, que dependen de lo que TIC use. El mockup no se ve afectado.

**Qué significa para el mockup.** Carpetas por módulo; una capa de acceso a datos que hoy lee JSON local y mañana llama a la API sin tocar las pantallas; tipos TypeScript que reflejen el modelo (estados y bitácora incluidos); y una pestaña "Historial" en cada documento y caja para mostrar la trazabilidad.
