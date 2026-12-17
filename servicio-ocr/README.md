# Servicio de OCR de Archivo Digital

Lee documentos escaneados (PDF o imagen) y propone los campos del registro: pedido, boletín, GES, fechas, montos y el código de barras. Es un servicio de FastAPI que corre **solo en este computador**.

> **Ningún documento sale del computador.** El servicio escucha únicamente en `127.0.0.1`, no usa ninguna API de la nube, no descarga nada al leer y **la lectura OCR no guarda los archivos recibidos**: todo se procesa en memoria. Lo único que se guarda en disco son los escaneos que sube Digitalización para limpiarlos (ver «Limpieza de imágenes»), en una carpeta local. Hay una prueba automática que falla si durante una lectura se intenta abrir una conexión de red.

## Cómo usarlo

Hace falta Python 3.10 o superior. No se necesitan permisos de administrador.

Desde la carpeta principal del proyecto:

```bash
cd frontend            # los comandos npm se ejecutan aquí
npm run ocr:instalar   # crea servicio-ocr/.venv, instala las dependencias y baja el modelo latino (una sola vez, unos 300 MB)
npm run dev:todo       # levanta el frontend y el servicio juntos; Ctrl+C detiene los dos
```

Con `dev:todo` el frontend usa `VITE_OCR=real`. Si el servicio no está instalado o se cae, el frontend sigue funcionando con el OCR simulado y muestra un aviso discreto.

Otros comandos: `npm run ocr:servicio` (solo el servicio), `npm run ocr:probar` (pruebas de Python), `npm run ocr:medir` (precisión sobre los ejemplos).

Para verificar una lectura, abre **http://localhost:5173/dev/ocr** (solo existe en desarrollo): sube un archivo de `ejemplos/`, elige el tipo y mira los campos resaltados sobre la página.

## Endpoints

- `GET /salud`: `{ estado, motor, tiposDocumentales, tamanoMaximoMb, paginasMaximas }`.
- `POST /ocr` (`multipart/form-data`):
  - `archivo`: PDF o imagen PNG, JPG o TIFF. Hasta 50 MB y 50 páginas.
  - `tipoDocumentalId` (opcional): `td-bm`, `td-pedido`, `td-contrato` o `td-factura`. Si falta, el servicio intenta reconocerlo por palabras clave.
  - `incluirImagenes` (opcional): devuelve una vista previa JPEG de cada página, para el visor.
  - `listas` (opcional): JSON con listas conocidas, por ejemplo `{"proveedores": ["Montajes Chaco Ltda.", …]}`. Ver «Corrección con listas conocidas».

La respuesta incluye, por página, el texto leído, el ángulo corregido y el tiempo; por campo, el valor, la confianza (0 a 1), si **requiere revisión** y su posición; y el código de barras con su posición. Las posiciones van de 0 a 1 respecto a la página **original**, aunque venga girada.

Los errores devuelven `{ codigo, mensaje }` con el mensaje en español, listo para mostrarse: `archivo_ilegible`, `archivo_vacio`, `archivo_muy_grande`, `demasiadas_paginas`, `tipo_desconocido`, `peticion_invalida`, `error_interno`. Un fallo inesperado nunca muestra detalles técnicos.

CORS está abierto solo para `http://localhost:5173` y `http://127.0.0.1:5173` (`dev:todo` agrega el origen del puerto que use). Se cambia con `OCR_ORIGENES`; el puerto, con `OCR_PUERTO` (8765 por defecto).

## Qué hace con cada página

1. **Lectura:** PDF con pypdfium2 (200 ppp) o imagen con OpenCV.
2. **Preproceso (OpenCV):**
   - Usa el canal más claro de cada píxel para que los sellos de color casi desaparezcan y la tinta negra se conserve.
   - Lleva la imagen a un tamaño de lectura.
   - Quita ruido solo si lo detecta.
   - Mejora el contraste.
   - Endereza: busca el giro (hasta ±7°) que deja las líneas de texto más marcadas, y no gira si la mejora es mínima o casi no hay texto.
3. **OCR** con el motor elegido, sobre la imagen limpia.
4. **Campos:** busca cada campo de la plantilla en el texto, primero en su zona y luego en el resto de la página.
5. **Código de barras** con zxing-cpp sobre la página original, con reintentos ampliando o suavizando la imagen. Indica si tiene los 9 dígitos que usa el sistema.

Los campos nunca se inventan: lo que no se encuentra vuelve con valor vacío, confianza 0 y «requiere revisión».

## Motor de OCR: RapidOCR

Elegí **RapidOCR sobre onnxruntime** porque cumple lo que pediste sin salir del entorno de Python:

- Se instala solo con `pip`, sin permisos de administrador.
- Corre en CPU, sin GPU, y da el polígono de cada línea, necesario para resaltar los campos.
- La detección y la clasificación de ángulo vienen **dentro del paquete** (PP-OCRv4): no descargan nada al leer.

No probé las otras opciones, así que esto es el razonamiento y no una comparación medida: Tesseract no se instala con pip en Windows (necesita un instalador aparte), y PaddleOCR trae el framework completo de PaddlePaddle y, por lo general, baja sus modelos al primer uso.

El motor está detrás de una interfaz interna ([app/motores/base.py](app/motores/base.py)): una clase con `leer(imagen) → líneas con texto, confianza y polígono`. Para cambiarlo se escribe otra clase, se agrega en [app/motores/\_\_init\_\_.py](app/motores/__init__.py) y se elige con `OCR_MOTOR`. Nada más cambia.

### Modelo de reconocimiento latino (PP-OCRv5)

El modelo que trae el paquete reconoce bien chino e inglés, pero pierde tildes y junta palabras en español. Probé el **reconocimiento latino de PP-OCRv5**:

