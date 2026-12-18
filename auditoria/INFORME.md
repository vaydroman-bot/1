# Auditoría técnica de carInvent (Gestión Compraventa) · Etapa 1

Fecha: 18/12/2026 · Código auditado: rama `main` del repositorio `vaydroman-bot/1`, commit `f219fc6` (idéntico al zip `carInvent_app_2026-12-18.zip`).
Alcance: todo el código propio (`web/index.html`, `web/local-store.js`, `web/cloud-sync.js`, `web/sw.js`, `web/manifest.webmanifest`, `web/config.js`, `supabase/`, `pruebas/`, flujos de GitHub). Las librerías de terceros (`pdf*.js`, `supabase.min.js`) no se han auditado por dentro.

**No se ha modificado el código de la app.** Las pruebas y scripts de la auditoría están en la carpeta separada `auditoria/`. Todas las pruebas usan datos ficticios, una copia de la app servida en local y, para la nube, un servidor falso en memoria: no se ha accedido a ningún servicio real.

Estados de verificación usados:
- **Reproducido**: lo he provocado ejecutando la app real (Chromium) o sus funciones de cálculo, con el resultado que se indica.
- **Confirmado por código**: el código hace eso sin duda, pero no lo he ejecutado (normalmente porque necesita claude.ai, Drive o un dispositivo real).
- **Riesgo potencial**: puede pasar según condiciones que no he podido reproducir.

---

## 1. Resumen ejecutivo

La app es pequeña, rápida con volúmenes normales y el código está ordenado para su tamaño. Hay cosas bien resueltas: no se duplican registros por pulsar dos veces Guardar, la copia de seguridad se descarga y restaura de forma exacta, el CSV está bien preparado para Excel en español, las reglas de seguridad de Supabase (RLS) son correctas y las fechas de cambio las pone el servidor.

Pero **hoy no es fiable para sacar cifras fiscales ni para trabajar con varios dispositivos**:

1. **Importes mal leídos** (🔴 C-01). Si se escribe `10.000` sin coma, la app guarda **10 €**, recalcula el IVA sobre 10 € y lo acepta como válido. Pasa en facturas, coches y en el justificante de compra a particular, que sale impreso con **10,00 €** y **120 km** en lugar de 120.000.
2. **El Resumen no cuadra con la realidad** (🔴 C-02 a C-05). No resta las compras a particulares ni los gastos sin factura, calcula mal el IVA REBU cuando un coche tiene varias facturas de venta o una rectificativa, y el IVA de trimestres pasados cambia si se borra un coche o su factura de compra.
3. **La sincronización en la nube puede perder datos sin avisar** (🔴 C-06 a C-09). Gana el último dispositivo que sube, aunque su cambio sea más antiguo. Elegir «Usar solo los de la cuenta» en un caso concreto borra los datos del negocio en la nube, y tras caducar la sesión se pueden mezclar datos de dos cuentas. La nube aún no está activada (config.js vacío), así que **hoy no afecta**, pero debe corregirse antes de activarla.

Resultado de las pruebas: las 18 pruebas existentes pasan (más 1 pendiente marcada como TODO, que sigue fallando). De las 28 pruebas nuevas de cálculo, **13 fallan** y reproducen errores reales. Además he ejecutado unas 30 comprobaciones en el navegador y 9 escenarios de sincronización.

Total de problemas: **10 críticos, 13 altos, 12 medios, 9 bajos y 6 recomendaciones**.

---

## 2. Tabla completa de problemas (por gravedad)

