# Lea Tools - Resize & Rename Web v1.1

Versión estable con interfaz compacta y enfocada en uso diario.

## Qué hace

- Resize de imágenes a JPG 1200x900 con fondo blanco.
- Solo renombrar como `P######-n`.
- Renombrar + resize.
- Lee SKU desde nombre de archivo o nombre de carpeta.
- Marca imágenes a revisar si lado largo < 800 o lado corto < 500.
- Genera ZIP final con imágenes procesadas.
- Genera reportes: `Resumen.txt`, `BajaResolucion.txt` y `Reporte.xlsx`.

## Cambios v1.1

- Interfaz simplificada para evitar scroll innecesario.
- Header compacto con estado, KPIs y acciones principales.
- Descarga visible arriba al finalizar.
- Textos reducidos y más directos.
- Preview y archivos cargados quedan compactados en desplegables.
- Resultado priorizado en pantalla.
- Botón `Nueva tanda` para limpiar y arrancar otra vez.
- Mantiene opciones avanzadas, pero ocultas por defecto.

## Contraseña

Por defecto:

```txt
Contenidos2026
```

En Render conviene configurarla como variable de entorno:

```txt
ACCESS_PASSWORD=Contenidos2026
```

## Render

Este proyecto está pensado para deploy como Web Service con Docker.

Render usa el `Dockerfile`, instala ImageMagick y ejecuta:

```bash
uvicorn app:app --host 0.0.0.0 --port 10000
```

## Local con Python

Crear entorno:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app:app --reload --host 127.0.0.1 --port 10000
```

Para ImageMagick portable local, usar `magick_path.txt` basado en `magick_path.example.txt`.


## Cambios v1.1

- Ajuste visual premium compacto: mantiene estética champagne/neon, pero reduce espacios vacíos.
- Reorganiza la pantalla para uso diario: header limpio, KPIs y proceso en una sola franja, carga y resultado en dos columnas.
- Descarga sigue arriba y protagonista.
- Preview, archivos cargados y opciones avanzadas quedan en desplegables.
- Mantiene toda la lógica funcional validada de v0.9/v1.0.