- **Origen:** modelo de PaddleOCR (licencia Apache-2.0) convertido a ONNX en un repositorio comunitario de Hugging Face (`monkt/paddleocr-onnx`), **no oficial**. Por eso `descargar_modelo.py` verifica cada archivo contra un hash SHA-256 fijo y no usa uno que no coincida.
  - `latin_rec.onnx`: `614ffc2d6d3902d360fad7f1b0dd455ee45e877069d14c4e51a99dc4ef144409`
  - `latin_dict.txt`: `3c0a8a79b612653c25f765271714f71281e4e955962c153e272b7b8c1d2b13ff`
- **Instalación:** `npm run ocr:instalar` lo baja a `modelos/` (carpeta ignorada por git). Es lo único que se descarga, y solo al instalar. Si no se puede bajar, el servicio sigue con el modelo del paquete.
- **Uso:** si `modelos/` existe se usa solo. `OCR_REC_MODELO=paquete` fuerza el del paquete; `OCR_REC_MODELO` y `OCR_REC_DICCIONARIO` apuntan a otros archivos.

### Comparación medida

Mismos documentos, mismo código de extracción, mismo equipo. «Control» son los diez documentos con semilla 777 que no se usaron para ajustar nada. Las cifras son las que salieron de cada corrida, sin retocar.

| Configuración (conjunto de control, 98 campos) | Exactos | Sin tildes ni espacios | Errados sin aviso | Correctos con aviso innecesario | `proveedorEmpresa` exacto |
| --- | --- | --- | --- | --- | --- |
| A. Modelo del paquete, sin listas | 83 (85 %) | 94 (96 %) | 0 | 8 | 4/10 |
| B. Modelo latino, sin listas | 92 (94 %) | 93 (95 %) | 0 | 18 | 9/10 |
| C. Modelo latino, con listas (la que se usa) | 93 (95 %) | 94 (96 %) | 0 | 9 | 10/10 |

En el conjunto de ajuste: A acierta 83 exactos (85 %) y C 96 (98 %), con 6 y 9 avisos innecesarios.

Lo que muestran:

- El modelo latino **recupera tildes y espacios**: de 83 a 92 exactos. Es la mayor parte de la mejora.
- Pero lee con menos seguridad: los avisos innecesarios subieron de 8 a 18. Son más vistazos para la persona, no más errores.
- Las **listas** casi no cambian el total (92 a 93), pero sirven donde importa: `proveedorEmpresa` pasa de 9/10 a 10/10 y los avisos innecesarios bajan a 9, porque un nombre que coincide exacto con el catálogo ya no pide revisión.
- La diferencia entre B y C es un campo: está dentro del ruido de una muestra tan chica. **No es una mejora demostrada de las listas en precisión**; sí lo es en los avisos del proveedor.
- El tiempo no empeoró de forma apreciable: mediana por página de 7,0 s en A, 5,7 s en B y 7,0 s en C. Esa diferencia es del orden del ruido del equipo.

### Corrección con listas conocidas

El frontend manda con la lectura las listas que conoce (hoy, proveedores). Para cada campo cuya plantilla declara `lista: proveedores` ([app/correccion.py](app/correccion.py)):

- Compara el texto leído con cada candidato **sin tildes, sin espacios ni signos y sin mayúsculas**. Tiene que parecerse al menos un 90 % y superar a la segunda opción por más de 3 puntos; si hay empate o duda, no corrige.
- **Coincidencia exacta** (ignorando tildes y espacios): se devuelve el nombre del catálogo con la confianza que tenía el motor sin el tope de texto libre. Queda en «confianza alta» si el motor estaba seguro.
- **Parecido pero no igual:** se propone el candidato, la confianza baja en proporción al parecido y **siempre pide revisión**. Si la corrección cambia letras (no solo tildes o espacios), nunca se da por buena.
- La respuesta trae `valorLeido` (lo que leyó el motor) y `coincidencia` (lista y parecido), para que la pantalla muestre «Leído: «…» · corregido con la lista de proveedores».

Las listas de **gerencias y tipos documentales** están soportadas por el mecanismo, pero ninguna plantilla actual las usa: el tipo se reconoce por palabras clave y la gerencia viene de la solicitud.

## Plantillas por tipo documental

Los formularios reales todavía no están definidos, así que las plantillas son **configurables y de ejemplo**: un archivo YAML por tipo en [plantillas/](plantillas/). Se edita el archivo y se reinicia el servicio; no hay que tocar código.

```yaml
id: td-bm                    # el mismo id del tipo documental del frontend
nombre: Boletín de medición
deteccion: ["boletin de medicion"]   # palabras clave para reconocer el tipo
umbral_revision: 0.80        # por debajo, el campo pide revisión
campos:
  - campo: numeroPedido      # clave del campo en el documento
    etiqueta: Número de pedido
    tipo: numero             # texto | codigo | numero | monto | fecha | lista
    regex: 'pedido\D{0,6}(?P<valor>\d{10})'   # obligatorio: grupo (?P<valor>...)
    formato: '^\d{10}$'      # opcional: si no coincide, baja la confianza
    zona: { x: 0, y: 0.1, ancho: 1, alto: 0.5 }   # opcional: altura esperada, de 0 a 1
    pagina: 2                # opcional: solo busca en esa página
    confianza_maxima: 0.75   # opcional: tope, para campos que el motor lee mal con seguridad falsa
```

La expresión se aplica a cada fila de texto, **sin tildes y sin distinguir mayúsculas**, y tolera que el motor pierda espacios. Una plantilla mal escrita hace fallar el arranque con un mensaje que dice cuál y por qué. Cada valor se lleva al formato del sistema: fechas a `AAAA-MM-DD`, montos a número (`128.000,50` pasa a `128000.50`) y códigos en mayúsculas y sin espacios.

**Cómo se calcula la confianza:** parte de la del motor para ese texto. Baja si hubo que corregir confusiones típicas (`O` por `0`), si el valor no cumple su formato o si se halló fuera de la zona esperada. Los campos de texto libre llevan un tope de 0,75, porque en las mediciones el motor los lee con seguridad alta aunque pierda espacios y tildes. Un nombre que coincide exacto con una lista conocida levanta ese tope.

## Documentos de ejemplo y medición

