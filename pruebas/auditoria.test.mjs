// Casos de la auditoría del 18-dic-2026 (auditoria/INFORME.md). Los resultados esperados están
// calculados a mano, independientemente del código.
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { cargarApp } from './cargar-app.mjs';
const { num, r2, fdate, normN, calcEmi, coche, resumen, S } = cargarApp();
const datos = ({ emi = [], rec = [], coches = [] } = {}) => { S.emi = emi; S.rec = rec; S.coches = coches; };
beforeEach(() => datos());
const compra10k = (fecha = '2026-10-01') => ({ id: 'r1', fecha, cocheId: 'c1', categoria: 'Compra vehículo', regimen: 'rebu', base: 10000, iva: 0, total: 10000 });

describe('C-01: lectura de importes', () => {
  for (const [txt, esp] of [['10.000', 10000], ['10.000,00', 10000], ['10000', 10000], ['10000.00', 10000], ['10 000 €', 10000],
    ['1.234.567', 1234567], ['1.234.567,89', 1234567.89], ['10.000 €', 10000], ['−500', -500], ['-150,50', -150.5], ['1,234.56', 1234.56],
    ['120.000', 120000], ['1.5', 1.5], ['10.50', 10.5], ['12,5', 12.5], ['', 0], ['abc', 0], ['Infinity', 0], [NaN, 0]]) {
    test(`«${txt}» → ${esp}`, () => assert.equal(num(txt), esp));
  }
});

describe('B-01: redondeo a céntimos', () => {
  test('1,005 → 1,01 y −1,005 → −1,01', () => { assert.equal(r2(1.005), 1.01); assert.equal(r2(-1.005), -1.01); assert.equal(r2(0.1 + 0.2), 0.3); });
  test('línea de 1,005 €', () => assert.equal(calcEmi({ tipo: 'taller', lineas: [{ q: 1, p: 1.005, iva: 21 }] }).base, 1.01));
});

describe('C-02: particular 10.000 + gastos 500 + venta REBU 12.000 (caso 2)', () => {
  const esc = () => datos({ coches: [{ id: 'c1', fechaCompra: '2026-10-01', extras: [{ c: 'Compra a particular', imp: 10000, compra: true }, { c: 'Gastos', imp: 500 }] }],
    emi: [{ id: 'e1', num: 'V1', fecha: '2026-11-10', cocheId: 'c1', tipo: 'venta_rebu', total: 12000 }] });
  test('ficha del coche', () => {
    esc(); const k = coche(S.coches[0]);
    assert.equal(k.ivaRebu, 347.11); assert.equal(k.invertido, 10500); assert.equal(k.benef, 1152.89);
  });
  test('el Resumen resta la compra y los gastos sin factura y cuadra con el beneficio', () => {
    esc(); const z = resumen({ y: '2026', q: '4' });
    assert.equal(z.sinFac, 10500); assert.equal(z.gastos, 10500); assert.equal(z.res, 1152.89);
  });
  test('los gastos sin factura cuentan en el trimestre de compra del coche', () => {
    esc(); S.coches[0].fechaCompra = '2026-09-20';
    assert.equal(resumen({ y: '2026', q: '3' }).sinFac, 10500); assert.equal(resumen({ y: '2026', q: '4' }).sinFac, 0);
  });
});

describe('C-03: varias ventas y rectificativas (casos 7 y factura negativa)', () => {
  test('dos facturas de 6.000 €: el Resumen da el mismo IVA REBU que la ficha', () => {
    datos({ coches: [{ id: 'c1' }], rec: [compra10k()], emi: [{ id: 'e1', fecha: '2026-10-10', cocheId: 'c1', tipo: 'venta_rebu', total: 6000 }, { id: 'e2', fecha: '2026-10-20', cocheId: 'c1', tipo: 'venta_rebu', total: 6000 }] });
    assert.equal(coche(S.coches[0]).ivaRebu, 347.11); assert.equal(resumen({ y: '2026', q: '4' }).rebuIva, 347.11);
  });
  test('ventas en trimestres distintos: el IVA va al trimestre en que el margen aparece', () => {
    datos({ coches: [{ id: 'c1' }], rec: [compra10k('2026-01-05')], emi: [{ id: 'e1', fecha: '2026-03-10', cocheId: 'c1', tipo: 'venta_rebu', total: 6000 }, { id: 'e2', fecha: '2026-04-20', cocheId: 'c1', tipo: 'venta_rebu', total: 6000 }] });
    assert.equal(resumen({ y: '2026', q: '1' }).rebuIva, 0); assert.equal(resumen({ y: '2026', q: '2' }).rebuIva, 347.11);
  });
  test('rectificativa −12.000 en el mismo trimestre: IVA REBU 0 y el coche vuelve a stock', () => {
    datos({ coches: [{ id: 'c1' }], rec: [compra10k()], emi: [{ id: 'e1', fecha: '2026-10-10', cocheId: 'c1', tipo: 'venta_rebu', total: 12000 }, { id: 'e2', fecha: '2026-11-10', cocheId: 'c1', tipo: 'venta_rebu', total: -12000 }] });
    assert.equal(resumen({ y: '2026', q: '4' }).rebuIva, 0);
    const k = coche(S.coches[0]); assert.equal(k.vendido, false); assert.equal(k.benef, null);
  });
  test('rectificativa en el trimestre siguiente: devuelve el IVA en ese trimestre', () => {
    datos({ coches: [{ id: 'c1' }], rec: [compra10k()], emi: [{ id: 'e1', fecha: '2026-10-10', cocheId: 'c1', tipo: 'venta_rebu', total: 12000 }, { id: 'e2', fecha: '2027-01-15', cocheId: 'c1', tipo: 'venta_rebu', total: -12000 }] });
    assert.equal(resumen({ y: '2026', q: '4' }).rebuIva, 347.11); assert.equal(resumen({ y: '2027', q: '1' }).rebuIva, -347.11);
  });
});

