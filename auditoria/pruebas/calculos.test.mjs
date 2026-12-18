// Auditoría: casos de la fase 2. Los resultados esperados están calculados a mano,
// independientemente del código. Un fallo aquí = error encontrado (no se cambian expectativas).
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { cargar } from './cargar.mjs';
const { num, calcEmi, coche, resumen, S, nextNum } = cargar();
const datos = ({ emi = [], rec = [], coches = [] } = {}) => { S.emi = emi; S.rec = rec; S.coches = coches; };
beforeEach(() => datos());

describe('Caso 1: lectura de importes', () => {
  for (const [txt, esp] of [['10.000', 10000], ['10.000,00', 10000], ['10000', 10000], ['10000.00', 10000], ['10 000 €', 10000],
    ['1.234.567', 1234567], ['1.234.567,89', 1234567.89], ['10.000 €', 10000], ['−500', -500], ['1,234.56', 1234.56], ['120.000', 120000]]) {
    test(`«${txt}» → ${esp}`, () => assert.equal(num(txt), esp));
  }
});

const compraPart = { c: 'Compra a particular', imp: 10000, compra: true };
const gastoMan = { c: 'Gastos', imp: 500 };
describe('Caso 2: particular 10.000 + gastos 500 + venta REBU 12.000', () => {
  test('ficha del coche', () => {
    datos({ coches: [{ id: 'c1', extras: [compraPart, gastoMan] }], emi: [{ id: 'e1', num: 'V1', fecha: '2026-11-10', cocheId: 'c1', tipo: 'venta_rebu', total: 12000 }] });
    const k = coche(S.coches[0]);
    assert.equal(k.ivaRebu, 347.11);   // 2000 × 21/121 = 347,107…
    assert.equal(k.invertido, 10500);
    assert.equal(k.benef, 1152.89);    // 12000 − 10500 − 347,11
  });
  test('resumen del trimestre: la compra a particular y los gastos sin factura deberían restar', () => {
    datos({ coches: [{ id: 'c1', fechaCompra: '2026-10-01', extras: [compraPart, gastoMan] }], emi: [{ id: 'e1', num: 'V1', fecha: '2026-11-10', cocheId: 'c1', tipo: 'venta_rebu', total: 12000 }] });
    const z = resumen({ y: '2026', q: '4' });
    assert.equal(z.rebuIva, 347.11);
    assert.equal(z.ingresos, 11652.89);
    // Esperado: los 10.500 € pagados cuentan como gasto (o el resultado coincide con el beneficio 1.152,89)
    assert.equal(z.gastos, 10500, 'el resumen no incluye la compra a particular ni los gastos sin factura');
  });
});

describe('Caso 3: venta por debajo de compra', () => {
  test('REBU con pérdida → sin IVA del margen y beneficio negativo', () => {
    datos({ emi: [{ id: 'e1', cocheId: 'c1', tipo: 'venta_rebu', total: 9000 }] });
    const k = coche({ id: 'c1', extras: [compraPart] });
    assert.equal(k.ivaRebu, 0); assert.equal(k.benef, -1000);
  });
});

describe('Casos 4 y 5: compra y venta en periodos distintos', () => {
  test('IVA REBU usa la compra del año anterior', () => {
    datos({ coches: [{ id: 'c1' }], rec: [{ id: 'r1', fecha: '2025-12-20', cocheId: 'c1', categoria: 'Compra vehículo', regimen: 'rebu', base: 10000, iva: 0, total: 10000 }],
      emi: [{ id: 'e1', fecha: '2026-01-15', cocheId: 'c1', tipo: 'venta_rebu', total: 12100 }] });
    assert.equal(resumen({ y: '2026', q: '1' }).rebuIva, 364.46);
  });
  test('resultado anual 2025 y 2026 frente al beneficio real del coche (1.735,54)', () => {
    datos({ coches: [{ id: 'c1' }], rec: [{ id: 'r1', fecha: '2025-12-20', cocheId: 'c1', categoria: 'Compra vehículo', regimen: 'rebu', base: 10000, iva: 0, total: 10000 }],
      emi: [{ id: 'e1', fecha: '2026-01-15', cocheId: 'c1', tipo: 'venta_rebu', total: 12100 }] });
    const a = resumen({ y: '2025', q: '0' }).res, b = resumen({ y: '2026', q: '0' }).res;
    // Documenta el comportamiento: 2025 = −10.000 y 2026 = +11.735,54 (criterio de caja, sin existencias)
    assert.equal(a, -10000); assert.equal(b, 11735.54);
  });
});

describe('Caso 6: varias facturas de compra y gastos', () => {
  test('dos facturas de compra (una con IVA deducible) y gastos', () => {
    datos({ rec: [
      { id: 'r1', cocheId: 'c1', categoria: 'Compra vehículo', regimen: 'rebu', base: 8000, iva: 0, total: 8000 },
      { id: 'r2', cocheId: 'c1', categoria: 'Compra vehículo', regimen: 'general', base: 1000, iva: 210, total: 1210, deducible: true },
      { id: 'r3', cocheId: 'c1', categoria: 'Transporte', base: 200, iva: 42, total: 242, deducible: true }],
      emi: [{ id: 'e1', cocheId: 'c1', tipo: 'venta_rebu', total: 12000 }] });
    const k = coche({ id: 'c1' });
    assert.equal(k.compraCoste, 9000); assert.equal(k.gastos, 200);
    // El margen REBU se calcula con la compra CON IVA (9.210): pendiente de validación profesional
    assert.equal(k.compra, 9210);
  });
});

