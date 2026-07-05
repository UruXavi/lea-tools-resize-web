# Lea Tools - Resize & Rename Web v1.5.2

Versión sobre la base visual aprobada v1.2/v1.3/v1.4, manteniendo el flujo simple y agregando mejoras para validar antes de procesar.

## Configuración oficial

**Tienda Volar - Tienda Inglesa**

- Salida: 1200×900 px
- Formato: JPG
- Fondo: blanco
- Calidad: 90
- Revisión: lado largo < 800 o lado corto < 500

## Incluye

- Tres modos:
  - Resize JPG
  - Solo renombrar P######-n
  - Renombrar P######-n + Resize
- Presets rápidos:
  - Tienda Volar - Tienda Inglesa
  - Cuadrada 1000×1000 JPG
  - Alta 1600×1200 JPG
  - Solo rename original
- Orden para renombrar:
  - Por nombre
  - Por carpeta
  - Por peso
- Botón **Validar** sin procesar.
- Preflight más claro antes de procesar.
- Detección de nombres repetidos y ajustes de nombre final.
- Preview más claro de original → salida.
- Quitar archivos puntuales y quitar archivos con aviso.
- Configuración avanzada recordable en el navegador.
- Reportes:
  - ZIP final
  - Reporte.xlsx
  - Resumen.txt
  - BajaResolucion.txt
- Login con contraseña configurable por variable de entorno `ACCESS_PASSWORD`.

## Deploy recomendado

Render Web Service con Docker.

## Variable de entorno recomendada

```text
ACCESS_PASSWORD=Contenidos2026
```

## Ejecución local

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app:app --reload --host 127.0.0.1 --port 10000
```

Para usar ImageMagick portable en local, crear `magick_path.txt` con la ruta de la carpeta donde está `magick.exe`.


## v1.5.2

- Corrige el preset Personalizado: ahora abre automáticamente Opciones personalizadas.
- Agrega botón visible “Editar parámetros” al elegir Personalizado.
- Mantiene la lógica de v1.5 y evita que el selector vuelva a Oficial antes de editar.

## v1.5.2 - Diagnóstico de contraseña Render

- La app ahora acepta `ACCESS_PASSWORD`, `LEA_TOOLS_PASSWORD` o `APP_PASSWORD`.
- Limpia espacios/comillas accidentales en la variable.
- `/health` muestra `password_source` y `password_from_environment` sin exponer la contraseña.
- La pantalla de login indica si la clave viene de variable de entorno o del valor por defecto.
