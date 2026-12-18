// Escenarios de sincronización con un servidor falso en memoria (nunca con Supabase real).
import { URL, AJ, chromium } from './util.mjs';
import fs from 'node:fs';
const FAKE = fs.readFileSync(new globalThis.URL('./supabase-falso.js', import.meta.url), 'utf8');
const browser = await chromium.launch();
const out = (...a) => console.log(...a);
// --- servidor en memoria ---
let tabla = new Map(), last = 0; const offline = {};
const ts = () => { let t = Date.now(); if (t <= last) t = last + 1; last = t; return new Date(t).toISOString(); };
function srv(dev, op, a) {
  if (offline[dev]) throw new Error('Failed to fetch');
  if (!a.user) return { data: null, error: { message: 'JWT expired' } };
  if (op === 'upsert') { const data = []; for (const r of a.rows) { const row = { ...structuredClone(r), user: a.user, actualizado: ts() }; tabla.set(a.user + '|' + r.lista + '|' + r.id, row); data.push({ lista: r.lista, id: r.id, actualizado: row.actualizado }); } return { data, error: null }; }
  let rows = [...tabla.values()].filter(r => r.user === a.user);
  for (const [f, c, v] of a.st.filters) rows = rows.filter(r => f === 'eq' ? r[c] === v : f === 'in' ? v.includes(r[c]) : f === 'gte' ? r[c] >= v : r[c] > v);
  if (a.st.head) return { count: rows.length, data: null, error: null };
  rows.sort((x, y) => x.actualizado.localeCompare(y.actualizado)); if (a.st.limit) rows = rows.slice(0, a.st.limit);
  return { data: rows.map(r => ({ lista: r.lista, id: r.id, datos: r.datos, borrado: r.borrado, actualizado: r.actualizado })), error: null };
}
async function dispositivo(nombre) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  await ctx.route(/fonts\./, r => r.abort());
  await ctx.route(/config\.js$/, r => r.fulfill({ contentType: 'text/javascript', body: "window.GC_CONFIG={supabaseUrl:'http://falso.invalid',supabaseKey:'clave-de-prueba'};" }));
  await ctx.route(/supabase\.min\.js$/, r => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
  await ctx.exposeFunction('__srv', (op, a) => srv(nombre, op, a));
  const page = await ctx.newPage(); page.on('pageerror', e => out('  [error en ' + nombre + ']', e.message));
  await page.goto(URL + '#ajustes'); await page.waitForTimeout(300);
  return { ctx, page, nombre,
    entrar: email => page.evaluate(e => window.gcCloud.verifyCode(e, '123456'), email),
    sync: () => page.evaluate(() => window.gcCloud.syncNow()),
    estado: () => page.evaluate(() => { const s = window.gcCloud.state; return { status: s.status, pending: s.pending, user: s.user && s.user.email, choice: s.needsChoice }; }),
    coche: id => page.evaluate(id => JSON.parse(localStorage.getItem('gc:data/users/local/lists/coches/' + id) || 'null'), id),
    guardarCoche: c => page.evaluate(c => { localStorage; return window.__guardar(c); }, c),
    offline: async v => { offline[nombre] = v; await ctx.setOffline(v); },
  };
}
// La app no expone saveDoc: escribimos como lo hace la app, por la API local de claude.local (misma ruta y mismo aviso a la cola)
const escribir = (d, c) => d.page.evaluate(c => window.claude.use('db').then(db => db.doc('data/users/local/lists/coches/' + c.id).set(c)), c);
const borrar = (d, id) => d.page.evaluate(id => window.claude.use('db').then(db => db.doc('data/users/local/lists/coches/' + id).delete()), id);
const espera = ms => new Promise(r => setTimeout(r, ms));

