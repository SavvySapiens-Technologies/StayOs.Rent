// Listings, visits, messages, reviews, flags, alerts and saved lists.
// Pages call these functions synchronously: everything the viewer may see is loaded into
// memory once (Data.ready), reads come from there, and each write updates memory at once
// and is saved in the background. With Supabase configured it's saved to Postgres, where
// row-level security decides who sees what; without it, to this browser's localStorage.
// People are identified by `key`: their account id on Supabase, the guest email in the demo.
// Load after auth.js (Store, Auth) and shared.js (SAMPLE_LISTINGS, SAMPLE_REVIEWS, CITIES).

const Data = (() => {
  const sb = Auth.client;
  const KEYS = { listings: 'stayos.listings', threads: 'stayos.threads', visits: 'stayos.visits', flags: 'stayos.flags', reviews: 'stayos.reviews' };
  const db = { listings: [], visits: [], threads: [], flags: [], reviews: [], alerts: [], lists: { saved: [], compare: [] }, consents: {}, notifications: [] };
  // Saves in flight per listing, so a landlord-consent row waits for its listing to exist
  const saving = {};
  let me = '';

  const ms = t => (t ? new Date(t).getTime() : 0);
  const count = (name, props) => (typeof Analytics !== 'undefined' ? Analytics.track(name, props) : undefined);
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
    me = Auth.current().key;
    db.listings = Store.get(KEYS.listings, []);
    db.visits = Store.get(KEYS.visits, []);
    db.threads = Store.get(KEYS.threads, []);
    db.flags = Store.get(KEYS.flags, []);
    db.reviews = Store.get(KEYS.reviews, []);
    db.alerts = Store.get('stayos.alerts.' + me, []);
    db.lists = { saved: Store.get('stayos.saved.' + me, []), compare: Store.get('stayos.compare.' + me, []) };
    db.consents = Store.get('stayos.consents', {});
  }
  const saveLocal = kind => {
    if (kind === 'alerts') return Store.set('stayos.alerts.' + me, db.alerts);
    if (kind === 'saved' || kind === 'compare') return Store.set(`stayos.${kind}.${me}`, db.lists[kind]);
    if (kind === 'consents') return Store.set('stayos.consents', db.consents);
    return Store.set(KEYS[kind], db[kind]);
  };

  // Rows come from other people: IDs and listing fields are cleaned before any page renders them
  // Exact pins this person may see (their own homes, and homes where their visit is confirmed).
  // Everyone else gets the public pin, which the database rounds to about 110 m.
  let exactPins = {};
  const withExactPin = l => (exactPins[l.id] ? { ...l, ...exactPins[l.id], exactPin: true } : (({ exactPin, ...rest }) => rest)(l));
  const fromListing = (r, phones) => withExactPin(cleanListing({
    ...r.data, id: r.id, owner: r.owner_id, verified: !!r.owner_verified,
    consent: r.consent_status ? { status: r.consent_status } : undefined,
    status: r.removed_at ? 'removed' : r.data?.status, removedReason: r.removed_reason || undefined,
    ...(phones[r.id] ? { phone: phones[r.id] } : {}),
  }));
  const LISTING_COLS = 'id, owner_id, data, owner_verified, consent_status, removed_at, removed_reason';
  const fromVisit = r => ({ ...r.data, id: cleanId(r.id), listingId: cleanId(r.listing_id), owner: r.owner_id, visitor: r.visitor_id, status: r.status, start: ms(r.start_at), mins: r.mins, created: +r.data?.created || 0, updated: +r.data?.updated || 0 });
  const fromReview = r => ({ ...r.data, listingId: cleanId(r.listing_id), owner: r.owner_id, by: r.by_id, home: Math.min(5, Math.max(1, +r.data?.home || 1)), lister: Math.min(5, Math.max(1, +r.data?.lister || 1)), at: ms(r.at) });
  const fromFlag = r => ({ ...r.data, listingId: cleanId(r.listing_id), by: r.by_id, reason: r.reason, at: ms(r.at) });

  // What only signed-in people see: their visits, conversations and the numbers they've unlocked
  async function loadPrivate() {
    const [v, c, t, m, rd, mc, nt, loc] = await Promise.all([
      sb.from('visits').select('*'),
      sb.from('listing_contacts').select('listing_id, phone'),
      sb.from('threads').select('*'),
      sb.from('messages').select('thread_id, from_id, text, at').order('at'),
      sb.from('thread_reads').select('thread_id, user_id, at'),
      sb.from('move_out_consents').select('listing_id, token, landlord_name, landlord_contact, status, note'),
      sb.from('notifications').select('id, kind, title, body, link, read_at, created_at').order('created_at', { ascending: false }).limit(50),
      sb.from('listing_locations').select('listing_id, lat, lng'),
    ]);
    // Exact pins are a nice-to-have here: if they can't load, the rounded public pins still work
    if (loc.error) console.warn('Loading exact pins failed', loc.error);
    else exactPins = Object.fromEntries((loc.data || []).filter(x => Number.isFinite(+x.lat) && Number.isFinite(+x.lng)).map(x => [x.listing_id, { lat: +x.lat, lng: +x.lng }]));
    // A failed read must not look like "you have none": keep what's on screen and try again next time
    const failed = [v, c, t, m, rd, mc, nt].find(r => r.error);
    if (failed) { console.error('Loading private data failed', failed.error); return; }
    await loadIds([...(v.data || []).map(r => r.listing_id), ...(t.data || []).map(r => r.listing_id), ...(db.lists?.saved || []), ...(db.lists?.compare || [])]);
    db.visits = (v.data || []).map(fromVisit);
    db.consents = Object.fromEntries((mc.data || []).map(r => [cleanId(r.listing_id), { token: r.token, name: r.landlord_name || '', contact: r.landlord_contact || '', status: r.status, note: r.note || '' }]));
    db.notifications = (nt.data || []).map(n => ({ ...n, at: ms(n.created_at), read: !!n.read_at }));
    const phones = Object.fromEntries((c.data || []).map(x => [x.listing_id, x.phone]));
    db.listings = db.listings.map(l => withExactPin(phones[l.id] ? { ...l, phone: phones[l.id] } : (({ phone, ...rest }) => rest)(l)));
    db.threads = (t.data || []).map(r => {
      const messages = (m.data || []).filter(x => x.thread_id === r.id).map(x => ({ from: x.from_id, text: x.text, at: ms(x.at) }));
      const read = Object.fromEntries((rd.data || []).filter(x => x.thread_id === r.id).map(x => [x.user_id, ms(x.at)]));
      return { ...r.data, id: cleanId(r.id), listingId: cleanId(r.listing_id), p: Math.abs(Math.trunc(+r.data?.p || 0)) % PALETTES.length, rent: +r.data?.rent || 0, owner: r.owner_id, renter: r.renter_id, messages, read, updated: messages.length ? messages[messages.length - 1].at : ms(r.updated_at) };
    });
  }

  // How many homes load at first; the rest arrive by map area (loadArea)
  const FIRST_LOAD = 1000;
  // Adds homes from a query to what's loaded and says how many were new
  async function addListings(query) {
    const { data, error } = await query;
    if (error) return 0;
    const have = new Set(db.listings.map(x => x.id));
    const fresh = (data || []).filter(r => !have.has(r.id)).map(r => fromListing(r, {}));
    db.listings.push(...fresh);
    return fresh.length;
  }
  // One home by its id, for links to a home that isn't among the first ones loaded
  async function loadOne(id) {
    if (!sb || !id || db.listings.some(x => x.id === id)) return 0;
    return addListings(sb.from('listings').select(LISTING_COLS).eq('id', id).limit(1));
  }
  // Every home in a neighbourhood, for its own page
  async function loadNamed(name, pins = []) {
    if (!sb || !name) return 0;
    const clean = t => String(t).replace(/[%,()"]/g, '');
    const or = [...hoodTerms(name).map(t => `data->>area.ilike."%${clean(t)}%"`), ...(pins.length ? [`data->>pincode.in.(${pins.map(p => String(p).replace(/\D/g, '')).join(',')})`] : [])].join(',');
    return addListings(sb.from('listings').select(LISTING_COLS).or(or).limit(1000));
  }
  // Homes someone has saved, is visiting or is talking about must load even if they're older than the first ones
  async function loadIds(ids) {
    const missing = [...new Set(ids.filter(Boolean))].filter(id => !db.listings.some(x => x.id === id)).slice(0, 300);
    if (!sb || !missing.length) return 0;
    return addListings(sb.from('listings').select(LISTING_COLS).in('id', missing));
  }
  const loadedAreas = [];
  async function loadArea({ south, west, north, east }) {
    if (!sb || loadedAreas.some(a => a.south <= south && a.west <= west && a.north >= north && a.east >= east)) return 0;
    if (db.listings.length < FIRST_LOAD && (db.liveTotal ?? 0) <= db.listings.length) return 0;
    const have = new Set(db.listings.map(x => x.id));
    const PAGE = 1000;
    let added = 0;
    for (let from = 0; from < 5 * PAGE; from += PAGE) {
      const { data, error } = await sb.from('listings').select(LISTING_COLS)
        .gte('lat', south).lte('lat', north).gte('lng', west).lte('lng', east).order('id').range(from, from + PAGE - 1);
      if (error) return added; // not recorded as loaded, so it's tried again
      const fresh = (data || []).filter(r => !have.has(r.id)).map(r => fromListing(r, {}));
      fresh.forEach(r => have.add(r.id));
      db.listings.push(...fresh);
      added += fresh.length;
      if ((data || []).length < PAGE) { loadedAreas.push({ south, west, north, east }); break; }
    }
    return added;
  }

  async function loadRemote() {
    me = Auth.current().key;
    const signed = !Auth.isGuest();
    const [l, own, cnt, rv, fl, al, ls] = await Promise.all([
      window.STAYOS_FIRST_LOAD === 0 ? { data: [] } : sb.from('listings').select(LISTING_COLS).order('updated_at', { ascending: false }).limit(FIRST_LOAD),
      signed ? sb.from('listings').select(LISTING_COLS).eq('owner_id', me) : { data: [] },
      // live homes: updated in the last 30 days, or managed by StayOs (those don't expire)
      sb.from('listings').select('id', { count: 'exact', head: true }).eq('status', 'live').is('removed_at', null).or(`updated_at.gte.${new Date(Date.now() - 30 * 864e5).toISOString()},data->>managed.eq.true`),
      sb.from('reviews').select('*'),
      sb.from('flags').select('*'),
      signed ? sb.from('alerts').select('id, data') : { data: [] },
      signed ? sb.from('user_lists').select('key, value') : { data: [] },
    ]);
    const err = [l, own, cnt, rv, fl, al, ls].find(r => r.error);
    if (err) console.error('Loading StayOs data failed', err.error);
    const rows = new Map([...(l.data || []), ...(own.data || [])].map(r => [r.id, r]));
    db.listings = [...rows.values()].map(r => fromListing(r, {}));
    db.liveTotal = cnt.count ?? db.listings.length;
    db.reviews = (rv.data || []).map(fromReview);
    db.flags = (fl.data || []).map(fromFlag);
    db.alerts = (al.data || []).map(r => ({ ...r.data, id: cleanId(r.id) }));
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
    ['messages', 'visits', 'threads', 'thread_reads', 'notifications', 'move_out_consents'].forEach(table => channel.on('postgres_changes', { event: '*', schema: 'public', table }, refresh));
    channel.subscribe();
  }

  const ready = Auth.ready.then(() => (sb ? loadRemote() : loadLocal())).catch(e => console.error('Loading StayOs data failed', e));

  // Demo build: another tab changed this browser's data, so reload it and tell the page
  if (!sb) addEventListener('storage', e => {
    if (!e.key || !e.key.startsWith('stayos.')) return;
    loadLocal();
    dispatchEvent(new Event('stayos:data'));
  });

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
    const { phone, owner, exactPin, ...data } = { ...l, photos };
    const r = await sb.from('listings').upsert({ id: l.id, data });
    if (r.error) return r;
    // Only an explicitly cleared number removes it; a save that simply doesn't carry one (pausing, renewing) leaves it alone
    if (phone === undefined) return r;
    return phone
      ? sb.from('listing_contacts').upsert({ listing_id: l.id, phone })
      : sb.from('listing_contacts').delete().eq('listing_id', l.id);
  }
  // The database fills in the listing's owner itself
  const putVisit = v => sb.from('visits').upsert({ id: v.id, listing_id: v.listingId, visitor_id: v.visitor, status: v.status, start_at: iso(v.start), mins: v.mins, data: v });
  const putAlert = a => run('your alert', sb.from('alerts').upsert({ id: a.id, data: a }));
  const putList = k => run(k === 'saved' ? 'your saved homes' : 'your compare list', sb.from('user_lists').upsert({ user_id: me, key: k, value: db.lists[k] }));
  const threadMeta = ({ messages, read, updated, id, listingId, owner, renter, ...meta }) => meta;

  // ---------- Listings ----------
  // Every listing, with `mine` set for the viewer's own.
  function listings(viewerEmail) {
    return db.listings
      .map(l => normalizeListing({ ...l, mine: !!viewerEmail && l.owner === viewerEmail, ...(!sb && l.moveOut ? { consent: { status: db.consents[l.id]?.status || 'pending' } } : {}) }))
      .concat(showSamples() ? SAMPLE_LISTINGS : [])
      .filter(l => CITIES[l.city])
      .map(l => ({ ...l, flags: flagSummary(l.id), rating: reviewSummary(l.id), listerRating: listerSummary(l) }));
  }

  // Sample homes fill the map until there are a few real ones (always in the demo)
  const SAMPLES_UNTIL = 5;
  const showSamples = () => !sb || (db.liveTotal ?? db.listings.length) < SAMPLES_UNTIL;
  // Real homes on the map, for counts like "15 homes pinned"
  const liveCount = () => (sb ? db.liveTotal ?? 0 : db.listings.filter(l => (l.status || 'live') === 'live').length);

  // ---- Listing lifecycle: live → paused or rented; live listings nobody touches expire ----
  // Homes StayOs manages itself (the admin import, marked managed) don't expire: the team
  // takes them down when they're rented, and there's no lister to press Renew.
  const EXPIRE_DAYS = 30;
  // live | paused | rented | expired
  function listingState(l) {
    const st = l.status || 'live';
    // A move-out whose landlord said no leaves search
    if (l.moveOut && l.consent?.status === 'declined' && st !== 'removed') return 'declined';
    if (st !== 'live') return st;
    if (l.managed) return 'live';
    return Date.now() - (l.updated || l.created || Date.now()) > EXPIRE_DAYS * 864e5 ? 'expired' : 'live';
  }
  // Days left before a live listing expires
  const expiresIn = l => l.managed ? Infinity : Math.ceil((EXPIRE_DAYS * 864e5 - (Date.now() - (l.updated || l.created || Date.now()))) / 864e5);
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
    if (i >= 0) db.listings[i] = clean; else { db.listings.unshift(clean); count('listing_published', { moveOut: !!clean.moveOut }); }
    if (sb) { saving[clean.id] = run('the listing', putListing(clean)); return true; }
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
    const existing = db.threads.find(t => t.listingId === listing.id && t.renter === user.key);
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
      renter: user.key,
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
    t.messages.push({ from: user.key, text, at: now });
    if (isNew) count('conversation_started');
    t.updated = now;
    t.read[user.key] = now;
    if (!sb) return saveLocal('threads') ? t : null;
    run('your message', (async () => {
      if (isNew) {
        const r = await sb.from('threads').upsert({ id: t.id, listing_id: t.listingId, data: threadMeta(t) });
        if (r.error) return r;
      }
      const r = await sb.from('messages').insert({ thread_id: t.id, text });
      if (r.error) return r;
      await sb.from('threads').update({ updated_at: iso(now) }).eq('id', t.id);
      return sb.from('thread_reads').upsert({ thread_id: t.id, user_id: me, at: iso(now) });
    })());
    return t;
  }

  function markRead(id, email) {
    const t = db.threads.find(x => x.id === id);
    if (!t || !email) return;
    t.read[email] = Date.now();
    if (sb) sb.from('thread_reads').upsert({ thread_id: id, user_id: me, at: iso(t.read[email]) }).then(r => r.error && console.error(r.error));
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
      visitor: user.key,
      visitorName: user.name,
      start, mins, note: note || '',
      status: 'pending', created: now, updated: now,
      history: [{ status: 'pending', at: now }],
    };
    db.visits.unshift(v);
    count('visit_requested');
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
    db.flags = db.flags.filter(f => !(f.listingId === listingId && f.by === user.key));
    const f = reason && { listingId, by: user.key, byName: user.name, reason, note: note || '', at: Date.now() };
    if (f) { db.flags.unshift(f); count('listing_flagged', { reason }); }
    if (!sb) return saveLocal('flags');
    run('your flag', f
      ? sb.from('flags').upsert({ listing_id: listingId, by_id: me, reason, data: { byName: f.byName, note: f.note }, at: iso(f.at) })
      : sb.from('flags').delete().match({ listing_id: listingId, by_id: me }));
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
    db.reviews = db.reviews.filter(x => !(x.listingId === listing.id && x.by === user.key));
    const rv = r && { listingId: listing.id, owner: listing.owner || null, by: user.key, byName: user.name, home: r.home, lister: r.lister, text: r.text || '', at: Date.now() };
    if (rv) { db.reviews.unshift(rv); count('review_posted'); }
    if (!sb) return saveLocal('reviews');
    run('your review', rv
      ? sb.from('reviews').upsert({ listing_id: rv.listingId, by_id: me, data: { byName: rv.byName, home: rv.home, lister: rv.lister, text: rv.text }, at: iso(rv.at) })
      : sb.from('reviews').delete().match({ listing_id: listing.id, by_id: me }));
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
    count('alert_created');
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
    if (ids.length > db.lists.saved.length) count('home_saved');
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

  // ---- Move-out consent: the tenant names their landlord, who answers from a private link ----
  const consentFor = listingId => db.consents[listingId] || null;
  function saveConsent(listingId, { name, contact }) {
    if (!signedIn()) return null;
    const c = db.consents[listingId] = { status: 'pending', token: '', note: '', ...db.consents[listingId], name: name.trim(), contact: contact.trim() };
    if (!sb) { c.token ||= crypto.randomUUID(); saveLocal('consents'); return c; }
    run('your landlord’s details', (async () => {
      await saving[listingId];
      const r = await sb.from('move_out_consents').upsert({ listing_id: listingId, landlord_name: c.name, landlord_contact: c.contact }).select('token, status').single();
      if (!r.error) { c.token = r.data.token; c.status = r.data.status; dispatchEvent(new Event('stayos:data')); }
      return r;
    })());
    return c;
  }
  const consentLink = listingId => (db.consents[listingId]?.token ? new URL('/consent?t=' + db.consents[listingId].token, location.href).href : '');
  // The landlord's side, used by /consent (no sign-in: the link is the key)
  async function consentInfo(token) {
    if (sb) { const { data, error } = await sb.rpc('consent_info', { t: token }); if (error) throw error; return data; }
    const id = Object.keys(db.consents).find(k => db.consents[k].token === token);
    const l = id && db.listings.find(x => x.id === id);
    return l ? { title: l.title, area: l.area, rent: l.rent, from: l.from, tenant: firstName(l.ownerName || 'Your tenant'), landlord: db.consents[id].name, status: db.consents[id].status, listing: id } : null;
  }
  async function respondConsent(token, decision, note) {
    if (sb) { const { error } = await sb.rpc('respond_consent', { t: token, decision, msg: note || null }); if (error) throw error; return decision; }
    const id = Object.keys(db.consents).find(k => db.consents[k].token === token);
    if (!id) throw new Error('This link isn’t valid any more.');
    Object.assign(db.consents[id], { status: decision, note: note || '' });
    saveLocal('consents');
    return decision;
  }

  // ---- Notifications: visit requests, messages, matching homes and landlord answers ----
  const notifications = () => db.notifications;
  const unreadNotifications = () => db.notifications.filter(n => !n.read).length;
  function markNotificationsRead() {
    const ids = db.notifications.filter(n => !n.read).map(n => n.id);
    if (!ids.length) return;
    db.notifications.forEach(n => { n.read = true; });
    if (sb) sb.from('notifications').update({ read_at: new Date().toISOString() }).in('id', ids).then(r => r.error && console.error(r.error));
  }

  // ---- Your data, as one file: everything StayOs holds that's yours ----
  function exportMine() {
    const u = Auth.current();
    return {
      exported: new Date().toISOString(),
      account: { name: u.name, email: u.email, role: u.role, city: u.city, phone: u.phone || null },
      listings: db.listings.filter(l => l.owner === me),
      visits: db.visits.filter(v => v.visitor === me || v.owner === me),
      conversations: db.threads.filter(t => t.renter === me || t.owner === me).map(({ read, ...t }) => t),
      reviews: db.reviews.filter(r => r.by === me),
      flags: db.flags.filter(f => f.by === me),
      alerts: db.alerts,
      landlordConsents: Object.fromEntries(Object.entries(db.consents).map(([id, { token, ...c }]) => [id, c])),
      notifications: db.notifications,
      saved: db.lists.saved,
      compare: db.lists.compare,
    };
  }

  return { ready, loadArea, loadOne, loadNamed, liveCount, exportMine, consentFor, saveConsent, consentLink, consentInfo, respondConsent, notifications, unreadNotifications, markNotificationsRead, EXPIRE_DAYS, listingState, expiresIn, isLive, setListingStatus, reviewsFor, myReview, canReview, review, canSeeContact, alerts, addAlert, updateAlert, removeAlert, alertMatches, liveSince, saved, setSaved, compareIds, setCompare, listings, saveListing, removeListing, threads, thread, threadFor, send, markRead, isUnread, unread, visits, visitsFor, openVisit, pendingVisits, requestVisit, setVisit, FLAG_REASONS, flagsFor, myFlag, canFlag, flag };
})();
