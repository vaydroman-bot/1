// Tiempo real de pintar cada pestaña (medido dentro de la página) con 1.000 coches y 10.000 facturas.
import { URL, chromium } from './util.mjs';
import fs from 'node:fs';
const src = fs.readFileSync(new globalThis.URL('./rendimiento.mjs', import.meta.url), 'utf8');
const gen = new Function('P', 'AJ', src.slice(src.indexOf('function gen'), src.indexOf('for (const [nC')) + ';return gen;')('gc:data/users/local/', { emisor: { nombre: 'X', nif: 'B0' } });
const browser = await chromium.launch();
const page = await (await browser.newContext({ serviceWorkers: 'block' })).newPage();
await page.route(/fonts\./, r => r.abort());
await page.goto(URL + 'config.js');
await page.evaluate(d => { localStorage.clear(); for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v)); }, gen(1000, 10000));
await page.goto(URL + '#emitidas'); await page.waitForSelector('.bar h2', { timeout: 120000 });
const medir = async (fn) => page.evaluate(fn);
const r = {};
for (const h of ['coches', 'resumen', 'emitidas', 'recibidas']) r[h] = await page.evaluate(h => { const t = performance.now(); location.hash = h; dispatchEvent(new HashChangeEvent('hashchange')); return Math.round(performance.now() - t); }, h);
await page.evaluate(() => { location.hash = 'resumen'; });
await page.waitForSelector('#rsq');
r['resumen año completo'] = await page.evaluate(() => { const s = document.querySelector('#rsq'); s.value = '0'; const t = performance.now(); s.onchange({ target: s }); return Math.round(performance.now() - t); });
console.log('1.000 coches + 10.000 facturas, ms por pintado:', r);
await browser.close();
