# Archivo Digital (nombre provisional)

Mockup navegable de gestión de archivos: lleva un documento desde que se entrega hasta quedar digitalizado, archivado y buscable. El frontend no necesita backend y arranca vacío (sin solicitudes ni documentos): quedan cargados las personas y roles, las gerencias, las categorías, los tipos documentales y sus campos. El área de TIC podría tomar este frontend como base.

Las reglas y decisiones vigentes están en [CLAUDE.md](CLAUDE.md). El análisis original está en [docs/contexto.md](docs/contexto.md): no se edita y en varios puntos quedó atrás.

## Cómo ejecutarlo

Probado con Node 24. Los comandos se ejecutan desde la carpeta `frontend/`.

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173, con el OCR simulado
npm run typecheck  # revisa los tipos
npm test           # pruebas de lógica
npm run build      # genera dist/
```

Con el **OCR real** (requiere Python 3.10 o superior):

```bash
npm run ocr:instalar   # una sola vez: instala las dependencias y baja el modelo (unos 300 MB)
npm run dev:todo       # frontend + servicio de OCR
```

No hay inicio de sesión: el selector de arriba («Usuario», «Auxiliar»…) cambia de perfil. «Restablecer datos» (arriba a la derecha) borra lo creado en este navegador y vuelve al estado vacío.

## El flujo

`Recolección → Ingreso → Producción → Control de Calidad → Digitalización → Archivo Intermedio → Archivo Final`

## Qué hay

| Pantalla | Para qué |
| --- | --- |
| Inicio | Resumen y actividad según el rol |
| Entrega documental | Pedir el archivo de documentos y seguir lo entregado |
| Búsqueda | Encontrar documentos, ver su log y su imagen, descargar y pedir préstamo |
| Nuevo documento | Catalogar, cargar el PDF y pasar de etapa (con o sin OCR) |
| Operaciones | Seguimiento por etapa, Etiquetas, Cajas, Carpetas y Préstamos |
| Archivo Final | Lo despachado |
| Reportes | Lista de documentos con filtros, columnas a elegir (layouts) y descarga para Excel |
| Descarga Masiva | Cargar un Excel de auditoría, validar qué documentos hay, armar carpetas y nombres, y bajar un .ZIP o guardarlo en SharePoint (SharePoint es una maqueta, sin conexión real) |
| Configuración | Roles y usuarios, gerencias, categorías, tipos documentales y tipos de carpeta |

Roles: Administrador, Supervisor, Auxiliar, Gestor y Usuario. Gestor y Usuario ven solo las gerencias que se les asignan. Sin «Ver Imagen», ven y descargan únicamente lo que tienen prestado.

## Publicación

- **Frontend:** Vercel, con Root Directory `frontend` y [vercel.json](frontend/vercel.json). Sin variables usa el OCR simulado.
- **OCR:** opcional, en Render, con [render.yaml](render.yaml) y [servicio-ocr/Dockerfile](servicio-ocr/Dockerfile). Después, en Vercel: `VITE_OCR=real` y `VITE_OCR_URL` con la dirección de Render; en Render, `OCR_ORIGENES` con la de Vercel.

## OCR

Las pantallas solo conocen `OcrService` ([contrato.ts](frontend/src/servicios/ocr/contrato.ts)). La variable `VITE_OCR` ([.env.example](frontend/.env.example)) elige `real` o `simulado`; si el servicio real no responde, se usa el simulado y se avisa.

Por defecto el servicio corre solo en este computador. **Alojado, los documentos que se lean viajan a ese servidor:** usar solo documentos de ejemplo. Más detalle en [servicio-ocr/README.md](servicio-ocr/README.md).

## Carpetas

```
frontend/        La aplicación (React)
  src/
    app/         Rutas y control de acceso
    components/  Piezas compartidas (ui/ es de shadcn/ui)
    datos/       Datos de ejemplo en JSON; catalogo-sga.json trae los tipos documentales
    lib/         Fechas, etiquetas, gerencias
    modelo/      Tipos, estados y reglas del negocio
    modulos/     Las pantallas, por tema, con sus pruebas
    navegacion/  Catálogo único de menú, rutas y permisos
    servicios/   Contratos de acceso a datos; mock/ los implementa sobre el JSON
    sesion/      Perfil activo y catálogos comunes
  public/        Archivos fijos de la página
  scripts/       Arranque del OCR
backend/         Backend de ejemplo en C# (opcional)
servicio-ocr/    Servicio de OCR en Python (FastAPI)
docs/            Contexto, pendientes y Excel de prueba (docs/ejemplos/)
```

## Backend de ejemplo

En [backend/](backend/) hay una primera parte en C# (.NET 11) con datos en JSON: leer solicitudes y documentos y pasar de etapa, con sus reglas. Es opcional y el frontend todavía no lo usa. Arranca vacío, igual que el frontend.

Cómo correrlo (requiere el SDK de .NET 11; se comprueba con `dotnet --list-sdks`, que debe mostrar una versión 11):

```bash
cd backend
dotnet run          # http://localhost:5100, con una página de prueba
```

Para detenerlo, `Ctrl + C` en esa ventana.

Si sale «No .NET SDKs were found», el `dotnet` que ve la terminal es solo el que ejecuta programas y no trae el SDK. Se usa el SDK por su ruta completa (en esta máquina está en `C:\Users\gsv7\.dotnet`):

```bash
"C:\Users\gsv7\.dotnet\dotnet.exe" run
```

Lo mismo vale para `dotnet test`. Para no escribir la ruta, se puede poner esa carpeta al principio del `PATH` de Windows. Los cambios se guardan en `backend/datos-locales/`; `POST /api/restablecer` los borra.

Pruebas automáticas (79, usan una copia temporal de los datos):

```bash
cd backend/Pruebas
dotnet test
```

Las rutas y lo que le falta: [backend/README.md](backend/README.md). Pruebas hechas y pendientes: [docs/backend.md](docs/backend.md).

## Cómo conectar una API real

1. Implementar `Servicios` de [contratos.ts](frontend/src/servicios/contratos.ts) con llamadas HTTP.
2. Cambiar la fábrica en [src/servicios/index.ts](frontend/src/servicios/index.ts).

Cada escritura recibe un `Actor`, valida permiso y estado y deja el evento en el historial; la API deberá aplicar las mismas reglas en el servidor. El modelo es compatible con SQL Server.

Los datos se guardan en el `localStorage` de cada navegador, y los PDF cargados quedan en el navegador donde se cargaron. Si cambia la forma de los datos, subir `VERSION_DATOS` en [almacen.ts](frontend/src/servicios/mock/almacen.ts).

## Por confirmar con el cliente

- Campos y gerencias: [docs/pendientes.md](docs/pendientes.md).
- Catálogos y tipos documentales.
- Tipos de carpeta y quién las administra.
- Préstamos: plazos, aprobación del jefe y si el acceso a un documento digital debe vencer.
- Tiempos de retención (`datos/retencion.json`; la regla está en `src/lib/retencion.ts` y todavía no se usa en ninguna pantalla).
