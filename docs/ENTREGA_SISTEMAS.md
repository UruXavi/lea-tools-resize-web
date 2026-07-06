# Lea Tools - Resize & Rename Web v1.8.2.1.1 RC — Entrega a Sistemas

## Resumen

Aplicación web interna para procesar imágenes del equipo de Contenidos.

- Backend: Python + FastAPI.
- Motor de imagen: ImageMagick.
- Deploy recomendado: Docker / Docker Compose.
- Base de datos: no requiere.
- Persistencia: no requiere; los resultados son temporales.
- Autenticación: contraseña simple por variable de entorno.

## Variables obligatorias/recomendadas

```env
ACCESS_PASSWORD=definir-en-servidor
AUTH_SECRET=definir-secreto-largo
COOKIE_SECURE=true
COOKIE_SAMESITE=lax
MAX_FILES=500
MAX_TOTAL_UPLOAD_MB=512
MAX_SINGLE_FILE_MB=75
JOB_TTL_MINUTES=90
```

## Endpoints útiles

- `/` herramienta principal.
- `/health` diagnóstico JSON.
- `/about` información técnica visual.
- `/manual` manual rápido de usuario.
- `/sample-package` ZIP de prueba.
- `POST /admin/cleanup` limpieza manual de temporales, requiere sesión.

## Validación mínima post-deploy

1. Entrar con la contraseña definida en `ACCESS_PASSWORD`.
2. Abrir `/health` y confirmar `ok: true` y `password_from_environment: true`.
3. Descargar `/sample-package`.
4. Procesar el paquete en modo Resize.
5. Procesar el paquete en modo Solo renombrar.
6. Procesar el paquete en modo Renombrar + Resize.
7. Confirmar descarga de ZIP, Reporte.xlsx, Resumen.txt y BajaResolucion.txt.

## Observaciones

La app no guarda archivos de forma permanente. Los trabajos temporales se limpian por TTL y también pueden limpiarse manualmente desde el endpoint admin.
