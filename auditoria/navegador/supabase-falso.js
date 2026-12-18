// Sustituto de supabase-js SOLO para pruebas locales: no conecta con ningún servicio real.
// Cada llamada a la "nube" va a window.__srv, un servidor en memoria compartido por los
// "dispositivos" (contextos del navegador) de la prueba.
(() => {
  const call = (op, a) => window.__srv(op, a);
  let session = JSON.parse(localStorage.getItem('fake-session') || 'null');
  const authL = [];
  window.__fakeAuthEmit = ev => { if (ev === 'SIGNED_OUT') { session = null; localStorage.removeItem('fake-session'); } authL.forEach(f => f(ev, session)); };
  function builder() {
    const st = { filters: [], order: null, limit: null, head: false, count: null };
    const b = {
      select(cols, opt) { st.cols = cols; if (opt) { st.head = !!opt.head; st.count = opt.count; } return b; },
      upsert(rows) { const a = { user: session && session.user.id, rows }; return { select() { return call('upsert', a); }, then(res, rej) { return call('upsert', a).then(res, rej); } }; },
      order(c, o) { st.order = [c, o.ascending]; return b; }, limit(n) { st.limit = n; return b; },
      gt(c, v) { st.filters.push(['gt', c, v]); return b; }, gte(c, v) { st.filters.push(['gte', c, v]); return b; }, in(c, v) { st.filters.push(['in', c, v]); return b; }, eq(c, v) { st.filters.push(['eq', c, v]); return b; },
      then(res, rej) { return call('select', { user: session && session.user.id, st }).then(res, rej); },
    };
    return b;
  }
  window.supabase = { createClient() { return {
    auth: {
      getSession: async () => ({ data: { session } }),
      onAuthStateChange(f) { authL.push(f); return { data: { subscription: { unsubscribe() {} } } }; },
      signInWithOtp: async () => ({ error: null }),
      verifyOtp: async ({ email }) => { const user = { id: 'uid-' + email, email }; session = { user }; localStorage.setItem('fake-session', JSON.stringify(session)); return { data: { user, session }, error: null }; },
      signOut: async () => { session = null; localStorage.removeItem('fake-session'); return { error: null }; },
    },
    from: () => builder(),
  }; } };
})();
