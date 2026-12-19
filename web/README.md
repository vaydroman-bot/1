# Gestión Compraventa (web)

Copia tal cual del artefacto de Claude «Gestión Compraventa (prototipo)».

Archivos:

- `index.html`: la app completa (HTML, CSS y JavaScript en un solo archivo).
- `pdf.min.js` y `pdf.worker.min.js`: PDF.js (Mozilla, Apache 2.0) para leer y previsualizar los PDF.
- `pdf-lib.min.js`: pdf-lib (MIT) para generar el justificante de compra en PDF.
- `local-store.js`: guarda los datos en el navegador cuando la app no se abre en claude.ai.
- `manifest.webmanifest`, `sw.js` e `icons/`: hacen la app instalable y que funcione sin conexión.
- `config.js`, `cloud-sync.js` y `supabase.min.js` (supabase-js 2.119.2, MIT): cuentas y datos en la nube.
- `fonts/`: tipografía Archivo (SIL OFL 1.1) incluida en la app, para no cargarla de Google.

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
  (pide confirmación y antes descarga una copia de lo que hay). Con la nube activa, el
  cambio llega a todos los dispositivos de la cuenta. Una copia con fechas o importes no
  válidos se rechaza entera. Sirve para recuperar datos o pasarlos a otro dispositivo.

Funciona igual dentro y fuera de claude.ai.

## Publicación en GitHub Pages

El flujo `.github/workflows/pages.yml` publica la carpeta `web/` cada vez que
cambia en la rama `main` (y también se puede lanzar a mano desde la pestaña Actions).

Para activarlo, una sola vez: **Settings → Pages → Build and deployment → Source:
GitHub Actions**.

Dirección: https://vaydroman-bot.github.io/1/

Cada persona que abre la app guarda sus datos solo en su propio navegador; en
GitHub únicamente está el código.

## App instalable (móvil, tablet y ordenador)

La versión publicada en GitHub Pages se puede instalar como una app:

- **Android (Chrome, Edge, Samsung Internet)**: Ajustes → *Instalar app*, o en el menú del
  navegador *Instalar app* / *Añadir a pantalla de inicio*.
- **iPhone y iPad (Safari)**: Compartir → *Añadir a pantalla de inicio*.
- **Ordenador (Chrome, Edge)**: el icono de instalar de la barra de direcciones.

Una vez abierta, funciona sin conexión. `sw.js` guarda la app en el dispositivo; la
publicación cambia `VERSION` en cada despliegue y, cuando hay una versión nueva, la app
muestra «Hay una versión nueva · Actualizar».

La app pide al navegador almacenamiento persistente para que no borre los datos cuando
falte espacio, pero aun así conviene descargar la copia completa de vez en cuando.

## Cuentas y datos en la nube

Con `config.js` relleno (ver `supabase/README.md`), en **Ajustes → Cuenta y nube** se entra con
el email y un código de 6 cifras, sin contraseña. Después:

- La app sigue trabajando con los datos del dispositivo, así funciona igual sin conexión.
- Cada cambio se sube solo; los de otros dispositivos llegan al abrir la app, al volver la
  conexión y cada minuto. Arriba se ve el estado: *Sincronizado*, *Sin conexión · N sin subir*…
- Si un dispositivo ya tenía datos y la cuenta también, la app pregunta si juntarlos o usar
  solo los de la cuenta. Al juntar, los datos del negocio de la cuenta se respetan.
  Si los datos del dispositivo son de **otra cuenta**, no se pueden juntar.
- Si el mismo registro se cambió en dos dispositivos, se queda la versión de la nube y la
  del dispositivo se guarda aparte (Ajustes → Cuenta y nube → Descargar mis versiones).
- Si la sesión caduca, arriba se ve «Sesión caducada» y los cambios esperan a que vuelvas a entrar.
- Al cerrar sesión se quitan los datos del dispositivo; siguen en la cuenta. Si quedan
  cambios sin subir, antes se descarga una copia.

Con `config.js` vacío no aparece nada de esto y la app funciona solo en el dispositivo.
