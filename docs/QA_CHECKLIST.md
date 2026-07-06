# Checklist QA - Lea Tools Resize & Rename Web v1.8.2.1.1 RC

Usar antes de entregar la app a Sistemas o al equipo.

## 1. Acceso

- [ ] La URL abre correctamente.
- [ ] La pantalla de login aparece si no hay sesión.
- [ ] La contraseña configurada en `ACCESS_PASSWORD` funciona.
- [ ] Una contraseña incorrecta no permite ingresar.
- [ ] El botón **Salir** cierra sesión.
- [ ] `/health` muestra `password_from_environment: true` en ambiente productivo.

## 2. ImageMagick

- [ ] `/health` muestra `ok: true`.
- [ ] `/health` muestra `imagemagick: magick` o equivalente.
- [ ] `/about` muestra estado de ImageMagick OK.

## 3. Paquete de prueba

Descargar `/sample-package` y procesarlo en los 3 modos.

- [ ] Modo Resize: genera JPG 1200×900.
- [ ] Modo Solo renombrar: conserva formato/tamaño y renombra por carpeta/SKU.
- [ ] Modo Renombrar + Resize: renombra y genera JPG 1200×900.
- [ ] `sin-sku.jpg` aparece como ignorada en modos de rename.
- [ ] `producto-chico.jpg` aparece como a revisar en modos con resize.

## 4. Reportes

- [ ] El ZIP final descarga correctamente.
- [ ] El ZIP contiene carpeta de imágenes procesadas.
- [ ] El ZIP contiene `Reportes/Resumen.txt`.
- [ ] El ZIP contiene `Reportes/BajaResolucion.txt`.
- [ ] El ZIP contiene `Reportes/Reporte.xlsx`.
- [ ] `Reporte.xlsx` abre y permite filtrar por estado.

## 5. Parámetros personalizados

- [ ] Preset oficial vuelve a 1200×900, calidad 90, fondo blanco y revisión 800/500.
- [ ] Preset personalizado abre opciones avanzadas.
- [ ] Un tamaño personalizado, por ejemplo 1000×1000, se aplica en la salida.
- [ ] El reporte refleja la configuración usada.

## 6. Límites y errores

- [ ] Si se supera el máximo de archivos, el mensaje es claro.
- [ ] Si se sube formato no soportado, aparece como ignorado o error entendible.
- [ ] Si una imagen está dañada, el mensaje no expone un error técnico largo.

## 7. Cierre

- [ ] Textos finales revisados.
- [ ] Manual de usuario actualizado.
- [ ] Documentación para Sistemas actualizada.
- [ ] Versión visible coincide con release publicada.
