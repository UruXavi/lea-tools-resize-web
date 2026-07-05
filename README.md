# Lea Tools - Resize & Rename Web v0.4.0

Base web para Resize & Rename usando FastAPI + ImageMagick.

## Funciones

- Carga imágenes sueltas, carpetas o ZIP.
- Resize a 1200x900 JPG.
- Fondo blanco, centrado y auto-orientado.
- Modo **Resize 1200x900 JPG**.
- Modo **Solo renombrar P######-n**.
- Modo **Renombrar P######-n + Resize**.
- Renombrado por número/SKU al inicio del archivo o por nombre de carpeta.
- Preview visual de nombres de salida antes de procesar.
- Panel visual con KPIs: seleccionadas, esperadas, avisos y peso.
- Estado visual estilo dashboard: esperando, listo, procesando, ZIP listo o error.
- Avisos visibles en pantalla para ignoradas, revisión y errores.
- Reporte `Resumen.txt` dentro del ZIP.
- Reporte `BajaResolucion.txt` dentro del ZIP.
- Criterio oficial v2.9.5: revisar si lado largo < 800 o lado corto < 500.

## Cambios v0.4.0

- Interfaz más parecida al estilo desktop/Neon Dashboard.
- Panel lateral con estado, pasos y configuración oficial visible.
- KPIs superiores para controlar la tanda antes de procesar.
- Preview de salida para ver nombres esperados antes del ZIP.
- Lista visible de ignoradas/revisión/errores después de procesar, sin depender solo del TXT.
- Botón para limpiar selección.
- Mantiene los tres modos separados de v0.3.

## Cambios v0.3.0

- Agrega el tercer modo: **Solo renombrar P######-n**.
- El modo solo renombrar conserva formato y tamaño original; solo copia y cambia nombre.
- Los modos de renombrado ahora pueden tomar el SKU desde:
  - el inicio del nombre de archivo, como la versión desktop `Renombrar Archivos`;
  - o los dígitos del nombre de carpeta, como la versión desktop `Renombrar Subcarpetas`.
- La pantalla avisa después de descargar el ZIP si hubo imágenes ignoradas, a revisar o con error.
- `Resumen.txt` mantiene el detalle completo de procesadas, ignoradas y errores.

## Corrección v0.2.0

Mejora la detección de ImageMagick portable en Windows.

La v0.1 podía encontrar `magick.exe`, pero ImageMagick portable podía fallar al leer JPG/PNG con errores como:

```txt
RegistryKeyLookupFailed `CoderModulesPath`
no decode delegate for this image format
```

La v0.2 busca ImageMagick en:

- variable `MAGICK_EXE`
- variable `LEA_MAGICK_EXE`
- variable `IMAGEMAGICK_DIR`
- variable `LEA_IMAGEMAGICK_DIR`
- variable `MAGICK_HOME`
- archivo local `magick_path.txt`
- carpeta `magick` junto al proyecto
- carpeta `ImageMagick` junto al proyecto

Además setea variables necesarias para portable:

- `MAGICK_HOME`
- `MAGICK_CONFIGURE_PATH`
- `MAGICK_CODER_MODULE_PATH` cuando existe `modules/coders`

## Probar local con Python

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app:app --reload --host 127.0.0.1 --port 10000
```

Abrir:

```txt
http://127.0.0.1:10000
```

## Indicar ImageMagick portable en Windows

Opción simple: copiar `magick_path.example.txt` como `magick_path.txt` y dejar adentro la ruta de la carpeta donde está `magick.exe`.

Ejemplo de `magick_path.txt`:

```txt
C:\Users\lsalazar\OneDrive - Tienda Inglesa\Escritorio\Lea Tools - Resize and Rename Edition\magick
```

También se puede usar PowerShell antes de levantar la app:

```powershell
$env:IMAGEMAGICK_DIR = "C:\Users\lsalazar\OneDrive - Tienda Inglesa\Escritorio\Lea Tools - Resize and Rename Edition\magick"
python -m uvicorn app:app --reload --host 127.0.0.1 --port 10000
```

## Probar local con Docker

```bash
docker build -t lea-tools-resize-web .
docker run --rm -p 10000:10000 lea-tools-resize-web
```

Abrir:

```txt
http://localhost:10000
```

## Render

Proyecto pensado como Web Service con Docker. Incluye `Dockerfile` y `render.yaml`.

Para actualizar Render:

1. Subir cambios a GitHub.
2. Esperar auto deploy o usar **Manual Deploy > Deploy latest commit**.
3. Probar `/health`.
