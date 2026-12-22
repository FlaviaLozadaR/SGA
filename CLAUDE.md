# Archivo Digital (nombre provisional)

**Antes de cualquier tarea, lee docs/contexto.md.** Es el análisis original (4/11/2026) y no se edita. El mockup ya avanzó: donde difieran, mandan este archivo y el código. El enlace suelto en su línea 235 es un error: ignóralo.

Otros documentos: `README.md` (cómo ejecutar, pantallas y publicación), `docs/pendientes.md` (campos y gerencias sin confirmar), `servicio-ocr/README.md`.

## Proyecto
Mockup navegable que simplifica la gestión de archivos del SGA actual: lleva un documento desde que se entrega hasta quedar digitalizado, archivado y buscable. Más adelante TIC podría tomar este frontend como base. El cliente revisa pantalla por pantalla (Juan Carlos y Mariela) y los cambios llegan como capturas y comentarios.

## Reglas que no se rompen
- El frontend no depende de ningún backend: datos de ejemplo en JSON. `backend/` es un ejemplo opcional en C# (.NET 11, datos en JSON, sin base de datos ni inicio de sesión) para que TIC decida si lo usa; si cambia una regla de etapas, revisa también `backend/Flujo.cs`. Única excepción: el servicio de OCR y limpieza (`servicio-ocr/`), que corre en el computador o alojado (Render, ver `render.yaml`). Con él alojado, los documentos leídos con OCR viajan a ese servidor: en la demo usar solo documentos de ejemplo.
- Lo marcado como "lectura mía", "inferencia" o sin confirmar es dato de ejemplo editable, nunca regla fija.
- No usar el logo ni la marca de Petrobras. Única excepción: las etiquetas (documento, caja y cosido) llevan solo el texto «PETROBRAS» arriba, sin logo, el código de barras y su número; nada más (así las rotula el cliente).
- El código de barras (9 dígitos) lo asigna el sistema, nunca se escribe a mano y es la clave del documento. Códigos de caja de 9 dígitos.
- El número de pedido se repite (no es clave). Los números de caja se reciclan (la clave es el id interno).
- Sin borrado de documentos: se anulan.

## Cómo trabajar
- **Cambia solo lo pedido.** Si un rediseño es para un modo o una pestaña, el resto queda idéntico.
- **No quites funciones ni atajos** que hoy existen, tampoco al ordenar la arquitectura.
- Antes de borrar datos o archivos, confirma.
- Orden acordado: 1) pruebas completas del sistema, 2) arquitectura, 3) UX/UI al final.
- Después de cambiar código: `npm run typecheck`, `npm test`, `npm run build`. Si es visual, míralo en el navegador; si no lo hiciste, dilo.
- Un commit por cada parte terminada, con mensaje claro.

## Flujo vigente
`Recolección → Ingreso → Producción → Control de Calidad → Digitalización → Archivo Intermedio → Archivo Final`

Reemplaza a los 5 pasos de `contexto.md`: Calidad va **antes** de Digitalización. La etapa es de la solicitud y el documento la hereda, salvo en las repartidas (abajo).

| Etapa | Estado de la solicitud | Cómo sale de ahí |
|---|---|---|
| Recolección (solo física, la cree quien la cree) | `enviada` | A mano en Operaciones: quien recoge (responsable) o el Supervisor |
| Ingreso | `recibida`, `asignada` (y `enviada` digital) | Con «Terminar ingreso y pasar a Producción» (o desde Seguimiento). Solo «Registro», la pantalla anterior, la pasa sola al registrar |
| Producción | `en_proceso` | Responsable o Supervisor la envía a Calidad |
| Control de Calidad | `en_calidad` | Solo Supervisores: verificar y enviar a Digitalización, o devolver a Producción |
| Digitalización | `en_digitalizacion` | Responsable o Supervisor la envía al Archivo |
| Archivo Intermedio | `completada` (documento `publicado`) | Desde Cajas, a Archivo Final |
| Archivo Final | documento con `despachoExterno` | Fin; ya no sale en Operaciones |

