// Utilidades para las pruebas en navegador (Chromium + Playwright) con datos ficticios.
// Se sirve una COPIA de web/ en http://127.0.0.1:8765 (python3 -m http.server 8765 en /tmp/webcopy).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
export const URL = process.env.APP_URL || 'http://127.0.0.1:8765/';
export const P = 'gc:data/users/local/';
export const AJ = { emisor: { nombre: 'Automóviles Prueba SL', nif: 'B00000000', ciudad: 'Torrevieja', dir: 'Calle Falsa 1', cp: '03180' } };
export async function abrir({ viewport = { width: 1280, height: 900 }, datos = null, hash = '', isMobile = false, browser } = {}) {
  const b = browser || await chromium.launch();
  const ctx = await b.newContext({ viewport, isMobile, hasTouch: isMobile, acceptDownloads: true, serviceWorkers: 'block' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  if (datos) {
    await page.goto(URL + 'config.js');
    await page.evaluate(d => { localStorage.clear(); for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v)); }, datos);
  }
  await page.goto(URL + hash);
  await page.waitForFunction(() => !document.querySelector('#main .empty')?.textContent.includes('Cargando'), null, { timeout: 60000 });
  return { b, ctx, page, errores, cerrar: () => browser ? ctx.close() : b.close() };
}
export function semilla({ coches = [], emi = [], rec = [], aj = AJ } = {}) {
  const d = { [P + 'ajustes']: aj };
  for (const c of coches) d[P + 'lists/coches/' + c.id] = c;
  for (const f of emi) d[P + 'lists/emitidas/' + f.id] = f;
  for (const r of rec) d[P + 'lists/recibidas/' + r.id] = r;
  return d;
}
export const leerLS = (page, pre) => page.evaluate(pre => Object.keys(localStorage).filter(k => k.startsWith(pre)).map(k => JSON.parse(localStorage.getItem(k))), pre);
export { chromium };
