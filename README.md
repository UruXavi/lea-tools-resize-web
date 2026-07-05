# Lea Tools - Resize & Rename Web v1.4

Versión sobre la base visual aprobada v1.2/v1.3, sumando mejoras de uso diario sin cambiar el flujo principal.

## Incluye

- Flujo central: cargar → elegir proceso → opciones → procesar/descargar.
- Login con contraseña (`ACCESS_PASSWORD`, default `Contenidos2026`).
- Tres modos: resize, solo renombrar y renombrar + resize.
- Opciones avanzadas por tanda.
- Configuración avanzada recordable en el navegador.
- Miniaturas/preview.
- Gestión de selección: quitar archivos puntuales y quitar archivos con aviso.
- ZIP final con `Resumen.txt`, `BajaResolucion.txt` y `Reporte.xlsx`.
- Botón para copiar resumen rápido.
- Historial de tandas de la sesión.
- Mensajes de error más humanos.

## Local

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app:app --reload --host 127.0.0.1 --port 10000
```

En Windows local con ImageMagick portable, usar `magick_path.txt` con la ruta de la carpeta donde está `magick.exe`.

## Render

Deploy como Web Service con Docker. Definir en Render, si se desea:

```text
ACCESS_PASSWORD=Contenidos2026
```
