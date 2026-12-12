# Gestión Compraventa (web)

Copia tal cual del artefacto de Claude «Gestión Compraventa (prototipo)».

Archivos:

- `index.html`: la app completa (HTML, CSS y JavaScript en un solo archivo).
- `pdf.min.js` y `pdf.worker.min.js`: PDF.js (Mozilla, Apache 2.0) para leer y previsualizar los PDF.
- `pdf-lib.min.js`: pdf-lib (MIT) para generar el justificante de compra en PDF.

## Dónde se guardan los datos

- **Abierta desde claude.ai** (como artefacto): usa los servicios de claude.ai
  (`claude.use('db')`, Google Drive, lectura automática de facturas con Claude…).
- **Abierta fuera de claude.ai** (en tu ordenador o en cualquier web): `local-store.js`
  sustituye esos servicios y guarda todo en el `localStorage` del navegador.
  - Los datos se quedan en ese navegador y en ese dispositivo; no se envían a ningún servidor.
  - Si se borran los datos del navegador, se pierden: descarga el CSV del Resumen como copia.
  - Google Drive y la lectura automática de facturas no están disponibles; los datos se rellenan a mano.
  - Las descargas (CSV y justificante en PDF) funcionan con normalidad.

## Probarlo en local

```
cd web
python3 -m http.server 8000
```

y abre http://localhost:8000
