# Pendientes

Cosas que se dejaron a medias o sin confirmar. Lo que está aquí es dato de ejemplo editable, no regla fija.

## 1. Pantalla «Nuevo documento» (catalogación operativa)

Hoy la pantalla ya muestra: solicitud de ingreso, tipo documental, gerencia, campos de búsqueda según el tipo, estado en el flujo y responsable.
Falta lo de abajo. **Esperar la lista de campos confirmada** antes de tocar los datos.

### 1.1 Subtipo documental (no existe en el sistema)
- Debe haber un selector **Subtipo documental** que dependa del **tipo documental**.
- Los **campos de búsqueda cambian según el subtipo** (en las capturas el título dice «Campos de búsqueda — <subtipo> (N)»).
- Falta saber: cuáles son los subtipos de cada tipo y si todos los tipos tienen.
- Hoy lo más parecido es la «clase» del tipo (Fiscalización / Contrato).

### 1.2 Campos por tipo / subtipo (de las capturas, sin confirmar)

| Tipo → Subtipo | Gerencia que mostraba | Campos |
|---|---|---|
| Administración Tributaria → Administración Tributaria (11) | PEB/FI/CONTRIB | Bloque\* (lista) · Descripción\* (texto) · Documento Tipo\* (lista) · Fecha Inicio\* (fecha) · Fecha Fin (fecha) · Nivel PTD\* (lista) · Nro. Solicitud\* (número) · Periodo - Mes\* (número) · RefGestión\* (número) · Responsable/Gestor (nombres y apellidos)\* (texto) · Sociedad\* (lista) |
| Proceso de Contratación → Contrato Jurídico (8) | PEB/JUR | Addenda No. (número) · Código de Proveedor\* (número) · Contrato Marco/Pedido\* (número) · No. AJUR\* (número) · Nro. Solicitud\* (número) · Objeto\* (texto) · Proveedor\* (texto) · Solicitud de Pedido (número) |
| Correspondencia → Correspondencia (9) | PEB/CORP/CAS | Destino\* (lista) · Emisor\* (lista) · Nivel PTD\* (lista) · Nro Solicitud\* (número) · Objeto\* (texto) · Recepción: Código, Cite, COMEP, Guía de remesas\* (texto) · RefGestión\* (número) · Tipo de Proceso (lista) · Volumen/Tomo (número) |

\* = obligatorio.

### 1.3 Lista de tipos documentales
Las capturas muestran otra lista de tipos que el catálogo actual (27 tipos del SGA real):
Administración Tributaria, Proceso de Contratación, Correspondencia, Información Técnica, Fiscalización de Contrato, Respaldos Magnéticos, Información Administrativa, Comprobante RT y EPP, Entrada de Material, INFORMACION CONFIDENCIAL, ASIENTO CONTABLE, Biblioteca JUR, Salida de Mercancía.
- Falta decidir cuál lista manda.

### 1.4 Gerencia y responsable editables
- En las capturas, **Gerencia propietaria** y **Responsable asignado** son listas; hoy se muestran de solo lectura (salen de la solicitud).
- Falta confirmar si se pueden cambiar desde esta pantalla.

## 2. Entrega («Nueva entrega»)

- Definir cuándo «concluye el procesamiento»: hoy es al **finalizar el registro**; podría ser al **publicar**.
- Hoy el solicitante es quien registra la entrega; falta saber cómo se indica a nombre de quién se entrega cuando la hace Archivo.
- Conversión a PDF: hoy solo se admite PDF. Si luego se aceptan Word, Excel o ZIP, hace falta una conversión automática; los confidenciales solo los puede convertir el trabajador.
- Pedir a CBS que guarden todo en PDF en los procesos de contratación (gestión fuera del sistema).
- Falta decidir si se muestran de nuevo los tipos documentales esperados (hoy se quitaron del formulario).

## 3. Gerencias

- Faltan los **nombres completos** de las 31 gerencias que se agregaron (hoy el nombre es el código).
- Las gerencias de ejemplo anteriores (OPE, MANT, PROD, SUP, FIN, RRHH, ARCH) siguen mezcladas con las reales. Falta migrar los datos de ejemplo a las reales y quitarlas.

## 4. OCR

- Mejorar la detección del tipo documental: un «Contrato de servicios» se sugirió como «Migración Boletín de Medición». Que se base en el título y que no sugiera nada si no está segura.
- La demo desplegada en Vercel usa el OCR simulado (`VITE_OCR=simulado`).

## 5. Menú

- «Entrega de documentos» (administrador) salió del menú; la pantalla sigue en `/documentos/entrega`. Confirmar con Mariela si se vuelve a poner.
- El menú de Supervisor y Auxiliar es una lista plana en orden de proceso; revisarlo con Mariela.
