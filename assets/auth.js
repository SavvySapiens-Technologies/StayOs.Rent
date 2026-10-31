// Accounts: Google sign-in through Supabase Auth when assets/config.js names a project.
// Without one, every visitor is a demo guest and data stays in this browser.
// Load after config.js and the Supabase client script.

const Store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); }
    catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch { return false; }
  },
  remove(key) {
    try { localStorage.removeItem(key); } catch {}
  },
};

const Auth = (() => {
  const cfg = window.STAYOS_CONFIG || {};
  const client = cfg.supabaseUrl && cfg.supabaseKey && window.supabase
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
    : null;

  // Signed out on the live site: browse freely, sign in to save, message, book or list
  const GUEST = { name: 'Guest', email: '', role: 'seeker', city: 'Bengaluru', guest: true };
  // Demo build (no Supabase project): one shared guest account in this browser
  const DEMO = { name: 'Guest', email: 'guest@stayos.local', role: 'seeker', city: 'Bengaluru', demo: true };
  // Role and city picked on the signup page, applied once Google sends the person back
  const PENDING = 'stayos.pendingProfile';

  let user = client ? { ...GUEST } : { ...DEMO };

  const ready = (async () => {
    if (!client) return user;
    const { data: { session } } = await client.auth.getSession();
    if (!session) return user;
    const u = session.user, meta = u.user_metadata || {};
    const email = (u.email || '').toLowerCase();
    let { data: p } = await client.from('profiles').select('name, role, city, avatar_url').eq('id', u.id).maybeSingle();
    const pending = Store.get(PENDING, null);
    if (pending) {
      Store.remove(PENDING);
      const patch = { role: pending.role, city: pending.city };
      const { error } = await client.from('profiles').update(patch).eq('id', u.id);
      if (!error) p = { ...p, ...patch };
    }
    user = {
      id: u.id,
      email,
      name: p?.name || meta.full_name || meta.name || email.split('@')[0],
      role: p?.role || 'seeker',
      city: p?.city || 'Bengaluru',
      avatar: p?.avatar_url || meta.avatar_url || '',
    };
    return user;
  })().catch(e => { console.error('Sign-in check failed', e); return user; });

  const current = () => user;
  const isGuest = () => !!user.guest;

  // Only allow redirects back to our own pages.
  function safeNext(next) {
    return next && /^(dashboard|index)\.html(\?[\w=&%.+-]*)?$/.test(next) ? next : null;
  }

  async function signInWithGoogle(next, profile) {
    if (!client) throw new Error('Sign-in isn’t switched on yet: add the Supabase project to assets/config.js.');
    if (profile) Store.set(PENDING, profile);
    const redirectTo = new URL(safeNext(next) || 'dashboard.html', location.href).href;
    const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, queryParams: { prompt: 'select_account' } } });
    if (error) { Store.remove(PENDING); throw error; }
  }

  async function logout() {
    if (client) await client.auth.signOut();
    user = client ? { ...GUEST } : { ...DEMO };
  }

  // Sends a signed-out visitor to log in, remembering where they were.
  function promptSignIn() {
    const here = location.pathname.split('/').pop() + location.search;
    location.href = 'login.html' + (safeNext(here) ? '?next=' + encodeURIComponent(here) : '');
  }

  return { client, configured: !!client, ready, current, isGuest, safeNext, signInWithGoogle, logout, promptSignIn };
})();
