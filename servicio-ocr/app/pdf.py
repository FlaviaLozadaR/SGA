"""pdfium (el lector de PDF) no es seguro entre hilos: dos lecturas a la vez lo hacen fallar y tumban el servicio.

El servicio atiende varias peticiones en hilos distintos (la cola de digitalización limpia dos documentos a la
vez), así que todo uso de pdfium pasa por este candado. Lo demás (OpenCV, la limpieza) sí corre en paralelo.
"""

import threading

BLOQUEO_PDFIUM = threading.RLock()