- Estados, transiciones y quién puede: `src/modelo/solicitud.ts` y `src/modelo/flujo.ts`. La etapa se deriva en `modelo/reglas/etapasDelFlujo.ts` (ahí y en `modulos/inicio/etapas.ts`, Producción se llama `procesamiento` fuera del panel).
- Todo documento pertenece a una solicitud (`solicitudId` obligatorio).
- Código de solicitud `AAAA-NNNN` (los datos viejos traen `SOL-`).
- En Control de Calidad no hay un responsable único: la ven los Supervisores.

### Cantidad de documentos
- Para pasar de etapa deben estar registrados **exactamente** los documentos declarados (`motivoCantidadIncompleta`), también al enviar solo algunos. Devolver a Producción no lo exige.
- No se pueden crear más documentos que los declarados (`motivoSinCupo`); los que ya existen se corrigen.
- La cantidad la corrige solo el Supervisor (y el Administrador), en Nuevo documento → Trazabilidad o con el lápiz de la columna «Documentos» en Seguimiento → Ingreso; queda en el historial.
- En Nuevo documento, guardar no mueve la solicitud: sigue en Ingreso hasta terminar el ingreso.

### PDF en la pestaña Imagen
- Folio: en Producción y Calidad se escribe a mano (hojas). Con PDF cargados es **la suma de sus páginas** de toda la solicitud, igual en todos sus documentos, y en las físicas no se escribe (`folioDeLosPdf`). En las digitales manda el corregido a mano.
- El PDF debe llamarse como el código del documento (`DOC-ITE-0506.pdf`); con otro nombre se rechaza (`pdfEsDelDocumento`). Se carga de a uno o en «Carga masiva», que reparte por nombre dentro de la solicitud. Al terminar una carga de varios, una ventana lista aceptados y rechazados. La pestaña tiene la lista de documentos para ver el PDF de cada uno; el archivo se conserva en el navegador (`pdfEnEsteComputador.ts`). Un PDF cargado por error se quita con «Quitar PDF» (con confirmación y registro en el historial); el documento no se borra.

- **Transcripción:** al cargar un PDF se lee su texto (el propio del archivo o, si es un escaneo, con el OCR local) y se guarda con el documento; botón «Transcripción» junto a «Reemplazar PDF». Búsqueda encuentra por ese texto, solo para quien tiene «Ver imagen» de la gerencia. Lo del OCR simulado nunca se guarda.
- En Seguimiento → Digitalización, un punto amarillo junto al código marca la solicitud que recibió algún PDF **en la última media hora** (`recibioPdfHacePoco`); después se quita solo. Los documentos con PDF llevan un visto verde discreto (`ConPdf`) en la lista desplegada, en Nuevo documento y en la pestaña Imagen.
- En Seguimiento → Digitalización, la columna «PDF» (ojo + «3 de 10») abre qué documentos ya tienen PDF y cuáles faltan.
- En Seguimiento → Digitalización, «Carga masiva de PDF» enlaza por nombre en cualquier solicitud (`cargaDePdf.ts`). Ahí no reemplaza: un documento con PDF se rechaza.

### Envíos por documento
- De Producción, Control de Calidad y Digitalización pueden pasar **solo algunos documentos**: se marcan con casillas en la lista de documentos, dentro de la solicitud. La ventana muestra quién los saca y queda en el historial.
- En Seguimiento, en Ingreso, Producción, Calidad y Digitalización hay una casilla junto al código para enviar solicitudes completas (una o varias). Desde ahí solo sale la solicitud que ya tiene registrados todos los documentos declarados; sin la cantidad exacta tampoco sale nada marcando documentos dentro de la solicitud.
- Con documentos en etapas distintas la solicitud está `repartida`: conserva su código, sale una fila por etapa y cada documento usa su etapa y su `responsableDeEtapaId` (`modelo/reparto.ts`). `solicitud.estado` es el del documento más atrasado. Usa `solicitudSegunDocumento` antes de revisar permisos de un documento.