| ID | Gravedad | Título | Dónde | Estado |
|---|---|---|---|---|
| C-01 | 🔴 Crítico | `10.000` se lee como 10 (y `120.000 km` como 120) | `index.html:168` `num` | Reproducido |
| C-02 | 🔴 Crítico | El Resumen no incluye compras a particulares ni gastos sin factura | `index.html:308-315` `resumen` | Reproducido |
| C-03 | 🔴 Crítico | IVA REBU del Resumen mal con varias facturas de venta o rectificativas | `index.html:311` `resumen` | Reproducido |
| C-04 | 🔴 Crítico | Borrar un coche o su compra cambia el IVA de trimestres ya cerrados | `index.html:311, 713, 678` | Reproducido |
| C-05 | 🔴 Crítico | Venta REBU sin compra o sin coche: IVA REBU erróneo y sin aviso | `index.html:221, 311` | Reproducido |
| C-06 | 🔴 Crítico | Nube: un cambio antiguo hecho sin conexión pisa otro más reciente | `cloud-sync.js:63-101` | Reproducido (servidor falso) |
| C-07 | 🔴 Crítico | «Usar solo los de la cuenta» puede borrar los datos del negocio en la nube | `cloud-sync.js:154-168` | Reproducido (servidor falso) |
| C-08 | 🔴 Crítico | Sesión caducada + otra cuenta: datos de una cuenta suben a otra | `cloud-sync.js:130-151, 195` | Reproducido (servidor falso) |
| C-09 | 🔴 Crítico | Restaurar una copia borra en todos los dispositivos lo posterior, sin copia previa | `index.html:459-472` | Reproducido (servidor falso) |
| C-10 | 🔴 Crítico | Doble compra: justificante o inventario suman la compra dos veces | `index.html:563, 804-805` | Confirmado por código |
| A-01 | 🟠 Alto | Facturas recibidas duplicadas sin aviso | `index.html:659-665` | Reproducido |
| A-02 | 🟠 Alto | Rectificativa de venta: el coche sigue «vendido» con −10.000 € | `index.html:217-226` | Reproducido |
| A-03 | 🟠 Alto | Sin protección de periodos ya presentados | todo el registro | Confirmado por código |
| A-04 | 🟠 Alto | Margen REBU con compra que lleva IVA deducible, sin aviso | `index.html:214, 221` | Reproducido · fiscal pendiente |
| A-05 | 🟠 Alto | Dos pestañas abiertas: cambios que nunca suben a la nube | `cloud-sync.js:41-57` | Reproducido (servidor falso) |
| A-06 | 🟠 Alto | Primera sincronización muy lenta y bloquea la pantalla (cuadrática) | `local-store.js:38-55`, `cloud-sync.js:94` | Reproducido |
| A-07 | 🟠 Alto | Límite del navegador: ~17.000 registros; la cola de la nube falla en silencio | `local-store.js:70-76`, `cloud-sync.js:40` | Reproducido |
| A-08 | 🟠 Alto | Tras publicar, la primera carga mezcla HTML nuevo con JavaScript antiguo | `sw.js:43-63` | Reproducido |
| A-09 | 🟠 Alto | Código ejecutable desde una copia manipulada o una factura importada (XSS) | `index.html:171, 271, 282…` | Reproducido |
| A-10 | 🟠 Alto | Importación desde Drive: fechas sin validar dejan facturas invisibles | `index.html:738-812` | Confirmado por código |
| A-11 | 🟠 Alto | Justificante PDF elimina letras no latinas del nombre del vendedor | `index.html:568` | Reproducido |
| A-12 | 🟠 Alto | iPhone: Safari borra los datos si no se usa en 7 días; la app instalada no ve los de Safari | plataforma | Riesgo potencial |
| A-13 | 🟠 Alto | Sesión caducada sin aviso: el indicador dice «Datos en este navegador» | `cloud-sync.js:195`, `index.html:365` | Reproducido (servidor falso) |
| M-01 | 🟡 Medio | La sincronización de cada minuto borra lo que se escribe en Ajustes | `cloud-sync.js:25, 84-101` | Reproducido (servidor falso) |
| M-02 | 🟡 Medio | Escape, ✕ y Atrás cierran o dejan colgado el formulario sin avisar | `index.html:476-480` | Reproducido |
| M-03 | 🟡 Medio | «Beneficio este año» y «Resultado» miden cosas distintas sin explicarlo | `index.html:295, 313` | Reproducido · fiscal pendiente |
| M-04 | 🟡 Medio | Editar una factura importada borra su desglose de IVA | `index.html:486, 523-524` | Confirmado por código |
| M-05 | 🟡 Medio | Restaurar acepta datos inválidos y copias sin datos del negocio | `index.html:459-472` | Reproducido |
| M-06 | 🟡 Medio | Matrículas repetidas permitidas | `index.html:709` | Reproducido |
| M-07 | 🟡 Medio | CSV: fórmulas de Excel en nombres; no incluye gastos sin factura | `index.html:327-336` | Reproducido |
| M-08 | 🟡 Medio | Tablet: la tabla de emitidas y los importes grandes se salen de la pantalla | `index.html:43, 96-98, 273` | Reproducido |
| M-09 | 🟡 Medio | Cada guardado relee toda la lista (590 ms con 10.000 facturas) | `local-store.js:38-55` | Reproducido |
| M-10 | 🟡 Medio | Resumen anual de 8 s con 50.000 facturas | `index.html:311` | Reproducido (cálculo) |
| M-11 | 🟡 Medio | Restaurar una copia no es atómico | `index.html:469` | Confirmado por código |
| M-12 | 🟡 Medio | Privacidad: Google Fonts, dominio compartido y DNI sin cifrar | `index.html:16-17` | Confirmado por código · legal pendiente |
| B-01 | 🔵 Bajo | Redondeo de céntimos con coma flotante (1,005 → 1,00) | `index.html:169` `r2` | Reproducido |
| B-02 | 🔵 Bajo | Código muerto y duplicado | varios | Confirmado por código |
| B-03 | 🔵 Bajo | Filas de las tablas no se abren con teclado; foco del diálogo | `index.html:275, 286, 476` | Confirmado por código |
| B-04 | 🔵 Bajo | Duplicado de nº de factura emitida solo si coincide exacto | `index.html:502, 527` | Confirmado por código |
| B-05 | 🔵 Bajo | «Última copia» se marca aunque la descarga falle | `index.html:456-457` | Confirmado por código |
| B-06 | 🔵 Bajo | Cambios hechos durante una sincronización esperan hasta 1 minuto | `cloud-sync.js:60, 104-106` | Confirmado por código |
| B-07 | 🔵 Bajo | Paginación de la descarga puede saltarse filas con la misma hora | `cloud-sync.js:89, 98` | Riesgo potencial |
| B-08 | 🔵 Bajo | Días en stock pueden desviarse un día (hora UTC) | `index.html:225` | Confirmado por código |
| B-09 | 🔵 Bajo | Nombre del CSV «RVY_», cabecera «Prototipo» y nombre distinto de carInvent | `index.html:77, 334` | Confirmado por código |
| R-01 | ⚪ Recomendación | Copia automática antes de restaurar, borrar o «Usar los de la cuenta» | — | — |
| R-02 | ⚪ Recomendación | Buscador por matrícula, cliente o número en las listas | — | — |
| R-03 | ⚪ Recomendación | Aviso visible de «facturas sin coche» o «coche sin compra» | — | — |
| R-04 | ⚪ Recomendación | Añadir las pruebas de `auditoria/` a la integración continua tras corregir | — | — |
| R-05 | ⚪ Recomendación | Marcar cada registro con versión de formato de datos | — | — |
| R-06 | ⚪ Recomendación | Revisar con el gestor los criterios fiscales listados en la sección 5 | — | — |

---

## 3. Detalle de cada problema

### 🔴 C-01 · `10.000` se lee como 10
- **Archivo y líneas**: `web/index.html:168` · función `num`. Afecta a todos los campos de importe (`collect` en 523, 660, 709), al justificante (561, 559, 576) y a la importación del inventario (751).
- **Descripción**: si el texto no lleva coma, el punto se toma como decimal. `10.000` → 10; `10.000 €` → 10; `1.234.567` → 1,234; `120.000` (km) → 120; `1,234.56` (formato inglés) → 1,23; `−500` (signo menos tipográfico) → 0. Sí funcionan `10.000,00`, `10000`, `10000.00` y `10 000 €`.
- **Causa**: `s.includes(',') ? … : s` y después `parseFloat`.
- **Pasos**: Facturas recibidas → Añadir → escribir `10.000` en Base imponible → Guardar.
- **Resultado actual (reproducido en Chromium)**: la pantalla muestra IVA `2,1` y total `12,1`; se guarda base 10, IVA 2,10, total 12,10, y la validación lo da por bueno. Venta REBU tecleando `12.000` → total guardado 12 €. Justificante con precio `10.000` y km `120.000` → el PDF dice **«10,00 €»** y **«120 km»**, y la compra se apunta por 10 €.
- **Esperado**: 10.000 € y 120.000 km; o, si el formato es ambiguo, un aviso.
- **Consecuencias**: compras, ventas e IVA guardados 1.000 veces más pequeños sin que nada avise; un justificante legal con precio y kilómetros falsos.
- **Solución**: si solo hay puntos y cada grupo tras el punto tiene 3 cifras (`^\d{1,3}(\.\d{3})+$`), tratarlos como miles; aceptar `−`; además, mostrar el importe interpretado junto al campo al salir de él.
- **Riesgo de corregir**: bajo; `1.5` (un decimal) debe seguir siendo 1,5. Revisar que los datos ya guardados no cambian (se guardan como números).
- **Prueba**: `auditoria/pruebas/calculos.test.mjs` «Caso 1» (6 casos fallan hoy) y `auditoria/navegador/flujos.mjs` B1, B1b y B2.

