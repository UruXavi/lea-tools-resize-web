# Lea Tools - Resize & Rename Web v1.8.9

Versión basada en la oficial estable v1.8.8.

## Cambios v1.8.9

- Reporte.xlsx más profesional: hoja Resumen, hoja Detalle, filtros, encabezados congelados, columnas ajustadas y colores por estado.
- Aviso de tanda pesada más inteligente: peso total, cantidad de archivos, promedio y riesgo bajo/medio/alto.
- Mejor detalle para imágenes “a revisar”: ahora se muestra el motivo concreto, por ejemplo lado largo o lado corto menor al criterio oficial.
- Estado de proceso por etapas: preparación, imágenes, reportes y ZIP.
- Botón “Reintentar última tanda” cuando falla un procesamiento y los archivos siguen seleccionados.
- Validación previa más completa, incluyendo riesgo de tanda pesada, duplicados, ignoradas y bloqueos antes de procesar.

## Base estable mantenida

- Motor de procesamiento v1.8.8.
- ImageMagick bajo consumo.
- Tres modos oficiales: Resize, Solo Rename y Rename + Resize.
- Modo claro / oscuro.
- Vista cómoda / compacta.
- Login por variable `ACCESS_PASSWORD`.
- Avisos preventivos para Render Free.

## Deploy

Mismo flujo que versiones anteriores: subir a GitHub y dejar que Render haga deploy automático o usar Manual Deploy.