`python generar_ejemplos.py` crea en [ejemplos/](ejemplos/) diez documentos con datos **100 % inventados** (sin logos ni nombres reales) y un JSON con la respuesta correcta de cada uno. Hay variaciones: limpio, rotado, con ruido, con sello rojo y azul, un escaneo de baja calidad y un contrato de 3 páginas. Con otra semilla (`--semilla`) genera otros datos con el mismo formato.

`npm run ocr:medir` pasa todos por la API con el motor real y compara contra la respuesta correcta. Solo cuenta: no corrige ni descarta casos.

### Resultados reales

Hay dos conjuntos, y conviene leerlos juntos:

- **Ajuste:** los diez ejemplos con los que fui escribiendo y corrigiendo el servicio. Es el que viene incluido en la carpeta.
- **Control:** otros diez con una semilla distinta (777) que **no se usó para ajustar nada**. Mismas plantillas y mismo estilo de formulario, con otros valores. Sirve para ver si el resultado depende de valores concretos. Se regenera con `python generar_ejemplos.py --semilla 777 --carpeta <carpeta>` y se mide con `python medir.py --carpeta <carpeta>`.

#### Ajuste

<!-- medicion:ajuste:inicio -->
Motor: RapidOCR (reconocimiento latino PP-OCRv5). Procesador: Intel64 Family 6 Model 140 Stepping 1, GenuineIntel, 8 hilos lógicos.

| Resultado | Valor |
| --- | --- |
| Campos correctos, comparación exacta | 96/98 (98 %) |
| Correctos sin contar tildes ni «ñ» | 96/98 (98 %) |
| Correctos sin contar tildes ni espacios | 96/98 (98 %) |
| Errados **sin** aviso de «requiere revisión» | 0 |
| Correctos con aviso innecesario | 9 |
| Corregidos con listas conocidas (y de ellos, exactos) | 1 (1) |
| Códigos de barras correctos | 10/10 (100 %) |
| Tiempo por página (mediana) | 5,9 s |
| Tiempo por página (mínimo y máximo) | 3,4 s y 9,9 s |

**Por campo**

| Campo | Exacto | Sin tildes | Sin tildes ni espacios | No hallado | Errado sin aviso | Aviso innecesario |
| --- | --- | --- | --- | --- | --- | --- |
| `c-factura` | 2/2 (100 %) | 2/2 (100 %) | 2/2 (100 %) | 0 | 0 | 0 |
| `c-fiscalizador` | 2/3 (67 %) | 2/3 (67 %) | 2/3 (67 %) | 0 | 0 | 2 |
| `c-lugar` | 2/2 (100 %) | 2/2 (100 %) | 2/2 (100 %) | 0 | 0 | 2 |
| `c-moneda` | 10/10 (100 %) | 10/10 (100 %) | 10/10 (100 %) | 0 | 0 | 0 |
| `c-monto` | 10/10 (100 %) | 10/10 (100 %) | 10/10 (100 %) | 0 | 0 | 0 |
| `c-objeto` | 2/3 (67 %) | 2/3 (67 %) | 2/3 (67 %) | 0 | 0 | 2 |
| `c-periodo` | 3/3 (100 %) | 3/3 (100 %) | 3/3 (100 %) | 0 | 0 | 0 |
| `contratoMarco` | 8/8 (100 %) | 8/8 (100 %) | 8/8 (100 %) | 0 | 0 | 0 |
| `detalleBoletin` | 3/3 (100 %) | 3/3 (100 %) | 3/3 (100 %) | 0 | 0 | 3 |
| `fechaFinal` | 6/6 (100 %) | 6/6 (100 %) | 6/6 (100 %) | 0 | 0 | 0 |
| `fechaInicio` | 10/10 (100 %) | 10/10 (100 %) | 10/10 (100 %) | 0 | 0 | 0 |
| `ges` | 8/8 (100 %) | 8/8 (100 %) | 8/8 (100 %) | 0 | 0 | 0 |
| `numeroBoletin` | 3/3 (100 %) | 3/3 (100 %) | 3/3 (100 %) | 0 | 0 | 0 |
| `numeroPedido` | 7/7 (100 %) | 7/7 (100 %) | 7/7 (100 %) | 0 | 0 | 0 |
| `proveedor` | 10/10 (100 %) | 10/10 (100 %) | 10/10 (100 %) | 0 | 0 | 0 |
| `proveedorEmpresa` | 10/10 (100 %) | 10/10 (100 %) | 10/10 (100 %) | 0 | 0 | 0 |

**Por documento**

| Documento | Variación | Exacto | Sin tildes | Código | Ángulo corregido | Tiempo total |
| --- | --- | --- | --- | --- | --- | --- |
| 01_boletin_limpio.png | limpio | 13/13 | 13/13 | sí | 0,00° | 7,7 s (1 pág.) |
| 02_boletin_rotado.png | rotado 2,5 grados | 13/13 | 13/13 | sí | 2,50° | 7,5 s (1 pág.) |
| 03_boletin_ruido.jpg | con ruido y motas | 12/13 | 12/13 | sí | 0,00° | 10,0 s (1 pág.) |
| 04_pedido_limpio.png | limpio | 9/9 | 9/9 | sí | 0,00° | 6,2 s (1 pág.) |
| 05_pedido_sello.png | sello rojo encima de los datos | 9/9 | 9/9 | sí | 0,00° | 6,3 s (1 pág.) |
| 06_contrato_limpio.png | limpio | 9/9 | 9/9 | sí | 0,00° | 7,5 s (1 pág.) |
| 07_contrato_baja_calidad.jpg | escaneo de baja calidad | 9/9 | 9/9 | sí | 1,10° | 5,6 s (1 pág.) |
| 08_factura_limpia.png | limpia | 7/7 | 7/7 | sí | 0,00° | 4,0 s (1 pág.) |
| 09_factura_rotada_ruido.jpg | rotada, con ruido y sello azul | 7/7 | 7/7 | sí | 1,80° | 4,0 s (1 pág.) |
| 10_contrato_varias_paginas.pdf | PDF de 3 páginas, objeto en dos renglones | 8/9 | 8/9 | sí | 0,00° | 12,7 s (3 pág.) |

