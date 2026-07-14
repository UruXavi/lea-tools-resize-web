# Lea Tools - Resize & Rename Web v1.8.8 RC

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

## Release Candidate v1.8.8

Esta versión suma elementos para cierre y entrega a Sistemas:

- Página `/about` con información técnica del servicio.
- Página `/manual` con manual rápido para usuarios.
- Descarga `/sample-package` con paquete de prueba.
- Endpoint autenticado `POST /admin/cleanup` para limpiar temporales si Sistemas lo necesita.
- Health check con estado de temporales y límites.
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
MAX_SINGLE_FILE_MB=75
MAX_ZIP_FILE_MB=512
MAGICK_MEMORY_LIMIT_MB=96
MAGICK_MAP_LIMIT_MB=192
MAGICK_DISK_LIMIT_MB=1536
MAGICK_THREAD_LIMIT=1
ZIP_COMPRESSION_LEVEL=0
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
- `/manual` manual rápido de usuario.
- `/sample-package` descarga ZIP de prueba.
- `POST /admin/cleanup` limpieza manual de temporales, requiere sesión.



## v1.8.8 - Tandas grandes

Esta versión procesa las tandas en segundo plano: primero recibe el ZIP/imágenes, devuelve un `job_id` y la interfaz consulta `/job/{job_id}/status` hasta que el ZIP final queda listo. Esto evita cortes por timeout del navegador/proxy en tandas grandes, por ejemplo ZIPs de 200+ MB.

Variables recomendadas para tandas grandes en Render:

```env
MAX_TOTAL_UPLOAD_MB=512
MAX_SINGLE_FILE_MB=75
MAX_ZIP_FILE_MB=512
```


## v1.8.8 - Modo bajo consumo para tandas grandes

Esta versión está pensada para evitar reinicios por memoria en Render Free. Limita el uso de RAM de ImageMagick, usa disco como pixel cache, fuerza un solo hilo y evita recomprimir el ZIP final por defecto. Si aun así Render reinicia la instancia con tandas muy pesadas, dividir el ZIP en 2 o 3 partes sigue siendo el camino más seguro hasta moverlo al servidor interno.


## Descarga temporal

Los resultados se guardan como archivos temporales por `JOB_TTL_MINUTES` minutos. En Render Free, si la instancia duerme o reinicia, el resultado puede dejar de estar disponible antes. La interfaz v1.8.8 avisa al usuario y verifica la disponibilidad antes de iniciar la descarga.

## v1.8.8 - Visual Polish
- Agrega menú **Vista** con selector de tema Oscuro/Claro.
- Agrega selector de espaciado **Cómoda/Compacta**.
- Mantiene intacto el motor estable v1.8.4/v1.8.5.
- La preferencia visual se guarda en el navegador del usuario.


## v1.8.8 - Compacta real

Ajuste visual sobre v1.8.6: el modo compacto ahora reduce realmente altura, espacios, tamaño de tarjetas, preview, panel lateral y controles, manteniendo la estética premium y sin tocar el motor de procesamiento.


## v1.8.8 - Diagnóstico y límite práctico para Render Free

- Agrega avisos preventivos para tandas pesadas mayores a 300 MB en Render Free.
- Mantiene los límites máximos configurables, pero muestra recomendación de dividir ZIPs pesados.
- Agrega log interno por job y endpoint `/job/{job_id}/debug` para diagnosticar cortes cuando Render no muestra logs claros.
- Mejora mensajes de error de red/procesamiento en tandas grandes.
- No cambia el motor estable de resize/rename de v1.8.7.

Variables nuevas opcionales:

```env
PRACTICAL_TOTAL_WARNING_MB=300
PRACTICAL_ZIP_WARNING_MB=300
```
