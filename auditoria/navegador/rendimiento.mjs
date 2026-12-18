// Rendimiento con volúmenes crecientes de datos ficticios, en Chromium real.
import { URL, P, AJ, chromium } from './util.mjs';
const browser = await chromium.launch();
function gen(nC, nF) {
  const d = { [P + 'ajustes']: AJ }, y = new Date().getFullYear();
  for (let i = 0; i < nC; i++) d[P + 'lists/coches/c' + i] = { id: 'c' + i, matricula: String(1000 + i) + 'BCD', modelo: 'Seat León 1.5 TSI', anio: '2019', km: '85000', vin: '', fechaCompra: y + '-0' + (1 + i % 9) + '-10', origen: 'AUTO1', estado: 'En venta', precioObjetivo: 12000, extras: [] };
  for (let i = 0; i < nF; i++) {
    const c = 'c' + (i % nC), f = y + '-' + String(1 + i % 12).padStart(2, '0') + '-15';
    if (i % 2) d[P + 'lists/recibidas/r' + i] = { id: 'r' + i, proveedor: 'Recambios Levante SL', nif: 'B12345678', numero: 'FR-' + i, fecha: f, categoria: i % 10 === 1 ? 'Compra vehículo' : 'Piezas y recambios', cocheId: c, concepto: 'Pastillas de freno y discos', regimen: 'general', base: 100, ivaPct: 21, iva: 21, total: 121, deducible: true };
    else d[P + 'lists/emitidas/e' + i] = { id: 'e' + i, num: y + '-' + String(i).padStart(5, '0'), fecha: f, tipo: i % 4 === 0 ? 'venta_rebu' : 'taller', cocheId: i % 4 === 0 ? c : '', cliente: { nombre: 'Cliente Ficticio Número ' + i, nif: '00000000T' }, info: 'Cambio de aceite y filtros', regimen: 'general', base: 100, ivaPct: 21, iva: 21, total: i % 4 === 0 ? 12000 : 121 };
  }
  return d;
}
for (const [nC, nF] of [[100, 1000], [1000, 10000], [1000, 50000]]) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' }); await ctx.route(/fonts\./, r => r.abort());
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(URL + 'config.js');
  const d = gen(nC, nF);
  const r = await page.evaluate(d => { localStorage.clear(); let n = 0, bytes = 0; try { for (const [k, v] of Object.entries(d)) { const s = JSON.stringify(v); localStorage.setItem(k, s); n++; bytes += (k.length + s.length) * 2; } return { n, bytes, ok: true }; } catch (e) { return { n, bytes, ok: false, e: e.name }; } }, d);
  const linea = [`${nC} coches + ${nF} facturas: guardados ${r.n}/${Object.keys(d).length} docs (~${(r.bytes / 1048576).toFixed(1)} MB)${r.ok ? '' : ' · LÍMITE DEL NAVEGADOR: ' + r.e}`];
  for (const h of ['emitidas', 'coches', 'resumen']) {
    const t0 = Date.now();
    await page.goto(URL + '#' + h);
    await page.waitForFunction(() => document.querySelector('.bar h2'), null, { timeout: 120000 }).catch(() => linea.push('(sin terminar a los 120 s)'));
    linea.push(`${h} ${Date.now() - t0} ms`);
  }
  // Guardar una factura nueva con muchos datos: tiempo hasta que se cierra el diálogo
  await page.goto(URL + '#recibidas'); if (!await page.waitForSelector('#nueva', { timeout: 120000 }).catch(() => null)) { console.log(linea.join(' · ')); await ctx.close(); continue; }
  await page.click('#nueva'); await page.fill('#r_prov', 'Prueba'); await page.fill('#r_tot', '121'); await page.dispatchEvent('#r_tot', 'input');
  const t1 = Date.now(); await page.click('#r_save'); await page.waitForFunction(() => !document.querySelector('#ov.on'), null, { timeout: 120000 }).catch(() => linea.push('(guardar sin terminar a los 120 s)'));
  await page.waitForTimeout(50); const tg = Date.now() - t1;
  const t2 = Date.now(); await page.evaluate(() => new Promise(r => setTimeout(r, 0))); 
  linea.push(`guardar 1 factura ${tg} ms`);
  console.log(linea.join(' · '), errs.length ? 'errores: ' + errs.slice(0, 2).join(' | ') : '');
  await ctx.close();
}
await browser.close();
