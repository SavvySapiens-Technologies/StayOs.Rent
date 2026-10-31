// Listings and message threads saved in this browser, shared by every account
// that signs in here. Swap these functions for API calls when the backend exists.
// Load after auth.js (Store) and shared.js (SAMPLE_LISTINGS).

const Data = (() => {
  const LISTINGS = 'stayos.listings';
  const THREADS = 'stayos.threads';

  // One-time move of listings that were saved per account before listings were shared.
  (function migrate() {
    if (Store.get(LISTINGS, null)) return;
    const users = Store.get('stayos.users', {});
    const moved = [];
    Object.values(users).forEach(u => {
      Store.get('stayos.mine.' + u.email, []).forEach(l => moved.push({ ...l, mine: undefined, owner: u.email, ownerName: u.name }));
    });
    Store.set(LISTINGS, moved);
  })();

  // Every listing, with `mine` set for the viewer's own.
  function listings(viewerEmail) {
    return Store.get(LISTINGS, [])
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
    const all = Store.get(LISTINGS, []);
    const l = all.find(x => x.id === id);
    if (!l) return null;
    const now = Date.now();
    if (status === 'live' && listingState(l) !== 'live') l.liveSince = now;
    l.status = status;
    l.updated = now;
    if (status === 'rented') l.rentedAt = now;
    // A rented home has nothing left to visit
    if (status === 'rented') {
      const vs = allVisits();
      vs.forEach(v => {
        if (v.listingId === id && (v.status === 'pending' || v.status === 'accepted') && v.start > now) {
          v.status = 'declined';
          v.reason = 'This home has been rented';
          v.updated = now;
          (v.history ||= [{ status: 'pending', at: v.created }]).push({ status: 'declined', at: now });
        }
      });
      Store.set(VISITS, vs);
    }
    Store.set(LISTINGS, all);
    return l;
  }

  function saveListing(listing) {
    const all = Store.get(LISTINGS, []);
    const clean = { ...listing };
    ['mine', 'flags', 'rating', 'listerRating'].forEach(k => delete clean[k]);
    const i = all.findIndex(l => l.id === clean.id);
    if (i >= 0) all[i] = clean; else all.unshift(clean);
    return Store.set(LISTINGS, all);
  }

  function removeListing(id) {
    Store.set(LISTINGS, Store.get(LISTINGS, []).filter(l => l.id !== id));
  }

  // ---- Message threads: one per renter per listing ----
  const allThreads = () => Store.get(THREADS, []);

  function threads(email) {
    return allThreads()
      .filter(t => t.messages.length && (t.renter === email || t.owner === email))
      .sort((a, b) => b.updated - a.updated);
  }

  const thread = id => allThreads().find(t => t.id === id) || null;

  // The renter's thread about a listing, or an unsaved draft until the first message.
  function threadFor(listing, user) {
    const existing = allThreads().find(t => t.listingId === listing.id && t.renter === user.email);
    if (existing) return existing;
    return {
      id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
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
    const all = allThreads();
    let t = all.find(x => x.id === draft.id);
    if (!t) { t = { ...draft, messages: [], read: {} }; all.unshift(t); }
    const now = Date.now();
    t.messages.push({ from: user.email, text, at: now });
    t.updated = now;
    t.read[user.email] = now;
    return Store.set(THREADS, all) ? t : null;
  }

  function markRead(id, email) {
    const all = allThreads();
    const t = all.find(x => x.id === id);
    if (!t) return;
    t.read[email] = Date.now();
    Store.set(THREADS, all);
  }

  const isUnread = (t, email) => t.messages.some(m => m.from !== email && m.at > (t.read[email] || 0));
  const unread = email => threads(email).filter(t => isUnread(t, email)).length;

  // ---- Visit requests: a renter asks for a slot, the lister accepts or declines ----
  // status: pending → accepted | declined, or cancelled by the visitor
  const VISITS = 'stayos.visits';
  const allVisits = () => Store.get(VISITS, []);
  const visitsFor = listingId => allVisits().filter(v => v.listingId === listingId);
  // Every visit this person asked for or was asked about, soonest first
  const visits = email => allVisits().filter(v => v.visitor === email || v.owner === email).sort((a, b) => a.start - b.start);
  // A visitor's open request for a listing, if any
  const openVisit = (listingId, email) => allVisits().find(v => v.listingId === listingId && v.visitor === email && (v.status === 'pending' || v.status === 'accepted') && v.start + v.mins * 60e3 > Date.now()) || null;
  const pendingVisits = email => allVisits().filter(v => v.owner === email && v.status === 'pending' && v.start > Date.now()).length;

  function requestVisit(listing, user, start, mins, note) {
    const all = allVisits(), now = Date.now();
    const v = {
      id: 'v' + now.toString(36) + Math.random().toString(36).slice(2, 6),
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
    all.unshift(v);
    return Store.set(VISITS, all) ? v : null;
  }

  // ---- Flags: after a visit's time has passed, the visitor can flag the listing ----
  // reason: suspicious | fake | other. One flag per person per listing; flagging again replaces it.
  const FLAGS = 'stayos.flags';
  const FLAG_REASONS = { suspicious: 'Suspicious', fake: 'Fake listing', other: 'Other' };
  const allFlags = () => Store.get(FLAGS, []);
  const flagsFor = listingId => allFlags().filter(f => f.listingId === listingId);
  const myFlag = (listingId, email) => allFlags().find(f => f.listingId === listingId && f.by === email) || null;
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
  const canFlag = (listingId, email) => allVisits().some(v => v.listingId === listingId && v.visitor === email && v.status !== 'cancelled' && v.start < Date.now());
  function flag(listingId, user, reason, note) {
    const all = allFlags().filter(f => !(f.listingId === listingId && f.by === user.email));
    if (reason) all.unshift({ listingId, by: user.email, byName: user.name, reason, note: note || '', at: Date.now() });
    return Store.set(FLAGS, all);
  }

  // ---- Reviews: after a confirmed visit has happened, the visitor rates the home and the lister ----
  // One review per person per listing; reviewing again replaces it.
  const REVIEWS = 'stayos.reviews';
  const allReviews = () => Store.get(REVIEWS, []).concat(SAMPLE_REVIEWS);
  const reviewsFor = listingId => allReviews().filter(r => r.listingId === listingId).sort((a, b) => b.at - a.at);
  const myReview = (listingId, email) => Store.get(REVIEWS, []).find(r => r.listingId === listingId && r.by === email) || null;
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
  const visitedConfirmed = (listingId, email) => allVisits().some(v => v.listingId === listingId && v.visitor === email && v.status === 'accepted' && v.start + v.mins * 60e3 < Date.now());
  const canReview = visitedConfirmed;
  function review(listing, user, r) {
    const all = Store.get(REVIEWS, []).filter(x => !(x.listingId === listing.id && x.by === user.email));
    if (r) all.unshift({ listingId: listing.id, owner: listing.owner || null, by: user.email, byName: user.name, home: r.home, lister: r.lister, text: r.text || '', at: Date.now() });
    return Store.set(REVIEWS, all);
  }

  // ---- Contact masking: the lister's number shows only once the visitor has a confirmed visit ----
  const canSeeContact = (listingId, email) => allVisits().some(v => v.listingId === listingId && v.visitor === email && v.status === 'accepted');

  // ---- Search alerts: "a 1 BHK under ₹25K in HSR", checked against homes listed after the alert ----
  const ALERTS = 'stayos.alerts.';
  const alerts = email => Store.get(ALERTS + email, []);
  const saveAlerts = (email, list) => Store.set(ALERTS + email, list);
  function addAlert(email, a) {
    const now = Date.now();
    const alert = { id: 'a' + now.toString(36), area: '', size: 'any', maxRent: null, on: true, created: now, seen: now, ...a };
    return saveAlerts(email, [alert, ...alerts(email)]) ? alert : null;
  }
  function updateAlert(email, id, patch) {
    saveAlerts(email, alerts(email).map(a => (a.id === id ? { ...a, ...patch } : a)));
  }
  const removeAlert = (email, id) => saveAlerts(email, alerts(email).filter(a => a.id !== id));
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

  // ---- Compare: up to three homes side by side, remembered per account ----
  const COMPARE = 'stayos.compare.';
  const compareIds = email => Store.get(COMPARE + email, []);
  const setCompare = (email, ids) => Store.set(COMPARE + email, ids.slice(0, 3));

  // Accepting one visit declines the other pending requests for the same time
  function setVisit(id, status) {
    const all = allVisits();
    const v = all.find(x => x.id === id);
    if (!v) return { visit: null, bumped: [] };
    v.status = status;
    v.updated = Date.now();
    (v.history ||= [{ status: 'pending', at: v.created }]).push({ status, at: v.updated });
    const bumped = [];
    if (status === 'accepted') {
      const end = v.start + v.mins * 60e3;
      all.forEach(o => {
        if (o.id !== v.id && o.listingId === v.listingId && o.status === 'pending' && o.start < end && o.start + o.mins * 60e3 > v.start) {
          o.status = 'declined';
          o.reason = 'Another visit was booked for this time';
          o.updated = v.updated;
          (o.history ||= [{ status: 'pending', at: o.created }]).push({ status: 'declined', at: v.updated });
          bumped.push(o);
        }
      });
    }
    Store.set(VISITS, all);
    return { visit: v, bumped };
  }

  return { EXPIRE_DAYS, listingState, expiresIn, isLive, setListingStatus, reviewsFor, myReview, canReview, review, canSeeContact, alerts, addAlert, updateAlert, removeAlert, alertMatches, liveSince, compareIds, setCompare, listings, saveListing, removeListing, threads, thread, threadFor, send, markRead, isUnread, unread, visits, visitsFor, openVisit, pendingVisits, requestVisit, setVisit, FLAG_REASONS, flagsFor, myFlag, canFlag, flag };
})();
