// Mide el coste de los cálculos (sin pintar) con volúmenes crecientes de datos ficticios.
import { cargar } from './cargar.mjs';
const { coche, resumen, S, calcEmi } = cargar();
function gen(nCoches, nFact) {
  const coches = [], rec = [], emi = [];
  for (let i = 0; i < nCoches; i++) coches.push({ id: 'c' + i, matricula: (1000 + i) + 'ABC', fechaCompra: '2026-0' + (1 + i % 9) + '-10', extras: [] });
  for (let i = 0; i < nFact; i++) {
    const c = 'c' + (i % nCoches), f = '2026-' + String(1 + i % 12).padStart(2, '0') + '-15';
    if (i % 2) rec.push({ id: 'r' + i, fecha: f, cocheId: c, categoria: i % 10 === 1 ? 'Compra vehículo' : 'Piezas y recambios', base: 100, iva: 21, total: 121, deducible: true });
    else emi.push({ id: 'e' + i, num: '2026-' + i, fecha: f, cocheId: i % 4 === 0 ? c : '', tipo: i % 4 === 0 ? 'venta_rebu' : 'taller', base: 100, iva: 21, total: i % 4 === 0 ? 12000 : 121 });
  }
  return { coches, rec, emi };
}
for (const [nc, nf] of [[100, 1000], [1000, 10000], [1000, 50000]]) {
  Object.assign(S, (({ coches, rec, emi }) => ({ coches, rec, emi }))(gen(nc, nf)));
  let t = performance.now(); const all = S.coches.map(c => coche(c)); const tCoches = performance.now() - t;
  t = performance.now(); resumen({ y: '2026', q: '0' }); const tRes = performance.now() - t;
  t = performance.now(); for (const f of S.emi) calcEmi(f); const tEmi = performance.now() - t;
  console.log(`${nc} coches / ${nf} facturas: pestaña Coches ${tCoches.toFixed(0)} ms · Resumen anual ${tRes.toFixed(0)} ms · totales emitidas ${tEmi.toFixed(0)} ms`);
}
