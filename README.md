# Lea Tools - Resize & Rename Web v1.7.1 RC

Herramienta web interna para procesar imágenes de **Tienda Volar - Tienda Inglesa**.

## Funciones principales

- Resize a JPG con fondo blanco y lienzo 1200×900 por defecto.
- Solo renombrar como `P######-n` sin modificar imagen original.
- Renombrar + resize en una misma tanda.
- Rename por nombre de carpeta o por SKU inicial del archivo.
- Preset oficial y parámetros personalizados.
- Validación previa, preview de salida y detección de posibles incidencias.
- Reportes: `Resumen.txt`, `BajaResolucion.txt` y `Reporte.xlsx`.
- Login por contraseña configurable con variable de entorno.
- Deploy con Docker + ImageMagick.

## Release Candidate v1.7.1

Esta versión suma elementos para cierre y entrega a Sistemas:

- Página `/about` con información técnica del servicio.
- Descarga `/sample-package` con paquete de prueba.
- Checklist QA en `docs/QA_CHECKLIST.md`.
- Release notes en `docs/RELEASE_NOTES.md`.
- Documentación de deploy interno en `docs/DEPLOY_SISTEMAS.md`.
- Manual de usuario en `docs/MANUAL_USUARIO.md`.

## Variables de entorno recomendadas

Copiar `.env.example` como referencia.

```env
ACCESS_PASSWORD=Contenidos2027
COOKIE_SECURE=true
COOKIE_SAMESITE=lax
MAX_FILES=500
MAX_TOTAL_UPLOAD_MB=512
JOB_TTL_MINUTES=90
```

## Ejecutar con Docker

```bash
docker compose up --build
```

Abrir:

```text
http://localhost:10000
```

## Ejecutar local con Python

Requiere ImageMagick local disponible como `magick` o ruta en `magick_path.txt`.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app:app --reload --host 127.0.0.1 --port 10000
```

## Endpoints útiles

- `/` herramienta principal.
- `/login` acceso.
- `/health` estado del servicio.
- `/about` información técnica.
- `/sample-package` descarga ZIP de prueba.

