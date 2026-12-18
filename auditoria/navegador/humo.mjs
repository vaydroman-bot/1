// Prueba de humo: recorre todas las pestañas y los formularios buscando errores de JavaScript,
// y comprueba el aviso de trimestres presentados.
import { abrir, semilla, URL, chromium, AJ } from './util.mjs';
const browser = await chromium.launch();
const d = semilla({ aj: { ...AJ, presentado: '2026-T3' }, coches: [{ id: 'c1', matricula: '1111AAA', modelo: 'Ford Focus', fechaCompra: '2026-05-01', extras: [{ c: 'Compra (según inventario)', imp: 5000, compra: true, inv: true }] }],
  rec: [{ id: 'r1', fecha: '2026-05-02', proveedor: 'Taller', numero: 'T1', categoria: 'Piezas y recambios', cocheId: 'c1', base: 100, iva: 21, total: 121, deducible: true }],
  emi: [{ id: 'e1', num: '2026-0001', fecha: '2026-06-01', tipo: 'taller', base: 50, iva: 10.5, total: 60.5, cliente: { nombre: 'C' } }] });
const { page, errores, cerrar } = await abrir({ browser, datos: d, viewport: { width: 1280, height: 900 } });
for (const h of ['emitidas', 'recibidas', 'coches', 'resumen', 'ajustes']) { await page.goto(URL + '#' + h); await page.waitForTimeout(150); }
await page.goto(URL + '#recibidas'); await page.selectOption('#fry', '2026'); await page.click('tr[data-id]'); await page.fill('#r_base', '200'); await page.dispatchEvent('#r_base', 'input');
await page.click('#r_save'); await page.waitForTimeout(150);
console.log('Editar factura de un trimestre presentado →', await page.locator('#cf p').textContent().catch(() => '(sin aviso)'));
await page.click('#cy'); await page.waitForTimeout(200);
// Factura de compra para el coche del inventario: se quita la compra provisional
await page.click('#nueva'); await page.fill('#r_prov', 'AUTO1'); await page.fill('#r_num', 'A-55'); await page.fill('#r_fecha', '2026-12-01');
await page.selectOption('#r_cat', 'Compra vehículo'); await page.selectOption('#r_coche', 'c1'); await page.selectOption('#r_reg', 'rebu'); await page.fill('#r_tot', '5200'); await page.dispatchEvent('#r_tot', 'input');
await page.click('#r_save'); await page.waitForTimeout(300);
const c = await page.evaluate(() => JSON.parse(localStorage.getItem('gc:data/users/local/lists/coches/c1')));
console.log('Compra provisional del inventario tras registrar la factura de compra:', JSON.stringify(c.extras));
await page.goto(URL + '#coches'); await page.click('.car'); await page.waitForTimeout(100); await page.click('#dx'); await page.waitForTimeout(100);
await page.goto(URL + '#resumen'); await page.selectOption('#rsq', '0'); await page.waitForTimeout(100);
await page.screenshot({ path: '../capturas/despues_resumen.png', fullPage: true });
console.log('Errores de JavaScript:', errores.length ? errores : 'ninguno');
await cerrar(); await browser.close();
