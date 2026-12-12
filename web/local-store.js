/*
 * Modo independiente: cuando la app no se abre dentro de claude.ai,
 * sustituye los servicios de claude.ai por el almacenamiento del navegador.
 *
 * - db        → localStorage (mismas rutas y la misma API que usa index.html)
 * - user      → un único usuario local
 * - downloads → descarga normal del navegador
 * - mcp, sample (Google Drive y lectura automática) → no disponibles;
 *   la app ya lo tiene en cuenta y pide rellenar los datos a mano.
 */
(() => {
  if (typeof window.claude !== 'undefined') return; // dentro de claude.ai: no hacer nada

  const PREFIX = 'gc:';
  const LOCAL_ID = 'local';
  const docListeners = new Map(); // ruta → Set<{ok, err}>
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

  function colSnap(path) {
    const pre = key(path) + '/';
    const docs = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(pre) && !k.slice(pre.length).includes('/')) {
        docs.push(docSnap(k.slice(PREFIX.length)));
      }
    }
    return { docs: docs.filter(d => d.exists), size: docs.length, empty: !docs.length };
  }

  function notify(path) {
    for (const l of docListeners.get(path) || []) later(() => l.ok(docSnap(path)));
    const parent = parentOf(path);
    for (const l of colListeners.get(parent) || []) later(() => l.ok(colSnap(parent)));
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
          try { localStorage.setItem(key(path), JSON.stringify(obj)); }
          catch (e) { throw quotaError(e); }
          notify(path);
        },
        async delete() { localStorage.removeItem(key(path)); notify(path); },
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

  const services = { db, user, downloads };
  window.claude = {
    standalone: true,
    use(name) {
      return name in services
        ? Promise.resolve(services[name])
        : Promise.reject(Object.assign(new Error('No disponible fuera de claude.ai: ' + name), { code: 'unavailable' }));
    },
  };
})();
