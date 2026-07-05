# Lea Tools - Resize & Rename Web v0.7

Versión web de Lea Tools para procesar imágenes desde navegador.

## Acceso

La v0.7 agrega clave de acceso simple.

Clave por defecto:

```text
Contenidos2026
```

También se puede cambiar en Render con la variable `ACCESS_PASSWORD`.

## Modos disponibles

1. **Resize 1200x900 JPG**
   - Convierte a JPG.
   - Mantiene proporción.
   - Centra sobre fondo blanco.
   - Salida oficial: 1200x900.

2. **Solo renombrar P######-n**
   - No redimensiona.
   - No convierte formato.
   - Copia los archivos y los renombra según SKU.

3. **Renombrar P######-n + Resize**
   - Renombra y además genera JPG 1200x900.

## Regla oficial de revisión

Una imagen va a `BajaResolucion.txt` si:

- lado largo < 800
- o lado corto < 500

## Novedades v0.7

- Pantalla de acceso protegida por clave.
- Botón **Salir** para cerrar sesión.
- Validación previa más visible antes de procesar.
- Confirmación si hay archivos que podrían ignorarse por no tener SKU/carpeta.
- Explicación más clara del modo seleccionado.

## Novedades v0.6

- Barra de descarga superior: el botón **Descargar ZIP** queda más visible apenas termina el proceso.
- Selector simple para elegir el proceso, en vez de tres tarjetas grandes.
- Lista de archivos cargados compactada en un desplegable para limpiar la interfaz.
- La pantalla de resultado queda más enfocada en KPIs, avisos e incidencias.
- Mantiene límites, reportes separados y limpieza automática de resultados temporales.

## Novedades v0.5

- Pantalla final con KPIs claros: procesadas, a revisar, ignoradas y errores.
- Descargas separadas: ZIP final, `Resumen.txt` y `BajaResolucion.txt`.
- Límites visibles y validados para evitar tandas demasiado grandes.
- Mensaje educativo para renombrar por carpeta/SKU.
- Resultados temporales con limpieza automática por antigüedad.

## Local con Python

Crear entorno:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

Si usás ImageMagick portable en Windows, crear `magick_path.txt` con la ruta de la carpeta donde está `magick.exe`.

Levantar:

```powershell
python -m uvicorn app:app --reload --host 127.0.0.1 --port 10000
```

Abrir:

```text
http://127.0.0.1:10000
```

## Docker / Render

El proyecto incluye `Dockerfile` y `render.yaml`. En Render usar **Web Service / Docker**.

En Docker/Render no se usa `magick_path.txt`; ImageMagick se instala dentro del contenedor.

## Variables opcionales

```text
OUTPUT_WIDTH=1200
OUTPUT_HEIGHT=900
MIN_LONG_SIDE=800
MIN_SHORT_SIDE=500
JPEG_QUALITY=90
MAX_FILES=500
MAX_TOTAL_UPLOAD_MB=512
JOB_TTL_MINUTES=90
```

ACCESS_PASSWORD=Contenidos2026
AUTH_SECRET=valor-largo-opcional
AUTH_MAX_AGE_SECONDS=28800
