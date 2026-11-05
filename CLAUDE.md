# Archivo Digital (nombre provisional)

**Antes de cualquier tarea, lee docs/contexto.md**

## Proyecto
Mockup navegable que simplifica la gestión de archivos del SGA actual: lleva un documento físico desde la recepción hasta quedar digitalizado, aprobado y visible. Más adelante TIC podría tomar este frontend como base.

Flujo (5 pasos, 1 sola aprobación):
1. **Recepción** (Archivo Central): solicitud con código genérico, asignada a un responsable.
2. **Registro** (Producción): OCR + validación; caja y contenedor en la misma pantalla.
3. **Escaneo y digitalización** (Digitalización): subida a su caja; limpieza automática; se revisan solo las páginas dudosas.
4. **Calidad** (Control de calidad): papel contra registro e imágenes; aprueba el lote completo.
5. **Publicado**: visible y buscable.

Con observaciones, vuelve al paso 2 (error de datos) o al 3 (error de imagen).

## Reglas del mockup
- Sin backend real: datos de ejemplo en JSON local. Única excepción: el OCR (ver Stack). Ningún documento sale del computador: sin APIs en la nube.
- El enlace suelto en la línea 235 de docs/contexto.md es un error: ignóralo.
- Lo marcado como "lectura mía", "inferencia" o sin confirmar en el contexto es dato de ejemplo editable, nunca regla fija.
- No usar el logo ni la marca de Petrobras.

## Stack
- React + TypeScript + Vite (SPA, no Next.js); Tailwind y shadcn/ui; React Router.
- TanStack Table (tablas editables), Recharts (panel), pdf.js (visor).
- **OCR por etapas:** las pantallas solo usan `OcrService`. Hecho (4A, 4B): servicio real local en `servicio-ocr/` (FastAPI + RapidOCR, modelo latino y corrección con listas), elegido con `VITE_OCR=real|simulado`; si no responde, cae al simulado. `npm run dev:todo` levanta todo. Lo usa el Registro (`modulos/documentos`).
- Backend y base de datos futuros sin decidir: el modelo debe ser compatible con SQL Server.

## Código
- Pantallas en `src/modulos/<módulo>/`: solicitudes, documentos, cajas, digitalización, calidad, búsqueda, panel, administración.
- Las pantallas no leen el JSON directamente: usan `src/servicios`, que mañana llamará a la API. Menú, rutas y permisos salen de `src/navegacion/pantallas.ts`.
- Tipos TypeScript que reflejen el modelo, con estados y bitácora; sin lógica de negocio en las pantallas.
- Pestaña "Historial" en cada documento y caja. Listas paginadas y errores en lenguaje claro.
- Un commit por cada parte terminada, con mensaje claro. La demo guiada es la "parte 7b", al terminar la 7.

## Diseño y datos
- Aspecto de producto terminado: sobrio, limpio, acento verde discreto.
- Interfaz en español; fechas en día/mes/año. Demo guiada de la solicitud a publicado. Datos de ejemplo realistas (gerencias PEB / CORP / CAS).
- El código de barras (9 dígitos) lo asigna el sistema y nunca se escribe a mano; es la clave del documento. Códigos de caja de 9 dígitos.
- El número de pedido se repite (no es clave). Los números de caja se reciclan (usar id interno aparte).