## Roles y permisos
| Rol en código | En pantalla | Qué hace |
|---|---|---|
| `colaborador` | Supervisor | Todo el flujo, asigna, cajas, Calidad |
| `administrador` | Administrador | **Todo lo del Supervisor** y además configura el sistema |
| `auxiliar` | Auxiliar | El flujo; **sin Cajas** ni asignar, salvo que sea reemplazante |
| `gestor` | Gestor | Pide documentos y consulta; solo su gerencia y subáreas |
| `usuario` | Usuario | Pide documentos y consulta; solo sus solicitudes y documentos publicados |

- Usa `esSupervisor`, `puede`, `puedeAsignarSolicitudes` (`modelo/permisos.ts`) y `puedeEnCajas` (`modelo/permisosCajas.ts`). No compares nombres de rol sueltos en pantallas.
- El Auxiliar reemplazante lo designa el Supervisor (`esReemplazo` en el `Actor`). En Inicio → «Reemplazante», el Supervisor elige entre sus Auxiliares y el Administrador entre los Supervisores (`posiblesReemplazos`). Imprimir etiquetas es de todo el equipo.
- «Ver imagen» es un permiso por gerencia (cubre subáreas) y vale para Supervisor y Auxiliar; Usuario y Gestor ya no lo usan: ven la imagen solo de lo que les prestaron o les aprobaron (el Administrador ve todo). En Búsqueda, Usuario y Gestor no tienen el ojito del log ni la flecha de descargar. Sin él, en Búsqueda la persona ve y descarga solo lo que pidió prestado y le entregaron, hasta que se registra la devolución (`documentosEntregadosA`); de un digital archivado se pide «Solicitar acceso» (mismo pedido y misma pantalla de Préstamos: «Aprobar acceso» / «Quitar acceso»; cada persona pide el suyo).
- Visualización (`modelo/reglas/visualizacion.ts`): Usuario y Gestor solo ven en Búsqueda (y al abrir un documento por su dirección) su gerencia principal y las adicionales (permiso «Buscar Doc.»), con subáreas; Supervisor, Auxiliar y Administrador ven todo. Se editan al editar el usuario (Configuración → Roles y Usuarios, columna «Buscar Doc.»). RR. HH. no se hereda al marcar una gerencia superior. Entrega documental no cambia.

## Pantallas
`src/navegacion/pantallas.ts` es el catálogo único de menú, rutas y permisos (`roles`, `conReemplazo`). Cada pantalla se registra en `PANTALLAS_CONSTRUIDAS` de `src/app/rutas.tsx`. El código no siempre está en la carpeta que su nombre sugiere:

| Pantalla | Archivo en `src/modulos/` |
|---|---|
| Inicio por rol | `inicio/` |
| Entrega documental | `administracion/PantallaEntregaDocumental` + `PanelDetalleDeEntrega` |
| Nueva entrega | `solicitudes/PantallaNuevaSolicitud` |
| Nuevo documento | `administracion/PantallaNuevoDocumento` |
| Operaciones | `administracion/PantallaOperaciones` + `operaciones.ts` |
| Cajas | `administracion/PantallaCajas` + `cajas/` |
| Etiqueta | `cajas/PantallaEtiqueta` + `TablaDeEtiquetas` |
| Búsqueda (dos rutas, un buscador) | `busqueda/Buscador` + `motorDeBusqueda.ts` |
| Préstamos | `prestamos/PantallaPrestamos` + `DetalleDelPrestamo` (el botón de pedir: `busqueda/PrestamoDelDocumento`) |
| Carpetas de proceso | `carpetas/PantallaCarpetas` + `DetalleDeCarpeta` + `carpetas.ts` (modelo en `modelo/carpeta.ts`, servicio `servicios.carpetas`) |
| Archivo Final, Configuración | `administracion/` |
| Reportes | `reportes/` (`PantallaReportes` + `SeleccionDeReporte` + `TablaDeReporte` + `ModificarDisposicion`; lógica en `reporte.ts`) |
| Descarga Masiva | `descargaMasiva/` (`PantallaDescargaMasiva` + `DescargaDesdeExcel`; lógica en `descargaMasiva.ts`, `cruceDeExcel.ts`, `paquete.ts`, `destinoDeLaEntrega.ts`; historial en `almacenDeDescargas.ts`) |
| Registro (anterior, fuera del menú) | `documentos/PantallaRegistro` |
| Cola y limpieza (fuera del menú) | `digitalizacion/` |

