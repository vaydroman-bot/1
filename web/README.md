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
  - Si se borran los datos del navegador, se pierden: usa **Ajustes → Copia de seguridad**.
  - Google Drive y la lectura automática de facturas no están disponibles; los datos se rellenan a mano.
  - Las descargas (CSV y justificante en PDF) funcionan con normalidad.

## Probarlo en local

```
cd web
python3 -m http.server 8000
```

y abre http://localhost:8000

## Copia de seguridad

En **Ajustes → Copia de seguridad**:

- **Descargar copia completa**: guarda un archivo `.json` con los datos del negocio,
  las facturas emitidas y recibidas y los coches (los PDF de Drive no se incluyen, solo sus enlaces).
- **Restaurar copia**: carga ese archivo y **sustituye** todos los datos actuales
  (pide confirmación). Sirve para recuperar datos o pasarlos a otro dispositivo.

Funciona igual dentro y fuera de claude.ai.

## Publicación en GitHub Pages

El flujo `.github/workflows/pages.yml` publica la carpeta `web/` cada vez que
cambia en la rama `main` (y también se puede lanzar a mano desde la pestaña Actions).

Para activarlo, una sola vez: **Settings → Pages → Build and deployment → Source:
GitHub Actions**.

Dirección: https://vaydroman-bot.github.io/1/

Cada persona que abre la app guarda sus datos solo en su propio navegador; en
GitHub únicamente está el código.