**Campos que no salieron exactos**

| Documento | Campo | Esperado | Obtenido | Confianza | ¿Avisa? |
| --- | --- | --- | --- | --- | --- |
| 03_boletin_ruido.jpg | `c-fiscalizador` | Ángel Terrazas | Ángel I Terrazas | 0.75 | sí |
| 10_contrato_varias_paginas.pdf | `c-objeto` | Inspección de ductos en planta y provisión de materiales, repuestos y mano de obra calificada | Inspección de ductos en planta y provisión de materiales | 0.75 | sí |
<!-- medicion:ajuste:fin -->

#### Control

<!-- medicion:control:inicio -->
Motor: RapidOCR (reconocimiento latino PP-OCRv5). Procesador: Intel64 Family 6 Model 140 Stepping 1, GenuineIntel, 8 hilos lógicos.

| Resultado | Valor |
| --- | --- |
| Campos correctos, comparación exacta | 93/98 (95 %) |
| Correctos sin contar tildes ni «ñ» | 94/98 (96 %) |
| Correctos sin contar tildes ni espacios | 94/98 (96 %) |
| Errados **sin** aviso de «requiere revisión» | 0 |
| Correctos con aviso innecesario | 9 |
| Corregidos con listas conocidas (y de ellos, exactos) | 1 (1) |
| Códigos de barras correctos | 10/10 (100 %) |
| Tiempo por página (mediana) | 7,0 s |
| Tiempo por página (mínimo y máximo) | 5,6 s y 11,1 s |

**Por campo**

| Campo | Exacto | Sin tildes | Sin tildes ni espacios | No hallado | Errado sin aviso | Aviso innecesario |
| --- | --- | --- | --- | --- | --- | --- |
| `c-factura` | 2/2 (100 %) | 2/2 (100 %) | 2/2 (100 %) | 0 | 0 | 0 |
| `c-fiscalizador` | 3/3 (100 %) | 3/3 (100 %) | 3/3 (100 %) | 0 | 0 | 3 |
| `c-lugar` | 2/2 (100 %) | 2/2 (100 %) | 2/2 (100 %) | 0 | 0 | 2 |
| `c-moneda` | 9/10 (90 %) | 9/10 (90 %) | 9/10 (90 %) | 1 | 0 | 0 |
| `c-monto` | 10/10 (100 %) | 10/10 (100 %) | 10/10 (100 %) | 0 | 0 | 0 |
| `c-objeto` | 2/3 (67 %) | 2/3 (67 %) | 2/3 (67 %) | 0 | 0 | 2 |
| `c-periodo` | 3/3 (100 %) | 3/3 (100 %) | 3/3 (100 %) | 0 | 0 | 0 |
| `contratoMarco` | 7/8 (88 %) | 7/8 (88 %) | 7/8 (88 %) | 1 | 0 | 0 |
| `detalleBoletin` | 2/3 (67 %) | 3/3 (100 %) | 3/3 (100 %) | 0 | 0 | 2 |
| `fechaFinal` | 6/6 (100 %) | 6/6 (100 %) | 6/6 (100 %) | 0 | 0 | 0 |
| `fechaInicio` | 10/10 (100 %) | 10/10 (100 %) | 10/10 (100 %) | 0 | 0 | 0 |
| `ges` | 8/8 (100 %) | 8/8 (100 %) | 8/8 (100 %) | 0 | 0 | 0 |
| `numeroBoletin` | 3/3 (100 %) | 3/3 (100 %) | 3/3 (100 %) | 0 | 0 | 0 |
| `numeroPedido` | 7/7 (100 %) | 7/7 (100 %) | 7/7 (100 %) | 0 | 0 | 0 |
| `proveedor` | 9/10 (90 %) | 9/10 (90 %) | 9/10 (90 %) | 1 | 0 | 0 |
| `proveedorEmpresa` | 10/10 (100 %) | 10/10 (100 %) | 10/10 (100 %) | 0 | 0 | 0 |

**Por documento**

| Documento | Variación | Exacto | Sin tildes | Código | Ángulo corregido | Tiempo total |
| --- | --- | --- | --- | --- | --- | --- |
| 01_boletin_limpio.png | limpio | 13/13 | 13/13 | sí | 0,00° | 6,9 s (1 pág.) |
| 02_boletin_rotado.png | rotado 2,5 grados | 13/13 | 13/13 | sí | 2,50° | 6,3 s (1 pág.) |
| 03_boletin_ruido.jpg | con ruido y motas | 11/13 | 12/13 | sí | 0,00° | 10,7 s (1 pág.) |
| 04_pedido_limpio.png | limpio | 9/9 | 9/9 | sí | 0,00° | 6,4 s (1 pág.) |
| 05_pedido_sello.png | sello rojo encima de los datos | 9/9 | 9/9 | sí | 0,00° | 7,1 s (1 pág.) |
| 06_contrato_limpio.png | limpio | 9/9 | 9/9 | sí | 0,00° | 7,6 s (1 pág.) |
| 07_contrato_baja_calidad.jpg | escaneo de baja calidad | 8/9 | 8/9 | sí | 1,10° | 11,1 s (1 pág.) |
| 08_factura_limpia.png | limpia | 7/7 | 7/7 | sí | 0,00° | 5,7 s (1 pág.) |
| 09_factura_rotada_ruido.jpg | rotada, con ruido y sello azul | 6/7 | 6/7 | sí | 1,80° | 7,1 s (1 pág.) |
| 10_contrato_varias_paginas.pdf | PDF de 3 páginas, objeto en dos renglones | 8/9 | 8/9 | sí | 0,00° | 23,3 s (3 pág.) |

**Campos que no salieron exactos**