### Decisiones tomadas por pantalla (no revertir)
- **Operaciones:** al buscar, lo que coincide se marca en amarillo suave (`Resaltado`), también en la lista desplegada y en Archivo Intermedio → Vista Documento; el botón Documentos se tiñe si la coincidencia está dentro. Columna «Etapa» solo en «Todas». Recolección muestra: Cód. ingreso, Documentos, Solicitud, Estado, Responsable, Tiempo, Acciones. Una solicitud desplegada a la vez; en Producción, Calidad y Digitalización además hay «Desplegar todas» y «Contraer todas» (cada lista con su propio buscador y marcas). Arriba, en todas las pestañas, tarjetas de Documentos e Imágenes (páginas de los PDF cargados) que siguen la etapa, el buscador y «Mis solicitudes». Ingreso, Producción, Calidad y Digitalización tienen columna «Estado» (solo «Completado» o «Pendiente», sin decir qué falta; la solicitud es «Completado» solo con la cantidad exacta de documentos y todos completos, y cada documento muestra el suyo por separado); la lista desplegada muestra por documento sus datos físicos, su estado (icono y «Completado»/«Pendiente») y su log; tiene buscador y, en Producción, Calidad y Digitalización, casillas para enviar solo algunos sin entrar.
- **Búsqueda:** todos los documentos visibles de entrada, filtros instantáneos (sin «Aplicar»), «Limpiar» en verde, «Más filtros» con embudo, selector Físico/Digital, sin filtro de Empresa. Se busca en todo lo visible. Origen y Estado no filtran al hacer clic. En cada tarjeta: el ojo verde abre el log del documento (`PanelLogDocumento`); la hoja con lupa (con «Ver imagen») abre la vista completa de solo lectura (`VistaCompleta`: lista de documentos visibles de la solicitud y pestañas Datos e Imagen; no hay ventana aparte de imagen); la flecha descarga. El título abre solo el panel del detalle. La imagen y la descarga usan el PDF cargado si está en ese navegador (con «Ver imagen»). Subtipo depende del tipo. Los resultados salen como tarjetas (título, Físico/Digital, Fecha y Tema, y una línea de datos; el Gestor solo lo ve el equipo de archivo). Casilla «Incluir búsqueda en contenido OCR», marcada de entrada, con cuántos documentos tienen texto leído; sin ella solo se busca en los datos del documento.
- **Entrega documental:** buscador ancho que encuentra por etapa, fecha y demás; sin botón de imprimir etiquetas; la tabla no muestra el responsable (se ve en el detalle).
- **Nuevo documento:** el OCR se activa con «Usar OCR». La pantalla dividida, las marcas de campos llenados y `EstadoEnElFlujoOcr` existen **solo** en ese modo; sin él se usa `EstadoEnElFlujo` como siempre. La lista de documentos de la solicitud empieza plegada y se abre con su icono.
- **Cajas:** una sola pantalla (antes eran dos), siempre paginada.
- **Etiquetas:** solo de documentos físicos (lo digital no aparece ni se puede imprimir). Se imprimen todos o por rango, tanto en Etiquetas como en Nuevo documento (botón junto a «Limpiar», sin salir de la pantalla).
- **Carpetas de proceso:** agrupan por asunto (contrato, obra, auditoría) documentos de distintas solicitudes y cajas, sin moverlos (`Documento.carpetaId`, un documento en una sola carpeta). Las crea, edita, llena (con «Agregar documentos», que busca por cualquier dato del documento, igual que el buscador de la carpeta) y elimina el equipo de archivo (el detalle es un panel a la derecha, con buscador de sus documentos; Editar y Eliminar van abajo, y Eliminar pide confirmar y muestra «Eliminando…»; los documentos no se borran, quedan sin carpeta); Usuario y Gestor no la ven (permisos y tipos de carpeta son de ejemplo, por confirmar). Cerrada ya no admite cambios de documentos. Aparece en el menú dentro de Operaciones, debajo de Cajas (también para el Auxiliar).
- **Préstamos (la pantalla se llama «Préstamos» para todos; Gestor y Usuario ven solo lo suyo):** lo pide cualquiera desde Búsqueda, en el detalle de un documento físico de Archivo Intermedio («Solicitar préstamo», motivo opcional; el detalle muestra después cómo va). Archivo lo atiende en Operaciones › Préstamos (debajo de Carpetas; Administrador, Supervisor y Auxiliar): Por atender → Preparando (un interruptor por documento: verde «Completo», rojo «Incompleto»; solo se entrega cuando están completos todos los que se pidieron) → Entregado (anota adónde va y quién lo recibe) → Devuelto; se cancela antes de entregar. Cada documento del pedido tiene un ojo (solo para el equipo de archivo) que abre Nuevo documento en lectura (datos y pestaña Imagen con sus PDF) para comprobar que es el que corresponde; «Volver a Préstamos» reabre el pedido donde estaba (`?prestamo=`). El Supervisor y el Administrador deciden quién atiende cada pedido con el selector de la columna «Atiende» (`asignar`; solo antes de entregar); un pedido asignado solo lo toma esa persona o un Supervisor. «Atender solicitud» siempre pregunta quién atiende (cualquiera del equipo puede elegirlo en ese paso). Un documento prestado no se despacha a Archivo Final. No mueve la solicitud ni la etapa. Modelo `modelo/prestamo.ts`, servicio `servicios.prestamos`, pantalla `modulos/prestamos/`. Al entregar se elige la fecha y hora de entrega y el plazo máximo de devolución (5 o 10 días hábiles, o una fecha propia; `PLAZOS_DE_PRESTAMO`, `sumarDiasHabiles`, `plazoDelPrestamo` en `modelo/prestamo.ts`; plazos de ejemplo, por confirmar); la lista muestra «Vence… (quedan N días)» o «Vencido · retraso de N días», con pestaña «Vencidos / en mora». En Búsqueda, el botón «Cesta de Préstamo» (arriba, junto al título) abre un panel a la derecha con lo agregado, motivo obligatorio y fecha requerida (`BarraDePrestamo`). Aprobación del jefe: sin definir (por confirmar). Usuario y Gestor tienen su propia vista (`mis-prestamos`, en su menú): solo lo que pidieron, todo junto (sin pestañas por estado), y pueden retirar el pedido con confirmación mientras no se haya entregado (`cancelar`; queda en el historial). Varios documentos llegan en un solo pedido: en Búsqueda, «Solicitar préstamo» (en la fila o en el detalle) NO envía: agrega el documento (el botón pasa a una palomita verde) y aparece abajo a la derecha el botón flotante «Continuar con la solicitud (N)», que abre la lista (quitar uno, «Vaciar todo»), el motivo opcional y «Enviar solicitud» (un solo código). El detalle del pedido muestra el «Recorrido del pedido» (historial de la entidad `prestamo`); los cambios de responsable no se acumulan, solo se ve quien lo tiene ahora (`recorridoDelPedido`). Asignar no muestra aviso emergente. El botón «Solicitar préstamo» también sale en cada fila de Búsqueda (apagado si el documento aún no está en Archivo Intermedio).
- **Configuración (solo administrador):** se despliega en el menú, como el de Mariela, y cada opción es su propia pantalla: Roles y Usuarios (con pestañas por grupo de rol: Todos, Equipo Archivo —Administrador, Supervisor y Auxiliar—, y cada rol; Todos va primero; con su cuenta; abre en Todos; editar, habilitar e inhabilitar no cambian), Gerencias, Documentos (Categorías, Tipos Documentales, Carpetas de Proceso). Los permisos de visualización se marcan al editar el usuario (Principal, «Buscar Doc.» y «Ver Imagen»; «Entregar» y «Prestar» no se muestran porque no controlan nada); Editar y Agregar usuario se abren en un panel a la derecha. La dirección `/configuracion/permisos` redirige a Roles y Usuarios. Arriba sale «SGA / Configuración / opción». Categorías las crea, edita y elimina el administrador (nombre y descripción; el tipo la nombra en su campo `grupo`; renombrarla renombra sus tipos y no se elimina una que tenga tipos; servicio `servicios.categorias`). Carpetas de Proceso son los tipos de carpeta, editables (nombre, prefijo; no se elimina uno que alguna carpeta use). La dirección vieja `/vista-general/configuracion?pestana=…` redirige.
- **Reportes (como el de Mariela, estilo ALV de SAP):** dos pantallas. Primero se eligen los criterios (códigos de solicitud, documento y caja por rango, fecha de ingreso, gerencia con subáreas, categoría, tipo, etapa, origen, estado de préstamo, PDF, concluido, responsable y palabras clave) y se ejecuta; o «Ver base completa». Luego sale una tabla de documentos, una fila por documento, con las columnas de un «layout»: hay 6 del sistema (Vista General es el de por defecto), «Modificar layout» elige y ordena columnas y el ordenamiento, «Guardar como…» guarda uno propio (en el navegador: `archivo-digital.reportes.layouts`) y puede dejarlo por defecto. Exporta a CSV para Excel (`;`, con BOM, fechas día/mes/año). «Disponible» va en verde. Lo que nuestro sistema no guarda sale «—» (envío a Calidad, vencimiento del préstamo). Los indicadores viejos (volumen por gerencia, origen por mes, carga por responsable) se quitaron. Roles: Administrador, Supervisor y Auxiliar.
- **Descarga Masiva (como el de Mariela):** entra directo a cuatro pasos, sin elegir «filtros»: 1) cómo recibir (.ZIP o SharePoint, que es una maqueta: solo queda anotado en el Historial) y cargar el Excel de auditoría (solo subir archivo, sin pegar tabla); 2) validación con tarjetas que filtran por estado (Solicitados, Encontrados, Múltiples, Faltantes) y un panel por celda (excluir o elegir entre candidatos; las múltiples coincidencias entran todas); 3) carpetas por niveles y nombres por tipo documental, con una regla automática según el tipo (AC_, FISC_, CONTRATO_, ADENDA_, RE_, REP_, o genérica) que se puede cambiar; 4) descargar. El paquete se llama «output» y lleva siempre la matriz de respuesta y la carátula. Solo entran los PDF cargados en este navegador. El Historial (botón arriba, sin plantillas) guarda destino, estructura, resultado, quién y cuándo. Tiene el mismo ancho que Archivo Final. Hay Excel de prueba en `docs/ejemplos/`.
- **Nuevo documento → Estado en el flujo:** la lista de cajas trae «+ Nueva caja» (abre la misma ventana de Cajas, con la gerencia de la solicitud) para quien puede crear cajas.
- **Inicio:** los botones van debajo del saludo; sin «Crear documento (OCR)». Al tocar una fila de Actividad Reciente se abre Seguimiento con esa solicitud señalada en amarillo suave (`?solicitud=`), sin filtrar nada.

