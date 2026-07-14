## v1.8.7 RC - Compacta real

- Modo compacto más marcado y útil para pantallas con menos alto.
- Menos scroll en carga, proceso, preview y panel lateral.
- Mantiene modo claro/oscuro y estética premium.
- Sin cambios en motor de procesamiento respecto a la base estable.

# Release notes

## v1.8.7 RC - Modo bajo consumo para tandas grandes
- Agrega límites de recursos para ImageMagick: memoria, map, disco e hilos.
- Optimiza lectura JPEG con `jpeg:size` para evitar cargar originales enormes a tamaño completo.
- Elimina archivos originales temporales a medida que avanza el procesamiento.
- Permite ZIP sin recomprimir (`ZIP_COMPRESSION_LEVEL=0`) para reducir CPU/RAM.
- Mejora mensajes cuando Render reinicia la instancia por memoria.

# Release Notes

## v1.8.7 RC - Tandas grandes
- Agrega procesamiento en segundo plano para evitar timeouts al procesar ZIPs/tandas pesadas.
- Agrega endpoint `/job/{job_id}/status` para seguimiento.
- La interfaz muestra progreso 0/N, 1/N, etc. hasta que el ZIP queda listo.
- Mantiene límites separados para ZIP, imagen individual y tanda total.

# Release notes - Lea Tools Resize & Rename Web

## v1.8.1.1 RC

- Limpieza visual del header superior.
- Botones técnicos agrupados en menú Recursos.
- Versión separada en badge para que no se mezcle con el título.
- Pasos en una segunda línea para mantener orden sin saturar.

## v1.8.1.1 RC

Versión candidata para entrega a Sistemas.

### Nuevo

- Página `/about` con información técnica del servicio.
- Endpoint `/sample-package` para descargar un ZIP de prueba.
- Checklist QA en `docs/QA_CHECKLIST.md`.
- Release notes en `docs/RELEASE_NOTES.md`.
- Documentación de deploy y manual actualizados.

### Mantenido

- Interfaz y flujo aprobados desde v1.2.
- Preset oficial **Tienda Volar - Tienda Inglesa**.
- Tres modos: Resize, Solo rename y Rename + Resize.
- Reporte.xlsx, Resumen.txt y BajaResolucion.txt.
- Login por contraseña con variable `ACCESS_PASSWORD`.
- Docker + ImageMagick.

## v1.6

- Paquete preparado para Sistemas: Dockerfile producción, docker-compose, documentación y variables de entorno.

## v1.5.x

- Presets rápidos, validación previa, orden de rename y corrección de preset personalizado.
- Diagnóstico de contraseña desde `/health`.

## v1.2 - v1.4

- Flujo visual aprobado: cargar → proceso → opciones → procesar/descargar.
- Gestión de selección, quitar archivos con aviso, historial y copiar resumen.

## v0.8 - v0.9

- Reporte.xlsx, ayuda interna, opciones avanzadas y miniaturas.

## v1.8.1 RC

- Corrige la validación de tandas grandes en ZIP: el límite de ZIP ahora se controla con `MAX_ZIP_FILE_MB`.
- Mantiene `MAX_SINGLE_FILE_MB` para imágenes sueltas.
- Mejora el mensaje visible cuando una tanda pesada no puede procesarse.
- Recomendación para Render gratis: si una tanda falla por peso/tiempo, dividir en tandas más chicas.

## v1.8.7 RC

- Corrige procesamiento de ZIPs que contienen una carpeta raíz.
- Los placeholders de carpeta dentro del ZIP ya no se muestran como ignorados.
- Se ignoran silenciosamente archivos auxiliares de macOS/Windows (`__MACOSX`, `.DS_Store`, `Thumbs.db`, `desktop.ini`).
- Mantiene el procesamiento en segundo plano agregado en v1.8.2.

## v1.8.7 - Descarga temporal más clara

- Agrega verificación previa antes de descargar ZIP/reportes.
- Muestra mensajes claros si el resultado expiró, fue limpiado o el servidor reinició.
- Recupera el último resultado en el navegador mientras siga dentro del TTL.
- Refuerza el aviso de que los resultados son temporales y conviene descargarlos al finalizar.
- No cambia la lógica de procesamiento oficial de v1.8.4.


## v1.8.7 - Visual Polish
- Tema claro opcional desde el menú Vista.
- Vista cómoda/compacta para adaptar la herramienta a pantallas y hábitos de uso.
- Ajustes de espaciado y jerarquía visual sin tocar el procesamiento.

## v1.8.9 - Reporte, validación y progreso

- Reporte.xlsx mejorado con hojas Resumen y Detalle, filtros, encabezados congelados y colores por estado.
- Avisos de tanda pesada más inteligentes con riesgo bajo/medio/alto.
- Motivo claro para imágenes a revisar.
- Estado de proceso por etapas: preparación, imágenes, reportes y ZIP.
- Botón para reintentar última tanda si falla el procesamiento.
- Validación previa más completa antes de procesar.
