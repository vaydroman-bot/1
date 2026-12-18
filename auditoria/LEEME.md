# Auditoría (etapa 1)

Esta carpeta NO forma parte de la app ni se publica. Contiene el informe y las pruebas de la auditoría.

- `INFORME.md`: el informe completo.
- Las pruebas de cálculo de la auditoría están ahora en `pruebas/auditoria.test.mjs` y se ejecutan con `npm test` (en la etapa 1 fallaban 13; tras la etapa 2 pasan todas).
- `navegador/`: escenarios en Chromium con Playwright y datos ficticios.
  1. Copia la app: `cp -r web /tmp/webcopy && cd /tmp/webcopy && python3 -m http.server 8765`
  2. `node auditoria/navegador/flujos.mjs`, `pantalla-copias.mjs`, `humo.mjs`, `rendimiento.mjs`, `rendimiento2.mjs`, `nube.mjs` (`SOLO_S9=1` para el de volumen).
  3. `pwa.mjs` usa otra copia en `/tmp/webv` servida en el puerto 8766 (la modifica para simular una publicación).
  - `nube.mjs` sustituye supabase-js por `supabase-falso.js`, un servidor en memoria: nunca conecta con Supabase real.
- `capturas/`: capturas de móvil (360 px), tablet (768 px) y ordenador (1280 px).