## Carpetas
La app está en `frontend/` (los comandos `npm` se ejecutan ahí y las rutas `src/…` de este archivo son de esa carpeta). Aparte, en la raíz: `backend/`, `servicio-ocr/` y `docs/`. En Vercel, Root Directory = `frontend`.

## Stack
- React 19 + TypeScript + Vite (SPA, no Next.js); Tailwind v4 y shadcn/ui; React Router; TanStack Table, Recharts, pdf.js; Vitest.
- **OCR:** las pantallas solo usan `OcrService` (`servicios/ocr/contrato.ts`). Servicio local en `servicio-ocr/` (FastAPI + RapidOCR, modelo latino, puerto 8765), elegido con `VITE_OCR=real|simulado`; si no responde, cae al simulado. La demo en Vercel usa el simulado, salvo que se definan `VITE_OCR=real` y `VITE_OCR_URL` (dirección https del servicio en Render).
- Backend definitivo y base de datos los decide TIC (usan .NET): el modelo debe ser compatible con SQL Server.

| Comando | Para qué |
|---|---|
| `npm run dev` | Frontend con OCR simulado |
| `npm run dev:todo` | Frontend + servicio de OCR |
| `npm run typecheck` / `test` / `build` | Revisiones |
| `npm run ocr:instalar` / `ocr:probar` | Instalar y probar el servicio |