### 🔴 C-02 · El Resumen no incluye compras a particulares ni gastos sin factura
- **Archivo**: `index.html:308-315` · `resumen`.
- **Descripción**: los «gastos sin factura» de cada coche (incluida la compra a particular y su justificante) solo existen dentro del coche. El Resumen solo suma facturas recibidas.
- **Pasos (caso 2 del encargo)**: coche con compra a particular de 10.000 € y 500 € de gastos manuales, venta REBU por 12.000 € en el mismo trimestre.
- **Resultado actual (reproducido)**: ficha del coche correcta (IVA del margen 347,11 €, beneficio 1.152,89 €). Resumen: ingresos 11.652,89 €, **gastos 0 €**, **resultado 11.652,89 €**.
- **Esperado**: que el resultado refleje los 10.500 € pagados (o que se explique claramente que no los incluye).
- **Consecuencias**: un resultado inflado en 10.500 € por coche comprado a particular; se puede tomar por beneficio lo que no lo es o pagar de más a cuenta.
- **Solución**: sumar los gastos sin factura al Resumen en la fecha de compra del coche (o con una fecha propia por gasto), separados en una línea «Compras y gastos sin factura» que no intervenga en el IVA.
- **Riesgo**: medio; cambia cifras que el usuario ya ha visto. Los gastos sin factura no tienen fecha propia: hay que decidir cuál usar.
- **Prueba**: «Caso 2 · resumen del trimestre» en `calculos.test.mjs`.

### 🔴 C-03 · IVA REBU del Resumen mal con varias facturas de venta o rectificativas
- **Archivo**: `index.html:311` · `resumen`.
- **Descripción**: el Resumen calcula el IVA REBU factura a factura, comparando cada una con el precio de compra completo del coche, y descarta los márgenes negativos. La ficha del coche, en cambio, suma todas las ventas.
- **Resultado actual (reproducido)**:
  - Compra 10.000 €, dos facturas de venta REBU de 6.000 € (caso 7): ficha 347,11 € de IVA REBU, **Resumen 0 €**.
  - Venta REBU 12.000 € y rectificativa −12.000 € en el mismo trimestre: **Resumen 347,11 €** (la rectificativa no resta).
- **Esperado**: el mismo IVA REBU en la ficha y en el Resumen; una rectificativa debe corregir el IVA del periodo en que se emite.
- **Consecuencias**: IVA a pagar mal estimado en ambos sentidos.
- **Solución**: calcular el margen por coche (una sola vez) e imputarlo al periodo de la venta; tratar las rectificativas como ajuste del periodo de la rectificativa. Criterio fiscal pendiente de validación (ver sección 5).
- **Prueba**: «Caso 7» en `calculos.test.mjs`.

### 🔴 C-04 · Borrar un coche o su compra cambia el IVA de trimestres ya cerrados
- **Archivo**: `index.html:713` (borrar coche), `678` (borrar factura recibida), `311` (`resumen`).
- **Descripción**: el IVA REBU se recalcula siempre con los datos actuales. Al borrar el coche, sus ventas siguen apuntando a un coche que no existe (el aviso dice «se quedan sin coche asignado», pero el enlace no se quita) y su IVA REBU desaparece. Al borrar la factura de compra, el margen pasa a ser la venta entera.
- **Resultado actual (reproducido en Chromium)**: IVA a pagar del trimestre 364,46 € → tras borrar el coche **0,00 €**. Borrando solo la compra: IVA REBU 364,46 € → **2.100 €**.
- **Esperado**: no permitir borrar un coche vendido o con facturas sin un aviso claro del efecto; quitar el enlace de verdad si se borra.
- **Consecuencias**: el informe de un trimestre ya presentado deja de coincidir con lo declarado.
- **Solución**: bloquear el borrado de coches con ventas (o pedir confirmación reforzada con el importe afectado); al borrar, limpiar `cocheId` de sus facturas.
- **Prueba**: «Caso 8/9» en `calculos.test.mjs`; B9 en `flujos.mjs`.

### 🔴 C-05 · Venta REBU sin compra o sin coche: IVA REBU erróneo y sin aviso
- **Archivo**: `index.html:221` (`coche`) y `311` (`resumen`).
- **Descripción**: la nota del Resumen y el README dicen que el IVA REBU «solo se calcula si la venta está enlazada a su coche con la compra registrada». No es así:
  - Con coche pero **sin compra** registrada: calcula el IVA sobre la venta entera (12.100 € → **2.100 €** de IVA).
  - **Sin coche** enlazado: IVA REBU 0 € y toda la venta cuenta como ingreso, sin ningún aviso en la lista ni en el Resumen.
- **Consecuencias**: IVA a pagar sobreestimado en el primer caso e infravalorado en el segundo (el error peligroso).
- **Solución**: no calcular sin compra y mostrar en el Resumen «N ventas REBU sin coche o sin compra: el IVA REBU está incompleto», con enlace a ellas. Exigir el coche al guardar una venta REBU.
- **Prueba**: «Caso 11» en `calculos.test.mjs`.

### 🔴 C-06 · Nube: un cambio antiguo hecho sin conexión pisa otro más reciente
- **Archivo**: `cloud-sync.js:63-101` (`push`, `pull`).
- **Descripción**: cada dispositivo sube sus cambios antes de descargar los ajenos y no compara versiones. Gana el último en subir, no el cambio más reciente.
- **Pasos (reproducido con el servidor falso, dos dispositivos con la misma cuenta)**: A sin conexión edita el coche X; después B (con conexión) edita X y sincroniza; A recupera la conexión.
- **Resultado actual**: la versión de A, más antigua, queda en la nube y en B. La edición de B se pierde sin aviso. Con borrado: A borra X sin conexión, B lo edita después → al volver A, **X desaparece en todos los dispositivos**.
- **Esperado**: detectar el conflicto (el registro cambió en la nube desde que lo leí) y preguntar, o al menos conservar las dos versiones.
- **Consecuencias**: pérdida silenciosa de datos al trabajar en móvil y ordenador.
- **Solución**: guardar en cada registro la `actualizado` de la nube con la que se partió; al subir, usar un `update … where actualizado = esperado` (o una función RPC) y, si no coincide, avisar. Mínimo: no aplicar un borrado sobre un registro modificado después.
- **Riesgo**: medio-alto; toca el núcleo de la sincronización. Necesita pruebas con dos dispositivos.
- **Prueba**: escenarios S2 y S3 de `auditoria/navegador/nube.mjs`.

### 🔴 C-07 · «Usar solo los de la cuenta» puede borrar los datos del negocio en la nube
- **Archivo**: `cloud-sync.js:154-168`.
- **Descripción**: mientras la app pregunta «¿juntar o usar solo los de la cuenta?», cualquier cambio local (por ejemplo, descargar la copia, que apunta «última copia» en los ajustes) entra en la cola. Al elegir «Usar solo los de la cuenta» se vacía el dispositivo, pero la cola no, y se sube como **borrado**.
- **Resultado actual (reproducido)**: los datos del negocio de la cuenta quedan borrados en la nube (`borrado = true`, sin datos). Los demás dispositivos los pierden al sincronizar y vuelven a la pantalla «Primero, los datos de tu negocio».
- **Solución**: vaciar la cola al resolver con «cloud», y no encolar cambios mientras la pregunta está pendiente.
- **Riesgo**: bajo.
- **Prueba**: escenario S7 de `nube.mjs`.

