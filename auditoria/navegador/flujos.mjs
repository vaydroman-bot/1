// Flujos reales en el navegador. Cada bloque imprime lo que observa.
import { abrir, semilla, leerLS, P, URL } from './util.mjs';
import { chromium } from './util.mjs';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
const browser = await chromium.launch();
const out = (...a) => console.log(...a);

// B1: escribir 10.000 en la base de una factura recibida
{
  const { page, cerrar } = await abrir({ browser, datos: semilla(), hash: '#recibidas' });
  await page.click('#nueva');
  await page.fill('#r_prov', 'Recambios Ficticios SL');
  await page.fill('#r_num', 'A-1');
  await page.locator('#r_base').pressSequentially('10.000');
  const vis = await page.evaluate(() => ({ base: r_base.value, iva: r_iva.value, tot: r_tot.value }));
  await page.click('#r_save'); await page.waitForTimeout(300);
  const g = (await leerLS(page, P + 'lists/recibidas/'))[0];
  out('B1 pantalla tras teclear «10.000»:', vis, '→ guardado:', { base: g?.base, iva: g?.iva, total: g?.total });
  await cerrar();
}
// B1b: total 10.000 € en factura emitida venta REBU
{
  const { page, cerrar } = await abrir({ browser, datos: semilla(), hash: '#emitidas' });
  await page.click('#nueva'); await page.fill('#e_num', 'V-1'); await page.selectOption('#e_tipo', 'venta_rebu');
  await page.locator('#e_tot').pressSequentially('12.000');
  await page.click('#e_save'); await page.waitForTimeout(200);
  out('B1b aviso al guardar una venta REBU sin coche:', await page.locator('#cf p').textContent().catch(() => '(ninguno)'));
  await page.click('#cy'); await page.waitForTimeout(300);
  const g = (await leerLS(page, P + 'lists/emitidas/'))[0];
  out('B1b venta REBU tecleando «12.000» → guardado total:', g?.total);
  await cerrar();
}
// B2: justificante con precio 10.000 y km 120.000
{
  const c = { id: 'c1', matricula: '1234BCD', modelo: 'Seat Ibiza', km: '120.000', fechaCompra: '2026-11-02', origen: 'Particular', estado: 'En taller', extras: [] };
  const { page, cerrar } = await abrir({ browser, datos: semilla({ coches: [c] }), hash: '#coches' });
  await page.click('.car'); await page.click('#k_just');
  await page.fill('#j_nom', 'Łukasz Шевченко Ñúñez'); await page.fill('#j_dni', '00000000T'); await page.fill('#j_precio', '10.000');
  await page.click('#j_pdf'); await page.waitForTimeout(200);
  out('B2 aviso de letras:', await page.locator('#cf p').textContent().catch(() => '(ninguno)'));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#cy')]);
  const f = '/tmp/just.pdf'; await dl.saveAs(f);
  const txt = execSync('pdftotext -layout ' + f + ' -').toString();
  out('B2 justificante PDF:', txt.split('\n').filter(l => /VEHÍCULO|km|Matr|€|DNI/i.test(l)).map(s => s.trim()).join(' | '));
  await page.click('#j_save'); await page.waitForTimeout(300);
  const g = (await leerLS(page, P + 'lists/coches/'))[0];
  out('B2 compra apuntada en el coche:', g.extras);
  await page.screenshot({ path: '../capturas/b2_coche_tras_justificante.png' });
  await cerrar();
}
// B3: Escape, ✕ y botón atrás con un formulario a medias
{
  const { page, cerrar } = await abrir({ browser, datos: semilla(), hash: '#recibidas' });
  await page.goto(URL + '#emitidas'); await page.goto(URL + '#recibidas');
  await page.click('#nueva'); await page.fill('#r_prov', 'Dato a medias');
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  out('B3 Escape con cambios → pregunta:', await page.locator('#cf p').textContent().catch(() => '(nada)'));
  await page.click('#cn'); out('   «Cancelar» → el formulario sigue con el dato:', await page.inputValue('#r_prov'));
  await page.keyboard.press('Escape'); await page.click('#cy'); await page.waitForTimeout(100);
  out('   «Descartar» → diálogo abierto =', await page.locator('#ov.on').count() > 0);
  await page.click('#nueva'); await page.fill('#r_prov', 'Dato a medias');
  await page.goBack(); await page.waitForTimeout(300);
  out('B3 Atrás con cambios → pregunta:', await page.locator('#cf p').textContent().catch(() => '(nada)'), '· URL', page.url().split('/').pop());
  await page.click('#cy'); await page.waitForTimeout(200);
  out('   tras descartar: diálogo abierto =', await page.locator('#ov.on').count() > 0, '· pestaña:', await page.locator('.bar h2').textContent());
  await page.click('#nueva'); await page.waitForTimeout(100); await page.goBack(); await page.waitForTimeout(300);
  out('   Atrás sin cambios: diálogo abierto =', await page.locator('#ov.on').count() > 0, '· pestaña:', await page.locator('.bar h2').textContent());
  await page.screenshot({ path: '../capturas/b3_atras_con_dialogo.png' });
  await cerrar();
}
// B9: borrar coche vendido → facturas huérfanas e IVA del resumen
{
  const y = new Date().getFullYear(), q = Math.floor(new Date().getMonth() / 3) + 1, m = String(q * 3).padStart(2, '0');
  const d = semilla({ coches: [{ id: 'c1', matricula: '1111AAA', modelo: 'Ford Focus', fechaCompra: y + '-' + m + '-01', extras: [] }],
    rec: [{ id: 'r1', fecha: y + '-' + m + '-01', proveedor: 'Subasta', cocheId: 'c1', categoria: 'Compra vehículo', regimen: 'rebu', base: 10000, iva: 0, total: 10000, deducible: false }],
    emi: [{ id: 'e1', num: 'V-9', fecha: y + '-' + m + '-02', cocheId: 'c1', tipo: 'venta_rebu', base: 12100, iva: 0, total: 12100, cliente: { nombre: 'Cliente Ficticio' } }] });
  const { page, cerrar } = await abrir({ browser, datos: d, hash: '#resumen' });
  const iva1 = await page.locator('.kp .hi b').textContent();
  await page.goto(URL + '#coches'); await page.selectOption('#fc', 'todos'); await page.click('.car'); await page.click('#k_del'); await page.waitForTimeout(200);
  out('B9 borrar coche vendido →', await page.locator('#toast').textContent()); await page.keyboard.press('Escape');
  await page.goto(URL + '#resumen'); await page.waitForTimeout(200);
  const iva2 = await page.locator('.kp .hi b').textContent();
  const e = (await leerLS(page, P + 'lists/emitidas/'))[0];
  out('B9 IVA a pagar antes de borrar el coche:', iva1, '→ después:', iva2, '· cocheId que queda en la venta:', e.cocheId);
  await cerrar();
}
// B10/B11: factura recibida duplicada y doble pulsación de Guardar
{
  const { page, cerrar } = await abrir({ browser, datos: semilla(), hash: '#recibidas' });
  for (let i = 0; i < 2; i++) {
    await page.click('#nueva'); await page.fill('#r_prov', 'Gestoría Ficticia'); await page.fill('#r_nif', 'B11111111'); await page.fill('#r_num', 'F-77');
    await page.fill('#r_base', '100'); await page.dispatchEvent('#r_base', 'input');
    await page.dblclick('#r_save'); await page.waitForTimeout(300);
    if (i) { out('B10 segunda vez → aviso:', await page.locator('#cf p').textContent().catch(() => '(ninguno)')); await page.click('#cn'); await page.click('#dx'); await page.click('#cy').catch(() => {}); }
  }
  const l = await leerLS(page, P + 'lists/recibidas/');
  out('B10/B11 misma factura (NIF+número) registrada dos veces con doble clic: registros guardados =', l.length);
  await cerrar();
}
// B12: matrícula repetida
{
  const { page, cerrar } = await abrir({ browser, datos: semilla({ coches: [{ id: 'c1', matricula: '1234BCD', modelo: 'A', extras: [] }] }), hash: '#coches' });
  await page.click('#nuevo'); await page.fill('#k_mat', '1234 bcd'); await page.click('#k_save'); await page.waitForTimeout(200);
  out('B12 aviso de matrícula repetida:', await page.locator('#cf p').textContent().catch(() => '(ninguno)')); await page.click('#cn');
  out('B12 matrícula repetida aceptada: coches =', (await leerLS(page, P + 'lists/coches/')).map(c => c.matricula));
  await cerrar();
}
// B13: CSV
{
  const d = semilla({ emi: [{ id: 'e1', num: '2026-0001', fecha: new Date().getFullYear() + '-01-10', tipo: 'taller', base: 1234.5, iva: 259.25, total: 1493.75, cliente: { nombre: '=HYPERLINK("http://x","Clic")', nif: 'X' } }],
    rec: [{ id: 'r1', fecha: new Date().getFullYear() + '-01-11', proveedor: 'Pintura "La Ñ" & Cía', categoria: 'Pintura y materiales', base: 100, iva: 21, total: 121, deducible: true }] });
  const { page, cerrar } = await abrir({ browser, datos: d, hash: '#resumen' });
  await page.selectOption('#rsq', '0');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#csv')]);
  const f = '/tmp/x.csv'; await dl.saveAs(f); const buf = fs.readFileSync(f);
  out('B13 CSV:', dl.suggestedFilename(), '· BOM =', buf[0] === 0xef, '\n' + buf.toString('utf8').slice(1));
  await cerrar();
}
await browser.close();
