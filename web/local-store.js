/*
 * Modo independiente: cuando la app no se abre dentro de claude.ai,
 * sustituye los servicios de claude.ai por el almacenamiento del navegador.
 *
 * - db        → localStorage (mismas rutas y la misma API que usa index.html)
 * - user      → un único usuario local
 * - downloads → descarga normal del navegador
 * - mcp, sample (Google Drive y lectura automática) → no disponibles;
 *   la app ya lo tiene en cuenta y pide rellenar los datos a mano.
 *
 * window.claude.local expone lo que necesita cloud-sync.js para sincronizar
 * con la nube: avisa de cada cambio y aplica los que llegan de otros dispositivos.
 */
(() => {
  if (typeof window.claude !== 'undefined') return; // dentro de claude.ai: no hacer nada

  const PREFIX = 'gc:';
  const LOCAL_ID = 'local';
  const docListeners = new Map(); // ruta → Set<{ok, err}>
  const writeHooks = new Set();   // fn(ruta, valor | null) en cada cambio hecho en este dispositivo
  const colListeners = new Map(); // ruta → Set<{ok, err}>

  const key = path => PREFIX + path;
  const parentOf = path => path.slice(0, path.lastIndexOf('/'));
  const later = fn => setTimeout(fn, 0);

  function readDoc(path) {
    const raw = localStorage.getItem(key(path));
    if (raw == null) return undefined;
    try { return JSON.parse(raw); } catch (_) { return undefined; }
  }

  function docSnap(path) {
    const v = readDoc(path);
    return { id: path.slice(path.lastIndexOf('/') + 1), exists: v !== undefined, data: () => v };
  }

  // Copia en memoria de cada colección (ruta → Map id → datos), para no releer y analizar
  // todo el almacenamiento en cada cambio. Se invalida si otra pestaña cambia los datos.
  const cache = new Map();
  function colMap(path) {
    let m = cache.get(path);
    if (m) return m;
    m = new Map();
    const pre = key(path) + '/';
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(pre) && !k.slice(pre.length).includes('/')) {
        const v = readDoc(k.slice(PREFIX.length));
        if (v !== undefined) m.set(k.slice(pre.length), v);
      }
    }
    cache.set(path, m);
    return m;
  }
  function cacheSet(path, val) {
    const m = cache.get(parentOf(path));
    if (!m) return;
    const id = path.slice(path.lastIndexOf('/') + 1);
    if (val == null) m.delete(id); else m.set(id, val);
  }

  function colSnap(path) {
    const docs = [];
    for (const [id, v] of colMap(path)) docs.push({ id, exists: true, data: () => v });
    return { docs, size: docs.length, empty: !docs.length };
  }

  // Los avisos se agrupan: muchos cambios seguidos (sincronización, restaurar copia) = un solo repintado
  const pendDocs = new Set(), pendCols = new Set();
  let flushTimer = null;
  function flush() {
    flushTimer = null;
    const docs = [...pendDocs], cols = [...pendCols];
    pendDocs.clear(); pendCols.clear();
    for (const p of docs) for (const l of docListeners.get(p) || []) { try { l.ok(docSnap(p)); } catch (e) { l.err(e); } }
    for (const p of cols) { const snap = colSnap(p); for (const l of colListeners.get(p) || []) { try { l.ok(snap); } catch (e) { l.err(e); } } }
  }
  function notify(path) {
    if (docListeners.has(path)) pendDocs.add(path);
    const parent = parentOf(path);
    if (colListeners.has(parent)) pendCols.add(parent);
    if (!flushTimer) flushTimer = setTimeout(flush, 0);
  }

  function listen(map, path, snap, ok, err) {
    const l = { ok, err: err || (() => {}) };
    if (!map.has(path)) map.set(path, new Set());
    map.get(path).add(l);
    later(() => { try { ok(snap(path)); } catch (e) { l.err(e); } });
    return () => map.get(path)?.delete(l);
  }

  function quotaError(e) {
    const err = new Error('No queda espacio en el navegador para guardar más datos. Descarga una copia y libera espacio.');
    err.cause = e;
    return err;
  }

  const db = {
    doc(path) {
      return {
        async get() { return docSnap(path); },
        async set(obj) {
          const val = JSON.parse(JSON.stringify(obj));
          try { localStorage.setItem(key(path), JSON.stringify(val)); }
          catch (e) { throw quotaError(e); }
          cacheSet(path, val);
          notify(path);
          for (const h of writeHooks) { try { h(path, val); } catch (_) {} }
        },
        async delete() {
          localStorage.removeItem(key(path));
          cacheSet(path, null);
          notify(path);
          for (const h of writeHooks) { try { h(path, null); } catch (_) {} }
        },
        onSnapshot(ok, err) { return listen(docListeners, path, docSnap, ok, err); },
      };
    },
    collection(path) {
      return {
        async get() { return colSnap(path); },
        onSnapshot(ok, err) { return listen(colListeners, path, colSnap, ok, err); },
      };
    },
  };

  // Cambios hechos en otra pestaña del mismo navegador
  addEventListener('storage', e => {
    cache.clear();
    if (e.key === null) {
      for (const p of docListeners.keys()) notify(p);
      for (const p of colListeners.keys()) for (const l of colListeners.get(p)) later(() => l.ok(colSnap(p)));
    } else if (e.key.startsWith(PREFIX)) {
      notify(e.key.slice(PREFIX.length));
    }
  });

  const user = {
    async id() { return LOCAL_ID; },
    async isOwner() { return true; },
  };

  const downloads = {
    async save({ filename, data }) {
      const blob = data instanceof Blob ? data : new Blob([data]);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    },
  };

  // Para la sincronización con la nube
  const local = {
    onWrite(fn) { writeHooks.add(fn); return () => writeHooks.delete(fn); },
    read: readDoc,
    // Cambio llegado de la nube: se guarda y se avisa a la app, sin volver a subirlo
    apply(path, value) {
      if (value == null) localStorage.removeItem(key(path));
      else {
        try { localStorage.setItem(key(path), JSON.stringify(value)); }
        catch (e) { throw quotaError(e); }
      }
      cacheSet(path, value == null ? null : JSON.parse(JSON.stringify(value)));
      notify(path);
    },
    paths() {
      const out = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(PREFIX)) out.push(k.slice(PREFIX.length));
      }
      return out;
    },
    clear() { for (const p of local.paths()) local.apply(p, null); },
  };

  const services = { db, user, downloads };
  window.claude = {
    standalone: true,
    local,
    use(name) {
      return name in services
        ? Promise.resolve(services[name])
        : Promise.reject(Object.assign(new Error('No disponible fuera de claude.ai: ' + name), { code: 'unavailable' }));
    },
  };
})();