describe('C-04 y C-05: sin compra o sin coche', () => {
  test('venta REBU de un coche sin compra: no se calcula IVA y se avisa', () => {
    datos({ coches: [{ id: 'c1' }], emi: [{ id: 'e1', fecha: '2026-11-10', cocheId: 'c1', tipo: 'venta_rebu', total: 12100 }] });
    const z = resumen({ y: '2026', q: '4' }); assert.equal(z.rebuIva, 0); assert.equal(z.inc.sinCompra.length, 1);
    assert.equal(coche(S.coches[0]).sinCompra, true); assert.equal(coche(S.coches[0]).ivaRebu, 0);
  });
  test('borrar la factura de compra ya no dispara el IVA REBU a 2.100 €', () => {
    datos({ coches: [{ id: 'c1' }], rec: [compra10k()], emi: [{ id: 'e1', fecha: '2026-11-10', cocheId: 'c1', tipo: 'venta_rebu', total: 12100 }] });
    assert.equal(resumen({ y: '2026', q: '4' }).rebuIva, 364.46);
    S.rec = []; const z = resumen({ y: '2026', q: '4' }); assert.equal(z.rebuIva, 0); assert.equal(z.inc.sinCompra.length, 1);
  });
  test('venta REBU sin coche: se avisa', () => {
    datos({ emi: [{ id: 'e1', num: 'V7', fecha: '2026-11-10', tipo: 'venta_rebu', total: 12100 }] });
    assert.equal(resumen({ y: '2026', q: '4' }).inc.sinCoche.length, 1);
  });
  test('venta enlazada a un coche que ya no existe: se avisa', () => {
    datos({ emi: [{ id: 'e1', num: 'V7', fecha: '2026-11-10', cocheId: 'borrado', tipo: 'venta_rebu', total: 12100 }] });
    assert.equal(resumen({ y: '2026', q: '4' }).inc.sinCoche.length, 1);
  });
});

describe('C-10 y A-04: avisos del coche', () => {
  test('dos compras apuntadas', () => {
    datos({ coches: [{ id: 'c1', extras: [{ c: 'Compra a particular', imp: 10000, compra: true }] }], rec: [compra10k()] });
    assert.equal(coche(S.coches[0]).nCompras, 2); assert.equal(resumen({ y: '2026', q: '4' }).inc.dobleCompra.length, 1);
  });
  test('compra con IVA deducible vendida en REBU', () => {
    datos({ rec: [{ id: 'r2', cocheId: 'c1', categoria: 'Compra vehículo', regimen: 'general', base: 1000, iva: 210, total: 1210, deducible: true }], emi: [{ id: 'e1', cocheId: 'c1', tipo: 'venta_rebu', total: 3000 }] });
    const k = coche({ id: 'c1' }); assert.equal(k.compraIvaDed, true); assert.equal(k.rebu, true);
  });
});

describe('Casos 4 y 5: compra y venta en ejercicios distintos', () => {
  test('el IVA REBU usa la compra del año anterior', () => {
    datos({ coches: [{ id: 'c1' }], rec: [compra10k('2025-12-20')], emi: [{ id: 'e1', fecha: '2026-01-15', cocheId: 'c1', tipo: 'venta_rebu', total: 12100 }] });
    assert.equal(resumen({ y: '2026', q: '1' }).rebuIva, 364.46);
    // Resultado por fechas de factura (explicado en pantalla): −10.000 en 2025 y +11.735,54 en 2026
    assert.equal(resumen({ y: '2025', q: '0' }).res, -10000); assert.equal(resumen({ y: '2026', q: '0' }).res, 11735.54);
  });
});

describe('Datos inválidos', () => {
  test('facturas sin fecha válida se avisan', () => {
    datos({ rec: [{ id: 'r1', fecha: '15/03/2026', proveedor: 'X', total: 10 }] });
    assert.equal(resumen({ y: '2026', q: '0' }).inc.sinFecha.length, 1);
  });
  test('A-09: una fecha con HTML se muestra escapada', () => {
    assert.ok(!fdate('<img src=x onerror=alert(1)>').includes('<'));
    assert.equal(fdate('2026-03-05'), '05/03/2026');
  });
  test('B-04: números de factura equivalentes', () => {
    assert.equal(normN(' 2026-001 '), normN('2026-0001')); assert.notEqual(normN('2026-0001'), normN('2026-0010'));
  });
});