| Documento | Campo | Esperado | Obtenido | Confianza | ¿Avisa? |
| --- | --- | --- | --- | --- | --- |
| 03_boletin_ruido.jpg | `detalleBoletin` | Mantenimiento de líneas de recolección | Mantenimiento de líneas de reçolección | 0.75 | sí |
| 03_boletin_ruido.jpg | `contratoMarco` | CM-2025-012 | (vacío) | 0.00 | sí |
| 07_contrato_baja_calidad.jpg | `c-moneda` | USD | (vacío) | 0.00 | sí |
| 09_factura_rotada_ruido.jpg | `proveedor` | 101142 | (vacío) | 0.00 | sí |
| 10_contrato_varias_paginas.pdf | `c-objeto` | Inspección de ductos en planta y provisión de materiales, repuestos y mano de obra calificada | Inspección de ductos en planta y provisión de materiales | 0.75 | sí |
<!-- medicion:control:fin -->

### Cómo leer los resultados

Este es el dato que más importa: **«Errados sin aviso» es cero en los dos conjuntos y en las tres configuraciones comparadas.** Todo campo que salió mal estaba marcado «requiere revisión», así que la persona sabe dónde mirar. Los avisos innecesarios (campos correctos marcados para revisar) solo cuestan un vistazo.

Lo que **no** sale exacto:

- **Texto libre** (detalle, objeto, fiscalizador, lugar). Con el modelo latino casi siempre conserva las tildes, pero aún junta o separa palabras en algunos casos. Estos campos piden revisión salvo que coincidan con una lista conocida.
- **Textos de más de un renglón** (el objeto de un contrato largo): se lee solo el primer renglón.
- **Escaneo de baja calidad:** perdió campos cortos, como una moneda o un código de proveedor. Los marcó como no encontrados, sin inventarlos.

### Límites que conviene tener presentes

- **Las plantillas se escribieron para mis documentos de ejemplo.** Los formularios reales pueden tener otra disposición, tablas, tipografías o más ruido, y la precisión real **no se conoce**. Estos números no se pueden usar como promesa para los documentos de la empresa; hay que volver a medir con documentos reales o parecidos cuando lleguen.
- Los ejemplos son páginas dibujadas por computador y luego degradadas. No son escaneos reales: no tienen grapas, dobleces, sombras de escáner ni manuscritos.
- Son diez documentos y 98 campos por conjunto: una muestra chica. Un punto de diferencia entre dos mediciones no es una mejora.
- **La medición con listas es algo circular:** los documentos de ejemplo se inventaron con los mismos proveedores que tiene el catálogo, así que siempre hay un candidato correcto. Con documentos reales habrá proveedores que no estén en el catálogo, y entonces la corrección no puede ayudar (y no debe inventar: sin parecido suficiente, deja lo leído y pide revisión).
- No lee texto manuscrito.
- El tiempo depende del computador y de su carga en ese momento; la medición se corrió en el equipo indicado arriba, con otras aplicaciones abiertas.

### Rendimiento

Cada página tarda **entre 3 y 13 segundos** en este equipo, con una mediana de 5 a 8 segundos según la corrida (en las tablas de arriba se ven dos de ellas). Depende de cuánto texto tiene la página y de si hubo que quitar ruido, y varía de una corrida a otra aunque el documento sea el mismo. Un PDF de tres páginas tardó entre 10 y 23 segundos. Es lento para una pantalla interactiva: el frontend muestra «Leyendo…» con opción de cancelar. Con documentos de más de 50 páginas habría que pasar la lectura a una cola de tareas en segundo plano, como propone el contexto.

## Limpieza de imágenes (parte 6)

Limpia las páginas escaneadas **solo, sin que nadie lo haga a mano**: enderezar, quitar bordes negros y sombras, quitar manchas de grapa y motas, y mejorar el contraste y el fondo. Usa únicamente técnicas clásicas de OpenCV y numpy (sin modelos ni librerías nuevas). No toca la lectura OCR.

> **Ningún escaneo sale del computador.** Los originales y las versiones limpias se guardan en una carpeta local (`almacen/`, o la que indique `OCR_ALMACEN`). No hay llamadas a internet.

### Endpoints

- `POST /escaneos` (`documentoId` y `archivos`): guarda el escaneo de un documento, un PDF o varias imágenes, tal como llegó. Cuenta las páginas, sin partir nada: un documento de más de 100 páginas es un solo escaneo.
- `POST /limpiar`: con `documentoId` y `pagina`, limpia esa página del escaneo guardado y devuelve la confianza, las razones, las métricas y los hashes. Con `archivo` (una imagen suelta) limpia sin guardar nada y devuelve la limpia en la respuesta.
- `GET /paginas/{documento}/{pagina}/{version}`: la imagen. `version` es `original`, `limpia`, `corregida` o `actual` (la corregida si existe, si no la limpia).
- `POST /corregir`: corrección a mano (`girar`, `enderezar`, `recortar`, `quitar_mancha`, `volver_al_original`, `volver_a_la_limpia`).
- `GET /escaneos/{documento}`: el escaneo con los hashes y el estado de cada página.

### Qué hace con cada página

1. **Papel y fondo:** busca la hoja (la zona clara más grande). Si hay fondo oscuro a su alrededor, la endereza con su borde y recorta lo que no es papel.
2. **Bordes negros y sombras:** recorta las filas y columnas del borde que son casi todas negras (bandas del escáner).
3. **Ajuste fino del giro** con las líneas de texto, hasta ±15°.
4. **Manchas:** quita lo que es oscuro, de color neutro (los sellos de color no se tocan) y no se confunde con el texto. Las motas son piezas diminutas sin nada cerca. Una grapa o mancha sólida es una barra larga y maciza (o un bulto grande) que **no toca** ningún texto. Un código de barras no se toma por una grapa: sus barras están alineadas entre sí. Si algo con forma de grapa toca el texto, **no se quita** (se podría llevar letras) y se cuenta como «mancha que no se pudo quitar».
5. **Fondo y contraste:** el papel se aclara hasta el blanco, también donde había sombra, y el trazo se estira hasta el negro, aunque el original esté desteñido.

