// Demo-only auth: accounts and sessions live in this browser's localStorage.
// Replace with a real backend (e.g. Supabase Auth) before launch.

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
  const USERS = 'stayos.users';
  const SESSION = 'stayos.session';

  async function hash(text) {
    if (window.crypto?.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 5381;
    for (const c of text) h = (h * 33) ^ c.codePointAt(0);
    return 'djb2:' + (h >>> 0).toString(16);
  }

  const publicUser = u => u && { name: u.name, email: u.email, role: u.role, city: u.city };

  function startSession(email) {
    if (!Store.set(SESSION, { email, at: Date.now() })) {
      throw new Error('Your browser is blocking site storage, so we can’t keep you logged in.');
    }
  }

  async function signup({ name, email, password, role, city }) {
    email = email.trim().toLowerCase();
    const users = Store.get(USERS, {});
    if (users[email]) throw new Error('An account with this email already exists. Try logging in.');
    users[email] = { name: name.trim(), email, role, city, pw: await hash(email + ':' + password), created: Date.now() };
    Store.set(USERS, users);
    startSession(email);
    return publicUser(users[email]);
  }

  async function login(email, password) {
    email = email.trim().toLowerCase();
    const user = Store.get(USERS, {})[email];
    if (!user || user.pw !== await hash(email + ':' + password)) throw new Error('That email and password don’t match.');
    startSession(email);
    return publicUser(user);
  }

  // While BYPASS is on, visitors without a session act as this guest, so every page
  // opens without logging in. Set BYPASS to false to bring login and signup back.
  const BYPASS = true;
  const GUEST = { name: 'Guest', email: 'guest@stayos.local', role: 'seeker', city: 'Bengaluru' };

  function current() {
    const s = Store.get(SESSION, null);
    const user = s ? publicUser(Store.get(USERS, {})[s.email]) : null;
    return user || (BYPASS ? { ...GUEST } : null);
  }

  function logout() { Store.remove(SESSION); }

  // Only allow redirects back to our own pages.
  function safeNext(next) {
    return next && /^(dashboard|index)\.html(\?[\w=&%.+-]*)?$/.test(next) ? next : null;
  }

  // Sends signed-out visitors to the login page, remembering where they were going.
  function requireUser() {
    const user = current();
    if (!user) {
      const here = location.pathname.split('/').pop() + location.search;
      location.replace('login.html?next=' + encodeURIComponent(here));
    }
    return user;
  }

  return { signup, login, current, logout, safeNext, requireUser, BYPASS };
})();
