// Carga las funciones de cálculo de web/index.html sin abrir un navegador.
// Toma el JavaScript principal de la página desde su primera línea hasta
// `function viewRes(){` (ahí ya están definidos todos los cálculos) y lo
// ejecuta en un entorno mínimo que imita lo justo del navegador.
import fs from 'node:fs';
import vm from 'node:vm';

const RUTA = new URL('../web/index.html', import.meta.url);
const INICIO = '{\nconst $=';
const FIN = 'function viewRes(){';

export function cargarApp() {
  const html = fs.readFileSync(RUTA, 'utf8');
  const a = html.indexOf(INICIO);
  const b = html.indexOf(FIN, a);
  if (a < 0 || b < 0) {
    throw new Error('No se encuentra el bloque de cálculos en web/index.html (buscaba «' + INICIO.trim() + '» y «' + FIN + '»).');
  }
  const codigo = html.slice(a + 1, b) +
    '\n;globalThis.__app={num,r2,eur,fdate,okFecha,qOf,inF,normN,lineTot,calcEmi,costeRec,coche,resumen,rebuPorFactura,S};';

  const nada = () => {};
  const elemento = { style: {}, classList: { add: nada, remove: nada, toggle: nada } };
  const sandbox = {
    console, Intl, Math, Date, JSON, crypto: globalThis.crypto,
    setTimeout, clearTimeout,
    addEventListener: nada,
    document: { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: () => elemento, addEventListener: nada, body: elemento, documentElement: elemento },
    location: { hash: '', href: 'http://localhost/' },
    localStorage: { getItem: () => null, setItem: nada, removeItem: nada },
    navigator: {},
    claude: { standalone: true },
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(codigo, sandbox, { filename: 'web/index.html' });
  return sandbox.__app;
}