### Qué mide el puntaje de confianza

Va de 0 a 1 y **no es una probabilidad**: resume cuánto hubo que intervenir y cuánto riesgo queda de que el resultado no sea bueno. Parte de 1 y resta por cada señal:

| Señal | Resta | Razón que da, en palabras simples |
| --- | --- | --- |
| Ángulo corregido entre 3° y 6° | 0,08 | (ninguna) |
| Ángulo entre 6° y 10° | 0,25 | «Se enderezó una página bastante inclinada» |
| Ángulo de más de 10° | 0,45 | «El ángulo que se corrigió es grande: conviene revisar que el texto haya quedado derecho» |
| Mancha oscura que no se pudo quitar sin arriesgar el texto | 0,30 cada una (hasta 0,45) | «Quedó una mancha oscura que no se pudo quitar…» |
| Se perdió más del 6 % del trazo | de 0,30 a 0,50 | «Cambió demasiado: se perdió cerca de un X % del trazo» |
| Se recortó más del 30 % del papel | 0,25 | «Se recortó mucho de la página» |
| El original tiene un contraste menor de 0,50 (texto pálido) | 0,35 | «El original tiene muy poco contraste… conviene comprobar que se lee bien» |
| Grapas o manchas detectadas en la imagen ya limpia *(señal preparada, aún no activa: ver «Fallas silenciosas»)* | 0,25 por grapa (hasta 0,40) | «Puede quedar una grapa o mancha visible en la imagen limpia» |
| Muchas motas en la imagen ya limpia (> 40) *(señal preparada, aún no activa)* | 0,005 por mota (hasta 0,25) | «Quedaron muchas motas pequeñas tras la limpieza» |

Una página con confianza menor que **0,70** se marca **dudosa**. Esos números son una suposición de diseño, no una regla del cliente: se ajustan en `app/limpieza.py` (`UMBRAL_CONFIANZA` y los demás).

### El original nunca se modifica

- Se guarda una sola vez, con los mismos bytes que se subieron (o, si viene de un PDF, la página tal cual se dibujó), y queda de **solo lectura**.
- Cada original, cada limpia y cada corregida tiene su **hash SHA-256**. Antes de usar un original se comprueba que su hash sigue siendo el guardado; si cambió, el servicio lo rechaza con un mensaje claro y no limpia.
- Las correcciones a mano parten de la limpia o de la ya corregida y se anotan en `pagina.json`, con fecha y parámetros. «Volver al original» y «volver a la limpia» siempre son posibles.
- Si se sube otro escaneo distinto del mismo documento, se crea un escaneo nuevo y el anterior queda intacto.

### Cómo se midió

`python generar_escaneos.py --prueba` crea **39 páginas A4 a 200 ppp** con defectos conocidos: inclinadas (±1,5° a ±9°), giradas sobre fondo oscuro (±2° a ±10°), con bandas negras de uno a cuatro lados, con sombra de lomo, con grapas, con motas y manchas grises, combinadas, y **5 difíciles a propósito** (giros de 13° y 14°, una grapa encima del texto, texto muy pálido). De cada una se guarda lo que se le hizo (dónde está el texto, las grapas y las motas), y `python medir_limpieza.py` compara la limpieza contra esa verdad. Solo cuenta: no descarta casos.

Hay dos conjuntos, y conviene leerlos juntos:

- **Ajuste:** con él fui corrigiendo el algoritmo.
- **Control:** otra semilla (777), otros textos y otras posiciones de los defectos, que **no se usó para ajustar nada**. Se genera con `python generar_escaneos.py --prueba --semilla 777 --carpeta escaneos_control` y se mide con `python medir_limpieza.py --carpeta escaneos_control`.

Una página cuenta como «bien limpia» si conserva al menos el 98,5 % del texto, queda a menos de 0,5° de derecha, quita al menos el 80 % de las grapas y el 85 % de las motas y manchas, y no deja borde negro. Son criterios de esta medición, no reglas del cliente.

#### Ajuste

<!-- limpieza:ajuste:inicio -->
Procesador: Intel64 Family 6 Model 158 Stepping 10, GenuineIntel. 39 páginas generadas, 200 ppp, tamaño A4.

| Resultado | Valor |
| --- | --- |
| Páginas bien limpias según los criterios de abajo | 34/39 (87 %) |
| Sin contar las 5 difíciles a propósito | 31/34 |
| Texto conservado (promedio; mínimo) | 99.8 %; 95.3 % |
| Giro que queda (promedio de |valor|; máximo) | 0.00°; 0.00° |
| Grapas quitadas, sin las difíciles (promedio) | 79.1 % |
| Motas y manchas quitadas, sin las difíciles (promedio) | 96.6 % |
| Mal limpiadas **sin** aviso (confianza alta) | 4 de 5 |
| Marcadas como dudosas (confianza menor que 0.70) | 5 de 39 |
| Marcadas como dudosas estando bien (falsa alarma) | 4 de 34 |
| Confianza promedio: páginas bien limpias / mal limpiadas | 0.92 / 0.91 |
| Tiempo por página (mediana; mínimo y máximo) | 1.6 s; 1.4 s y 3.8 s |

**Por tipo de defecto**

| Tipo | Páginas | Bien | Texto conservado (mín.) | Giro que queda (máx.) | Confianza (mín. – máx.) | Dudosas |
| --- | --- | --- | --- | --- | --- | --- |
| recta | 3 | 3 | 100.0 % | 0.00° | 1.00 – 1.00 | 0 |
| inclinada | 8 | 8 | 100.0 % | 0.00° | 0.75 – 1.00 | 0 |
| fondo | 6 | 6 | 100.0 % | 0.00° | 0.55 – 1.00 | 1 |
| bordes | 4 | 4 | 99.8 % | 0.00° | 1.00 – 1.00 | 0 |
| sombra | 3 | 3 | 100.0 % | 0.00° | 1.00 – 1.00 | 0 |
| grapa | 4 | 3 | 100.0 % | 0.00° | 1.00 – 1.00 | 0 |
| motas | 3 | 2 | 100.0 % | 0.00° | 1.00 – 1.00 | 0 |
| combinada | 3 | 2 | 100.0 % | 0.00° | 0.92 – 1.00 | 0 |
| dificil | 5 | 3 | 95.3 % | 0.00° | 0.55 – 1.00 | 4 |

