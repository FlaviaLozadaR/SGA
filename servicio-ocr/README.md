# Servicio de OCR de Archivo Digital

Lee documentos escaneados (PDF o imagen) y propone los campos del registro: pedido, boletín, GES, fechas, montos y el código de barras. Es un servicio de FastAPI que corre **solo en este computador**.

> **Ningún documento sale del computador.** El servicio escucha únicamente en `127.0.0.1`, no usa ninguna API de la nube, no descarga nada al leer y no guarda los archivos recibidos: todo se procesa en memoria. Hay una prueba automática que falla si durante una lectura se intenta abrir una conexión de red.

## Cómo usarlo

Hace falta Python 3.10 o superior. No se necesitan permisos de administrador.

Desde la carpeta principal del proyecto:

```bash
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

## Pruebas

`npm run ocr:probar` (122 pruebas con pytest): extracción y normalización de valores, corrección con listas, preproceso, plantillas, API con un motor de prueba rápido, y lectura real de punta a punta con los ejemplos. Incluyen las comprobaciones de que nada se escribe en disco y de que no se abren conexiones de red.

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
  plantillas.py      Carga y validación de las plantillas
  codigo_barras.py   Lectura del código de barras
  esquemas.py        Forma de las respuestas
plantillas/          Un YAML por tipo documental
ejemplos/            Documentos inventados y su respuesta correcta
generar_ejemplos.py  Crea los ejemplos
medir.py             Mide la precisión (--sin-listas para comparar)
descargar_modelo.py  Baja y verifica el modelo latino
modelos/             Modelo latino (no se sube a git)
tests/               Pruebas
```
