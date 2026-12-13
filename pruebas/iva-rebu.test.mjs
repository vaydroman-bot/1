// Pruebas de los cálculos de IVA y REBU de web/index.html.
// Ejecutar con: node --test pruebas/*.test.mjs
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { cargarApp } from './cargar-app.mjs';

const app = cargarApp();
const { num, calcEmi, coche, resumen, S } = app;
// Los objetos vienen de otro contexto de vm: los pasamos a JSON para compararlos.
const plano = (o) => JSON.parse(JSON.stringify(o));

function datos({ emi = [], rec = [], coches = [] } = {}) {
  S.emi = emi; S.rec = rec; S.coches = coches;
}
beforeEach(() => datos());

describe('num: lee importes escritos a la española', () => {
  test('coma decimal y punto de miles', () => {
    assert.equal(num('1.234,56'), 1234.56);
    assert.equal(num('12,5 €'), 12.5);
    assert.equal(num(' 1 000,00 '), 1000);
  });
  test('número con punto decimal', () => assert.equal(num('1234.5'), 1234.5));
  test('vacío o texto da 0', () => {
    assert.equal(num(''), 0);
    assert.equal(num(null), 0);
    assert.equal(num('abc'), 0);
  });
  test('«10.000» sin coma debería leerse como diez mil', { todo: 'hoy se lee como 10: ver README' }, () => {
    assert.equal(num('10.000'), 10000);
  });
});

describe('calcEmi: totales de una factura emitida', () => {
  test('taller con varias líneas y dos tipos de IVA', () => {
    const t = calcEmi({ tipo: 'taller', lineas: [
      { c: 'Mano de obra', q: 1, p: 100, iva: 21 },
      { c: 'Pieza', q: 2, p: '50,00', iva: 10 },
    ] });
    assert.deepEqual(plano(t), { base: 200, ivas: { 21: 21, 10: 10 }, iva: 31, total: 231 });
  });

  test('redondea cada línea a céntimos', () => {
    const t = calcEmi({ tipo: 'taller', lineas: [{ q: 3, p: '0,333', iva: 21 }] });
    assert.equal(t.base, 1);
    assert.equal(t.iva, 0.21);
    assert.equal(t.total, 1.21);
  });

  test('venta con IVA general sin líneas (importes del formulario)', () => {
    const t = calcEmi({ tipo: 'venta_iva', base: 10000, ivaPct: 21, iva: 2100, total: 12100 });
    assert.deepEqual(plano(t), { base: 10000, ivas: { 21: 2100 }, iva: 2100, total: 12100 });
  });

  test('REBU sin líneas: la base es el total y no hay IVA desglosado', () => {
    const t = calcEmi({ tipo: 'venta_rebu', base: 999, ivaPct: 21, iva: 50, total: '12.100,00' });
    assert.deepEqual(plano(t), { base: 12100, ivas: {}, iva: 0, total: 12100 });
  });

  test('REBU con líneas: ignora el IVA de las líneas', () => {
    const t = calcEmi({ tipo: 'venta_rebu', lineas: [{ q: 1, p: 12100, iva: 21 }] });
    assert.deepEqual(plano(t), { base: 12100, ivas: {}, iva: 0, total: 12100 });
  });
});

