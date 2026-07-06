# Manual rápido - Lea Tools Resize & Rename Web

## 1. Ingresar

Abrir la URL interna y colocar la contraseña vigente.

## 2. Cargar archivos

Se pueden cargar:

- Imágenes sueltas.
- Una carpeta.
- Un ZIP.

Para renombrar por carpeta, se recomienda ZIP.

Ejemplo:

```text
123456/
  frente.jpg
  lateral.jpg
```

Resultado:

```text
P123456-1.jpg
P123456-2.jpg
```

## 3. Elegir proceso

Modos disponibles:

- **Resize 1200×900 JPG**: convierte a JPG, centra y deja fondo blanco.
- **Solo renombrar P######-n**: no cambia tamaño ni formato.
- **Renombrar P######-n + Resize**: renombra y convierte a JPG con salida configurada.

## 4. Preset oficial

Usar:

```text
Tienda Volar - Tienda Inglesa
```

Configuración oficial:

```text
1200x900 JPG
calidad 90
fondo blanco
revisión: lado largo < 800 o lado corto < 500
```

## 5. Validar

Antes de procesar, usar **Validar** para ver avisos, ignoradas o posibles nombres repetidos.

## 6. Procesar y descargar

Al finalizar, descargar:

- ZIP completo.
- Reporte.xlsx.
- Resumen.txt.
- BajaResolucion.txt.

## 7. Qué significa “A revisar”

Una imagen queda a revisar cuando sus dimensiones originales son bajas según el criterio configurado.

En la configuración oficial:

```text
lado largo < 800
o lado corto < 500
```

## 8. Reporte.xlsx

Incluye filtros para revisar:

- Procesadas.
- A revisar.
- Ignoradas.
- Errores.

## Prueba rápida

En la parte superior de la app podés usar **Paquete prueba** para descargar un ZIP de ejemplo.
Sirve para validar cómo funciona cada modo sin usar imágenes reales.

## Información técnica

El botón **Info técnica** muestra versión, motor ImageMagick, límites y estado general del servicio.
Esta pantalla es útil para Sistemas o para confirmar que la app está tomando la contraseña desde variable de entorno.
