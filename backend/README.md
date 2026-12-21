# Backend de ejemplo (C#, .NET 11)

Es **opcional**: el frontend no depende de esta carpeta y funciona igual sin ella. Sirve para mostrar cómo quedarían las reglas en el servidor.

## Arrancarlo

Requiere el SDK de .NET 11 (`dotnet --list-sdks` debe mostrar una versión 11). Desde esta carpeta:

```bash
dotnet run
```

Si sale «No .NET SDKs were found», usar el SDK por su ruta completa, por ejemplo `"C:\Users\gsv7\.dotnet\dotnet.exe" run`.

Abrir <http://localhost:5100>: hay una página de prueba para pasar solicitudes de etapa.

## Probarlo

Desde `Pruebas/`: `dotnet test` (79 pruebas; usan una copia temporal de `datos/`).

## Qué hace

| Pedido | Para qué |
| --- | --- |
| `GET /api/usuarios` | Personas y roles |
| `GET /api/solicitudes?estado=` · `GET /api/solicitudes/{id}` | Solicitudes |
| `GET /api/documentos?solicitudId=` | Documentos |
| `GET /api/historial/{id}` | Lo anotado por este backend |
| `POST /api/solicitudes/{id}/terminar-ingreso` | Ingreso → Producción |
| `POST /api/solicitudes/{id}/enviar-a-calidad` | Producción → Control de Calidad |
| `POST /api/solicitudes/{id}/verificar?conforme=` | Verificación del Supervisor (`conforme=false` la quita) |
| `POST /api/solicitudes/{id}/enviar-a-digitalizacion?responsableId=` | Calidad → Digitalización |
| `POST /api/solicitudes/{id}/enviar-al-archivo?responsableId=` | Digitalización → Archivo Intermedio |
| `POST /api/documentos/{id}/datos` | Guarda `nivelSeguridad`, `folio`, `caja` y `contenedor` (cosido); todos opcionales |
| `GET /api/solicitudes/{id}/que-falta` | Lo que le falta para el siguiente paso |
| `POST /api/solicitudes` (cuerpo JSON) | Nueva entrega: crea la solicitud (estado inicial según el rol y el formato) |
| `POST /api/solicitudes/{id}/cancelar?motivo=` | Cancela (con documentos solo si todos son borrador; se anulan) |
| `POST /api/solicitudes/{id}/cantidad?cantidad=` | Corrige la cantidad de documentos declarados (Supervisor) |
| `POST /api/solicitudes/{id}/ubicacion?ubicacion=` | Cambia el vagón o ubicación temporal |
| `POST /api/solicitudes/{id}/recibir?ubicacion=&fechaHora=&recolectadoPorId=&observacion=` | Recolección → Ingreso |
| `POST /api/solicitudes/{id}/corregir-recoleccion?fechaHora=` | Corrige la fecha y hora de recolección (Supervisor) |
| `POST /api/solicitudes/{id}/observaciones?motivo=&texto=&etapa=` | Anota qué demoró la solicitud (Supervisor y Auxiliar) |
| `POST /api/solicitudes/{id}/reabrir-registro` | Digitalización → Producción |
| `POST /api/solicitudes/{id}/asignar?responsableId=` | Asignar o cambiar responsable |
| `POST /api/solicitudes/{id}/devolver-a-produccion?motivo=` | Calidad → Producción |
| `GET /api/tipos` y `GET /api/tipos/{id}/campos` | Tipos documentales y lo que pide cada uno |
| `POST /api/solicitudes/{id}/documentos` | Registra un documento (queda en borrador) |
| `POST /api/documentos/{id}/corregir` | Cambia los datos de un documento |
| `POST /api/documentos/{id}/anular?motivo=` | Lo anula (no se borra). **Regla de ejemplo, por confirmar:** solo Supervisor y antes de archivar |
| `POST /api/restablecer` | Vuelve a los datos iniciales (sin solicitudes ni documentos) |
| `POST /api/documentos/{id}/pdf?nombre=&paginas=` | Anota que el documento ya tiene PDF (no recibe el archivo) |

Los tres envíos admiten `documentos=` (ids separados por comas) para pasar solo algunos: la solicitud queda «repartida» hasta que vuelven a coincidir.

Antes de cada envío se revisa documento por documento: título y campos obligatorios de su tipo, folio, caja y cosido, y PDF al ir al Archivo. `enviar-al-archivo` admite `caja=` y `contenedor=` de Archivo Intermedio.

Los envíos reciben quién actúa en la cabecera `X-Usuario` (por ejemplo, `u-lucia`).

## Archivos

- `Flujo.cs`: las reglas (quién puede, desde qué etapa y cantidad exacta de documentos).
- `Revision.cs`: lo que se revisa en cada documento.
- `Reparto.cs`: envíos de solo algunos documentos.
- `Registro.cs`: registrar documentos nuevos y sus códigos.
- `Almacen.cs`: lee y guarda los JSON. `datos/` es lo inicial: personas, roles, gerencias, tipos y campos, **sin solicitudes ni documentos** (se crean al usar el sistema); los cambios van a `datos-locales/`. Las pruebas usan su propio ejemplo en `Pruebas/DatosDeEjemplo/`.
- `Modelo.cs` y `Program.cs`: los datos y las rutas.

## Lo que todavía no hace

- **Inicio de sesión:** cualquiera puede decir ser cualquiera con `X-Usuario`. **No publicarlo así.**
- Agregar adjuntos a un documento.
- Recibir el archivo PDF (solo se anota su nombre y páginas).
- Comprobar que la caja sea de la misma gerencia.
- Préstamos, cajas, carpetas y configuración.
- Base de datos: para usar SQL Server se reemplaza `Almacen.cs`.

El frontend (`frontend/src/servicios`) todavía no llama a este backend. La fuente de las reglas completas es `frontend/src/modelo` y `frontend/src/servicios/mock`.
