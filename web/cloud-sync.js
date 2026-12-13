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

  const K = { outbox: 'gc-sync:outbox', cursor: 'gc-sync:cursor', user: 'gc-sync:user', last: 'gc-sync:last' };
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
  const getJ = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } };
  const setJ = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  let outbox = getJ(K.outbox, {}); // "lista/id" -> número de cambio
  let seq = Object.values(outbox).reduce((a, b) => Math.max(a, b), 0);

  // ---------- estado visible para la app ----------
  const listeners = new Set();
  const state = { available: true, user: null, status: 'signedout', lastSync: getJ(K.last, null), error: '', pending: Object.keys(outbox).length, needsChoice: null };
  const emit = () => { state.pending = Object.keys(outbox).length; for (const fn of listeners) { try { fn({ ...state }); } catch (_) {} } };
  const setStatus = (status, error) => { state.status = status; state.error = error || ''; emit(); };

  // ---------- cola de cambios ----------
  local.onWrite(path => {
    const r = toRow(path);
    if (!r) return;
    outbox[rowKey(r)] = ++seq;
    setJ(K.outbox, outbox);
    emit();
    schedule(1500);
  });

  let timer = null, running = null;
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(() => sync().catch(() => {}), ms); }

  async function push() {
    const keys = Object.keys(outbox);
    for (let i = 0; i < keys.length; i += PAGE) {
      const part = keys.slice(i, i + PAGE);
      const sent = {};
      const rows = part.map(k => {
        sent[k] = outbox[k];
        const [lista, ...rest] = k.split('/');
        const id = rest.join('/');
        const datos = local.read(toPath(lista, id));
        return datos === undefined ? { lista, id, datos: null, borrado: true } : { lista, id, datos, borrado: false };
      });
      const { error } = await sb.from(TABLE).upsert(rows, { onConflict: 'user_id,lista,id' });
      if (error) throw error;
      // Solo se quita de la cola si no ha vuelto a cambiar mientras se subía
      for (const k of part) if (outbox[k] === sent[k]) delete outbox[k];
      setJ(K.outbox, outbox);
    }
  }

  async function pull() {
    let cursor = getJ(K.cursor, null);
    let from = cursor ? new Date(new Date(cursor).getTime() - OVERLAP_MS).toISOString() : null;
    let newest = cursor;
    for (;;) {
      let q = sb.from(TABLE).select('lista,id,datos,borrado,actualizado').order('actualizado', { ascending: true }).limit(PAGE);
      if (from) q = q.gt('actualizado', from);
      const { data, error } = await q;
      if (error) throw error;
      for (const r of data) {
        // Si en este dispositivo hay un cambio aún sin subir, gana el del dispositivo
        if (!outbox[rowKey(r)]) local.apply(toPath(r.lista, r.id), r.borrado ? null : r.datos);
        if (!newest || r.actualizado > newest) newest = r.actualizado;
      }
      if (data.length < PAGE) break;
      from = data[data.length - 1].actualizado;
    }
    if (newest) setJ(K.cursor, newest);
  }

  async function sync() {
    if (!state.user || state.needsChoice) return;
    if (running) return running;
    if (!navigator.onLine) { setStatus('offline'); return; }
    setStatus('syncing');
    running = (async () => {
      try {
        await push();
        await pull();
        state.lastSync = new Date().toISOString();
        setJ(K.last, state.lastSync);
        setStatus('ok');
      } catch (e) {
        setStatus(navigator.onLine ? 'error' : 'offline', e && e.message ? e.message : String(e));
      } finally { running = null; }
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
    const prev = getJ(K.user, null);
    if (prev !== user.id) {
      // Otra cuenta o primera vez en este dispositivo: se decide qué hacer con lo que hay aquí
      setJ(K.cursor, null);
      outbox = {}; setJ(K.outbox, outbox);
      const nLocal = localRows().length;
      let nRemote = 0;
      try { nRemote = await remoteCount(); } catch (e) { setStatus('error', e.message); return; }
      if (nLocal && nRemote) { state.needsChoice = { local: nLocal, remote: nRemote }; setStatus('choice'); return; }
      if (nLocal) queueAllLocal();
      setJ(K.user, user.id);
    }
    emit();
    await sync();
  }

  function queueAllLocal(skip) {
    for (const r of localRows()) if (!skip || !skip(r)) outbox[rowKey(r)] = ++seq;
    setJ(K.outbox, outbox);
  }

  // mode: 'merge' sube lo de este dispositivo y trae lo de la nube; 'cloud' deja solo lo de la nube
  async function resolveChoice(mode) {
    if (!state.needsChoice || !state.user) return;
    if (mode === 'cloud') local.clear();
    else {
      // Facturas y coches se juntan; los datos del negocio de la cuenta se respetan si ya existen
      const { data, error } = await sb.from(TABLE).select('id').eq('lista', 'ajustes').eq('borrado', false);
      if (error) throw error;
      queueAllLocal(data.length ? r => r.lista === 'ajustes' : null);
    }
    state.needsChoice = null;
    setJ(K.user, state.user.id);
    await sync();
  }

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
  async function signOut(force) {
    if (state.user && Object.keys(outbox).length) {
      try { await push(); } catch (_) {}
      if (Object.keys(outbox).length && !force) return false;
    }
    await sb.auth.signOut({ scope: 'local' }).catch(() => {});
    local.clear();
    for (const k of Object.values(K)) setJ(k, null);
    outbox = {}; state.user = null; state.needsChoice = null; state.lastSync = null;
    setStatus('signedout');
    return true;
  }

  // ---------- arranque ----------
  sb.auth.getSession().then(({ data }) => { if (data.session) startSession(data.session.user); else emit(); });
  sb.auth.onAuthStateChange((ev, session) => { if (ev === 'SIGNED_OUT' && state.user) { state.user = null; setStatus('signedout'); } });
  addEventListener('online', () => schedule(300));
  addEventListener('offline', () => state.user && setStatus('offline'));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedule(300); });
  setInterval(() => { if (document.visibilityState === 'visible') sync().catch(() => {}); }, 60 * 1000);

  window.gcCloud = {
    available: true,
    get state() { return { ...state, pending: Object.keys(outbox).length }; },
    subscribe(fn) { listeners.add(fn); fn({ ...state }); return () => listeners.delete(fn); },
    sendCode, verifyCode, signOut, resolveChoice,
    syncNow: () => sync(),
  };
})();