**Páginas que no salieron bien**

| Página | Qué falló | Confianza | ¿Avisó? | Razón que dio el sistema |
| --- | --- | --- | --- | --- |
| grapa_2 | grapa quitada 52 % | 1.00 | **no** | — |
| motas_200 | motas quitadas 82 % | 1.00 | **no** | — |
| combinada_3 | grapa quitada 1 % | 0.92 | **no** | — |
| dificil_grapa_sobre_texto | grapa quitada 0 % | 1.00 | **no** | — |
| dificil_poco_contraste_y_motas | texto conservado 95.3 % | 0.65 | sí | El original tiene muy poco contraste (texto pálido): se reforzó, pero conviene comprobar que se lee bien. |

**Falsas alarmas (bien limpias, pero marcadas como dudosas)**

| Página | Confianza | Razón |
| --- | --- | --- |
| fondo_-10 | 0.55 | El ángulo que se corrigió es grande (10°): conviene revisar que el texto haya quedado derecho. |
| dificil_angulo_13 | 0.55 | El ángulo que se corrigió es grande (13°): conviene revisar que el texto haya quedado derecho. |
| dificil_angulo_-14 | 0.55 | El ángulo que se corrigió es grande (14°): conviene revisar que el texto haya quedado derecho. |
| dificil_poco_contraste | 0.65 | El original tiene muy poco contraste (texto pálido): se reforzó, pero conviene comprobar que se lee bien. |

Criterios de «bien limpia»: texto conservado ≥ 98.5 %, giro que queda ≤ 0.5°, grapas quitadas ≥ 80 %, motas y manchas quitadas ≥ 85 %, y borde negro restante ≤ 0.2 % del contorno.
<!-- limpieza:ajuste:fin -->

#### Control

<!-- limpieza:control:inicio -->
Procesador: Intel64 Family 6 Model 158 Stepping 10, GenuineIntel. 39 páginas generadas, 200 ppp, tamaño A4.

| Resultado | Valor |
| --- | --- |
| Páginas bien limpias según los criterios de abajo | 34/39 (87 %) |
| Sin contar las 5 difíciles a propósito | 31/34 |
| Texto conservado (promedio; mínimo) | 99.9 %; 95.2 % |
| Giro que queda (promedio de |valor|; máximo) | 0.00°; 0.00° |
| Grapas quitadas, sin las difíciles (promedio) | 74.3 % |
| Motas y manchas quitadas, sin las difíciles (promedio) | 90.4 % |
| Mal limpiadas **sin** aviso (confianza alta) | 4 de 5 |
| Marcadas como dudosas (confianza menor que 0.70) | 6 de 39 |
| Marcadas como dudosas estando bien (falsa alarma) | 5 de 34 |
| Confianza promedio: páginas bien limpias / mal limpiadas | 0.91 / 0.84 |
| Tiempo por página (mediana; mínimo y máximo) | 0.7 s; 0.6 s y 0.8 s |

**Por tipo de defecto**

| Tipo | Páginas | Bien | Texto conservado (mín.) | Giro que queda (máx.) | Confianza (mín. – máx.) | Dudosas |
| --- | --- | --- | --- | --- | --- | --- |
| recta | 3 | 3 | 100.0 % | 0.00° | 1.00 – 1.00 | 0 |
| inclinada | 8 | 8 | 100.0 % | 0.00° | 0.75 – 1.00 | 0 |
| fondo | 6 | 6 | 100.0 % | 0.00° | 0.55 – 1.00 | 2 |
| bordes | 4 | 4 | 99.8 % | 0.00° | 1.00 – 1.00 | 0 |
| sombra | 3 | 3 | 100.0 % | 0.00° | 1.00 – 1.00 | 0 |
| grapa | 4 | 3 | 100.0 % | 0.00° | 0.70 – 1.00 | 0 |
| motas | 3 | 3 | 100.0 % | 0.00° | 1.00 – 1.00 | 0 |
| combinada | 3 | 1 | 100.0 % | 0.00° | 0.92 – 1.00 | 0 |
| dificil | 5 | 3 | 95.2 % | 0.00° | 0.55 – 1.00 | 4 |

**Páginas que no salieron bien**

| Página | Qué falló | Confianza | ¿Avisó? | Razón que dio el sistema |
| --- | --- | --- | --- | --- |
| grapa_2 | grapa quitada 42 %; queda borde negro (0.2 %) | 0.70 | **no** | Quedó una mancha oscura que no se pudo quitar sin arriesgar el texto. |
| combinada_1 | motas quitadas 67 % | 0.92 | **no** | — |
| combinada_3 | grapa quitada 3 % | 0.92 | **no** | — |
| dificil_grapa_sobre_texto | grapa quitada 0 % | 1.00 | **no** | — |
| dificil_poco_contraste_y_motas | texto conservado 95.2 % | 0.65 | sí | El original tiene muy poco contraste (texto pálido): se reforzó, pero conviene comprobar que se lee bien. |

**Falsas alarmas (bien limpias, pero marcadas como dudosas)**

| Página | Confianza | Razón |
| --- | --- | --- |
| fondo_-10 | 0.55 | El ángulo que se corrigió es grande (10°): conviene revisar que el texto haya quedado derecho. |
| fondo_+10 | 0.55 | El ángulo que se corrigió es grande (10°): conviene revisar que el texto haya quedado derecho. |
| dificil_angulo_13 | 0.55 | El ángulo que se corrigió es grande (13°): conviene revisar que el texto haya quedado derecho. |
| dificil_angulo_-14 | 0.55 | El ángulo que se corrigió es grande (14°): conviene revisar que el texto haya quedado derecho. |
| dificil_poco_contraste | 0.65 | El original tiene muy poco contraste (texto pálido): se reforzó, pero conviene comprobar que se lee bien. |

