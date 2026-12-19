// PWA: ¿la página nueva puede ejecutarse con JavaScript antiguo de la caché tras publicar una versión?
// Se usa una copia en /tmp/webv servida en :8766. No se toca web/.
import { chromium } from './util.mjs';
import fs from 'node:fs';
const U = 'http://127.0.0.1:8766/', D = '/tmp/webv/';
const browser = await chromium.launch();
const ctx = await browser.newContext(); await ctx.route(/fonts\./, r => r.abort());
const page = await ctx.newPage();
await page.goto(U); await page.evaluate(() => navigator.serviceWorker.ready); await page.reload(); await page.waitForTimeout(500);
console.log('Controlada por el SW:', await page.evaluate(() => !!navigator.serviceWorker.controller));
// "Publicamos" versión 2: cambia index.html, cloud-sync.js y la VERSION del SW (como hace pages.yml)
fs.writeFileSync(D + 'index.html', fs.readFileSync(D + 'index.html', 'utf8').replace('<script src="config.js"></script>', '<script>window.__index="v2"</script><script src="config.js"></script>'));
fs.appendFileSync(D + 'cloud-sync.js', '\nwindow.__cloud="v2";\n');
fs.writeFileSync(D + 'sw.js', fs.readFileSync(D + 'sw.js', 'utf8').replace(/const VERSION = '[^']*'/, "const VERSION = 'gc-v2'"));
await page.reload(); await page.waitForTimeout(800);
console.log('1ª recarga tras publicar → index:', await page.evaluate(() => window.__index), '· cloud-sync.js:', await page.evaluate(() => window.__cloud || 'v1 (de la caché)'), '· aviso de actualizar visible:', await page.evaluate(() => document.querySelector('#upd').classList.contains('on')));
await page.reload(); await page.waitForTimeout(800);
console.log('2ª recarga sin pulsar «Actualizar» → index:', await page.evaluate(() => window.__index), '· cloud-sync.js:', await page.evaluate(() => window.__cloud || 'v1 (de la caché)'));
// Conservación de datos tras actualizar
await page.evaluate(() => localStorage.setItem('gc:data/users/local/lists/coches/k1', JSON.stringify({ id: 'k1', matricula: '0000XXX', extras: [] })));
if (await page.evaluate(() => document.querySelector('#upd').classList.contains('on'))) { await page.click('#updb'); await page.waitForTimeout(1500); }
console.log('Tras «Actualizar» → cloud-sync.js:', await page.evaluate(() => window.__cloud || 'v1'), '· datos conservados:', await page.evaluate(() => !!localStorage.getItem('gc:data/users/local/lists/coches/k1')));
await browser.close();