## Código
- Las pantallas no leen el JSON: usan `src/servicios` (contrato en `contratos.ts`, implementación en `mock/`), que mañana llamará a la API.
- Cada escritura recibe un `Actor`, valida permiso y estado en el repositorio y deja el evento en el historial. Sin lógica de negocio en las pantallas.
- Las reglas del negocio viven en `src/modelo` (las que usan catálogos y listas, en `modelo/reglas/`). `modelo`, `servicios`, `lib`, `components` y `datos` nunca importan de `modulos/` (lo vigila `src/capas.test.ts`).
- Persistencia en `localStorage` (`archivo-digital.datos`). Si cambia la forma de los datos, sube `VERSION_DATOS` en `servicios/mock/almacen.ts`.
- Catálogo de tipos y campos: `src/datos/catalogo-sga.json` (28 tipos).
- Los historiales en pantalla van al grano (`sinRepetidos`, `modelo/historial.ts`): del responsable solo el último, la verificación como quedó y cada etiqueta impresa una vez. Lo guardado no se toca.
- Pestaña "Historial" en cada documento y caja. Listas paginadas y errores en lenguaje claro.
- Las pruebas son de lógica (`src/**/*.test.ts`, entorno node): no hay pruebas de componentes, así que lo visual se verifica a mano.