### 🔴 C-08 · Sesión caducada y otra cuenta: datos de una cuenta suben a otra
- **Archivo**: `cloud-sync.js:130-151` y `195`.
- **Descripción**: si la sesión de la cuenta 1 caduca, la app deja sus datos en el dispositivo y sigue funcionando. Si después entra la cuenta 2, la app ofrece «Juntar los dos» y, además, borra la cola de cambios pendientes de la cuenta 1.
- **Resultado actual (reproducido)**: con «Juntar», los coches de la cuenta 1 (con datos personales como el DNI de vendedores) aparecen en la cuenta 2. El cambio pendiente de la cuenta 1 nunca llega a la cuenta 1.
- **Consecuencias**: mezcla de datos entre usuarios (protección de datos) y pérdida de cambios.
- **Solución**: si el dispositivo tiene datos de otra cuenta (`gc-sync:user` distinto), no ofrecer «Juntar»: exigir volver a entrar con la cuenta 1 para subir lo pendiente, o descargar copia y vaciar.
- **Prueba**: escenario S6 de `nube.mjs`.

### 🔴 C-09 · Restaurar una copia borra en todos los dispositivos lo posterior, sin copia previa
- **Archivo**: `index.html:459-472` (`backupRestore`).
- **Descripción**: restaurar borra cada registro que no está en la copia. Con la nube activa, esos borrados se suben y se propagan. No se hace ninguna copia automática antes.
- **Resultado actual (reproducido)**: copia hecha en A con 1 coche; después B registra 3 coches más; restaurar la copia en A → **B se queda con 1 coche**. El mensaje de confirmación no menciona los otros dispositivos.
- **Solución**: descargar automáticamente una copia de lo actual antes de restaurar; avisar de que afecta a todos los dispositivos de la cuenta; ofrecer «añadir lo que falta» además de «sustituir todo».
- **Prueba**: escenario S8 de `nube.mjs`.

### 🔴 C-10 · Doble compra: justificante o inventario suman la compra dos veces
- **Archivo**: `index.html:563` (`editJust`), `804-805` (`saveImport`), `708` (`k_add`).
- **Descripción**: el justificante añade siempre un gasto «Es la compra», aunque el coche ya tenga una factura recibida de «Compra vehículo» o un gasto manual marcado como compra. Al importar desde Drive, si la factura de compra llega en una importación posterior, el coche ya tiene la «Compra (según inventario)». No hay aviso.
- **Consecuencias**: compra contada dos veces → beneficio infravalorado y **margen REBU infravalorado (IVA de menos)**.
- **Solución**: avisar en la ficha cuando hay más de una compra; al guardar el justificante, sustituir el gasto de compra manual existente; al importar una factura de compra, quitar la del inventario.
- **Estado**: confirmado por código.

### 🟠 A-01 · Facturas recibidas duplicadas sin aviso
- **Archivo**: `index.html:659-665`. Las emitidas sí avisan (502, 527); las recibidas no.
- **Reproducido**: la misma factura (NIF B11111111, nº F-77) se registra dos veces sin aviso.
- **Consecuencias**: gasto e IVA soportado duplicados → IVA a pagar infravalorado.
- **Solución**: avisar (sin bloquear) si ya hay una recibida con el mismo NIF y número.
- **Nota**: la doble pulsación de «Guardar» **no** duplica (cada formulario guarda con un identificador fijo). Comprobado.

### 🟠 A-02 · Rectificativa de venta: el coche sigue «vendido» con −10.000 €
- **Archivo**: `index.html:217-226`. «Vendido» = tiene alguna factura de venta, aunque sumen 0.
- **Reproducido**: venta 12.000 € + rectificativa −12.000 € → vendido = sí, beneficio −10.000 €; desaparece del stock y del «Dinero invertido en stock».
- **Solución**: vendido solo si la suma de ventas es mayor que 0.

### 🟠 A-03 · Sin protección de periodos ya presentados
- Cualquier factura, coche o compra de un trimestre ya declarado se puede editar o borrar sin aviso, y el Resumen de ese trimestre cambia (ver C-04).
- **Solución**: permitir marcar un trimestre como «presentado» y pedir confirmación reforzada al tocar sus datos (no bloquear del todo).

### 🟠 A-04 · Margen REBU con una compra que lleva IVA deducible, sin aviso
- **Archivo**: `index.html:214, 221`. El margen usa el **total con IVA** de la factura de compra.
- **Reproducido**: compra REBU de 8.000 € + otra factura de compra con IVA general 1.000 + 210 deducible → compra para el margen 9.210 €.
- **Pendiente de validación profesional**: si un coche se compró con IVA deducible, normalmente no puede venderse en REBU; la app lo permite sin avisar y además resta ese IVA del margen.
- **Solución**: avisar al marcar una venta REBU de un coche cuya compra tiene IVA deducible.

### 🟠 A-05 · Dos pestañas abiertas: cambios que nunca suben a la nube
- **Archivo**: `cloud-sync.js:41-57`. Cada pestaña guarda su propia cola completa y pisa la de la otra.
- **Reproducido**: sin conexión, crear un coche en cada pestaña → la cola guardada solo tiene uno. Al volver la conexión, el de la pestaña 1 nunca llega a la nube.
- **Solución**: releer la cola del almacenamiento antes de escribirla (o usar una cola por registro) y escuchar el evento `storage`.

### 🟠 A-06 · Primera sincronización muy lenta y bloquea la pantalla
- **Archivo**: `local-store.js:38-55` (`colSnap`, `notify`), `cloud-sync.js:94`.
- **Descripción**: cada registro descargado avisa a la app, que relee y analiza **toda** la lista. Coste cuadrático.
- **Reproducido**: dispositivo nuevo que descarga 1.000 facturas: 1,3 s; 3.000: 8,4 s; **6.000: 29 s** con la pantalla bloqueada. Con 10.000 serían minutos.
- **Solución**: aplicar los cambios por lotes y avisar una sola vez al final.

### 🟠 A-07 · Límite del navegador: unos 17.000 registros; la cola falla en silencio
- **Reproducido**: con 1.000 coches y 50.000 facturas, el navegador solo admite **17.175 de 51.001** registros (unos 10 MB). Con 10.000 facturas (6,3 MB) funciona. Al llenarse, guardar muestra un error, pero la cola de sincronización (`setJ`, `cloud-sync.js:40`) ignora el error y los cambios pueden no subir nunca. `local.apply` (`local-store.js:131`) no captura el error y la sincronización queda en error permanente.
- **Consecuencia práctica**: con unas 1.000 facturas al año hay margen para muchos años; con más volumen hay que cambiar a IndexedDB (sin cambiar la tecnología de la app).
- **Solución**: avisar al llegar al 80 % del espacio; mostrar el error de la cola; a medio plazo, IndexedDB.

