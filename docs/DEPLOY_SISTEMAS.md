# Deploy para Sistemas - Lea Tools Resize & Rename Web v1.6

## Resumen

App web interna para redimensionar y renombrar imágenes. Corre con:

- Python 3.12
- FastAPI / Uvicorn
- ImageMagick
- Docker

La app no necesita base de datos. Los archivos se procesan en temporales y se limpian automáticamente según `JOB_TTL_MINUTES`.

## Recomendación

Deployar con Docker desde GitHub. El contenedor instala ImageMagick durante el build.

## Puerto

La app escucha en:

```text
10000
```

Puede mapearse detrás de reverse proxy/IIS/Nginx con HTTPS interno.

## Variables de entorno

Mínimas:

```env
ACCESS_PASSWORD=Contenidos2027
AUTH_SECRET=cambiar-por-un-secreto-largo
```

Recomendadas:

```env
MAX_FILES=500
MAX_TOTAL_UPLOAD_MB=512
JOB_TTL_MINUTES=90
COOKIE_SECURE=true
COOKIE_SAMESITE=lax
```

Notas:

- `ACCESS_PASSWORD`: contraseña de acceso a la app.
- `AUTH_SECRET`: secreto para firmar la cookie de sesión. Debe ser largo y no compartirse.
- `COOKIE_SECURE=true`: usar si la app queda publicada con HTTPS.
- `MAX_TOTAL_UPLOAD_MB`: límite por tanda.
- `JOB_TTL_MINUTES`: tiempo de permanencia de resultados temporales.

## Deploy con Docker

```bash
git clone <URL_DEL_REPO>
cd lea-tools-resize-web
cp .env.example .env
# editar .env con valores reales
docker compose up -d --build
```

## Deploy manual sin compose

```bash
docker build -t lea-tools-resize-web .
docker run -d \
  --name lea-tools-resize-web \
  --restart unless-stopped \
  -p 10000:10000 \
  -e ACCESS_PASSWORD="Contenidos2027" \
  -e AUTH_SECRET="cambiar-por-un-secreto-largo" \
  lea-tools-resize-web
```

## Health check

```text
http://servidor:10000/health
```

Debe devolver `ok: true` y `password_from_environment: true`.

## Rutas

- `/login`: acceso con contraseña.
- `/`: herramienta principal.
- `/process`: procesamiento.
- `/download/{job_id}/{kind}`: descarga de resultados.
- `/health`: chequeo técnico.

## Almacenamiento temporal

Por defecto usa temporales del sistema. Puede configurarse con:

```env
LEA_TOOLS_TMP=/tmp
```

Dentro de esa ubicación la app crea `lea_tools_resize_web`.

## Seguridad sugerida

- Publicar solo en red interna o VPN.
- Usar HTTPS.
- Definir `ACCESS_PASSWORD` y `AUTH_SECRET` desde variables del entorno.
- Mantener límites de peso/cantidad.
- Evitar exponer el servicio directamente a internet sin controles de red.

## Validación recomendada para Sistemas

Después del deploy:

1. Abrir `/health` y confirmar:
   - `ok: true`
   - `password_from_environment: true`
   - ImageMagick detectado.
2. Abrir `/about` y revisar la información técnica.
3. Descargar `/sample-package`.
4. Procesar el paquete de prueba en los 3 modos.
5. Confirmar que se generen ZIP, TXT y XLSX.

## Paquete de prueba

La app incluye `samples/paquete_prueba_lea_tools.zip`, también disponible desde:

```text
/sample-package
```

Contiene imágenes suficientes para validar:

- rename por carpeta.
- archivo sin SKU.
- imagen a revisar por baja resolución.
- resize normal.


## Límite individual de archivo

Variable opcional:

```env
MAX_SINGLE_FILE_MB=75
```

Sirve para bloquear archivos individuales demasiado pesados antes de procesar la tanda.


## Variables recomendadas para tandas grandes

Para servidores chicos o Render Free, configurar:

```env
MAX_TOTAL_UPLOAD_MB=512
MAX_ZIP_FILE_MB=512
MAX_SINGLE_FILE_MB=75
MAGICK_MEMORY_LIMIT_MB=96
MAGICK_MAP_LIMIT_MB=192
MAGICK_DISK_LIMIT_MB=1536
MAGICK_THREAD_LIMIT=1
ZIP_COMPRESSION_LEVEL=0
```

Si el servidor interno tiene más RAM, Sistemas puede subir estos valores gradualmente.
