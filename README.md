# Gestión Compraventa

App web para llevar las cuentas de una **compraventa de coches y taller** en España.
Funciona en el navegador, sin instalar nada y sin servidor propio.

👉 **Abrir la app:** https://vaydroman-bot.github.io/1/

## Qué hace

- **Coches**: registra cada coche con su compra, reparaciones y gastos, y calcula
  lo invertido, el precio de venta y el beneficio real.
- **Facturas emitidas**: registra las facturas que haces con tu programa de
  facturación (trabajos de taller, ventas con IVA general y ventas en REBU).
  La app **no crea facturas**, solo las anota.
- **Facturas recibidas**: compras, piezas, transporte, gestoría… con su IVA
  deducible o no, y enlazadas al coche al que pertenecen.
- **Resumen trimestral**: ingresos, gastos, resultado e IVA a pagar estimado.
- **Justificante de compra a particular** en PDF.
- **Exportar a CSV** para tu gestor y **copia de seguridad** completa en JSON.

## Cómo calcula el IVA

- **Importes**: se pueden escribir `10.000`, `10.000,00`, `10000`, `10000.00` o `10 000 €`.
- **IVA general**: base × tipo de IVA de cada línea, redondeado a céntimos.
- **REBU** (régimen especial de los bienes usados): la factura no desglosa IVA.
  El IVA va dentro del margen del coche:
  `IVA del margen = (ventas − compra) × 21 / 121`, solo si hay margen positivo.
  El margen se calcula sobre el precio de compra, no sobre las reparaciones.
- Si un coche tiene varias facturas de venta o una rectificativa, el IVA de su
  margen se reparte entre ellas por fecha: el Resumen y la ficha del coche cuadran.
- El IVA REBU solo se calcula si la venta está **enlazada a su coche** y la
  compra está registrada. Si falta algo, el Resumen lo avisa en rojo.
- **IVA a pagar** del trimestre = IVA repercutido + IVA del margen REBU − IVA
  soportado deducible.
- **Resultado** del Resumen = ingresos − facturas recibidas − compras a
  particulares y gastos sin factura (en la fecha de compra del coche). Es por
  fechas de factura; el beneficio de cada coche está en **Coches**.
- Es orientativo: la liquidación oficial la hace tu gestor. Los criterios que
  conviene validar con él están en `auditoria/INFORME.md` (sección 5).

## Dónde se guardan los datos

Fuera de claude.ai, todo se guarda en el `localStorage` de tu navegador, en tu
dispositivo. No se envía a ningún servidor. Si borras los datos del navegador se
pierden, así que descarga de vez en cuando la copia de **Ajustes → Copia de
seguridad**. Más detalles en [`web/README.md`](web/README.md).

## Estructura

```
web/                 La app (se publica tal cual en GitHub Pages)
  index.html         Toda la app: HTML, CSS y JavaScript
  local-store.js     Guardado en el navegador fuera de claude.ai
  pdf*.js            Librerías para leer y generar PDF
pruebas/             Pruebas de los cálculos de IVA y REBU
.github/workflows/   Publicación en GitHub Pages y pruebas automáticas
```

## Probar en tu ordenador

```
cd web
python3 -m http.server 8000
```

y abre http://localhost:8000

## Pruebas

Con Node.js 22 o superior:

```
npm test
```

Las pruebas leen las funciones de cálculo directamente de `web/index.html`, así
que comprueban el mismo código que usa la app. También se ejecutan solas en
GitHub en cada cambio.

`pruebas/auditoria.test.mjs` reproduce los casos de la auditoría del 18-dic-2026
(`auditoria/INFORME.md`). Los escenarios en navegador y de sincronización con un
servidor falso están en `auditoria/navegador/` (ver `auditoria/LEEME.md`).

## Publicación

Cada cambio en `web/` dentro de la rama `main` se publica solo en GitHub Pages
con el flujo `.github/workflows/pages.yml`.