### 🟠 A-08 · Tras publicar, la primera carga mezcla HTML nuevo con JavaScript antiguo
- **Archivo**: `sw.js:43-63`. La página se pide primero a la red, pero `local-store.js`, `cloud-sync.js` y `config.js` se sirven primero desde la caché.
- **Reproducido**: tras «publicar» una versión nueva en una copia local, la primera apertura ejecutó `index.html` nuevo con `cloud-sync.js` viejo. En la segunda apertura ya estaban los dos nuevos; el aviso «Hay una versión nueva» no apareció. Los datos se conservaron.
- **Riesgo**: hoy no rompe nada, pero en cuanto cambie el formato entre archivos, una versión mezclada puede guardar datos incompatibles.
- **Solución**: añadir `?v=VERSION` a los `<script src>` (la publicación ya cambia VERSION) o servir también la página desde la caché de la misma versión.

### 🟠 A-09 · Código ejecutable desde una copia manipulada o una factura importada (XSS)
- **Archivo**: `index.html:171` (`fdate`) y sus usos sin escapar en 271, 282, 349, 707, 792 y 794.
- **Reproducido**: una copia de seguridad con una fecha que contiene HTML ejecuta código al abrir «Facturas emitidas». La importación desde Drive guarda la fecha que devuelve la lectura automática sin comprobarla (808), así que un PDF preparado podría hacer lo mismo.
- **Consecuencias**: con la nube activa, ese código podría leer la sesión y todos los datos.
- **Solución**: escapar el resultado de `fdate` y validar el formato `AAAA-MM-DD` al importar y al restaurar.

### 🟠 A-10 · Importación desde Drive: fechas sin validar y otros fallos
- **Solo en claude.ai** (no disponible en la app publicada). Confirmado por código, no ejecutado.
- Facturas con fecha vacía o en otro formato (`15/03/2026`) se guardan y **no aparecen en ninguna lista ni en el Resumen** (808, 776, 267).
- Busca cualquier carpeta de todo Drive que **contenga** «EMITIDAS» o «RECIBIDAS» (741): puede importar carpetas que no son las del gestor.
- Solo lee el primer archivo «INVENTARIO» que encuentre (747), en orden no garantizado.
- «Cerrar» no detiene la importación en curso (733): sigue leyendo facturas y al terminar falla.
- El precio del inventario pasa por `num` (751): un `10.000` en la hoja da 10 € (C-01).
- La lectura manual de un PDF solo lee las 4 primeras páginas (684).
- **Solución**: validar fecha e importes antes de guardar y marcar en rojo las dudosas; buscar las carpetas por nombre exacto dentro de la carpeta elegida; permitir cancelar.

### 🟠 A-11 · El justificante PDF elimina letras no latinas del nombre
- **Archivo**: `index.html:568`. La fuente del PDF solo tiene letras occidentales y el resto se borra sin aviso.
- **Reproducido**: «Łukasz Шевченко Ñúñez» sale como «**ukasz Ñúñez**».
- **Consecuencias**: un documento legal con el nombre del vendedor mal escrito (habitual con clientes de Europa del Este).
- **Solución**: incrustar una fuente con más alfabetos, o al menos avisar antes de descargar si se va a perder algún carácter.

### 🟠 A-12 · iPhone: riesgo de borrado de datos
- **Riesgo potencial** (no probado en un iPhone real). Safari puede borrar los datos de una web que no se abre en 7 días si no está instalada en la pantalla de inicio. Además, la app instalada en iOS guarda sus datos aparte de Safari: lo registrado en Safari no aparece al instalarla.
- **Solución**: en iPhone, avisar de que hay que instalarla antes de empezar a usarla y recordar la copia.

### 🟠 A-13 · Sesión caducada sin aviso
- **Reproducido**: al caducar la sesión, el indicador pasa a «Datos en este navegador», como si nunca se hubiera entrado. Los cambios siguen acumulándose sin subir y nada lo dice.
- **Solución**: mostrar «Sesión caducada · vuelve a entrar» y el número de cambios sin subir.

### 🟡 M-01 · La sincronización de cada minuto borra lo que se escribe en Ajustes
- **Archivo**: `cloud-sync.js:25, 84-101`. Cada sincronización vuelve a descargar los cambios de los últimos 2 minutos (margen de seguridad), incluido siempre el último, y la app repinta la pantalla.
- **Reproducido**: con el formulario «Datos de tu negocio» a medias, una sincronización sin cambios nuevos borra lo escrito. También repinta la pantalla cada minuto.
- **Solución**: no aplicar un registro si su `actualizado` es el mismo que ya se tiene; no repintar Ajustes mientras un campo tiene el foco.

### 🟡 M-02 · Escape, ✕ y Atrás con un formulario a medias
- **Reproducido**: Escape y ✕ cierran sin preguntar y se pierde lo escrito. Con el botón Atrás del móvil, la pestaña de fondo cambia pero **el formulario sigue abierto encima**.
- **Solución**: preguntar «¿Descartar cambios?» solo si hay cambios; que Atrás cierre el formulario.

### 🟡 M-03 · «Beneficio este año» y «Resultado» miden cosas distintas
- El beneficio de Coches es por coche vendido (compra + gastos + IVA REBU). El Resultado del Resumen es ingresos menos facturas recibidas del periodo, por fecha de pago, sin compras a particulares (C-02) y sin tener en cuenta el stock.
- **Reproducido**: compra en diciembre de 2025 y venta en enero de 2026 → Resultado 2025 **−10.000 €**, 2026 **+11.735,54 €**, mientras el beneficio real del coche es 1.735,54 €.
- «Vendidos este año» usa la primera factura de venta de la lista, sin ordenar por fecha (295).
- **Solución**: explicar en pantalla qué mide cada cifra; mostrar también el valor del stock al final del periodo. **Pendiente de validación profesional** el criterio contable.

### 🟡 M-04 · Editar una factura importada borra su desglose de IVA
- **Archivo**: `index.html:486, 523-524`. Al abrir una factura importada con varias líneas y tipos, se pasa a base/IVA/total únicos y al guardar se borran las líneas. Si se toca la base, el IVA se recalcula al 21 %.
- **Solución**: conservar las líneas si no se han tocado los importes, o avisar.

### 🟡 M-05 · Restaurar acepta datos inválidos y copias sin datos del negocio
- **Reproducido**: una copia con importes de texto y fechas inválidas se acepta (las facturas quedan invisibles); una copia sin «ajustes» deja la app pidiendo los datos del negocio.
- **Correcto**: un JSON truncado se rechaza con «El archivo no es una copia válida» y la restauración de una copia normal es exacta (solo cambia la fecha de última copia).

### 🟡 M-06 · Matrículas repetidas permitidas
- **Reproducido**: se crean `1234BCD` y `1234 BCD` (con espacio) sin aviso. Las búsquedas por matrícula de la importación sí ignoran el espacio, la ficha no.
- **Solución**: avisar si ya existe un coche con la misma matrícula normalizada.

### 🟡 M-07 · CSV: fórmulas de Excel y lo que no incluye
- **Reproducido**: un cliente llamado `=HYPERLINK(...)` se exporta tal cual y Excel lo ejecutará como fórmula.
- **Correcto**: separador `;`, coma decimal, BOM UTF-8, comillas y acentos bien; los importes coinciden con la pantalla.
- No incluye gastos sin factura ni compras a particulares (igual que el Resumen, C-02), ni el tipo de IVA de cada factura.
- **Solución**: anteponer `'` a celdas que empiezan por `= + - @`.