## Diseño y textos
- Producto terminado: sobrio, limpio, acento verde discreto. Solo tema claro.
- Interfaz en español; fechas en día/mes/año.
- La etapa se escribe con su color, sin fondo ni sombreado (`COLOR_ETAPA` en `modulos/inicio/etapas.ts`).
- El origen se muestra solo como «Digital» (azul) o «Físico» (plomo), sin la estación debajo (`COLOR_ORIGEN`); la estación se ve en el detalle.
- Siglas de gerencia juntas, sin espacios: PEB/CORP/CAS, PEB/CORP/CBS (CAS y CBS son gerencias distintas).
- Siempre «cosido», nunca «cocido» (algunos archivos aún se llaman `cocidos.ts`).

## Trampas conocidas
- La variante `dark:` de Tailwind v4 sigue al sistema operativo y la app no tiene tema oscuro: con Windows en oscuro se ven mal. No agregues clases `dark:`.
- Windows no distingue mayúsculas: no crees `Buscador.tsx` junto a `buscador.ts`.
- Datos creados por el usuario viven en su navegador, no en los JSON.
- El "hoy" de la demo (`fechaReferencia` en `datos/configuracion.json`) es fijo para contadores y plazos; el historial usa la hora real.

## Pendientes (no actuar sin que se pidan)
**Estado de las pruebas al 21/12/2026: 1264 pasan, ninguna falla.** Cualquier falla es nueva.
- Para la refactorización del catálogo: cinco campos repetidos (Bloque, Sociedad, Emisor, Nivel PTD, Tipo de Proceso), que `modeloUnificado.test.ts` admite como conocidos, y el tipo «PAGO A PROVEEDORES - CONTRATACION DIRECTA», repuesto con los campos de hoy; los documentos de ejemplo con ese título siguen siendo de «Fiscalización de contrato».

Más adelante:
- Arquitectura: retirar «Registro» cuando «Nuevo documento» tenga lo mismo (sugerencias del OCR por confirmar, aviso de duplicado, adjuntos con OCR); código muerto; permisos en un solo lugar; guía de traspaso a TIC; rendimiento.
- Búsqueda, segunda etapa: búsqueda semántica sin nube, texto OCR real por documento (hoy `datos/contenidos.json` es de ejemplo), control de acceso por perfil.
