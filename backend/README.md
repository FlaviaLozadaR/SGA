# Backend de ejemplo (C#, .NET 11)

Es **opcional**: el frontend no depende de esta carpeta y funciona igual sin ella. Sirve para mostrar cómo quedarían las reglas en el servidor.

## Arrancarlo

Requiere el SDK de .NET 11. Desde esta carpeta:

```bash
dotnet run
```

Abrir <http://localhost:5100>: hay una página de prueba para pasar solicitudes de etapa.

## Qué hace

| Pedido | Para qué |
| --- | --- |
| `GET /api/usuarios` | Personas y roles |
| `GET /api/solicitudes?estado=` · `GET /api/solicitudes/{id}` | Solicitudes |
| `GET /api/documentos?solicitudId=` | Documentos |
| `GET /api/historial/{id}` | Lo anotado por este backend |
| `POST /api/solicitudes/{id}/terminar-ingreso` | Ingreso → Producción |
| `POST /api/solicitudes/{id}/enviar-a-calidad` | Producción → Control de Calidad |
| `POST /api/solicitudes/{id}/verificar` | Verificación del Supervisor |
| `POST /api/solicitudes/{id}/enviar-a-digitalizacion?responsableId=` | Calidad → Digitalización |
| `POST /api/solicitudes/{id}/enviar-al-archivo?responsableId=` | Digitalización → Archivo Intermedio |
| `POST /api/restablecer` | Vuelve a los datos de ejemplo |

Los envíos reciben quién actúa en la cabecera `X-Usuario` (por ejemplo, `u-lucia`).

## Archivos

- `Flujo.cs`: las reglas (quién puede, desde qué etapa y cantidad exacta de documentos).
- `Almacen.cs`: lee y guarda los JSON. `datos/` son los de ejemplo; los cambios van a `datos-locales/`.
- `Modelo.cs` y `Program.cs`: los datos y las rutas.

## Lo que todavía no hace

- **Inicio de sesión:** cualquiera puede decir ser cualquiera con `X-Usuario`. **No publicarlo así.**
- Validar los datos de cada documento, la caja, el folio y el PDF antes de enviar.
- Envíos de solo algunos documentos, recolección, devolver a Producción, préstamos, cajas, carpetas y configuración.
- Base de datos: para usar SQL Server se reemplaza `Almacen.cs`.
- Pruebas automáticas.

El frontend (`frontend/src/servicios`) todavía no llama a este backend. La fuente de las reglas completas es `frontend/src/modelo` y `frontend/src/servicios/mock`.