### 🟡 M-08 · Tablet: tablas y cifras que se salen de la pantalla
- **Reproducido** a 768 px: la tabla de facturas emitidas mide 888 px y se sale de la tarjeta; con importes de 7 cifras, las tarjetas de totales se cortan. Móvil (360 px) y ordenador (1280 px) sin desbordes. Capturas en `auditoria/capturas/`.
- **Solución**: envolver las tablas en el contenedor con desplazamiento que ya existe (`.scroll`) y ajustar el tamaño de las cifras.

### 🟡 M-09 · Cada guardado relee toda la lista
- **Reproducido**: con 1.000 coches y 10.000 facturas, guardar una factura tarda unos **590 ms** (85 ms con 1.000). La carga inicial de Emitidas tarda 0,75 s.
- **Solución**: mantener la lista en memoria y actualizar solo el registro cambiado.

### 🟡 M-10 · Resumen anual lento con muchos datos
- **Reproducido (cálculo)**: con 50.000 facturas (12.500 ventas REBU), el Resumen anual tarda **8,2 s**; con 10.000, 0,2 s. Para cada venta REBU se recalcula el coche entero recorriendo todas las facturas.
- **Solución**: agrupar facturas por coche una sola vez por pintado.

### 🟡 M-11 · Restaurar una copia no es atómico
- Se borran y guardan registros uno a uno. Si falla a mitad (falta de espacio, cierre de la app), quedan datos mezclados. Ver R-01.

### 🟡 M-12 · Privacidad
- **Pendiente de validación legal.** La tipografía se carga de Google Fonts (`index.html:17`): cada apertura envía la IP a Google. Hay sentencias en la UE que lo consideran una cesión sin consentimiento. Solución sencilla: incluir la fuente en la app.
- La app está en `vaydroman-bot.github.io`: cualquier otra web publicada en GitHub Pages con esa misma cuenta comparte el almacenamiento del navegador y podría leer los datos y la sesión. Un dominio propio lo evita.
- El DNI de los vendedores se guarda sin cifrar en el navegador y en el archivo de copia. Conviene avisar de que la copia contiene datos personales.
- Correcto: las reglas de Supabase (RLS) limitan cada fila a su usuario, no hay permiso de borrado, el servidor fija el usuario y la hora, y la clave pública no da acceso por sí sola.

### 🔵 Bajos
- **B-01** `r2` (169): 1,005 se redondea a 1,00 en lugar de 1,01 por la coma flotante. Diferencias de un céntimo. Reproducido.
- **B-02** Código muerto: `nextNum` y `DEFAULT_NEXT` no se usan; `regimen` en emitidas, `pago`, `z.taller`, `owner` y `(true?…)` en `drawCu` no hacen nada. `editEmi` y `editRec` duplican la subida de archivos, la lectura y el recálculo; el texto de lectura de emitidas está repetido (513 y 785).
- **B-03** Las filas de facturas solo se abren con el ratón o el dedo (no con teclado) y el diálogo no lleva el foco a su primer campo.
- **B-04** El aviso de nº de factura emitida repetido solo salta si coincide exacto: `2026-001` y `2026-0001` pasan.
- **B-05** «Última copia descargada» se apunta aunque la descarga se cancele.
- **B-06** Un cambio hecho mientras ya se está sincronizando no se sube hasta la siguiente vuelta (hasta 1 minuto).
- **B-07** La descarga por páginas de 500 usa «posterior a la hora de la última fila»: dos filas con la misma hora exacta en el borde podrían saltarse. Riesgo potencial bajo.
- **B-08** Días en stock: mezcla fechas en hora UTC y local; puede desviarse un día.
- **B-09** El CSV se llama `RVY_…csv`, la cabecera dice «Prototipo» y la app se llama «Gestión Compraventa», no carInvent.

### ⚪ Recomendaciones (no son errores)
- **R-01** Descargar una copia automática antes de restaurar, de «Usar solo los de la cuenta» y de cerrar sesión con cambios sin subir.
- **R-02** Un campo de búsqueda por matrícula, cliente o número en las tres listas: con cientos de coches se echará en falta. No es un módulo nuevo.
- **R-03** Un aviso en el Resumen con las incidencias que afectan al IVA: ventas REBU sin coche o sin compra, coches con dos compras, facturas sin fecha.
- **R-04** Cuando se corrijan los errores, pasar las pruebas de `auditoria/pruebas` a `pruebas/` para que se ejecuten en cada cambio.
- **R-05** Guardar en cada registro una versión de formato para poder migrar datos antiguos de forma segura.
- **R-06** Revisar con el gestor los puntos de la sección 5 antes de usar las cifras de IVA para presentar el modelo 303.

---

## 4. Errores que pueden provocar pérdidas económicas
C-01 (importes 1.000 veces menores), C-02 (resultado inflado), C-03, C-04 y C-05 (IVA a pagar mal estimado), C-10 (compra contada dos veces → IVA REBU de menos), A-01 (gastos e IVA soportado duplicados), A-02 (beneficio y stock falsos tras una rectificativa), A-04 (margen REBU con IVA deducible), M-03 (resultado anual por caja).

## 5. Inconsistencias contables y fiscales (pendiente de validación profesional)
La app calcula el IVA REBU por coche: `(venta − compra) × 21 / 121`, solo si el margen es positivo, con la compra a su precio total y **sin** sumar las reparaciones. Es el método que el README describe y la ficha del coche lo aplica bien. Estos puntos deben confirmarse con un asesor fiscal, porque dependen de la interpretación de la normativa:
1. Que las reparaciones y gastos no forman parte del precio de compra para el margen REBU.
2. Qué hacer si la compra tiene IVA deducido (A-04): si el coche puede venderse en REBU o no.
3. Cómo imputar una rectificativa de una venta REBU (C-03) y una venta en varias facturas.
4. Que los márgenes negativos no compensan otros (método de margen individual, no global).
5. Criterio del «Resultado»: caja frente a devengo y variación de existencias (M-03).
6. Las compras a particulares no tienen IVA soportado. La app no contempla ningún impuesto de la compra a particular (ITP o su exención para revendedores): no lo invento, debe confirmarlo el gestor.

Además, la app distingue bien **facturación** (Facturas emitidas: base, IVA y total), **beneficio económico** (ficha del coche) y **liquidación de IVA** (Resumen), pero el «Resultado» del Resumen no es ninguno de los dos primeros (M-03), y ninguna pantalla lo dice.

## 6. Errores que pueden provocar pérdidas de datos
C-06, C-07, C-08, C-09 (sincronización y restauración), A-05 (dos pestañas), A-07 (límite de espacio), A-12 (iPhone), M-01 y M-02 (formularios), M-04 (desglose de IVA), M-11 (restauración a medias).

