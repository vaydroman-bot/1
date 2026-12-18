// Carga el bloque de cálculos de web/index.html (sin modificarlo) y expone más funciones
// que el cargador original, para la auditoría.
import fs from 'node:fs';
import vm from 'node:vm';
const RUTA = new URL('../../web/index.html', import.meta.url);
export function cargar() {
  const html = fs.readFileSync(RUTA, 'utf8');
  const a = html.indexOf('{\nconst $='), b = html.indexOf('function viewRes(){', a);
  const codigo = html.slice(a + 1, b) + '\n;globalThis.__app={num,r2,eur,fdate,qOf,inF,lineTot,calcEmi,costeRec,coche,resumen,nextNum,S};';
  const nada = () => {};
  const el = { style: {}, classList: { add: nada, remove: nada, toggle: nada } };
  const sb = { console, Intl, Math, Date, JSON, crypto: globalThis.crypto, setTimeout, clearTimeout, addEventListener: nada,
    document: { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: () => el, addEventListener: nada, body: el, documentElement: el },
    location: { hash: '', href: 'http://localhost/' }, localStorage: { getItem: () => null, setItem: nada, removeItem: nada }, navigator: {}, claude: { standalone: true } };
  sb.window = sb; sb.self = sb; vm.createContext(sb); vm.runInContext(codigo, sb);
  return sb.__app;
}
