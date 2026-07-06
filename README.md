# Lea Tools - Resize & Rename Web v1.6

Herramienta web interna para procesar imágenes del equipo de Contenidos.

## Funciones principales

- Resize a JPG con fondo blanco y centrado.
- Renombrado `P######-n` por carpeta o por nombre de archivo.
- Modo combinado: renombrar + resize.
- Preset oficial **Tienda Volar - Tienda Inglesa**: `1200x900`, calidad `90`, revisión `800/500`.
- Opciones personalizadas por tanda.
- Validación previa, preview, detección de avisos y nombres repetidos.
- ZIP final con imágenes y reportes.
- `Reporte.xlsx`, `Resumen.txt` y `BajaResolucion.txt`.
- Acceso por contraseña mediante variable de entorno.
- Docker listo para Render o servidor interno.

## Deploy recomendado

Para Sistemas, ver:

- `docs/DEPLOY_SISTEMAS.md`
- `.env.example`
- `docker-compose.yml`

## Variables principales

```env
ACCESS_PASSWORD=Contenidos2027
AUTH_SECRET=cambiar-por-un-secreto-largo
MAX_FILES=500
MAX_TOTAL_UPLOAD_MB=512
JOB_TTL_MINUTES=90
```

`ACCESS_PASSWORD` es obligatoria/recomendada en producción. Si no existe, la app usa un valor por defecto solo para pruebas.

## Ejecutar local con Python

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app:app --reload --host 127.0.0.1 --port 10000
```

En Windows local con ImageMagick portable, crear `magick_path.txt` apuntando a la carpeta donde está `magick.exe`.

## Ejecutar con Docker

```bash
docker build -t lea-tools-resize-web .
docker run -d --name lea-tools-resize-web -p 10000:10000 -e ACCESS_PASSWORD="Contenidos2027" lea-tools-resize-web
```

O con compose:

```bash
cp .env.example .env
docker compose up -d --build
```

## Health check

```text
/health
```

Devuelve versión, estado de ImageMagick, límites configurados y si la contraseña viene de variable de entorno. No expone la contraseña.
