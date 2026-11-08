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
  // `key` is how the app tells people apart: the account id on Supabase, the email in the demo
  const GUEST = { name: 'Guest', key: '', email: '', role: 'seeker', city: 'Bengaluru', guest: true };
  // Demo build (no Supabase project): one shared guest account in this browser
  const DEMO = { name: 'Guest', key: 'guest@stayos.local', email: 'guest@stayos.local', role: 'seeker', city: 'Bengaluru', demo: true };
  // Role and city picked on the signup page, applied once Google sends the person back
  const PENDING = 'stayos.pendingProfile';

  // The demo keeps profile edits in this browser
  const DEMO_PROFILE = 'stayos.demoProfile';
  let user = client ? { ...GUEST } : { ...DEMO, ...Store.get(DEMO_PROFILE, {}) };

  const ready = (async () => {
    if (!client) return user;
    const { data: { session } } = await client.auth.getSession();
    if (!session) return user;
    const u = session.user, meta = u.user_metadata || {};
    const email = (u.email || '').toLowerCase();
    let [{ data: p }, { data: adm }] = await Promise.all([
      client.from('profiles').select('name, role, city, avatar_url, phone, phone_verified, verified, notify_email').eq('id', u.id).maybeSingle(),
      client.from('admins').select('user_id').eq('user_id', u.id).maybeSingle(),
    ]);
    const pending = Store.get(PENDING, null);
    if (pending) {
      Store.remove(PENDING);
      // A sign-up choice applies to a new account, or when someone just chose to list a home. The default choice,
      // or one left behind by an abandoned sign-in, must never change an existing account.
      const isNew = Date.now() - new Date(u.created_at).getTime() < 15 * 60e3;
      const recent = Date.now() - (pending.at || 0) < 15 * 60e3;
      if (isNew || (recent && pending.role !== 'seeker')) {
        const patch = { role: pending.role, city: pending.city };
        const { error } = await client.from('profiles').update(patch).eq('id', u.id);
        if (!error) p = { ...p, ...patch };
      }
    }
    user = {
      id: u.id,
      key: u.id,
      email,
      name: p?.name || meta.full_name || meta.name || email.split('@')[0],
      role: p?.role || 'seeker',
      city: p?.city || 'Bengaluru',
      avatar: p?.avatar_url || meta.avatar_url || '',
      phone: p?.phone || '',
      phoneVerified: !!p?.phone_verified,
      verified: !!p?.verified,
      notifyEmail: p?.notify_email !== false,
      isAdmin: !!adm,
    };
    return user;
  })().catch(e => { console.error('Sign-in check failed', e); return user; });

  const current = () => user;
  const isGuest = () => !!user.guest;

  // Only allow redirects back to our own pages.
  // Only our own pages, as a clean path ("/dashboard?mode=list"); old "dashboard.html?..." links still pass
  function safeNext(next) {
    const m = next && String(next).match(/^\/?(dashboard|index|tenant|landlord|admin|home|about|rent(?:\/[\w-]*)?|blog(?:\/[\w-]*)?)?(?:\.html)?(\?[\w=&%.+,'()!*~-]*)?$/);
    if (!m || (!m[1] && !m[2] && next !== '/')) return null;
    return '/' + (m[1] && m[1] !== 'index' ? m[1] : '') + (m[2] || '');
  }

  // Each person's own overview: renters get the tenant view, owners and people moving out
  // get the landlord view
  const homeFor = (u = user) => (u.role === 'landlord' || u.role === 'tenant' ? '/landlord' : '/tenant');

  async function signInWithGoogle(next, profile) {
    if (!client) throw new Error('Sign-in isn’t switched on yet: add the Supabase project to assets/config.js.');
    if (profile) Store.set(PENDING, { ...profile, at: Date.now() });
    const redirectTo = new URL(safeNext(next) || (profile ? homeFor(profile) : '/tenant'), location.href).href;
    const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, queryParams: { prompt: 'select_account' } } });
    if (error) { Store.remove(PENDING); throw error; }
  }

  // ---- Google's own sign-in button, drawn on our page ----
  // Signing in through Supabase's redirect makes Google say "to continue to <project>.supabase.co".
  // Google's button signs the person in on stayos.rent itself and hands us a signed ID token,
  // which Supabase turns into the same account (same id, same data) as before.
  let gsi;
  const loadGsi = () => (gsi ||= new Promise((ok, fail) => {
    if (window.google?.accounts?.id) return ok();
    const s = Object.assign(document.createElement('script'), { src: 'https://accounts.google.com/gsi/client', async: true });
    s.onload = () => (window.google?.accounts?.id ? ok() : fail(new Error('Google sign-in didn’t start.')));
    s.onerror = () => fail(new Error('Couldn’t load Google sign-in.'));
    setTimeout(() => fail(new Error('Google sign-in took too long to load.')), 10000);
    document.head.append(s);
  }));
  // A one-time value Google signs into the token, so a stolen token can't be replayed
  async function makeNonce() {
    const raw = [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
    return { raw, hashed: [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('') };
  }
  // Draws the button into `el`. `destination()` and `profile()` are read when the person picks
  // their account, so the signup page's role choice at that moment is the one used.
  async function mountGoogleButton(el, { destination, profile, onStart, onError } = {}) {
    if (!client || !cfg.googleClientId) throw new Error('Google button isn’t configured.');
    await loadGsi();
    const { raw, hashed } = await makeNonce();
    google.accounts.id.initialize({
      client_id: cfg.googleClientId,
      nonce: hashed,
      ux_mode: 'popup',
      context: 'signin',
      itp_support: true,
      use_fedcm_for_prompt: true,
      callback: async ({ credential }) => {
        onStart?.();
        const p = profile?.() || null;
        if (p) Store.set(PENDING, { ...p, at: Date.now() });
        const { error } = await client.auth.signInWithIdToken({ provider: 'google', token: credential, nonce: raw });
        if (error) { Store.remove(PENDING); onError?.(error); return; }
        const dest = safeNext(destination?.()) || (p ? homeFor(p) : '/tenant?auto=1');
        location.href = new URL(dest, location.href).href;
      },
    });
    google.accounts.id.renderButton(el, { type: 'standard', theme: 'outline', size: 'large', shape: 'rectangular', text: 'continue_with', logo_alignment: 'center', width: Math.max(240, Math.min(400, Math.round(el.getBoundingClientRect().width) || 320)) });
    // One Tap: offers the Google account already signed in on this browser
    google.accounts.id.prompt();
  }

  async function logout() {
    window.google?.accounts?.id?.disableAutoSelect();
    // Only this browser: logging out on a phone shouldn't end the session on a laptop
    if (client) await client.auth.signOut({ scope: 'local' });
    user = client ? { ...GUEST } : { ...DEMO };
  }

  // Sends a signed-out visitor to log in, remembering where they were.
  function promptSignIn() {
    const here = location.pathname.replace(/\.html$/, '') + location.search;
    location.href = '/login' + (safeNext(here) ? '?next=' + encodeURIComponent(here) : '');
  }

  // ---- Account controls ----
  // Name, role, city and notification choices
  async function updateProfile(patch) {
    const clean = {
      name: String(patch.name ?? user.name).trim().slice(0, 80) || user.name,
      role: ['seeker', 'landlord', 'tenant'].includes(patch.role) ? patch.role : user.role,
      city: patch.city || user.city,
      notifyEmail: patch.notifyEmail ?? user.notifyEmail,
    };
    if (client) {
      const { error } = await client.from('profiles').update({ name: clean.name, role: clean.role, city: clean.city, notify_email: clean.notifyEmail !== false }).eq('id', user.id);
      if (error) throw error;
    } else Store.set(DEMO_PROFILE, clean);
    Object.assign(user, clean);
    return user;
  }

  // Indian mobile numbers, verified with a 6-digit SMS code through Supabase Auth
  const e164 = phone => '+91' + String(phone).replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  async function sendPhoneCode(phone) {
    if (!client) throw new Error('Phone verification needs the live site.');
    const { error } = await client.auth.updateUser({ phone: e164(phone) });
    if (error) throw new Error(/provider|sms|phone.*(disabled|not enabled)/i.test(error.message) ? 'Phone verification isn’t switched on yet. Try again after launch.' : error.message);
  }
  async function verifyPhone(phone, code) {
    const { error } = await client.auth.verifyOtp({ phone: e164(phone), token: String(code).trim(), type: 'phone_change' });
    if (error) throw new Error(/expired|invalid/i.test(error.message) ? 'That code didn’t work. Check it, or send a new one.' : error.message);
    Object.assign(user, { phone: e164(phone), phoneVerified: true });
  }

  // Everything goes: photos, listings, visits, messages, reviews, alerts, then the account itself
  async function deleteAccount() {
    if (!client) {
      Object.keys(localStorage).filter(k => k.startsWith('stayos.')).forEach(k => Store.remove(k));
      user = { ...DEMO };
      return;
    }
    const bucket = client.storage.from('listing-photos');
    const { data: folders } = await bucket.list(user.id, { limit: 1000 });
    for (const f of folders || []) {
      const { data: files } = await bucket.list(`${user.id}/${f.name}`, { limit: 1000 });
      if (files?.length) await bucket.remove(files.map(x => `${user.id}/${f.name}/${x.name}`));
    }
    const { error } = await client.rpc('delete_my_account');
    if (error) throw error;
    await client.auth.signOut();
    user = { ...GUEST };
  }

  return { client, configured: !!client, ready, current, isGuest, safeNext, homeFor, signInWithGoogle, mountGoogleButton, logout, promptSignIn, updateProfile, sendPhoneCode, verifyPhone, deleteAccount };
})();