describe('Caso 7: más de una factura de venta del mismo coche', () => {
  const base = () => datos({ coches: [{ id: 'c1' }], rec: [{ id: 'r1', fecha: '2026-10-01', cocheId: 'c1', categoria: 'Compra vehículo', regimen: 'rebu', base: 10000, iva: 0, total: 10000 }],
    emi: [{ id: 'e1', fecha: '2026-10-10', cocheId: 'c1', tipo: 'venta_rebu', total: 6000 }, { id: 'e2', fecha: '2026-10-20', cocheId: 'c1', tipo: 'venta_rebu', total: 6000 }] });
  test('ficha y resumen deberían dar el mismo IVA REBU', () => {
    base();
    const k = coche(S.coches[0]); const z = resumen({ y: '2026', q: '4' });
    assert.equal(k.ivaRebu, 347.11);
    assert.equal(z.rebuIva, k.ivaRebu, 'el resumen compara cada factura con la compra completa');
  });
  test('factura rectificativa REBU (−12.000) anula la venta: IVA REBU del trimestre debería bajar', () => {
    datos({ coches: [{ id: 'c1' }], rec: [{ id: 'r1', fecha: '2026-10-01', cocheId: 'c1', categoria: 'Compra vehículo', regimen: 'rebu', base: 10000, iva: 0, total: 10000 }],
      emi: [{ id: 'e1', fecha: '2026-10-10', cocheId: 'c1', tipo: 'venta_rebu', total: 12000 }, { id: 'e2', fecha: '2026-11-10', cocheId: 'c1', tipo: 'venta_rebu', total: -12000 }] });
    const z = resumen({ y: '2026', q: '4' }); const k = coche(S.coches[0]);
    assert.equal(z.rebuIva, 0, 'la rectificativa negativa no resta IVA REBU');
    assert.equal(k.vendido, false, 'el coche sigue marcado como vendido tras anular la venta');
  });
});

describe('Caso 8/9: borrar coche o factura vinculada', () => {
  const esc = () => datos({ coches: [{ id: 'c1' }], rec: [{ id: 'r1', fecha: '2026-10-01', cocheId: 'c1', categoria: 'Compra vehículo', regimen: 'rebu', base: 10000, iva: 0, total: 10000 }],
    emi: [{ id: 'e1', fecha: '2026-11-10', cocheId: 'c1', tipo: 'venta_rebu', total: 12100 }] });
  test('borrar el coche vendido no debería cambiar el IVA del trimestre', () => {
    esc(); const antes = resumen({ y: '2026', q: '4' }).ivaPagar;
    S.coches = []; const despues = resumen({ y: '2026', q: '4' }).ivaPagar;
    assert.equal(despues, antes, `IVA a pagar pasa de ${antes} a ${despues}`);
  });
  test('borrar la factura de compra no debería disparar el IVA REBU', () => {
    esc(); const antes = resumen({ y: '2026', q: '4' }).rebuIva;
    S.rec = []; const despues = resumen({ y: '2026', q: '4' }).rebuIva;
    assert.equal(despues, antes, `IVA REBU pasa de ${antes} a ${despues}`);
  });
});

describe('Caso 11: venta REBU sin compra registrada', () => {
  test('la nota dice que no se calcula, pero se calcula sobre el total', () => {
    datos({ coches: [{ id: 'c1' }], emi: [{ id: 'e1', fecha: '2026-11-10', cocheId: 'c1', tipo: 'venta_rebu', total: 12100 }] });
    assert.equal(resumen({ y: '2026', q: '4' }).rebuIva, 0, 'calcula IVA REBU de 2.100 € sobre el total de la venta');
  });
  test('venta REBU sin coche enlazado: IVA REBU 0 sin aviso', () => {
    datos({ emi: [{ id: 'e1', fecha: '2026-11-10', tipo: 'venta_rebu', total: 12100 }] });
    const z = resumen({ y: '2026', q: '4' });
    assert.equal(z.rebuIva, 0); assert.equal(z.ingresos, 12100); // documenta: todo el total cuenta como ingreso
  });
});

describe('Caso 12: varios tipos de IVA', () => {
  test('líneas al 21 % y al 10 %', () => {
    const t = calcEmi({ tipo: 'taller', lineas: [{ q: 1, p: 100, iva: 21 }, { q: 1, p: 100, iva: 10 }, { q: 1, p: 50, iva: 0 }] });
    assert.equal(t.iva, 31); assert.equal(t.total, 281);
  });
});

describe('Caso 14: valores raros', () => {
  test('vacío, texto y negativos', () => {
    assert.equal(num(''), 0); assert.equal(num('abc'), 0); assert.equal(num('-150,50'), -150.5);
    assert.equal(num('1e3'), 1000); assert.equal(num('Infinity'), 0);
  });
  test('importe enorme conserva céntimos', () => {
    assert.equal(calcEmi({ tipo: 'venta_iva', base: 99999999.99, ivaPct: 21, iva: 20999999.998, total: 120999999.99 }).iva, 21000000);
  });
  test('redondeo de céntimos con coma flotante (1,005)', () => {
    assert.equal(calcEmi({ tipo: 'taller', lineas: [{ q: 1, p: 1.005, iva: 21 }] }).base, 1.01);
  });
});

describe('Otros', () => {
  test('nextNum existe pero no se usa en ninguna parte (código muerto)', () => assert.equal(typeof nextNum, 'function'));
});
