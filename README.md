# Lea Tools - Resize & Rename Web v0.9

Versión web de Lea Tools - Resize & Rename Edition.

## Funciones principales

- Acceso con contraseña.
- Tres modos de trabajo:
  - Resize JPG.
  - Solo renombrar `P######-n`.
  - Renombrar `P######-n` + Resize JPG.
- Motor de procesamiento: ImageMagick.
- ZIP final con imágenes procesadas.
- Reportes:
  - `Resumen.txt`
  - `BajaResolucion.txt`
  - `Reporte.xlsx`
- Botón “Cómo usar”.
- Descargas visibles arriba después de procesar.
- Preview de nombres esperados.
- Miniaturas visuales de las primeras imágenes cargadas.
- Opciones avanzadas por tanda:
  - ancho de salida
  - alto de salida
  - calidad JPG
  - fondo
  - criterio de revisión por lado largo/lado corto

## Configuración oficial por defecto

- Salida: `1200x900`
- Formato: JPG
- Fondo: blanco
- Calidad: 90
- Revisión: lado largo `< 800` o lado corto `< 500`
- Máximo de imágenes: 500
- Máximo por tanda: 512 MB

## Contraseña

La contraseña puede configurarse en Render con la variable de entorno:

```text
ACCESS_PASSWORD=Contenidos2026
```

Si no se configura variable, usa por defecto:

```text
Contenidos2026
```

## Probar local con Python

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app:app --reload --host 127.0.0.1 --port 10000
```

Abrir:

```text
http://127.0.0.1:10000
```

Si se usa ImageMagick portable local, crear un archivo `magick_path.txt` con la ruta exacta de la carpeta donde está `magick.exe`.

## Deploy en Render

Este proyecto está preparado como Web Service con Docker.

Flujo:

```text
GitHub → Render Web Service → Dockerfile → ImageMagick + FastAPI
```

En Render no se necesita `magick_path.txt`, porque ImageMagick se instala dentro del contenedor.

## Archivos que no deben subirse

El `.gitignore` excluye:

```text
.venv/
__pycache__/
tmp/
uploads/
outputs/
magick_path.txt
```
