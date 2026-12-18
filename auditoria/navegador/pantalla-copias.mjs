import { abrir, semilla, leerLS, P, URL, chromium } from './util.mjs';
import fs from 'node:fs';
const browser = await chromium.launch();
const out = (...a) => console.log(...a);
const y = new Date().getFullYear();
const d = semilla({
  coches: [{ id: 'c1', matricula: '1234BCD', modelo: 'Volkswagen Golf GTI Performance Edition 2.0 TSI', fechaCompra: y + '-01-05', estado: 'En venta', precioObjetivo: 14500, extras: [{ c: 'Compra a particular (Ana Pérez)', imp: 9000, compra: true }, { c: 'Lavado', imp: 80 }] },
    { id: 'c2', matricula: '5678FGH', modelo: 'Renault Clio', fechaCompra: y + '-02-10', extras: [] }],
  emi: [{ id: 'e1', num: y + '-0001', fecha: y + '-03-01', cocheId: 'c2', tipo: 'venta_rebu', base: 8000, iva: 0, total: 8000, cliente: { nombre: 'María Fernández López de Arriba', nif: '00000001R' } },
    { id: 'e2', num: y + '-0002', fecha: y + '-03-03', tipo: 'taller', base: 1234567.89, iva: 259259.26, total: 1493827.15, cliente: { nombre: 'Taller Cliente' } }],
  rec: [{ id: 'r1', fecha: y + '-02-10', proveedor: 'AUTO1 Group Spain', numero: 'INV-998877665544', cocheId: 'c2', categoria: 'Compra vehículo', regimen: 'rebu', base: 6500, iva: 0, total: 6500, deducible: false }],
});
// Desbordamientos en móvil, tablet y ordenador
for (const [nombre, vp, mob] of [['movil', { width: 360, height: 760 }, true], ['tablet', { width: 768, height: 1024 }, true], ['ordenador', { width: 1280, height: 900 }, false]]) {
  const { page, cerrar } = await abrir({ browser, datos: d, viewport: vp, isMobile: mob });
  const res = [];
  for (const h of ['emitidas', 'recibidas', 'coches', 'resumen', 'ajustes']) {
    await page.goto(URL + '#' + h); await page.waitForTimeout(150);
    const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
      anchos: [...document.querySelectorAll('main *')].filter(e => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).slice(0, 3).map(e => e.tagName + '.' + e.className) }));
    res.push(h + (o.sw > o.cw || o.anchos.length ? ' DESBORDA ' + JSON.stringify(o) : ' ok'));
    await page.screenshot({ path: `../capturas/${nombre}_${h}.png`, fullPage: true });
  }
  await page.goto(URL + '#coches'); await page.click('.car'); await page.waitForTimeout(150);
  await page.screenshot({ path: `../capturas/${nombre}_ficha_coche.png`, fullPage: true });
  out('Pantalla', nombre, res.join(' · '));
  await cerrar();
}
// Copia de seguridad: descarga, restauración exacta, JSON corrupto, copia de otra app, restauración parcial
{
  const { page, cerrar } = await abrir({ browser, datos: d, hash: '#ajustes' });
  const antes = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('gc:')).map(k => [k, localStorage.getItem(k)])));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#bk_dl')]);
  const f = '/tmp/copia.json'; await dl.saveAs(f);
  const copia = JSON.parse(fs.readFileSync(f, 'utf8'));
  out('Copia: claves', Object.keys(copia), 'versión', copia.version);
  // Borramos todo y restauramos
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes('/lists/')) localStorage.removeItem(k); });
  await page.reload(); await page.goto(URL + '#ajustes');
  await page.setInputFiles('#bk_up', f); await page.click('#cy'); await page.waitForTimeout(800); // sin datos actuales no hace copia previa
  const despues = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('gc:')).map(k => [k, localStorage.getItem(k)])));
  const dif = Object.keys({ ...antes, ...despues }).filter(k => JSON.stringify(JSON.parse(antes[k] || 'null')) !== JSON.stringify(JSON.parse(despues[k] || 'null')));
  out('Restauración: claves distintas entre original y restaurado =', dif.map(k => k.replace('gc:data/users/local/', '')), dif.map(k => [antes[k], despues[k]]));
  // JSON corrupto
  fs.writeFileSync('/tmp/rota.json', fs.readFileSync(f, 'utf8').slice(0, 200));
  await page.setInputFiles('#bk_up', '/tmp/rota.json'); await page.waitForTimeout(200);
  out('JSON truncado →', await page.locator('#toast').textContent());
  // Copia con datos basura en los importes y fecha con HTML
  const mala = { ...copia, emitidas: [{ id: 'z1', num: 'X', fecha: '<img src=x onerror="window.__xss=1">', tipo: 'taller', total: 'mucho', base: 'abc', iva: null, cliente: {} }], recibidas: [], coches: [] };
  fs.writeFileSync('/tmp/mala.json', JSON.stringify(mala));
  await page.setInputFiles('#bk_up', '/tmp/mala.json'); await page.waitForTimeout(300);
  out('Copia con campos inválidos →', await page.locator('#toast').textContent());
  // Restaurar sin ajustes (copia antigua o incompleta)
  fs.writeFileSync('/tmp/sinaj.json', JSON.stringify({ app: 'gestion-compraventa', version: 1, emitidas: [], recibidas: [], coches: [] }));
  await page.goto(URL + '#ajustes'); await page.setInputFiles('#bk_up', '/tmp/sinaj.json'); await page.click('#cy');
  const prev = await page.waitForEvent('download', { timeout: 3000 }).catch(() => null); await page.waitForTimeout(500);
  await page.goto(URL + '#emitidas'); await page.waitForTimeout(200);
  out('Copia sin «ajustes» → copia previa:', prev?.suggestedFilename(), '· pantalla:', (await page.locator('main h2').first().textContent()));
  await cerrar();
}
// XSS con fecha manipulada en una copia de seguridad
{
  const x = semilla({ emi: [{ id: 'z1', num: 'X', fecha: '2026-01-<img src=x onerror="window.__xss=1">', tipo: 'taller', base: 1, iva: 0, total: 1, cliente: {} }] });
  const { page, cerrar } = await abrir({ browser, datos: x, hash: '#emitidas' });
  await page.selectOption('#fey', '2026').catch(() => {}); await page.waitForTimeout(300);
  out('XSS por fecha sin escapar ejecutado =', await page.evaluate(() => window.__xss === 1));
  await cerrar();
}
await browser.close();