## 7. Problemas de sincronización
C-06, C-07, C-08, C-09, A-05, A-06, A-13, M-01, B-06, B-07. **Hoy la nube está desactivada** (`config.js` vacío), así que no afectan a la versión publicada; deben corregirse antes de activarla. Bien resuelto: hora del servidor, borrados marcados (no físicos), cola que sobrevive a cerrar la app, reintento al volver la conexión, aviso antes de cerrar sesión con cambios sin subir.

## 8. Problemas de interfaz
M-02, M-06, M-08, A-11, A-13, B-03, B-09 y R-02. Comprobado en Chromium: navegación inferior en móvil sin desbordes, teclado numérico (`inputmode="decimal"`) en importes, estados vacíos con instrucciones claras, confirmación antes de borrar, mensajes de error comprensibles.

## 9. Problemas de rendimiento

| Datos ficticios | Carga de Emitidas | Guardar 1 factura | Resumen anual (cálculo) | Pestaña Coches (cálculo) |
|---|---|---|---|---|
| 100 coches · 1.000 facturas | 0,14 s | 0,09 s | 5 ms | 2 ms |
| 1.000 coches · 10.000 facturas | 0,75 s | 0,59 s | 0,23 s | 0,09 s |
| 1.000 coches · 50.000 facturas | no caben (A-07) | — | 8,2 s | 0,58 s |

Sincronización inicial: 1.000 facturas 1,3 s · 3.000 8,4 s · 6.000 29 s (A-06).

## 10. Resultado de las pruebas ejecutadas
- **Pruebas existentes** (`npm test`): 18 superadas, 1 pendiente (TODO `10.000`) que sigue fallando. No había ninguna omitida.
- **Nuevas pruebas de cálculo** (`node --test auditoria/pruebas/`): 28, de las que **13 fallan** por errores reales (C-01 ×6, C-02, C-03 ×2, C-04 ×2, C-05, B-01). Ninguna expectativa se ha ajustado para que pase.
- **Navegador** (`auditoria/navegador/flujos.mjs`, `pantalla-copias.mjs`, `pwa.mjs`): importes tecleados, justificante PDF, Escape y Atrás, borrado de coche vendido, duplicados, doble pulsación, CSV, pantallas de móvil, tablet y ordenador, copia y restauración, JSON corrupto, XSS, actualización de la PWA.
- **Nube con servidor falso** (`auditoria/navegador/nube.mjs`): 9 escenarios (dos dispositivos, conflictos, borrado y edición, dos pestañas, sesión caducada y cambio de cuenta, elección de datos, restauración, volumen).
- **Rendimiento** (`rendimiento-calculos.mjs`, `rendimiento.mjs`, `rendimiento2.mjs`).
- Sin cobertura de pruebas en la app hoy: formularios, copia y restauración, CSV, justificante, sincronización, importación, PWA.

Cómo repetirlas: ver `auditoria/LEEME.md`.

## 11. Aspectos que no he podido comprobar
- **Supabase real**: no existe proyecto todavía. La sincronización se ha probado con un servidor falso que imita la tabla y su hora de servidor; las reglas RLS solo se han revisado leyendo el código.
- **Móviles reales** (Android e iOS), instalación de la PWA, teclado numérico real, comportamiento de Safari (A-12).
- **Importación desde Google Drive y lectura automática de facturas**: solo funcionan dentro de claude.ai; revisadas por código.
- **Lectura de PDF de varias páginas y escaneados**: depende de esa lectura automática.
- **Apertura del CSV en Excel**: comprobado el formato del archivo, no la apertura en Excel.
- **Lectores de pantalla** y contraste en modo oscuro.
- **Criterios fiscales**: ver sección 5.

## 12. Plan de corrección por orden de prioridad
1. **Copia de seguridad del repositorio y de los datos** antes de tocar nada (etapa 2).
2. **C-01** lectura de importes (pequeño y de mucho impacto), con aviso del importe interpretado.
3. **C-05, C-03, C-04, A-02**: IVA REBU coherente entre ficha y Resumen, avisos de ventas sin coche o sin compra, rectificativas, borrados que quitan el enlace.
4. **C-02 y M-03**: compras a particulares y gastos sin factura en el Resumen y explicación de cada cifra.
5. **C-10, A-01, M-06**: avisos de compra doble, factura recibida y matrícula repetidas.
6. **A-09** escapar fechas y validar al restaurar e importar; **A-11** nombres en el justificante.
7. **R-01 y C-09**: copia automática antes de restaurar.
8. Antes de activar la nube: **C-07, C-08, A-13, A-05, M-01, C-06, A-06** (por este orden: de menor a mayor riesgo de cambio).
9. **A-08** versión en los archivos JavaScript.
10. Medios y bajos restantes; validar con el gestor la sección 5.

## 13. Valoración para uso profesional
- **Registro diario en un solo dispositivo, con copias frecuentes**: utilizable con cuidado, siempre que los importes se escriban con coma decimal (`10.000,00`) o sin puntos (`10000`), y revisando cada importe guardado.
- **Cifras de IVA y resultado para presentar impuestos**: **no fiable todavía**. Hay errores demostrados en el IVA REBU y en el resultado (C-02 a C-05).
- **Varios dispositivos con la nube**: **no está lista**; hay caminos demostrados de pérdida y mezcla de datos (C-06 a C-09).
- Con las correcciones de los puntos 2 a 7 del plan, que son acotadas y no cambian el diseño ni la tecnología, la app quedaría en buen estado para el uso de una compraventa pequeña en un solo dispositivo.

---

## 14. Estado tras la etapa 2 (correcciones, 18/12/2026)

Copia de seguridad previa: `copia_codigo_antes_etapa2_2026-12-18.zip` en Archivos del proyecto (carpeta `auditoria/`), con el código de `main` (commit `f219fc6`) tal como estaba antes de corregir.

Verificado con las 57 pruebas de `npm test` (incluye `pruebas/auditoria.test.mjs`) y repitiendo los escenarios de `auditoria/navegador/`.

