# Gestión Compraventa (web)

Copia tal cual del artefacto de Claude «Gestión Compraventa (prototipo)».

Archivos:

- `index.html`: la app completa (HTML, CSS y JavaScript en un solo archivo).
- `pdf.min.js` y `pdf.worker.min.js`: PDF.js (Mozilla, Apache 2.0) para leer y previsualizar los PDF.
- `pdf-lib.min.js`: pdf-lib (MIT) para generar el justificante de compra en PDF.

## Importante: dependencias de claude.ai

Ahora mismo la app usa servicios que solo existen cuando se abre como artefacto
dentro de claude.ai, a través de `claude.use(...)`:

| Servicio     | Para qué se usa                                        |
|--------------|--------------------------------------------------------|
| `db`         | Guardar facturas, coches y ajustes                     |
| `user`       | Identificar al usuario                                 |
| `mcp`        | Google Drive (subir facturas, importar)                |
| `sample`     | Leer facturas automáticamente con Claude               |
| `downloads`  | Descargar el CSV y el PDF del justificante             |

Si abres `index.html` fuera de claude.ai, verás el mensaje
«Inicia sesión en claude.ai…». Para que funcione como app independiente hay que
sustituir esos servicios (por ejemplo: almacenamiento local o una base de datos
propia, la API de Google Drive y la API de Claude).

## Probarlo en local

```
cd web
python3 -m http.server 8000
```

y abre http://localhost:8000
