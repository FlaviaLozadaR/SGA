# Backend de ejemplo: pruebas hechas y lo que falta

Este documento es el registro del backend (`backend/`, C# en .NET 11, datos en JSON). Cómo arrancarlo y la lista de rutas están en [backend/README.md](../backend/README.md); aquí van **lo que se probó** y **lo que falta**.

## Cómo se trabaja

- **El frontend manda.** El backend copia las reglas de `frontend/src/modelo` y `frontend/src/servicios/mock`. Si un día difieren, vale lo del frontend, y se corrige el backend.
- Todo lo que el backend hace está en el frontend, con **una excepción pedida a propósito: anular documentos** (abajo, en «Decisiones»).
- Es opcional: el frontend no depende de él. TIC decide si lo toma.
- Sin inicio de sesión (quien actúa llega en la cabecera `X-Usuario`) y sin base de datos: JSON. **No publicarlo así.**

## Lo que ya hace

| Parte | Qué hace | Regla de origen en el frontend |
|---|---|---|
| Recolección → Ingreso | `recibir` (lo físico pide el vagón) | `servicios/mock/solicitudes.ts` (`recibir`) |
| Responsable | `asignar`; solo el Supervisor | `puedeAsignarSolicitudes` (`modelo/permisos.ts`) |
| Ingreso → Producción | `terminar-ingreso` con la cantidad exacta | `motivoCantidadIncompleta` (`modelo/solicitud.ts`) |
| Registrar documentos | código `DOC-AAA-0000`, código de barras de 9 dígitos, título armado, tope por la cantidad declarada, aviso de duplicado con motivo | `servicios/mock/documentos.ts` |
| Corregir documentos | conserva códigos, caja y PDF; revisa los campos obligatorios | `motivoNoPermitidoDocumento` (`modelo/documento.ts`) |
| Datos del papel | nivel de seguridad, folio, caja y cosido; son de la solicitud | `compartidoDeLaSolicitud` (`modelo/documento.ts`) |
| PDF | anota nombre y páginas; el nombre debe ser el código del documento; el folio pasa a ser la suma de páginas | `pdfEsDelDocumento`, `folioDeLosPdf` |
| Producción → Calidad | revisa cada documento: datos, folio, caja y cosido | `problemasDeLosDatos`, `problemasDelFolio`, `problemasDeLaCaja` |
| Calidad | `verificar` (Supervisor) y `devolver-a-produccion` con motivo | `verificarCalidad`, `devolverAProduccion` |
| Calidad → Digitalización | exige la verificación y un responsable | `enviarADigitalizacion` |
| Digitalización → Archivo | exige PDF (si el tipo lo pide), caja de trabajo y caja de Archivo Intermedio | `exigePdf` (`modelo/administracion.ts`) |
| Enviar solo algunos documentos | casillas; la solicitud queda «repartida» hasta que vuelven a coincidir | `modelo/reparto.ts` |
| Qué falta | `que-falta`: lo que impide el siguiente paso, por etapa | (ayuda de la página de prueba) |

## Decisiones

- **Anular documentos** (`POST /api/documentos/{id}/anular`) **no existe en el frontend**; se dejó a pedido. La regla es de ejemplo y está por confirmar: solo Supervisor, con un motivo y antes de archivar. Hay que preguntarle al cliente si de verdad se necesita, y si sí, agregarlo también al frontend.
- Los PDF **no se suben**: solo se anotan su nombre y sus páginas.
- Las pantallas de este backend (`backend/wwwroot/index.html`) son una página de prueba, no el sistema.

## Pruebas hechas

Se hicieron a mano: unas con la página de prueba (en el navegador) y otras con pedidos directos sobre una **copia** de los datos, para no tocar los `datos-locales` de quien probaba. Todas salieron como se esperaba, salvo lo que está en «Errores encontrados».

### Recorrido completo
- La 2026-0134 hecha a mano, de Producción al Archivo: primero rechazada por faltar folio, caja y cosido; después de guardarlos pasó a Calidad, se verificó, pasó a Digitalización, se anotó el PDF y se envió al Archivo con su caja. Desapareció de la lista (terminó).
- La 2026-0139 hecha a mano desde cero: sin documentos (0 de 3), se registraron los 3, terminó el ingreso y pasó a Producción.

### Reglas que rechazan
- Cantidad distinta de la declarada: la 2026-0137 (5 de 12) no pasa a Calidad.
- Sin usuario: 401. Gestor o Usuario intentando editar o crear: 403. Auxiliar que no es el responsable: 403.
- Documento incompleto: dice el código del documento y qué falta (folio, caja, cosido, campos del tipo, nivel de seguridad).
- PDF con otro nombre: 400 («debe llamarse DOC-…pdf»). Archivo sin PDF: 409.
- Folio con letras: 400. Nivel de seguridad inventado: 400. Folio escrito a mano con PDF cargados: 400.
- Editar una solicitud ya archivada: 409.
- Registrar más documentos que los declarados: 409. Registrar con campos obligatorios vacíos: 400. Registrar un Usuario: 403.
- Devolver a Producción sin motivo: 400; devolver una solicitud que no está en Calidad: 409.
- Asignar siendo Auxiliar: 403.
- Corregir dejando vacío un campo obligatorio: 400. Anular sin motivo: 400; anular siendo Auxiliar: 403; anular dos veces: 409; corregir un documento anulado: 409.

### Reglas que dejan pasar
- Folio digital automático; el folio de los PDF suma páginas (8 documentos × 2 páginas = 16).
- Devolver a Producción: vuelve el responsable de Producción y los documentos quedan «observados».
- Registrar: código `DOC-FSC-0521`, código de barras `014230209`, título «Fiscalización de Contrato – pedido …».
- Corregir cambia los datos y conserva los códigos.
- Anular baja el contador (3 → 2) y permite registrar otro.
- Recibir una solicitud digital la pasa a Ingreso.

### Enviar solo algunos documentos
- Un Auxiliar ajeno no puede enviar documentos que no son suyos: 403.
- Un documento a Calidad: la solicitud queda **repartida** y sale una fila por etapa.
- `que-falta` por etapa (Producción y Calidad).
- Ese documento sigue solo hasta Digitalización y hasta el Archivo; los demás siguen en Producción.
- Los demás a Calidad, devolverlos, volver a enviarlos y archivar uno por uno hasta cerrar: la solicitud pasa a `completada` solo con el último.
- Hecho también a mano con la 2026-0139: quedó en dos etapas a la vez.

## Errores encontrados

| Dónde | Qué pasaba | Estado |
|---|---|---|
| Backend | Los niveles de seguridad estaban mal escritos y todo documento salía «Elige el nivel de seguridad». Se comparó con `NIVELES_SEGURIDAD` del frontend | Corregido |
| Backend | La página de prueba intentaba guardar datos también en documentos que no se pueden editar (observados por imagen) y mostraba un error | Corregido |
| Backend | Al enviar el resto de una solicitud a Calidad, el documento ya archivado volvía a Calidad | Corregido |
| **Frontend** | **El mismo fallo: al archivar un documento solo y después enviar el resto a Calidad sin marcar documentos, el archivado vuelve a Calidad** (`enviarACalidad` en `servicios/mock/solicitudes.ts` toma todos los documentos no anulados). | **Sin arreglar: falta decidir** |

## Lo que falta (todo existe en el frontend)

### Solicitudes
- Tiempos estándar y fijar el estándar. (La recolección física y las observaciones ya están.)
- Corregir el folio de una solicitud digital y la fecha de recolección (la cantidad y la ubicación ya están).
- Anotar **quién atendió** en Calidad (hoy solo queda quien actuó). (Reabrir el registro y quitar la verificación ya están.)
- Asignar y enviar varias solicitudes a la vez (Seguimiento).
- El Auxiliar reemplazante (`designarReemplazos`).

### Documentos
- Adjuntos (documento principal y adjuntos, que comparten caja y cosido).
- Subir el PDF de verdad, quitarlo, la transcripción (OCR) y la carga masiva de PDF.
- Revisar que una caja sea de la misma gerencia (`motivoCajaDeOtraGerencia`).
- Historial resumido (`sinRepetidos`) y las pestañas de historial.

### Otras pantallas
- Cajas, contenedores (cosido) y etiquetas.
- Archivo Final (despacho externo).
- Carpetas de proceso.
- Préstamos (pedido, preparar, entregar, devolver, recorrido).
- Búsqueda con permisos por gerencia, «Ver imagen» y «Solicitar acceso».
- Reportes.
- Configuración: usuarios y roles, gerencias, categorías, tipos documentales y sus campos, tipos de carpeta.
- Lo que ven el Gestor y el Usuario (solo lo suyo).

### Para producción (lo decide TIC)
- Inicio de sesión y permisos de verdad.
- Base de datos (SQL Server): se reemplaza `Almacen.cs`.
- Guardar los archivos PDF.
- Pruebas automáticas: ya existen para el flujo, crear y cancelar solicitudes (`backend/Pruebas/`); faltan las de lo que se vaya agregando.
- Cómo se maneja el cambio de las reglas (`backend/Flujo.cs`, `Revision.cs`, `Registro.cs`, `Reparto.cs`) cuando cambie el frontend.

## Pruebas automáticas

`backend/Pruebas/` (xUnit) arranca la API entera sobre una copia temporal de `backend/datos/`; no toca `datos-locales/`. Desde `backend/Pruebas/`: `dotnet test`. Cubren las reglas de pasar de etapa (permisos, cantidad exacta, motivos, historial, que un rechazo no deje rastro), crear solicitudes (estado inicial por rol, código por año, datos malos) y cancelarlas (motivo, borradores anulados, quién puede).

## Cómo repetir las pruebas a mano

1. Arrancar el backend (ver [backend/README.md](../backend/README.md)) y abrir <http://localhost:5100>.
2. Elegir con quién se actúa («Estoy actuando como») y abrir una solicitud.
3. Para empezar de cero: «Restablecer» (borra solo lo probado en `backend/datos-locales/`). El backend arranca sin solicitudes ni documentos; las pruebas automáticas usan su propio ejemplo en `backend/Pruebas/DatosDeEjemplo/`.
4. Para no tocar esos datos: copiar `backend/datos` a otra carpeta y arrancar con `--contentRoot <carpeta> --urls http://localhost:5199`.
5. Cada caso de la lista de arriba se hace en la página; el mensaje en negrita es el que devuelve el backend.