// S9 primera sincronización de un dispositivo nuevo con muchos registros en la nube
if (process.env.SOLO_S9) {
  for (const n of [1000, 3000, 6000]) {
    tabla = new Map();
    for (let i = 0; i < n; i++) tabla.set('uid-g@ejemplo.test|recibidas|r' + i, { user: 'uid-g@ejemplo.test', lista: 'recibidas', id: 'r' + i, borrado: false, actualizado: ts(), datos: { id: 'r' + i, proveedor: 'Recambios Levante SL', numero: 'F' + i, fecha: '2026-05-10', categoria: 'Piezas y recambios', base: 100, iva: 21, total: 121, deducible: true, concepto: 'Pastillas y discos de freno delanteros' } });
    tabla.set('uid-g@ejemplo.test|ajustes|ajustes', { user: 'uid-g@ejemplo.test', lista: 'ajustes', id: 'ajustes', borrado: false, actualizado: ts(), datos: AJ });
    const G = await dispositivo('G'); await G.page.goto(URL + '#recibidas');
    const t = Date.now(); await G.entrar('g@ejemplo.test'); await G.page.waitForFunction(n => Object.keys(localStorage).filter(k => k.includes('/recibidas/')).length >= n && window.gcCloud.state.status === 'ok', n, { timeout: 280000, polling: 500 }).catch(() => out('  sin terminar'));
    out('S9 dispositivo nuevo descarga', n, 'facturas:', Date.now() - t, 'ms');
    await G.ctx.close();
  }
  await browser.close(); process.exit(0);
}
// S1-S3: dos dispositivos, misma cuenta
{
  tabla = new Map();
  const A = await dispositivo('A'), B = await dispositivo('B');
  await A.entrar('roman@ejemplo.test'); await escribir(A, { id: 'x', matricula: '1111AAA', modelo: 'Original', extras: [] }); await A.page.evaluate(() => window.claude.use('db').then(db => db.doc('data/users/local/ajustes').set({ emisor: { nombre: 'Prueba', nif: 'B0' } })));
  await A.sync(); await B.entrar('roman@ejemplo.test'); await B.sync();
  out('S1 B recibe el coche creado en A:', (await B.coche('x'))?.modelo, '·', JSON.stringify(await B.estado()));
  // S2 edición simultánea
  await A.offline(true); await escribir(A, { id: 'x', matricula: '1111AAA', modelo: 'Editado en A (sin conexión, 10:00)', extras: [] });
  await espera(50); await escribir(B, { id: 'x', matricula: '1111AAA', modelo: 'Editado en B (10:05, más reciente)', extras: [] }); await B.sync();
  await A.offline(false); await A.sync(); await B.sync();
  out('S2 edición del mismo coche en dos dispositivos → A:', (await A.coche('x'))?.modelo, '| B:', (await B.coche('x'))?.modelo, '| nube:', tabla.get('uid-roman@ejemplo.test|coches|x').datos?.modelo, '· conflictos guardados en A:', await A.page.evaluate(() => window.gcCloud.state.conflicts), JSON.stringify(await A.page.evaluate(() => window.gcCloud.conflictos().map(c => c.version_de_este_dispositivo.modelo))));
  // S3 borrar en uno y editar en otro
  await A.offline(true); await borrar(A, 'x');
  await escribir(B, { id: 'x', matricula: '1111AAA', modelo: 'Precio y gastos actualizados en B', extras: [{ c: 'Neumáticos', imp: 400 }] }); await B.sync();
  await A.offline(false); await A.sync(); await B.sync();
  out('S3 borrado en A (sin conexión) + edición posterior en B → B tiene el coche:', !!(await B.coche('x')), '· nube borrado =', tabla.get('uid-roman@ejemplo.test|coches|x').borrado);
  // S4 repintado mientras se escribe en Ajustes
  await A.page.goto(URL + '#ajustes'); await A.page.waitForTimeout(200);
  await A.page.fill('#em_tel', '600 000 000 (a medio escribir)');
  await A.sync(); await A.page.waitForTimeout(300);
  out('S4 sincronización periódica (sin cambios nuevos) con el formulario de Ajustes a medias → teléfono escrito sigue:', await A.page.inputValue('#em_tel').catch(() => '(campo desaparecido)') || '(borrado)');
  // S5 dos pestañas: la cola de cambios pendientes se pisa
  const A2 = await A.ctx.newPage(); await A2.goto(URL + '#coches'); await A2.waitForTimeout(300);
  await A.offline(true);
  await escribir(A, { id: 'p1', matricula: '2222BBB', modelo: 'Creado en pestaña 1', extras: [] });
  await A2.evaluate(() => window.claude.use('db').then(db => db.doc('data/users/local/lists/coches/p2').set({ id: 'p2', matricula: '3333CCC', modelo: 'Creado en pestaña 2', extras: [] })));
  const cola = await A.page.evaluate(() => localStorage.getItem('gc-sync:outbox'));
  await A.page.close(); await A2.close(); await A.ctx.setOffline(false);
  const A3 = await A.ctx.newPage(); await A3.goto(URL + '#coches'); await A3.waitForTimeout(300);
  offline['A'] = false; await A3.evaluate(() => window.gcCloud.syncNow()); await espera(200);
  out('S5 dos pestañas sin conexión: cola guardada =', cola, '· en la nube p1:', tabla.has('uid-roman@ejemplo.test|coches|p1'), 'p2:', tabla.has('uid-roman@ejemplo.test|coches|p2'));
  await A.ctx.close(); await B.ctx.close();
}
// S6 sesión caducada + otra cuenta en el mismo dispositivo
{
  tabla = new Map();
  const D = await dispositivo('D');
  await D.entrar('cuenta1@ejemplo.test'); await escribir(D, { id: 'k1', matricula: '9999ZZZ', modelo: 'Coche de la cuenta 1', extras: [], vendedorDni: '00000000T' }); await D.sync();
  const O = await dispositivo('O'); await O.entrar('cuenta2@ejemplo.test'); await escribir(O, { id: 'k2', matricula: '8888YYY', modelo: 'Coche de la cuenta 2', extras: [] }); await O.sync();
  await D.page.evaluate(() => window.__fakeAuthEmit('SIGNED_OUT')); await D.page.waitForTimeout(100);
  await escribir(D, { id: 'k3', matricula: '7777XXX', modelo: 'Cambio hecho tras caducar la sesión', extras: [] });
  out('S6 tras caducar la sesión: indicador =', await D.page.locator('#lock').textContent(), '· datos de la cuenta 1 siguen en el dispositivo:', !!(await D.coche('k1')));
  await D.entrar('cuenta2@ejemplo.test'); await D.page.waitForTimeout(200);
  out('   entra la cuenta 2 → pregunta:', JSON.stringify((await D.estado()).choice));
  out('   «Juntar» con otra cuenta →', await D.page.evaluate(() => window.gcCloud.resolveChoice('merge').then(() => 'permitido', e => 'rechazado: ' + e.message)));
  await D.page.goto(URL + '#ajustes'); await D.page.waitForTimeout(200);
  out('   botones que ofrece la app:', await D.page.locator('#acct button').allTextContents());
  await D.page.evaluate(() => window.gcCloud.cancelChoice()); await D.entrar('cuenta1@ejemplo.test'); await D.page.waitForTimeout(300);
  out('   tras volver a la cuenta 1: k3 subido a la cuenta 1 =', tabla.has('uid-cuenta1@ejemplo.test|coches|k3'), '· coches de la cuenta 1 en la cuenta 2 =', [...tabla.values()].filter(r => r.user === 'uid-cuenta2@ejemplo.test' && r.lista === 'coches').map(r => r.datos.modelo));
  await D.ctx.close(); await O.ctx.close();
}
// S7 elegir «Usar solo los de la cuenta» tras descargar una copia (escribe ajustes) mientras se pregunta
{
  tabla = new Map();
  const N = await dispositivo('N'); await N.entrar('cuenta@ejemplo.test');
  await N.page.evaluate(() => window.claude.use('db').then(db => db.doc('data/users/local/ajustes').set({ emisor: { nombre: 'Empresa en la nube', nif: 'B1' } })));
  await escribir(N, { id: 'n1', matricula: '1', modelo: 'en la nube', extras: [] }); await N.sync(); await N.ctx.close();
  const M = await dispositivo('M');
  await M.page.evaluate(() => { const db = window.claude.use('db'); return db.then(d => Promise.all([d.doc('data/users/local/ajustes').set({ emisor: { nombre: 'Datos locales', nif: 'B2' } }), d.doc('data/users/local/lists/coches/m1').set({ id: 'm1', extras: [] })])); });
  await M.entrar('cuenta@ejemplo.test'); await M.page.waitForTimeout(200);
  await M.page.goto(URL + '#ajustes'); await M.page.waitForTimeout(200);
  const [dl] = await Promise.all([M.page.waitForEvent('download'), M.page.click('#bk_dl')]); // la copia guarda «ultimaCopia» en ajustes
  await M.page.evaluate(() => window.gcCloud.resolveChoice('cloud'));
  const aj = tabla.get('uid-cuenta@ejemplo.test|ajustes|ajustes');
  out('S7 «Usar solo los de la cuenta» tras descargar copia → ajustes en la nube borrados =', aj.borrado, '· datos del negocio en la nube:', JSON.stringify(aj.datos));
  await M.ctx.close();
}
// S8 restaurar una copia antigua con la nube activa
{
  tabla = new Map();
  const A = await dispositivo('A'), B = await dispositivo('B');
  await A.entrar('r@ejemplo.test'); await A.page.evaluate(() => window.claude.use('db').then(db => db.doc('data/users/local/ajustes').set({ emisor: { nombre: 'Empresa', nif: 'B1' } })));
  await escribir(A, { id: 'viejo', matricula: '1', modelo: 'Coche antiguo', extras: [] }); await A.sync();
  await A.page.goto(URL + '#ajustes'); await A.page.waitForTimeout(200);
  const [dl] = await Promise.all([A.page.waitForEvent('download'), A.page.click('#bk_dl')]); await dl.saveAs('/tmp/copia-antigua.json');
  await B.entrar('r@ejemplo.test'); await B.sync();
  for (let i = 0; i < 3; i++) await escribir(B, { id: 'nuevo' + i, matricula: 'N' + i, modelo: 'Coche registrado después en B', extras: [] }); await B.sync(); await A.sync();
  await A.page.goto(URL + '#ajustes'); await A.page.waitForTimeout(200);
  await A.page.setInputFiles('#bk_up', '/tmp/copia-antigua.json'); const aviso = await A.page.locator('#cf p').textContent();
  const [prev] = await Promise.all([A.page.waitForEvent('download'), A.page.click('#cy')]); await A.page.waitForTimeout(500); await A.sync(); await B.sync();
  out('S8 restaurar copia antigua en A → aviso:', aviso, '· copia previa descargada:', prev.suggestedFilename(), '· coches en B:', await B.page.evaluate(() => Object.keys(localStorage).filter(k => k.includes('/coches/')).length), '(antes 4: se sustituye todo, como avisa)');
  await A.ctx.close(); await B.ctx.close();
}
await browser.close();
