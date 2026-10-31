// Listings, visits, messages, reviews, flags, alerts and saved lists.
// Pages call these functions synchronously: everything the viewer may see is loaded into
// memory once (Data.ready), reads come from there, and each write updates memory at once
// and is saved in the background. With Supabase configured it's saved to Postgres, where
// row-level security decides who sees what; without it, to this browser's localStorage.
// Load after auth.js (Store, Auth) and shared.js (SAMPLE_LISTINGS, SAMPLE_REVIEWS, CITIES).

const Data = (() => {
  const sb = Auth.client;
  const KEYS = { listings: 'stayos.listings', threads: 'stayos.threads', visits: 'stayos.visits', flags: 'stayos.flags', reviews: 'stayos.reviews' };
  const db = { listings: [], visits: [], threads: [], flags: [], reviews: [], alerts: [], lists: { saved: [], compare: [] } };
  let me = '';

  const ms = t => (t ? new Date(t).getTime() : 0);
  const iso = n => new Date(n).toISOString();
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // Writes need someone signed in on the live site
  function signedIn() {
    if (Auth.isGuest()) { Auth.promptSignIn(); return false; }
    return true;
  }

  // A background save failed: say so instead of losing it quietly
  function failed(what, error) {
    console.error('Couldn’t save ' + what, error);
    if (typeof showToast === 'function') showToast(`Couldn’t save ${what}. Check your connection and try again.`, 'error');
  }
  const run = (what, p) => p.then(r => { if (r?.error) failed(what, r.error); return r; }, e => failed(what, e));

  // ---------- Loading ----------
  function loadLocal() {
    me = Auth.current().email;
    db.listings = Store.get(KEYS.listings, []);
    db.visits = Store.get(KEYS.visits, []);
    db.threads = Store.get(KEYS.threads, []);
    db.flags = Store.get(KEYS.flags, []);
    db.reviews = Store.get(KEYS.reviews, []);
    db.alerts = Store.get('stayos.alerts.' + me, []);
    db.lists = { saved: Store.get('stayos.saved.' + me, []), compare: Store.get('stayos.compare.' + me, []) };
  }
  const saveLocal = kind => {
    if (kind === 'alerts') return Store.set('stayos.alerts.' + me, db.alerts);
    if (kind === 'saved' || kind === 'compare') return Store.set(`stayos.${kind}.${me}`, db.lists[kind]);
    return Store.set(KEYS[kind], db[kind]);
  };

  const fromListing = (r, phones) => ({ ...r.data, id: r.id, owner: r.owner_email, ...(phones[r.id] ? { phone: phones[r.id] } : {}) });
  const fromVisit = r => ({ ...r.data, id: r.id, listingId: r.listing_id, owner: r.owner_email, visitor: r.visitor_email, status: r.status, start: ms(r.start_at), mins: r.mins });
  const fromReview = r => ({ ...r.data, listingId: r.listing_id, owner: r.owner_email, by: r.by_email, at: ms(r.at) });
  const fromFlag = r => ({ ...r.data, listingId: r.listing_id, by: r.by_email, reason: r.reason, at: ms(r.at) });

  // What only signed-in people see: their visits, conversations and the numbers they've unlocked
  async function loadPrivate() {
    const [v, c, t, m, rd] = await Promise.all([
      sb.from('visits').select('*'),
      sb.from('listing_contacts').select('listing_id, phone'),
      sb.from('threads').select('*'),
      sb.from('messages').select('thread_id, from_email, text, at').order('at'),
      sb.from('thread_reads').select('thread_id, email, at'),
    ]);
    db.visits = (v.data || []).map(fromVisit);
    const phones = Object.fromEntries((c.data || []).map(x => [x.listing_id, x.phone]));
    db.listings = db.listings.map(l => (phones[l.id] ? { ...l, phone: phones[l.id] } : (({ phone, ...rest }) => rest)(l)));
    db.threads = (t.data || []).map(r => {
      const messages = (m.data || []).filter(x => x.thread_id === r.id).map(x => ({ from: x.from_email, text: x.text, at: ms(x.at) }));
      const read = Object.fromEntries((rd.data || []).filter(x => x.thread_id === r.id).map(x => [x.email, ms(x.at)]));
      return { ...r.data, id: r.id, listingId: r.listing_id, owner: r.owner_email, renter: r.renter_email, messages, read, updated: messages.length ? messages[messages.length - 1].at : ms(r.updated_at) };
    });
  }

  async function loadRemote() {
    me = Auth.current().email;
    const signed = !Auth.isGuest();
    const [l, rv, fl, al, ls] = await Promise.all([
      sb.from('listings').select('id, owner_email, data'),
      sb.from('reviews').select('*'),
      sb.from('flags').select('*'),
      signed ? sb.from('alerts').select('id, data') : { data: [] },
      signed ? sb.from('user_lists').select('key, value') : { data: [] },
    ]);
    const err = [l, rv, fl, al, ls].find(r => r.error);
    if (err) console.error('Loading StayOs data failed', err.error);
    db.listings = (l.data || []).map(r => fromListing(r, {}));
    db.reviews = (rv.data || []).map(fromReview);
    db.flags = (fl.data || []).map(fromFlag);
    db.alerts = (al.data || []).map(r => ({ ...r.data, id: r.id }));
    db.lists = { saved: [], compare: [] };
    (ls.data || []).forEach(r => { db.lists[r.key] = r.value || []; });
    if (signed) {
      await loadPrivate();
      await importLocal();
      listen();
    }
  }

  // First sign-in on a browser that used the demo: bring its listings, alerts and lists along
  async function importLocal() {
    const done = 'stayos.imported.' + me;
    if (Store.get(done, false)) return;
    const demo = 'guest@stayos.local';
    const mineLocal = Store.get(KEYS.listings, []).filter(l => l.owner === demo || l.owner === me);
    for (const l of mineLocal) {
      if (!db.listings.some(x => x.id === l.id)) saveListing({ ...l, owner: me, ownerName: Auth.current().name });
    }
    Store.get('stayos.alerts.' + demo, []).forEach(a => { if (!db.alerts.some(x => x.id === a.id)) { db.alerts.unshift(a); putAlert(a); } });
    ['saved', 'compare'].forEach(k => {
      const ids = [...new Set([...db.lists[k], ...Store.get(`stayos.${k}.${demo}`, [])])];
      if (ids.length !== db.lists[k].length) { db.lists[k] = k === 'compare' ? ids.slice(0, 3) : ids; putList(k); }
    });
    Store.set(done, true);
  }

  // The other side of a visit or a conversation changed something: reload the private
  // tables and tell the page (it listens for 'stayos:data')
  let channel = null, again = 0;
  function listen() {
    if (channel) return;
    const refresh = () => {
      clearTimeout(again);
      again = setTimeout(async () => { await loadPrivate(); dispatchEvent(new Event('stayos:data')); }, 300);
    };
    channel = sb.channel('stayos-' + me);
    ['messages', 'visits', 'threads', 'thread_reads'].forEach(table => channel.on('postgres_changes', { event: '*', schema: 'public', table }, refresh));
    channel.subscribe();
  }

  const ready = Auth.ready.then(() => (sb ? loadRemote() : loadLocal())).catch(e => console.error('Loading StayOs data failed', e));

  // ---------- Saving to Supabase ----------
  // Photos picked in the browser arrive as data URLs; they go to Storage and the listing keeps links
  async function uploadPhotos(l) {
    const u = Auth.current();
    const out = [];
    for (const [i, src] of (l.photos || []).entries()) {
      if (!src.startsWith('data:')) { out.push(src); continue; }
      const blob = await (await fetch(src)).blob();
      const path = `${u.id}/${l.id}/${Date.now().toString(36)}-${i}.jpg`;
      const { error } = await sb.storage.from('listing-photos').upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: true });
      if (error) throw error;
      out.push(sb.storage.from('listing-photos').getPublicUrl(path).data.publicUrl);
    }
    return out;
  }

  async function putListing(l) {
    const photos = await uploadPhotos(l);
    const cached = db.listings.find(x => x.id === l.id);
    if (cached) cached.photos = photos;
    const { phone, owner, ...data } = { ...l, photos };
    const r = await sb.from('listings').upsert({ id: l.id, owner_email: me, data, updated_at: iso(Date.now()) });
    if (r.error) return r;
    return phone
      ? sb.from('listing_contacts').upsert({ listing_id: l.id, owner_email: me, phone })
      : sb.from('listing_contacts').delete().eq('listing_id', l.id);
  }
  const putVisit = v => sb.from('visits').upsert({ id: v.id, listing_id: v.listingId, owner_email: v.owner || null, visitor_email: v.visitor, status: v.status, start_at: iso(v.start), mins: v.mins, data: v });
  const putAlert = a => run('your alert', sb.from('alerts').upsert({ id: a.id, user_email: me, data: a }));
  const putList = k => run(k === 'saved' ? 'your saved homes' : 'your compare list', sb.from('user_lists').upsert({ email: me, key: k, value: db.lists[k] }));
  const threadMeta = ({ messages, read, updated, id, listingId, owner, renter, ...meta }) => meta;

  // ---------- Listings ----------
  // Every listing, with `mine` set for the viewer's own.
  function listings(viewerEmail) {
    return db.listings
      .map(l => normalizeListing({ ...l, mine: !!viewerEmail && l.owner === viewerEmail }))
      .concat(SAMPLE_LISTINGS)
      .filter(l => CITIES[l.city])
      .map(l => ({ ...l, flags: flagSummary(l.id), rating: reviewSummary(l.id), listerRating: listerSummary(l) }));
  }

  // ---- Listing lifecycle: live → paused or rented; live listings nobody touches expire ----
  const EXPIRE_DAYS = 30;
  // live | paused | rented | expired
  function listingState(l) {
    const st = l.status || 'live';
    if (st !== 'live') return st;
    return Date.now() - (l.updated || l.created || Date.now()) > EXPIRE_DAYS * 864e5 ? 'expired' : 'live';
  }
  // Days left before a live listing expires
  const expiresIn = l => Math.ceil((EXPIRE_DAYS * 864e5 - (Date.now() - (l.updated || l.created || Date.now()))) / 864e5);
  const isLive = l => listingState(l) === 'live';

  // Pause, resume, mark rented or renew one of your listings. Renewing and resuming
  // count as fresh, so search alerts pick them up again.
  function setListingStatus(id, status) {
    if (!signedIn()) return null;
    const l = db.listings.find(x => x.id === id);
    if (!l) return null;
    const now = Date.now();
    if (status === 'live' && listingState(l) !== 'live') l.liveSince = now;
    l.status = status;
    l.updated = now;
    if (status === 'rented') l.rentedAt = now;
    // A rented home has nothing left to visit
    const declined = [];
    if (status === 'rented') {
      db.visits.forEach(v => {
        if (v.listingId === id && (v.status === 'pending' || v.status === 'accepted') && v.start > now) {
          v.status = 'declined';
          v.reason = 'This home has been rented';
          v.updated = now;
          (v.history ||= [{ status: 'pending', at: v.created }]).push({ status: 'declined', at: now });
          declined.push(v);
        }
      });
    }
    if (sb) {
      run('the listing', putListing(l));
      declined.forEach(v => run('a visit', putVisit(v)));
    } else { saveLocal('visits'); saveLocal('listings'); }
    return l;
  }

  function saveListing(listing) {
    if (!signedIn()) return false;
    const clean = { ...listing };
    ['mine', 'flags', 'rating', 'listerRating'].forEach(k => delete clean[k]);
    if (sb) clean.owner = me;
    const i = db.listings.findIndex(l => l.id === clean.id);
    if (i >= 0) db.listings[i] = clean; else db.listings.unshift(clean);
    if (sb) { run('the listing', putListing(clean)); return true; }
    return saveLocal('listings');
  }

  function removeListing(id) {
    if (!signedIn()) return;
    db.listings = db.listings.filter(l => l.id !== id);
    if (sb) run('the change', sb.from('listings').delete().eq('id', id)); else saveLocal('listings');
  }

  // ---- Message threads: one per renter per listing ----
  function threads(email) {
    return db.threads
      .filter(t => t.messages.length && (t.renter === email || t.owner === email))
      .sort((a, b) => b.updated - a.updated);
  }

  const thread = id => db.threads.find(t => t.id === id) || null;

  // The renter's thread about a listing, or an unsaved draft until the first message.
  function threadFor(listing, user) {
    const existing = db.threads.find(t => t.listingId === listing.id && t.renter === user.email);
    if (existing) return existing;
    return {
      id: uid('t'),
      listingId: listing.id,
      listingTitle: listing.title,
      area: listing.area,
      city: listing.city,
      rent: listing.rent,
      p: listing.p,
      moveOut: listing.moveOut,
      owner: listing.owner || null,
      ownerName: listing.ownerName || (listing.moveOut ? 'Outgoing tenant' : 'Owner'),
      renter: user.email,
      renterName: user.name,
      messages: [],
      updated: 0,
      read: {},
    };
  }

  function send(draft, user, text) {
    if (!signedIn()) return null;
    let t = db.threads.find(x => x.id === draft.id);
    const isNew = !t;
    if (!t) { t = { ...draft, messages: [], read: {} }; db.threads.unshift(t); }
    const now = Date.now();
    t.messages.push({ from: user.email, text, at: now });
    t.updated = now;
    t.read[user.email] = now;
    if (!sb) return saveLocal('threads') ? t : null;
    run('your message', (async () => {
      if (isNew) {
        const r = await sb.from('threads').upsert({ id: t.id, listing_id: t.listingId, owner_email: t.owner || null, renter_email: t.renter, data: threadMeta(t) });
        if (r.error) return r;
      }
      const r = await sb.from('messages').insert({ thread_id: t.id, from_email: user.email, text });
      if (r.error) return r;
      await sb.from('threads').update({ updated_at: iso(now) }).eq('id', t.id);
      return sb.from('thread_reads').upsert({ thread_id: t.id, email: user.email, at: iso(now) });
    })());
    return t;
  }

  function markRead(id, email) {
    const t = db.threads.find(x => x.id === id);
    if (!t || !email) return;
    t.read[email] = Date.now();
    if (sb) sb.from('thread_reads').upsert({ thread_id: id, email, at: iso(t.read[email]) }).then(r => r.error && console.error(r.error));
    else saveLocal('threads');
  }

  const isUnread = (t, email) => t.messages.some(m => m.from !== email && m.at > (t.read[email] || 0));
  const unread = email => threads(email).filter(t => isUnread(t, email)).length;

  // ---- Visit requests: a renter asks for a slot, the lister accepts or declines ----
  // status: pending → accepted | declined, or cancelled by the visitor
  const visitsFor = listingId => db.visits.filter(v => v.listingId === listingId);
  // Every visit this person asked for or was asked about, soonest first
  const visits = email => db.visits.filter(v => v.visitor === email || v.owner === email).sort((a, b) => a.start - b.start);
  // A visitor's open request for a listing, if any
  const openVisit = (listingId, email) => db.visits.find(v => v.listingId === listingId && v.visitor === email && (v.status === 'pending' || v.status === 'accepted') && v.start + v.mins * 60e3 > Date.now()) || null;
  const pendingVisits = email => db.visits.filter(v => v.owner === email && v.status === 'pending' && v.start > Date.now()).length;

  function requestVisit(listing, user, start, mins, note) {
    if (!signedIn()) return null;
    const now = Date.now();
    const v = {
      id: uid('v'),
      listingId: listing.id,
      listingTitle: listing.title,
      area: listing.area,
      owner: listing.owner || null,
      ownerName: listing.ownerName || (listing.moveOut ? 'Outgoing tenant' : 'Owner'),
      visitor: user.email,
      visitorName: user.name,
      start, mins, note: note || '',
      status: 'pending', created: now, updated: now,
      history: [{ status: 'pending', at: now }],
    };
    db.visits.unshift(v);
    if (sb) { run('your visit request', putVisit(v)); return v; }
    return saveLocal('visits') ? v : null;
  }

  // Accepting one visit declines the other pending requests for the same time
  function setVisit(id, status) {
    if (!signedIn()) return { visit: null, bumped: [] };
    const v = db.visits.find(x => x.id === id);
    if (!v) return { visit: null, bumped: [] };
    v.status = status;
    v.updated = Date.now();
    (v.history ||= [{ status: 'pending', at: v.created }]).push({ status, at: v.updated });
    const bumped = [];
    if (status === 'accepted') {
      const end = v.start + v.mins * 60e3;
      db.visits.forEach(o => {
        if (o.id !== v.id && o.listingId === v.listingId && o.status === 'pending' && o.start < end && o.start + o.mins * 60e3 > v.start) {
          o.status = 'declined';
          o.reason = 'Another visit was booked for this time';
          o.updated = v.updated;
          (o.history ||= [{ status: 'pending', at: o.created }]).push({ status: 'declined', at: v.updated });
          bumped.push(o);
        }
      });
    }
    if (sb) [v, ...bumped].forEach(x => run('the visit', putVisit(x)));
    else saveLocal('visits');
    return { visit: v, bumped };
  }

  // ---- Flags: after a visit's time has passed, the visitor can flag the listing ----
  // reason: suspicious | fake | other. One flag per person per listing; flagging again replaces it.
  const FLAG_REASONS = { suspicious: 'Suspicious', fake: 'Fake listing', other: 'Other' };
  const flagsFor = listingId => db.flags.filter(f => f.listingId === listingId);
  const myFlag = (listingId, email) => db.flags.find(f => f.listingId === listingId && f.by === email) || null;
  // { count, top: the most common reason's label, reasons: { label: n } } or null
  function flagSummary(listingId) {
    const fs = flagsFor(listingId);
    if (!fs.length) return null;
    const reasons = {};
    fs.forEach(f => { const k = FLAG_REASONS[f.reason]; reasons[k] = (reasons[k] || 0) + 1; });
    const top = Object.entries(reasons).sort((a, b) => b[1] - a[1])[0][0];
    return { count: fs.length, top, reasons };
  }
  // Only someone whose visit time has passed (and who didn't cancel it) can flag
  const canFlag = (listingId, email) => db.visits.some(v => v.listingId === listingId && v.visitor === email && v.status !== 'cancelled' && v.start < Date.now());
  function flag(listingId, user, reason, note) {
    if (!signedIn()) return false;
    db.flags = db.flags.filter(f => !(f.listingId === listingId && f.by === user.email));
    const f = reason && { listingId, by: user.email, byName: user.name, reason, note: note || '', at: Date.now() };
    if (f) db.flags.unshift(f);
    if (!sb) return saveLocal('flags');
    run('your flag', f
      ? sb.from('flags').upsert({ listing_id: listingId, by_email: user.email, reason, data: { byName: f.byName, note: f.note }, at: iso(f.at) })
      : sb.from('flags').delete().match({ listing_id: listingId, by_email: user.email }));
    return true;
  }

  // ---- Reviews: after a confirmed visit has happened, the visitor rates the home and the lister ----
  // One review per person per listing; reviewing again replaces it.
  const allReviews = () => db.reviews.concat(SAMPLE_REVIEWS);
  const reviewsFor = listingId => allReviews().filter(r => r.listingId === listingId).sort((a, b) => b.at - a.at);
  const myReview = (listingId, email) => db.reviews.find(r => r.listingId === listingId && r.by === email) || null;
  const avg = xs => Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10;
  // { count, home, lister } averages for one listing, or null
  function reviewSummary(listingId) {
    const rs = reviewsFor(listingId);
    return rs.length ? { count: rs.length, home: avg(rs.map(r => r.home)), lister: avg(rs.map(r => r.lister)) } : null;
  }
  // The lister's rating across every home they've listed (sample listings stand alone)
  function listerSummary(l) {
    const rs = l.owner ? allReviews().filter(r => r.owner === l.owner) : reviewsFor(l.id);
    return rs.length ? { count: rs.length, avg: avg(rs.map(r => r.lister)) } : null;
  }
  // Only someone whose confirmed visit has already happened can review
  const visitedConfirmed = (listingId, email) => db.visits.some(v => v.listingId === listingId && v.visitor === email && v.status === 'accepted' && v.start + v.mins * 60e3 < Date.now());
  const canReview = visitedConfirmed;
  function review(listing, user, r) {
    if (!signedIn()) return false;
    db.reviews = db.reviews.filter(x => !(x.listingId === listing.id && x.by === user.email));
    const rv = r && { listingId: listing.id, owner: listing.owner || null, by: user.email, byName: user.name, home: r.home, lister: r.lister, text: r.text || '', at: Date.now() };
    if (rv) db.reviews.unshift(rv);
    if (!sb) return saveLocal('reviews');
    run('your review', rv
      ? sb.from('reviews').upsert({ listing_id: rv.listingId, by_email: rv.by, owner_email: rv.owner, data: { byName: rv.byName, home: rv.home, lister: rv.lister, text: rv.text }, at: iso(rv.at) })
      : sb.from('reviews').delete().match({ listing_id: listing.id, by_email: user.email }));
    return true;
  }

  // ---- Contact masking: the lister's number shows only once the visitor has a confirmed visit ----
  // On Supabase the number itself is only sent to the owner and to confirmed visitors.
  const canSeeContact = (listingId, email) => db.visits.some(v => v.listingId === listingId && v.visitor === email && v.status === 'accepted');

  // ---- Search alerts: "a 1 BHK under ₹25K in HSR", checked against homes listed after the alert ----
  const alerts = email => (email && email === me ? db.alerts : []);
  function addAlert(email, a) {
    if (!signedIn()) return null;
    const now = Date.now();
    const alert = { id: uid('a'), area: '', size: 'any', maxRent: null, on: true, created: now, seen: now, ...a };
    db.alerts.unshift(alert);
    if (sb) { putAlert(alert); return alert; }
    return saveLocal('alerts') ? alert : null;
  }
  function updateAlert(email, id, patch) {
    const a = db.alerts.find(x => x.id === id);
    if (!a) return;
    Object.assign(a, patch);
    if (sb) { if (!Auth.isGuest()) putAlert(a); } else saveLocal('alerts');
  }
  function removeAlert(email, id) {
    if (!signedIn()) return false;
    db.alerts = db.alerts.filter(a => a.id !== id);
    if (sb) { run('the change', sb.from('alerts').delete().eq('id', id)); return true; }
    return saveLocal('alerts');
  }
  function alertMatches(a, l) {
    if (!isLive(l)) return false;
    if (a.maxRent && l.rent > a.maxRent) return false;
    if (a.size && a.size !== 'any') {
      if (a.size === 'room' ? l.kind === 'Full flat' : l.kind !== 'Full flat' || (a.size === '3 BHK+' ? !['3 BHK', '4 BHK', 'Penthouse'].includes(l.config) : l.config !== a.size)) return false;
    }
    if (a.area) {
      const q = a.area.toLowerCase();
      if (![l.area, l.society || '', l.title, l.pincode || ''].some(s => s.toLowerCase().includes(q))) return false;
    }
    return true;
  }
  // When a home went live: when it was listed, or when it was resumed or relisted
  const liveSince = l => l.liveSince || l.created || 0;

  // ---- Saved homes and compare (up to three), remembered per account ----
  const saved = () => db.lists.saved.slice();
  function setSaved(ids) {
    if (!signedIn()) return false;
    db.lists.saved = [...ids];
    if (sb) { putList('saved'); return true; }
    return saveLocal('saved');
  }
  const compareIds = () => db.lists.compare.slice();
  function setCompare(email, ids) {
    db.lists.compare = ids.slice(0, 3);
    if (Auth.isGuest()) return true;
    if (sb) { putList('compare'); return true; }
    return saveLocal('compare');
  }

  return { ready, EXPIRE_DAYS, listingState, expiresIn, isLive, setListingStatus, reviewsFor, myReview, canReview, review, canSeeContact, alerts, addAlert, updateAlert, removeAlert, alertMatches, liveSince, saved, setSaved, compareIds, setCompare, listings, saveListing, removeListing, threads, thread, threadFor, send, markRead, isUnread, unread, visits, visitsFor, openVisit, pendingVisits, requestVisit, setVisit, FLAG_REASONS, flagsFor, myFlag, canFlag, flag };
})();