| ID | Estado | Qué se ha hecho |
|---|---|---|
| C-01 | ✅ Corregido y verificado | `10.000`, `1.234.567`, `120.000 km`, `−500` y `1,234.56` se leen bien. El justificante sale con 10.000,00 € y 120.000 km. |
| C-02 | ✅ Corregido y verificado | El Resumen resta compras a particulares y gastos sin factura, en la fecha de compra del coche. Caso 2: resultado 1.152,89 €. También en el CSV. |
| C-03 | ✅ Corregido y verificado | El IVA REBU del coche se reparte entre sus facturas de venta por fecha: varias ventas y rectificativas cuadran con la ficha. *Criterio pendiente de validar con el gestor.* |
| C-04 | ✅ Corregido y verificado | No se puede borrar un coche con ventas. Al borrar uno sin ventas se quita el enlace de sus facturas. Borrar la compra de un coche vendido avisa del efecto. |
| C-05 | ✅ Corregido y verificado | Sin compra no se calcula el IVA REBU, y el Resumen avisa en rojo de ventas REBU sin coche o sin compra. Guardar una venta REBU así pide confirmación. |
| C-06 | ✅ Corregido y verificado (servidor falso) | Antes de subir se comprueba si otro dispositivo cambió el registro. Si es así, se queda la versión de la nube y la del dispositivo se guarda para descargarla. Un borrado ya no elimina una edición posterior. |
| C-07 | ✅ Corregido y verificado (servidor falso) | «Usar solo los de la cuenta» vacía la cola y descarga antes una copia. |
| C-08 | ✅ Corregido y verificado (servidor falso) | Los datos de otra cuenta no se pueden juntar: se ofrece volver a esa cuenta (y subir sus cambios) o descargar copia y vaciar. |
| C-09 | ✅ Corregido y verificado | Restaurar descarga antes una copia, avisa de que afecta a todos los dispositivos y guarda primero y borra después. |
| C-10 | ✅ Corregido | El justificante sustituye la compra apuntada a mano y pide confirmación si ya hay factura de compra. La compra provisional del inventario se quita al registrar la factura de compra. La ficha y el Resumen avisan de coches con dos compras. Además, editar un coche ya no borra la marca del justificante. |
| A-01 | ✅ Corregido y verificado | Aviso de factura recibida repetida (mismo NIF y número) mientras se escribe y al guardar. |
| A-02 | ✅ Corregido y verificado | Un coche con venta anulada por rectificativa vuelve a stock. |
| A-03 | ✅ Corregido y verificado | Ajustes → «Trimestres ya presentados»: cambiar o borrar datos de esos trimestres pide confirmación. |
| A-04 | ✅ Aviso añadido | Avisa al vender en REBU un coche comprado con IVA deducible. *Pendiente de validar con el gestor.* |
| A-05 | ✅ Corregido y verificado (servidor falso) | La cola de cambios se relee del almacenamiento: dos pestañas ya no se pisan. |
| A-06 | ✅ Corregido y verificado | Los avisos se agrupan y las listas se guardan en memoria: 6.000 facturas se descargan en 1,5 s (antes 29 s). |
| A-07 | 🟡 Mejorado | Si no queda espacio, la sincronización lo dice en lugar de callar. El límite de unos 17.000 registros sigue (sería pasar a IndexedDB, un cambio mayor que no he hecho). |
| A-08 | ✅ Corregido y verificado | `config.js`, `local-store.js` y `cloud-sync.js` se piden primero a la red: la página nueva ya no se ejecuta con JavaScript antiguo. |
| A-09 | ✅ Corregido y verificado | Fechas escapadas; las copias e importaciones con fechas no válidas se rechazan. |
| A-10 | ✅ Corregido (no probado: solo claude.ai) | Facturas importadas sin fecha válida se marcan para registrar a mano; «Cerrar» detiene la importación; se leen hasta 10 páginas. La búsqueda de carpetas por nombre no se ha cambiado. |
| A-11 | ✅ Corregido y verificado | Letras no occidentales se transliteran (Łukasz Шевченко → Lukasz Shevchenko) y se avisa antes de descargar. |
| A-12 | ✅ Aviso añadido | En iPhone, la tarjeta de instalar explica que hay que instalarla antes de empezar. No probado en un iPhone real. |
| A-13 | ✅ Corregido y verificado (servidor falso) | Arriba se ve «Sesión caducada · N sin subir» y Ajustes propone volver a entrar con el mismo email. |
| M-01 | ✅ Corregido y verificado | Lo que ya se tiene no se vuelve a aplicar ni a repintar. |
| M-02 | ✅ Corregido y verificado | ✕, Escape y Atrás preguntan si hay cambios sin guardar. Atrás cierra el formulario. |
| M-03 | ✅ Explicado en pantalla | Coches y Resumen explican qué mide cada cifra; «Vendidos este año» usa la fecha de la última venta. *Criterio contable pendiente de validar.* |
| M-04 | ✅ Corregido | Las facturas importadas conservan sus líneas y tipos de IVA si no se tocan los importes, y avisan si se van a perder. |
| M-05 | ✅ Corregido y verificado | Copias con datos no válidos se rechazan; una copia sin datos del negocio mantiene los actuales. |
| M-06 | ✅ Corregido y verificado | Aviso de matrícula repetida (ignora espacios y guiones). |
| M-07 | ✅ Corregido y verificado | Celdas que empiezan por `= + - @` se protegen; el CSV incluye tipo de IVA, IVA REBU por venta, compras y gastos sin factura y avisos. Se llama `Resumen_AAAA.csv`. |
| M-08 | ✅ Corregido y verificado | Tablas con desplazamiento dentro de su tarjeta y cifras grandes que caben. |
| M-09 | 🟡 Mejorado | Guardar ya no relee el almacenamiento. Con miles de facturas en un año, pintar la tabla entera sigue costando unos 0,6 s; la solución sería paginar la lista (cambio de diseño, no hecho). |
| M-10 | ✅ Corregido y verificado | Índice de facturas por coche: Resumen anual con 10.000 facturas en 10 ms. |
| M-11 | ✅ Corregido | Ver C-09. |
| M-12 | 🟡 Parcial | La tipografía va incluida en la app (ya no se pide a Google). El dominio compartido de GitHub Pages y el DNI sin cifrar en las copias siguen igual: requieren un dominio propio y una decisión sobre cifrado. |
| B-01 | ✅ Corregido y verificado | 1,005 → 1,01. |
| B-02 | ✅ Parcial | Quitados `nextNum` y `DEFAULT_NEXT`. La duplicación entre facturas emitidas y recibidas se mantiene para no arriesgar. |
| B-03 | ✅ Corregido | Filas abribles con teclado (Tab + Intro) y foco en el formulario al abrirlo. |
| B-04 | ✅ Corregido y verificado | `2026-001` y `2026-0001` se consideran el mismo número. |
| B-05 | ✅ Corregido | «Última copia» solo se apunta si la descarga funcionó. |
| B-06 | ✅ Corregido | Los cambios hechos durante una sincronización se suben al terminar. |
| B-07 | ✅ Corregido | La descarga por páginas ya no puede saltarse filas con la misma hora. |
| B-08 | ✅ Corregido | Días en stock con fechas locales. |
| B-09 | 🟡 Parcial | Renombrado el CSV. El nombre de la app («Gestión Compraventa» frente a carInvent) y la palabra «Prototipo» no se han tocado: es una decisión de marca. |
| R-01 | ✅ Hecho | Copia automática antes de restaurar, de «Usar solo los de la cuenta» y de cerrar sesión con cambios sin subir. |
| R-03 | ✅ Hecho | Avisos en el Resumen. |
| R-04 | ✅ Hecho | Las pruebas de la auditoría están en `npm test`. |
| R-02, R-05 | ⏸ No hecho | Buscador y versión de formato de datos: mejoras opcionales. |

**Sin probar todavía**: Supabase real (la sincronización se ha probado con un servidor falso), móviles reales, importación desde Drive.
