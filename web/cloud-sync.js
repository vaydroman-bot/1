/*
 * Sincronización con la nube (Supabase).
 *
 * La app sigue trabajando siempre con los datos del dispositivo (local-store.js),
 * así funciona igual sin conexión. Este módulo:
 *  - apunta cada cambio hecho en el dispositivo en una cola y la sube a la nube;
 *  - trae lo que han cambiado los demás dispositivos;
 *  - gestiona la cuenta: entrar con un código enviado por email y cerrar sesión.
 *
 * Si config.js no tiene los datos del proyecto de Supabase, no hace nada y la app
 * funciona como antes, solo en el dispositivo.
 */
(() => {
  const cfg = window.GC_CONFIG || {};
  const local = window.claude && window.claude.local;
  const off = { available: false };
  if (!cfg.supabaseUrl || !cfg.supabaseKey || !local || !window.supabase) { window.gcCloud = off; return; }

  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'gc-auth' },
  });

  const K = { outbox: 'gc-sync:outbox', cursor: 'gc-sync:cursor', user: 'gc-sync:user', email: 'gc-sync:email', last: 'gc-sync:last', ver: 'gc-sync:ver', conf: 'gc-sync:conflictos' };
  const TABLE = 'documentos';
  const OVERLAP_MS = 2 * 60 * 1000; // se vuelve a pedir un margen hacia atrás por si un cambio llegó tarde
  const PAGE = 500;

  // ---------- rutas de la app <-> filas de la tabla ----------
  const toRow = path => {
    let m = /^data\/users\/[^/]+\/ajustes$/.exec(path);
    if (m) return { lista: 'ajustes', id: 'ajustes' };
    m = /^data\/users\/[^/]+\/lists\/(emitidas|recibidas|coches)\/([^/]+)$/.exec(path);
    return m ? { lista: m[1], id: m[2] } : null;
  };
  const toPath = (lista, id) => lista === 'ajustes' ? 'data/users/local/ajustes' : 'data/users/local/lists/' + lista + '/' + id;
  const rowKey = r => r.lista + '/' + r.id;

  // ---------- estado guardado en el dispositivo ----------
  const listeners = new Set();
  const state = { available: true, user: null, status: 'signedout', lastSync: null, error: '', pending: 0, needsChoice: null, expired: null, conflicts: 0 };
  const getJ = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } };
  // Si no queda espacio, no se calla: se avisa, porque un cambio sin apuntar en la cola no se subiría nunca
  const setJ = (k, v) => {
    try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; }
    catch (_) { state.status = 'error'; state.error = 'No queda espacio en el navegador: los cambios pueden no subirse a la nube. Descarga una copia y libera espacio.'; emit(); return false; }
  };
  // La cola se relee siempre del almacenamiento: así dos pestañas abiertas no se pisan los cambios pendientes
  const readOutbox = () => getJ(K.outbox, {});
  let ver = getJ(K.ver, {}); // "lista/id" -> hora de la nube de la última versión conocida
  state.lastSync = getJ(K.last, null);
  state.conflicts = getJ(K.conf, []).length;
  function emit() {
    state.pending = Object.keys(readOutbox()).length;
    for (const fn of listeners) { try { fn({ ...state }); } catch (_) {} }
  }
  const setStatus = (status, error) => { state.status = status; state.error = error || ''; emit(); };

  // ---------- cola de cambios ----------
  local.onWrite(path => {
    const r = toRow(path);
    if (!r) return;
    const ob = readOutbox();
    ob[rowKey(r)] = Math.max(0, ...Object.values(ob)) + 1 + Math.random(); // único aunque escriban dos pestañas
    setJ(K.outbox, ob);
    emit();
    schedule(1500);
  });
  addEventListener('storage', e => { if (e.key === K.outbox) emit(); if (e.key === K.ver) ver = getJ(K.ver, {}); });

  let timer = null, running = null, again = false;
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(() => sync().catch(() => {}), ms); }

  function guardarConflicto(k, local, remoto) {
    const l = getJ(K.conf, []);
    l.push({ registro: k, fecha: new Date().toISOString(), version_de_este_dispositivo: local === undefined ? '(borrado en este dispositivo)' : local, version_que_queda: remoto ? (remoto.borrado ? '(borrado en otro dispositivo)' : remoto.datos) : null });
    setJ(K.conf, l); state.conflicts = l.length;
  }

  async function push() {
    const ob = readOutbox();
    const keys = Object.keys(ob);
    for (let i = 0; i < keys.length; i += PAGE) {
      const part = keys.slice(i, i + PAGE);
      // Antes de subir se mira si otro dispositivo cambió esos registros desde la última versión que vimos aquí.
      // Si es así, hay conflicto: se queda la versión de la nube y la de este dispositivo se guarda aparte.
      const remotas = new Map();
      const porLista = {};
      for (const k of part) { const [lista, ...rest] = k.split('/'); (porLista[lista] = porLista[lista] || []).push(rest.join('/')); }
      for (const lista in porLista) {
        const ids = porLista[lista];
        for (let j = 0; j < ids.length; j += 100) {
          const { data, error } = await sb.from(TABLE).select('lista,id,datos,borrado,actualizado').eq('lista', lista).in('id', ids.slice(j, j + 100));
          if (error) throw error;
          for (const r of data || []) remotas.set(rowKey(r), r);
        }
      }
      const sent = {}, rows = [], conflictos = [];
      for (const k of part) {
        const [lista, ...rest] = k.split('/');
        const id = rest.join('/');
        const rem = remotas.get(k);
        const datos = local.read(toPath(lista, id));
        if (rem && rem.actualizado !== ver[k] && JSON.stringify(rem.borrado ? null : rem.datos) !== JSON.stringify(datos === undefined ? null : datos)) {
          conflictos.push(k); guardarConflicto(k, datos, rem); sent[k] = ob[k];
          continue;
        }
        sent[k] = ob[k];
        rows.push(datos === undefined ? { lista, id, datos: null, borrado: true } : { lista, id, datos, borrado: false });
      }
      if (rows.length) {
        const { data, error } = await sb.from(TABLE).upsert(rows, { onConflict: 'user_id,lista,id' }).select('lista,id,actualizado');
        if (error) throw error;
        for (const r of data || []) ver[rowKey(r)] = r.actualizado;
      }
      // En conflicto, se aplica ya la versión de la nube
      for (const k of conflictos) { const r = remotas.get(k); ver[k] = r.actualizado; local.apply(toPath(r.lista, r.id), r.borrado ? null : r.datos); }
      setJ(K.ver, ver);
      // Solo se quita de la cola si no ha vuelto a cambiar mientras se subía (relee por si otra pestaña escribió)
      const now = readOutbox();
      for (const k of part) if (now[k] === sent[k]) delete now[k];
      setJ(K.outbox, now);
      if (conflictos.length) emit();
    }
  }

  async function pull() {
    const cursor = getJ(K.cursor, null);
    let from = cursor ? new Date(new Date(cursor).getTime() - OVERLAP_MS).toISOString() : null;
    let newest = cursor, gte = false;
    for (;;) {
      let q = sb.from(TABLE).select('lista,id,datos,borrado,actualizado').order('actualizado', { ascending: true }).limit(PAGE);
      if (from) q = gte ? q.gte('actualizado', from) : q.gt('actualizado', from);
      const { data, error } = await q;
      if (error) throw error;
      const ob = readOutbox();
      for (const r of data) {
        const k = rowKey(r);
        if (ver[k] === r.actualizado) continue; // ya la tenemos: no se vuelve a aplicar ni a repintar
        // Si en este dispositivo hay un cambio aún sin subir, se resolverá al subirlo (detección de conflicto)
        if (!ob[k]) { local.apply(toPath(r.lista, r.id), r.borrado ? null : r.datos); ver[k] = r.actualizado; }
        if (!newest || r.actualizado > newest) newest = r.actualizado;
      }
      setJ(K.ver, ver);
      if (data.length < PAGE) break;
      const last = data[data.length - 1].actualizado;
      // Página siguiente desde la misma hora (incluida), por si hay varias filas con la misma hora en el borde
      gte = last !== from;
      from = last;
    }
    if (newest) setJ(K.cursor, newest);
  }

  async function sync() {
    if (!state.user || state.needsChoice) return;
    if (running) { again = true; return running; }
    if (!navigator.onLine) { setStatus('offline'); return; }
    setStatus('syncing');
    running = (async () => {
      try {
        await push();
        await pull();
        state.lastSync = new Date().toISOString();
        setJ(K.last, state.lastSync);
        if (state.status === 'syncing') setStatus('ok'); else emit();
      } catch (e) {
        setStatus(navigator.onLine ? 'error' : 'offline', e && e.message ? e.message : String(e));
      } finally {
        running = null;
        // Cambios hechos mientras se sincronizaba: se suben enseguida, sin esperar al siguiente minuto
        if (again || Object.keys(readOutbox()).length) { again = false; if (state.status === 'ok') schedule(1500); }
      }
    })();
    return running;
  }

  // ---------- primera sincronización en este dispositivo ----------
  const localRows = () => local.paths().map(toRow).filter(Boolean);
  async function remoteCount() {
    const { count, error } = await sb.from(TABLE).select('id', { count: 'exact', head: true }).eq('borrado', false);
    if (error) throw error;
    return count || 0;
  }

  async function startSession(user) {
    state.user = { id: user.id, email: user.email };
    state.expired = null;
    const prev = getJ(K.user, null);
    if (prev !== user.id) {
      const nLocal = localRows().length;
      if (prev && nLocal) {
        // El dispositivo tiene datos de OTRA cuenta: no se mezclan nunca
        state.needsChoice = { local: nLocal, remote: 0, otraCuenta: getJ(K.email, '') || 'otra cuenta', pendientes: Object.keys(readOutbox()).length };
        setStatus('choice'); return;
      }
      // Primera vez en este dispositivo: se decide qué hacer con lo que hay aquí
      setJ(K.cursor, null); ver = {}; setJ(K.ver, ver);
      setJ(K.outbox, {});
      let nRemote = 0;
      try { nRemote = await remoteCount(); } catch (e) { setStatus('error', e.message); return; }
      if (nLocal && nRemote) { state.needsChoice = { local: nLocal, remote: nRemote }; setStatus('choice'); return; }
      if (nLocal) queueAllLocal();
      setJ(K.user, user.id); setJ(K.email, user.email);
    }
    emit();
    await sync();
  }

  function queueAllLocal(skip) {
    const ob = readOutbox();
    let n = Math.max(0, ...Object.values(ob));
    for (const r of localRows()) if (!skip || !skip(r)) ob[rowKey(r)] = ++n;
    setJ(K.outbox, ob);
  }

  // mode: 'merge' sube lo de este dispositivo y trae lo de la nube; 'cloud' deja solo lo de la nube
  async function resolveChoice(mode) {
    if (!state.needsChoice || !state.user) return;
    if (state.needsChoice.otraCuenta && mode !== 'cloud') throw new Error('Los datos de otra cuenta no se pueden juntar con esta.');
    if (mode === 'cloud') {
      local.clear();
      setJ(K.outbox, {}); // lo que se hizo mientras se preguntaba no se sube como borrado
    } else {
      // Facturas y coches se juntan; los datos del negocio de la cuenta se respetan si ya existen
      const { data, error } = await sb.from(TABLE).select('id').eq('lista', 'ajustes').eq('borrado', false);
      if (error) throw error;
      setJ(K.outbox, {});
      queueAllLocal(data.length ? r => r.lista === 'ajustes' : null);
    }
    setJ(K.cursor, null); ver = {}; setJ(K.ver, ver);
    state.needsChoice = null;
    setJ(K.user, state.user.id); setJ(K.email, state.user.email);
    await sync();
  }
  // Salir sin decidir: se cierra la sesión y los datos del dispositivo se quedan como estaban
  async function cancelChoice() {
    await sb.auth.signOut({ scope: 'local' }).catch(() => {});
    state.user = null; state.needsChoice = null; setStatus('signedout');
    checkExpired();
  }
  function conflictos() { return getJ(K.conf, []); }
  function clearConflicts() { setJ(K.conf, null); state.conflicts = 0; emit(); }

  // ---------- cuenta ----------
  async function sendCode(email) {
    const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    if (error) throw error;
  }
  async function verifyCode(email, token) {
    const { data, error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
    if (error) throw error;
    await startSession(data.user);
  }
  // Cierra la sesión y quita los datos del dispositivo (siguen en la cuenta).
  // Con force=false no lo hace si quedan cambios sin subir.
  let saliendo = false;
  async function signOut(force) {
    if (state.user && Object.keys(readOutbox()).length) {
      try { await push(); } catch (_) {}
      if (Object.keys(readOutbox()).length && !force) return false;
    }
    saliendo = true;
    await sb.auth.signOut({ scope: 'local' }).catch(() => {});
    saliendo = false;
    local.clear();
    for (const k of Object.values(K)) setJ(k, null);
    ver = {}; state.user = null; state.needsChoice = null; state.lastSync = null; state.expired = null; state.conflicts = 0;
    setStatus('signedout');
    return true;
  }
  // Sesión caducada: los datos y los cambios pendientes se quedan y se avisa de que hay que volver a entrar
  function checkExpired() {
    const id = getJ(K.user, null);
    if (!state.user && id) { state.expired = { email: getJ(K.email, '') }; setStatus('expired'); }
  }

  // ---------- arranque ----------
  sb.auth.getSession().then(({ data }) => { if (data.session) startSession(data.session.user); else { checkExpired(); emit(); } });
  sb.auth.onAuthStateChange((ev, session) => { if (ev === 'SIGNED_OUT' && state.user && !saliendo) { state.user = null; state.needsChoice = null; checkExpired(); } });
  addEventListener('online', () => schedule(300));
  addEventListener('offline', () => state.user && setStatus('offline'));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedule(300); });
  setInterval(() => { if (document.visibilityState === 'visible') sync().catch(() => {}); }, 60 * 1000);

  window.gcCloud = {
    available: true,
    get state() { return { ...state, pending: Object.keys(readOutbox()).length }; },
    subscribe(fn) { listeners.add(fn); fn({ ...state }); return () => listeners.delete(fn); },
    sendCode, verifyCode, signOut, resolveChoice, cancelChoice, conflictos, clearConflicts,
    syncNow: () => sync(),
  };
})();