Criterios de «bien limpia»: texto conservado ≥ 98.5 %, giro que queda ≤ 0.5°, grapas quitadas ≥ 80 %, motas y manchas quitadas ≥ 85 %, y borde negro restante ≤ 0.2 % del contorno.
<!-- limpieza:control:fin -->

### Cómo leer los resultados

- **Lo que funciona bien:** enderezar (con fondo blanco y con fondo oscuro), quitar bandas negras, aplanar sombras, quitar motas, manchas grises y grapas aisladas. El texto casi nunca se pierde.
- **Lo que falla, y por qué:**
  - **Una grapa que toca el texto o el código de barras** se deja y a veces no se avisa: al tocar otra tinta se vuelve una sola pieza y deja de verse como grapa. Es la falla más seria de las medidas, porque puede salir sin aviso.
  - **Motas muy juntas** (cientos en una página) a veces quedan.
  - **Un ángulo de más de 10° se corrige bien**, pero se marca dudoso a propósito: es donde más puede equivocarse un estimador con documentos reales. Cuenta como «falsa alarma» en la medición.
  - **Texto muy pálido:** se refuerza, pero puede perder trazos finos. Se marca dudoso.
- **Qué tan creíble es el puntaje:** separa bien lo muy dañado de lo normal (los giros grandes y el texto pálido bajan de 0,70), pero **no detecta todo lo que sale mal**: en las tablas se ve cuántas páginas mal limpiadas quedaron con confianza alta.

### Límites que conviene tener presentes

- **Los umbrales se ajustaron mirando el conjunto de ajuste.** El de control da casi lo mismo, lo cual es buena señal, pero ambos son **páginas dibujadas por computador y luego degradadas**. No son escaneos reales: faltan arrugas, dobleces, sombras de dedos, hojas amarillas, sellos encima del texto, letra manuscrita, fotocopias de fotocopias.
- Son 39 páginas por conjunto: una muestra chica. Un punto de diferencia no es una mejora.
- Los defectos son los que imaginé. **La calidad real con los documentos de la empresa no se conoce** y hay que volver a medir con escaneos reales antes de confiar en estos números.
- **Fallas silenciosas (limitación conocida):** hay 4 tipos de defecto que el algoritmo no detecta, y la confianza queda alta aunque la limpieza haya sido mala. Se presentan en ambos conjuntos de medición:
  1. **Grapa que toca el texto:** el componente grapa+texto supera 1,2 pulgadas de ancho (el límite `GRUPO_MAXIMO_PULG`) y no entra en la lista de candidatos. No hay señal.
  2. **Grapa que se detectó parcialmente:** el fragmento restante queda por debajo del área mínima (`SOLIDA_MINIMA_PULG2`) o se fusiona con el texto. No hay señal.
  3. **Muchas motas pequeñas que sobreviven:** la segunda pasada de detección sobre la imagen ya limpia genera falsos positivos en páginas correctas, así que se desactivó. Mejora pendiente.
  4. **Combinación de grapa no detectada con otra señal débil:** si no hay otro penalizador, la confianza queda en 0,92, por encima del umbral de 0,70.

  `calcular_confianza()` ya tiene los parámetros `grapas_restantes` y `motas_restantes` para activar estas señales cuando haya un detector fiable.
- Supone páginas de tamaño A4 para estimar la resolución (lo que importa son las proporciones, no la cifra exacta).
- No lee texto ni código de barras: no verifica que la página sea la que debe ser.
- El tiempo es de este equipo: unos 0,6 a 1,5 s por página A4 a 200 ppp, y depende de la carga.
- pdfium (el lector de PDF) no es seguro entre hilos: todo uso pasa por un candado (`app/pdf.py`). El resto de la limpieza sí corre en paralelo.

### Comandos

- `npm run ocr:escaneos`: genera 5 documentos de ejemplo en `servicio-ocr/escaneos_ejemplo/`, uno por código de barras de documentos de los datos de ejemplo.
- `npm run ocr:medir-limpieza`: genera el conjunto de prueba si falta y lo mide.

## Pruebas

`npm run ocr:probar` (205 pruebas con pytest): extracción y normalización de valores, corrección con listas, preproceso, plantillas, API con un motor de prueba rápido, y lectura real de punta a punta con los ejemplos. Incluyen las comprobaciones de que la lectura OCR no escribe en disco y de que no se abren conexiones de red, y las de la limpieza: puntaje de confianza, original intacto (bytes, hash y solo lectura), conteo de páginas, correcciones a mano y varias peticiones a la vez.

## Estructura

```
app/
  main.py            API: rutas, CORS, errores, límite de tamaño
  servicio.py        Recorrido completo de un documento
  documentos.py      PDF o imagen a páginas
  preproceso.py      Color, ruido, contraste y enderezado
  motores/           Interfaz del motor y RapidOCR
  extraccion.py      Búsqueda y normalización de campos
  correccion.py      Corrección con listas conocidas
  limpieza.py        Limpieza automática de imágenes (OpenCV) y puntaje de confianza
  almacen.py         Escaneos guardados: original intacto y hashes
  correcciones.py    Correcciones a mano
  pdf.py             Candado para pdfium
  plantillas.py      Carga y validación de las plantillas
  codigo_barras.py   Lectura del código de barras
  esquemas.py        Forma de las respuestas
plantillas/          Un YAML por tipo documental
ejemplos/            Documentos inventados y su respuesta correcta
generar_ejemplos.py  Crea los ejemplos
medir.py             Mide la precisión del OCR (--sin-listas para comparar)
generar_escaneos.py  Páginas escaneadas con defectos conocidos
medir_limpieza.py    Mide la limpieza contra esa verdad
descargar_modelo.py  Baja y verifica el modelo latino
modelos/             Modelo latino (no se sube a git)
tests/               Pruebas
```
