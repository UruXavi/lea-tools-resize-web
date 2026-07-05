# Lea Tools - Resize & Rename Web v0.8

Versión web de Lea Tools para procesar imágenes desde navegador.

## Funciones principales

- Resize a 1200x900 JPG con fondo blanco.
- Solo renombrar a `P######-n` sin tocar tamaño/calidad.
- Renombrar + resize en un mismo proceso.
- Rename por nombre de carpeta o por número inicial del archivo.
- Validación previa de archivos que podrían ignorarse.
- Acceso protegido por contraseña.
- Descargas separadas: ZIP, `Reporte.xlsx`, `Resumen.txt` y `BajaResolucion.txt`.
- Ayuda interna desde el botón **Cómo usar**.

## Contraseña / Render

La contraseña se puede configurar en Render como variable de entorno:

```text
ACCESS_PASSWORD=Contenidos2026
```

Si no se configura, la app usa por defecto:

```text
Contenidos2026
```

Recomendado para producción: agregar `ACCESS_PASSWORD` en Render > Environment.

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

Para ImageMagick portable local, crear `magick_path.txt` con la ruta exacta de la carpeta donde está `magick.exe`.

## Deploy en Render

Este proyecto está pensado como **Web Service con Docker**.

Render usa el `Dockerfile`, instala ImageMagick y levanta FastAPI/Uvicorn.

Health check:

```text
/health
```

## Reportes

El ZIP final incluye:

```text
Imagenes resizeadas/ o Imagenes renombradas/
Reportes/Resumen.txt
Reportes/BajaResolucion.txt
Reportes/Reporte.xlsx
```

`Reporte.xlsx` permite filtrar por estado:

- Procesada
- A revisar
- Ignorada
- Error

## Versión

Base visual: v0.6 aprobada.  
Acceso protegido: v0.7.  
Reporte Excel + ayuda interna + descarga Excel: v0.8.