describe('coche: cuentas de un coche e IVA del margen REBU', () => {
  const compraRebu = { id: 'r1', cocheId: 'c1', categoria: 'Compra vehículo', regimen: 'rebu', base: 10000, iva: 0, total: 10000, deducible: false };
  const reparacion = { id: 'r2', cocheId: 'c1', categoria: 'Piezas y recambios', regimen: 'general', base: 500, iva: 105, total: 605, deducible: true };

  test('venta REBU con margen: IVA = margen × 21 / 121', () => {
    datos({ rec: [compraRebu, reparacion], emi: [{ id: 'e1', cocheId: 'c1', tipo: 'venta_rebu', total: 12100 }] });
    const k = coche({ id: 'c1' });
    assert.equal(k.compra, 10000);
    assert.equal(k.gastos, 500);          // reparación deducible: cuenta la base
    assert.equal(k.invertido, 10500);
    assert.equal(k.venta, 12100);
    assert.equal(k.ivaRebu, 364.46);      // (12100 − 10000) × 21 / 121
    assert.equal(k.benef, 1235.54);       // 12100 − 10500 − 364,46
    assert.equal(k.vendido, true);
  });

  test('venta REBU con pérdida: no hay IVA del margen', () => {
    datos({ rec: [compraRebu, reparacion], emi: [{ id: 'e1', cocheId: 'c1', tipo: 'venta_rebu', total: 9000 }] });
    const k = coche({ id: 'c1' });
    assert.equal(k.ivaRebu, 0);
    assert.equal(k.benef, -1500);
  });

  test('el margen REBU se calcula sobre la compra, no sobre los gastos', () => {
    // Venta 10.300: margen sobre la compra 300, aunque con la reparación se pierde dinero.
    datos({ rec: [compraRebu, reparacion], emi: [{ id: 'e1', cocheId: 'c1', tipo: 'venta_rebu', total: 10300 }] });
    const k = coche({ id: 'c1' });
    assert.equal(k.ivaRebu, 52.07);       // 300 × 21 / 121
    assert.equal(k.benef, -252.07);
  });

  test('venta con IVA general: cuenta la base y no hay IVA REBU', () => {
    datos({ rec: [compraRebu], emi: [{ id: 'e1', cocheId: 'c1', tipo: 'venta_iva', base: 12000, iva: 2520, total: 14520 }] });
    const k = coche({ id: 'c1' });
    assert.equal(k.venta, 12000);
    assert.equal(k.ivaRebu, 0);
    assert.equal(k.benef, 2000);
  });

  test('gastos sin factura y compra a particular sin factura', () => {
    datos({ emi: [{ id: 'e1', cocheId: 'c1', tipo: 'venta_rebu', total: 3025 }] });
    const k = coche({ id: 'c1', extras: [{ c: 'Compra a particular', imp: 2000, compra: true }, { c: 'Lavado', imp: 300 }] });
    assert.equal(k.compra, 2000);
    assert.equal(k.gastos, 300);
    assert.equal(k.ivaRebu, 177.89);      // (3025 − 2000) × 21 / 121
    assert.equal(k.benef, 547.11);
  });

  test('un gasto con IVA no deducible cuenta por su total', () => {
    datos({ rec: [{ id: 'r3', cocheId: 'c1', categoria: 'Transporte', base: 100, iva: 21, total: 121, deducible: false }] });
    const k = coche({ id: 'c1' });
    assert.equal(k.gastos, 121);
    assert.equal(k.benef, null);          // sin vender todavía
    assert.equal(k.vendido, false);
  });

  test('las facturas de taller no cuentan como venta del coche', () => {
    datos({ emi: [{ id: 'e1', cocheId: 'c1', tipo: 'taller', base: 100, iva: 21, total: 121 }] });
    assert.equal(coche({ id: 'c1' }).vendido, false);
  });
});

describe('resumen: IVA y resultado del trimestre', () => {
  function escenario() {
    datos({
      coches: [{ id: 'c1' }],
      emi: [
        { id: 'e1', fecha: '2026-11-10', tipo: 'taller', lineas: [{ q: 1, p: 1000, iva: 21 }] },
        { id: 'e2', fecha: '2026-12-01', tipo: 'venta_rebu', cocheId: 'c1', total: 12100 },
        { id: 'e3', fecha: '2026-10-05', tipo: 'venta_rebu', total: 5000 },               // sin coche enlazado
        { id: 'e4', fecha: '2026-09-30', tipo: 'taller', base: 200, iva: 42, total: 242 }, // otro trimestre
      ],
      rec: [
        { id: 'r1', fecha: '2026-10-01', cocheId: 'c1', categoria: 'Compra vehículo', regimen: 'rebu', base: 10000, iva: 0, total: 10000, deducible: false },
        { id: 'r2', fecha: '2026-10-20', categoria: 'Piezas y recambios', base: 500, iva: 105, total: 605, deducible: true },
        { id: 'r3', fecha: '2026-11-02', categoria: 'Combustible', base: 100, iva: 21, total: 121, deducible: false },
      ],
    });
  }

  test('cuarto trimestre', () => {
    escenario();
    const z = resumen({ y: '2026', q: '4' });
    assert.equal(z.E.length, 3);
    assert.equal(z.baseG, 1000);
    assert.equal(z.ivaG, 210);
    assert.equal(z.rebuV, 17100);
    assert.equal(z.rebuIva, 364.46);      // solo la venta enlazada a su coche
    assert.equal(z.ivaR, 105);            // solo el IVA deducible
    assert.equal(z.ivaPagar, 469.46);     // 210 + 364,46 − 105
    assert.equal(z.ingresos, 17735.54);   // 1000 + 17100 − 364,46
    assert.equal(z.gastos, 10621);        // 10000 + 500 + 121
    assert.equal(z.res, 7114.54);
  });

  test('año completo incluye el tercer trimestre', () => {
    escenario();
    const z = resumen({ y: '2026', q: '0' });
    assert.equal(z.E.length, 4);
    assert.equal(z.baseG, 1200);
    assert.equal(z.ivaG, 252);
    assert.equal(z.ivaPagar, 511.46);
  });

  test('trimestre sin movimientos', () => {
    escenario();
    const z = resumen({ y: '2026', q: '1' });
    assert.equal(z.ivaPagar, 0);
    assert.equal(z.res, 0);
  });
});
