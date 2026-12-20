// Listing data and UI helpers shared by the landing page, auth pages and dashboard.
// SAMPLE_LISTINGS stands in for the listings API until the backend exists.

// Room illustration colours from NeoPOP's palette (100/300 walls, 500 accents).
const PALETTES = [
  '--wall:#E8DFFF;--floor:#B49AFF;--win:#F7FFC6;--sofa:#6A35FF;--plant:#3BFFAD;--pot:#FF426F;--art:#DEF46E',
  '--wall:#F7FFC6;--floor:#FFCB45;--win:#DDFFF1;--sofa:#0d0d0d;--plant:#29B379;--pot:#FF8744;--art:#6A35FF',
  '--wall:#FFE1E9;--floor:#FFA0B7;--win:#E8DFFF;--sofa:#AA3FFF;--plant:#3BFFAD;--pot:#0d0d0d;--art:#FFCB45',
  '--wall:#DDFFF1;--floor:#76FFC6;--win:#FBFFE6;--sofa:#FF426F;--plant:#1E8057;--pot:#6A35FF;--art:#0d0d0d',
  '--wall:#FFF8E5;--floor:#FFDB7D;--win:#E8DFFF;--sofa:#0d0d0d;--plant:#3BFFAD;--pot:#FF426F;--art:#B49AFF',
  '--wall:#FFEFE6;--floor:#FFC3A2;--win:#DDFFF1;--sofa:#6A35FF;--plant:#29B379;--pot:#0d0d0d;--art:#DEF46E',
];

// StayOs is live in Bengaluru only for now: homes must sit in a 560xxx pincode
const CITIES = {
  Bengaluru: { center: [12.955, 77.66], zoom: 12 },
};
const LIVE = { city: 'Bengaluru', pincode: '560', note: 'Live in Bengaluru’s 560 pincodes · more cities soon' };
const isLivePincode = pc => /^560\d{3}$/.test(String(pc || '').replace(/\s/g, ''));

const SAMPLE_LISTINGS = [
  { id: 's1', visitHours: { on: true, days: [6, 0], from: '10:00', to: '13:00', mins: 30 }, config: '3 BHK', title: 'Private room in 3 BHK', kind: 'Private room', moveOut: true, area: 'HSR Layout', city: 'Bengaluru', rent: 18500, deposit: 50000, furnishing: 'Fully furnished', extra: '2 flatmates', from: '2026-12-01', lat: 12.9116, lng: 77.6474, p: 0 },
  { id: 's2', visitHours: { on: true, days: [1, 2, 3, 4, 5], from: '18:00', to: '20:00', mins: 30 }, config: '2 BHK', title: 'Bright 2 BHK with balcony', kind: 'Full flat', moveOut: false, area: 'Bellandur', city: 'Bengaluru', rent: 38000, deposit: 150000, furnishing: 'Semi-furnished', extra: 'Family or bachelors', from: '2026-10-25', lat: 12.9279, lng: 77.6784, p: 1 },
  { id: 's3', config: '2 BHK', title: 'Twin-sharing near Silk Board', kind: 'Shared room', moveOut: false, area: 'BTM Layout', city: 'Bengaluru', rent: 9500, furnishing: 'Fully furnished', extra: 'Women only', from: '2026-11-15', lat: 12.9166, lng: 77.6101, p: 2 },
  { id: 's4', visitHours: { on: true, days: [3, 6], from: '11:00', to: '14:00', mins: 45 }, config: '1 BHK', title: '1 BHK lease takeover', kind: 'Full flat', moveOut: true, area: 'Koramangala', city: 'Bengaluru', rent: 28000, deposit: 100000, furnishing: 'Fully furnished', extra: '8 months left on lease', from: '2027-01-01', lat: 12.9352, lng: 77.6245, p: 3 },
  { id: 's5', visitHours: { on: true, days: [6, 0], from: '09:00', to: '12:00', mins: 60 }, config: '3 BHK', title: '3 BHK in gated society', kind: 'Full flat', moveOut: false, area: 'Sarjapura Road', city: 'Bengaluru', rent: 52000, deposit: 200000, furnishing: 'Unfurnished', extra: 'Pet friendly', from: '2026-12-01', lat: 12.9102, lng: 77.6862, p: 4 },
  { id: 's6', config: '2 BHK', title: 'Room with attached bath', kind: 'Private room', moveOut: true, area: 'Marathahalli', city: 'Bengaluru', rent: 14500, furnishing: 'Fully furnished', extra: '1 flatmate', from: '2026-11-20', lat: 12.9569, lng: 77.7011, p: 5 },
  { id: 's7', visitHours: { on: true, days: [1, 2, 3, 4, 5, 6], from: '17:30', to: '20:00', mins: 30 }, config: '2 BHK', title: 'Airy 2 BHK off 100 Ft Road', kind: 'Full flat', moveOut: false, area: 'Indiranagar', city: 'Bengaluru', rent: 45000, deposit: 150000, furnishing: 'Semi-furnished', extra: 'Bachelors welcome', from: '2026-11-10', lat: 12.9784, lng: 77.6408, p: 1 },
  { id: 's8', visitHours: { on: true, days: [0], from: '10:00', to: '16:00', mins: 30 }, config: '3 BHK', title: 'Room near ITPL', kind: 'Private room', moveOut: true, area: 'Whitefield', city: 'Bengaluru', rent: 13000, furnishing: 'Fully furnished', extra: '3 flatmates', from: '2026-11-15', lat: 12.9698, lng: 77.75, p: 2 },
  { id: 's9', config: '2 BHK', title: 'Lake-view room in shared flat', kind: 'Private room', moveOut: true, area: 'Hebbal', city: 'Bengaluru', rent: 22000, furnishing: 'Fully furnished', extra: '1 flatmate', from: '2026-12-05', lat: 13.0358, lng: 77.597, p: 4 },
  { id: 's10', config: '2 BHK', title: 'Shared room, 5 min to metro', kind: 'Shared room', moveOut: false, area: 'MG Road', city: 'Bengaluru', rent: 12000, furnishing: 'Fully furnished', extra: 'Men only', from: '2026-11-01', lat: 12.9756, lng: 77.6066, p: 3 },
  { id: 's11', config: '1 BHK', title: 'Compact 1 BHK near metro', kind: 'Full flat', moveOut: false, area: 'JP Nagar', city: 'Bengaluru', rent: 22000, deposit: 66000, furnishing: 'Semi-furnished', extra: 'Couples welcome', from: '2026-12-01', lat: 12.9063, lng: 77.5857, p: 5 },
  { id: 's12', config: '2 BHK', title: 'Room in 2 BHK, walk to work', kind: 'Private room', moveOut: true, area: 'Electronic City', city: 'Bengaluru', rent: 12500, furnishing: 'Fully furnished', extra: '1 flatmate', from: '2026-11-25', lat: 12.8452, lng: 77.6602, p: 0 },
  { id: 's13', config: '2 BHK', title: 'Family 2 BHK with parking', kind: 'Full flat', moveOut: false, area: 'Jayanagar', city: 'Bengaluru', rent: 34000, deposit: 100000, furnishing: 'Unfurnished', extra: 'Families', from: '2026-12-01', lat: 12.9299, lng: 77.5826, p: 1 },
];

// Sample homes were last updated a few days ago, so they show as live and fresh
// They're marked as samples everywhere they show, so nobody mistakes them for real homes
SAMPLE_LISTINGS.forEach((l, i) => { l.updated = Date.now() - ((i * 5) % 13 + 1) * 864e5; l.created = l.updated; l.sample = true; });
const sampleTag = l => (l.sample ? '<span class="sample-tag" title="An example home that shows how StayOs works. It isn’t for rent.">Sample</span>' : '');

// A few sample reviews so ratings show up before real visits happen
const SAMPLE_REVIEWS = [
  { listingId: 's1', byName: 'Renter', home: 5, lister: 4, text: 'Room matched the photos. Flatmates were friendly and the kitchen is well stocked.', at: Date.now() - 9 * 864e5, sample: true },
  { listingId: 's1', byName: 'Renter', home: 4, lister: 5, text: 'Quick replies and an easy visit. A bit of traffic noise in the evening.', at: Date.now() - 20 * 864e5, sample: true },
  { listingId: 's2', byName: 'Renter', home: 4, lister: 4, text: 'Good light and a big balcony. Water pressure was low on the top floor.', at: Date.now() - 6 * 864e5, sample: true },
  { listingId: 's5', byName: 'Renter', home: 5, lister: 5, text: 'Society is calm and well kept. The owner walked us through every charge.', at: Date.now() - 4 * 864e5, sample: true },
  { listingId: 's7', byName: 'Renter', home: 3, lister: 4, text: 'Nice area, but the flat needs a fresh coat of paint.', at: Date.now() - 12 * 864e5, sample: true },
];

// "Updated today", "Updated 3 days ago", "Updated 2 weeks ago"
function fmtAgo(ts, verb = 'Updated') {
  const days = Math.floor((Date.now() - ts) / 864e5);
  const when = days < 1 ? 'today' : days === 1 ? 'yesterday' : days < 14 ? `${days} days ago` : days < 60 ? `${Math.floor(days / 7)} weeks ago` : `${Math.floor(days / 30)} months ago`;
  return `${verb} ${when}`;
}

// Five stars, filled to the nearest half
function starsHTML(n, size = 12) {
  return `<span class="stars" style="--s:${size}px" aria-hidden="true">${[1, 2, 3, 4, 5].map(i => `<i class="${n >= i ? 'on' : n >= i - 0.5 ? 'half' : ''}"></i>`).join('')}</span>`;
}
// "★ 4.5 (3)" for cards and popups
const ratingChip = r => (r ? `<span class="rchip" title="${r.home} out of 5 from ${r.count} review${r.count === 1 ? '' : 's'}">★ ${r.home.toFixed(1)}<small>(${r.count})</small></span>` : '');

// Indian mobile numbers: keep the digits, show "+91 98450 12345", mask as "+91 98••• •••45"
const phoneDigits = p => String(p || '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
const isPhone = p => /^[6-9]\d{9}$/.test(phoneDigits(p));
const fmtPhone = p => { const d = phoneDigits(p); return `+91 ${d.slice(0, 5)} ${d.slice(5)}`; };
const maskPhone = p => { const d = phoneDigits(p) || '9800000000'; return `+91 ${d.slice(0, 2)}••• •••${d.slice(8)}`; };
// Phone numbers typed into chat before a visit is confirmed
const maskPhonesIn = text => text.replace(/(?:\+?91[\s-]?)?[6-9](?:[\s-]?\d){9}/g, '••••• •••••');

// Thin outline icons (Lucide shapes), always shown beside a label.
const ICONS = {
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  bed: '<path d="M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9"/>',
  sofa: '<path d="M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3"/><path d="M2 16a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v2H6v-2a2 2 0 0 0-4 0Z"/><path d="M4 18v2M20 18v2"/>',
  sparkle: '<path d="m12 3 1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2Z"/>',
  users: '<circle cx="9" cy="7" r="4"/><path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2M16 3.1a4 4 0 0 1 0 7.8M22 21v-2a4 4 0 0 0-3-3.9"/>',
  map: '<path d="M9 3 3 6v15l6-3 6 3 6-3V3l-6 3-6-3ZM9 3v15M15 6v15"/>',
  rupee: '<path d="M6 3h12M6 8h12M6 13l8.5 8M6 13h3a5 5 0 0 0 0-10"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
  arrowUpRight: '<path d="M7 17 17 7M7 7h10v10"/>',
  arrowLeft: '<path d="M15 18l-6-6 6-6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  arrowRight: '<path d="m9 18 6-6-6-6"/>',
  heart: '<path d="M12 20s-7-4.4-9.2-9A5 5 0 0 1 12 6a5 5 0 0 1 9.2 5c-2.2 4.6-9.2 9-9.2 9z"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  bellRing: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  camera: '<rect x="3" y="6" width="18" height="14" rx="2"/><circle cx="12" cy="13" r="3.5"/><path d="M8 6l1.5-2h5L16 6"/>',
  locate: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  message: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M6 10v10h12V10"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  shield: '<path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  minus: '<path d="M5 12h14"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  alert: '<path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>',
  xcircle: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/>',
  expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1 1"/><path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1-1"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  columns: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M9 4v16M15 4v16"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="1"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  play: '<path d="m7 4 13 8-13 8Z"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9Z"/>',
};
const icon = (name, size = 16) => `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

// Static markup marks icons with data-icon="name"; this fills them in.
function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach(el => {
    el.insertAdjacentHTML(el.dataset.iconEnd != null ? 'beforeend' : 'afterbegin', icon(el.dataset.icon, +el.dataset.iconSize || 16));
    el.removeAttribute('data-icon');
  });
}

const typeOf = l => (l.kind === 'Full flat' ? 'flat' : 'room');

// ---- Home details: sizes, house rules and the charges that apply to each kind of home ----
const CONFIGS = ['1 RK', '1 BHK', '2 BHK', '3 BHK', '4 BHK', 'Penthouse'];
const FURNISHING = ['Fully furnished', 'Semi-furnished', 'Unfurnished'];
const GENDERS = ['Any', 'Male', 'Female', 'Males preferred', 'Females preferred'];
const TENANTS = ['Bachelors', 'Family', 'Couple'];
const NOTICE = ['15 days', '1 month', '2 months', '3 months'];
const LOCK_IN = ['None', '3 months', '6 months', '11 months'];

// A room in a shared flat, a 1 RK, a 1–2 BHK, a 3–4 BHK or a penthouse each come with different costs
function homeGroup(kind, config) {
  if (kind !== 'Full flat') return 'room';
  if (config === '1 RK') return 'rk';
  if (config === 'Penthouse') return 'penthouse';
  return config === '3 BHK' || config === '4 BHK' ? 'large' : 'flat';
}
const ALL_HOMES = ['room', 'rk', 'flat', 'large', 'penthouse'];
// money: an amount in rupees (monthly ones count towards the monthly total); options: a choice
const CHARGES = [
  { key: 'maintenance', label: 'Maintenance', money: 'month', for: ALL_HOMES },
  { key: 'cook', label: 'Cook & cleaning share', money: 'month', for: ['room'] },
  { key: 'parkingFee', label: 'Parking charge', money: 'month', for: ['flat', 'large', 'penthouse'] },
  { key: 'club', label: 'Club & amenities', money: 'month', for: ['large', 'penthouse'] },
  { key: 'electricity', label: 'Electricity', options: ['As per bill', 'Prepaid meter', 'Included in rent'], for: ALL_HOMES },
  { key: 'water', label: 'Water', options: ['Included in rent', 'Fixed monthly', 'As per usage'], for: ALL_HOMES },
  { key: 'gas', label: 'Cooking gas', options: ['Piped gas', 'Cylinder', 'Not available'], for: ALL_HOMES },
  { key: 'wifi', label: 'Wi-Fi', options: ['Included in rent', 'Split with flatmates', 'Not available'], for: ['room', 'rk'] },
  { key: 'parking', label: 'Parking', options: ['None', 'Bike', 'Car', 'Bike & car'], for: ['rk', 'flat', 'large', 'penthouse'] },
  { key: 'powerBackup', label: 'Power backup', options: ['None', 'Lifts & common areas', 'Full backup'], for: ['flat', 'large', 'penthouse'] },
  { key: 'moveIn', label: 'Society move-in fee', money: 'once', for: ['flat', 'large', 'penthouse'] },
  { key: 'painting', label: 'Painting & cleaning on move-out', money: 'once', for: ['rk', 'flat', 'large', 'penthouse'] },
];
const chargesFor = (kind, config) => CHARGES.filter(c => c.for.includes(homeGroup(kind, config)));

// "2 BHK", "Private room in a 3 BHK", or the plain kind for older listings
const kindLabel = l => (l.kind === 'Full flat' ? l.config || 'Full flat' : l.config ? `${l.kind} in a ${l.config}` : l.kind);
// Rent plus every monthly charge that has an amount
const monthlyTotal = l => l.rent + chargesFor(l.kind, l.config).filter(c => c.money === 'month').reduce((t, c) => t + (+l.charges?.[c.key] || 0), 0);
// ---- Visiting hours: the days and window a lister is free, cut into slots ----
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const toMins = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
const fmtClock = mins => { const h = Math.floor(mins / 60), m = mins % 60; return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`; };
const fmtSlot = ts => { const d = new Date(ts); return `${d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}, ${fmtClock(d.getHours() * 60 + d.getMinutes())}`; };
// "Sat, Sun · 10 am – 1 pm"
function hoursLabel(h) {
  if (!h?.on || !h.days?.length) return '';
  const order = [1, 2, 3, 4, 5, 6, 0].filter(d => h.days.includes(d));
  // Runs of three or more days in a row read as a range: "Mon–Sat"
  const pos = order.map(d => (d + 6) % 7);
  const run = pos.length >= 3 && pos.every((p, i) => !i || p === pos[i - 1] + 1);
  const days = order.length === 7 ? 'Every day' : order.join() === '1,2,3,4,5' ? 'Weekdays' : order.join() === '6,0' ? 'Weekends'
    : run ? `${WEEKDAYS[order[0]]}–${WEEKDAYS[order[order.length - 1]]}` : order.map(d => WEEKDAYS[d]).join(', ');
  return `${days} · ${fmtClock(toMins(h.from))} – ${fmtClock(toMins(h.to))}`;
}
// The next `days` days that have free slots. A slot is taken when an accepted visit overlaps it;
// slots starting within the next 2 hours aren't offered.
function visitDays(l, visits = [], days = 14) {
  const h = l.visitHours;
  if (!h?.on || !h.days?.length) return [];
  const now = Date.now(), len = h.mins * 60e3;
  const booked = visits.filter(v => v.status === 'accepted').map(v => [v.start, v.start + v.mins * 60e3]);
  const out = [];
  for (let i = 0; i < days; i++) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + i);
    if (!h.days.includes(d.getDay())) continue;
    const slots = [];
    for (let m = toMins(h.from); m + h.mins <= toMins(h.to); m += h.mins) {
      const start = d.getTime() + m * 60e3;
      if (start < now + 2 * 3600e3) continue;
      slots.push({ start, label: fmtClock(m), taken: booked.some(([a, b]) => start < b && start + len > a) });
    }
    if (slots.length) out.push({ date: d, slots });
  }
  return out;
}

// Photo sections, in the order they're shown; photos without a section count as property photos
const PHOTO_CATS = [
  { key: 'property', label: 'Property' },
  { key: 'living', label: 'Living room' },
  { key: 'bedroom', label: 'Bedroom' },
  { key: 'kitchen', label: 'Kitchen' },
  { key: 'bathroom', label: 'Bathroom' },
  { key: 'balcony', label: 'Balcony' },
];
const photoCat = (l, i) => l.photoCats?.[i] || 'property';
// Older listings said "Furnished"
const normalizeListing = l => (l.furnishing === 'Furnished' ? { ...l, furnishing: 'Fully furnished' } : l);

// ---- Data written by other people (listings, visits, threads from the database) ----
// Text is escaped wherever it's shown; these keep IDs, links and numbers well-formed,
// because those go into attributes and maths unescaped.
const cleanId = v => String(v ?? '').replace(/[^\w-]/g, '').slice(0, 40);
const SAFE_PHOTO = /^(https:\/\/[^\s"'<>()\\]+|data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$/;
function cleanListing(raw) {
  const l = raw && typeof raw === 'object' ? raw : {};
  const str = (v, max = 200) => (v == null ? '' : String(v).slice(0, max));
  const num = v => (Number.isFinite(+v) ? +v : 0);
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  const photos = (Array.isArray(l.photos) ? l.photos : []).filter(p => typeof p === 'string' && SAFE_PHOTO.test(p)).slice(0, 12);
  const vh = l.visitHours && typeof l.visitHours === 'object' ? l.visitHours : null;
  const charges = {};
  if (l.charges && typeof l.charges === 'object') Object.entries(l.charges).slice(0, 20).forEach(([k, v]) => { if (/^\w{1,30}$/.test(k)) charges[k] = typeof v === 'number' ? v : str(v, 60); });
  return {
    ...l,
    id: cleanId(l.id),
    title: str(l.title, 120), area: str(l.area, 80), city: str(l.city, 40), society: str(l.society, 120),
    extra: str(l.extra, 160), description: str(l.description, 3000), ownerName: str(l.ownerName, 80),
    rent: num(l.rent), deposit: num(l.deposit), lat: num(l.lat), lng: num(l.lng),
    created: num(l.created), updated: num(l.updated), liveSince: num(l.liveSince) || undefined, rentedAt: num(l.rentedAt) || undefined,
    p: Math.abs(Math.trunc(num(l.p))) % PALETTES.length,
    status: ['live', 'paused', 'rented', 'removed'].includes(l.status) ? l.status : 'live',
    moveOut: !!l.moveOut, verified: !!l.verified,
    consent: ['pending', 'approved', 'declined'].includes(l.consent?.status) ? { status: l.consent.status } : undefined,
    removedReason: l.removedReason ? str(l.removedReason, 200) : undefined,
    photos,
    photoCats: (Array.isArray(l.photoCats) ? l.photoCats : []).slice(0, photos.length).map(c => str(c, 20).replace(/[^a-z]/g, '')),
    tenants: (Array.isArray(l.tenants) ? l.tenants : []).slice(0, 10).map(t => str(t, 30)),
    phone: str(l.phone, 20).replace(/\D/g, ''),
    pincode: str(l.pincode, 6).replace(/\D/g, ''),
    from: /^\d{4}-\d{2}-\d{2}$/.test(l.from) ? l.from : '',
    visitHours: vh ? { on: !!vh.on, days: (Array.isArray(vh.days) ? vh.days : []).map(Number).filter(d => d >= 0 && d <= 6), from: time.test(vh.from) ? vh.from : '10:00', to: time.test(vh.to) ? vh.to : '18:00', mins: Math.min(240, Math.max(10, num(vh.mins) || 30)) } : undefined,
    charges,
  };
}

function matchesFilter(l, filter) {
  if (filter === 'move') return l.moveOut;
  return filter === 'all' || typeOf(l) === filter;
}

function matchesQuery(l, q) {
  if (!q) return true;
  // Typos and short forms count: "kormangala" finds Koramangala, "hsr" finds HSR Layout
  return [l.title, l.area, l.society || '', l.city, l.kind, l.config || '', l.pincode || ''].some(s => placeMatches(s, q));
}

const fmtRent = n => '₹' + Number(n).toLocaleString('en-IN');
const fmtRentShort = n => '₹' + (n >= 1000 ? +(n / 1000).toFixed(1) + 'K' : n);

// One date format everywhere: "1 Dec", with the year only when it isn't this year.
function fmtDate(iso) {
  const d = new Date(iso + 'T00:00');
  if (isNaN(d)) return '';
  const opts = { day: 'numeric', month: 'short' };
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
  return d.toLocaleDateString('en-GB', opts);
}
function isAvailableNow(iso) {
  if (!iso) return true;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return new Date(iso + 'T00:00') <= today;
}
const fmtAvail = iso => (isAvailableNow(iso) ? 'Available now' : 'Available from ' + fmtDate(iso));
const fmtFrom = fmtAvail;

const firstName = name => String(name).trim().split(/\s+/)[0];
function listedBy(l) {
  if (l.mine) return 'Listed by you';
  return l.ownerName ? `Listed by ${esc(firstName(l.ownerName))}` : 'Listed on StayOs';
}

function fmtTime(ts) {
  const d = new Date(ts);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const roomArt = l => `<svg style="${PALETTES[l.p % PALETTES.length]}" aria-hidden="true"><use href="#room"/></svg>`;

// Cover image: the first uploaded photo, or the drawn room when there are none.
const listingArt = l => (l.photos?.length ? `<img src="${esc(l.photos[0])}" alt="">` : roomArt(l));

const locPill = (area, cls = '') => `<span class="pill ${cls}">${icon('pin')}${esc(area)}</span>`;

// Caps offer strip: one fact, four words at most.
const stripHTML = l => `<div class="strip"><span>${l.moveOut ? 'Move-out · Take over lease' : 'Free on StayOs'}</span><span aria-hidden="true">→</span></div>`;

// The room illustration every listing without photos draws, defined once per page.
function injectRoomSymbol() {
  if (document.getElementById('room')) return;
  const holder = document.createElement('div');
  holder.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <symbol id="room" viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice">
      <rect width="400" height="240" fill="var(--wall)"/>
      <rect y="178" width="400" height="62" fill="var(--floor)"/>
      <rect x="236" y="38" width="112" height="104" rx="6" fill="var(--win)" stroke="#0d0d0d" stroke-width="2"/>
      <path d="M292 38v104M236 90h112" stroke="#0d0d0d" stroke-width="2"/>
      <rect x="40" y="128" width="150" height="54" rx="12" fill="var(--sofa)" stroke="#0d0d0d" stroke-width="2"/>
      <rect x="52" y="106" width="126" height="34" rx="10" fill="var(--sofa)" stroke="#0d0d0d" stroke-width="2"/>
      <path d="M58 182v12M172 182v12" stroke="#0d0d0d" stroke-width="3" stroke-linecap="round"/>
      <circle cx="370" cy="156" r="22" fill="var(--plant)" stroke="#0d0d0d" stroke-width="2"/>
      <rect x="361" y="168" width="18" height="24" rx="3" fill="var(--pot)" stroke="#0d0d0d" stroke-width="2"/>
      <rect x="84" y="40" width="64" height="44" rx="4" fill="var(--art)" stroke="#0d0d0d" stroke-width="2"/>
      <path d="M0 178h400" stroke="#0d0d0d" stroke-width="2"/>
    </symbol></defs></svg>`;
  document.body.prepend(holder.firstElementChild);
}

function cardHTML(l) {
  return `<article class="lc" data-id="${l.id}" tabindex="0" aria-label="${esc(l.title)}, ${esc(l.area)}">
    <div class="ph">${listingArt(l)}${locPill(l.area)}</div>
    ${stripHTML(l)}
    <div class="lc-body">
      <h3 class="lc-name">${esc(l.title)}</h3>
      <div class="grp"><div class="r">${icon('calendar')}<span>${fmtAvail(l.from)}</span></div></div>
      <div class="grp">
        <div class="r">${icon('bed')}<span>${esc(kindLabel(l))}</span></div>
        <div class="r">${icon('sofa')}<span>${esc(l.furnishing)}</span></div>
        ${l.extra ? `<div class="r">${icon('sparkle')}<span>${esc(l.extra)}</span></div>` : ''}
      </div>
      <div class="grp"><div class="r">${icon('users')}<span>${listedBy(l)}</span></div></div>
      <div class="from">Rent</div>
      <div class="price">${fmtRent(l.rent)}</div>
      <div class="unit">/ month${l.deposit ? ` · ${fmtRent(l.deposit)} deposit` : ''}</div>
    </div>
  </article>`;
}

function pinIcon(l) {
  const cls = l.moveOut ? 'move' : typeOf(l);
  // A small random delay so pins pop in one after another rather than all at once
  const delay = Math.round(Math.random() * 260);
  // Homes visitors flagged get a red warning badge
  const flag = l.flags ? `<i class="pin-flag" title="Flagged by ${l.flags.count} visitor${l.flags.count === 1 ? '' : 's'}: ${l.flags.top}">!</i>` : '';
  return L.divIcon({ className: 'pin-wrap price-wrap', html: `<div class="pin ${cls}${l.flags ? ' flagged' : ''}" style="animation-delay:${delay}ms">${fmtRentShort(l.rent)}${flag}</div>`, iconSize: [0, 0] });
}

// "Flagged by 2 visitors · Fake listing"
const flagNote = (l, cls = 'flag-note') => (l.flags ? `<div class="${cls}">${icon('alert')}<span>Flagged by ${l.flags.count} visitor${l.flags.count === 1 ? '' : 's'} · ${esc(l.flags.top)}</span></div>` : '');

// Compact map card: photo on the left, the shortlisting facts on the right.
function popupHTML(l, actionHTML = '', footerHTML = '') {
  return `<div class="pop">
    <div class="ph pop-media">${listingArt(l)}${l.moveOut ? '<span class="pop-flag">Move-out</span>' : ''}</div>
    <div class="pop-b">
      <div class="pop-where">${icon('pin')}<span>${esc(l.area)}, ${esc(l.city)}</span></div>
      <strong>${esc(l.title)}</strong>
      ${flagNote(l)}
      <div class="r">${icon('calendar')}<span>${fmtAvail(l.from)}</span></div>
      <div class="pop-row">
        <div><span class="price">${fmtRent(l.rent)}</span><span class="unit">/ month</span></div>
        ${actionHTML}
      </div>
    </div>
    ${footerHTML ? `<div class="pop-foot">${footerHTML}</div>` : ''}
    <button type="button" class="pop-x" data-close-pop aria-label="Close">${icon('x', 14)}</button>
  </div>`;
}

// Keep the card clear of the map edges and the zoom buttons on the right.
const POPUP_OPTS = { closeButton: false, offset: [0, -40], maxWidth: 340, minWidth: 320, autoPanPaddingTopLeft: [20, 20], autoPanPaddingBottomRight: [70, 24] };

// Close button inside popups, and the legend steps aside while a popup is open.
function wirePopups(map) {
  map.getContainer().addEventListener('click', e => { if (e.target.closest('[data-close-pop]')) map.closePopup(); });
  const frame = map.getContainer().parentElement;
  let lastOpen = 0;
  map.on('popupopen', () => { lastOpen = Date.now(); frame.classList.add('pop-open'); });
  map.on('popupclose', () => {
    const closedAt = Date.now();
    setTimeout(() => { if (lastOpen < closedAt) frame.classList.remove('pop-open'); }, 30);
  });
}

// OpenStreetMap's public tiles are fine for development; for real traffic set a paid
// provider (MapTiler, Stadia, Mapbox) as tilesUrl in assets/config.js.
function addTiles(map) {
  const cfg = window.STAYOS_CONFIG || {};
  const osm = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
  const layer = L.tileLayer(cfg.tilesUrl || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: cfg.tilesUrl && cfg.tilesAttribution ? `${cfg.tilesAttribution} ${osm}` : osm,
    className: 'base-tiles',
    maxZoom: 19,
  }).addTo(map);
  // A shimmer sweeps the map while tiles are still arriving
  const box = map.getContainer();
  layer.on('loading', () => box.classList.add('tiles-loading'));
  layer.on('load', () => box.classList.remove('tiles-loading'));
  return layer;
}

// ---- Motion and maps ----
const MOTION = !matchMedia('(prefers-reduced-motion: reduce)').matches;

// Fractional zoom steps make wheel and button zooms glide instead of jump.
const MAP_OPTS = { zoomControl: false, zoomSnap: 0.25, zoomDelta: 0.5, wheelPxPerZoomLevel: 110, wheelDebounceTime: 25, minZoom: 4, maxZoom: 18 };

// Animated camera moves that fall back to a jump under reduced motion; both fire moveend.
function flyTo(map, latlng, zoom, duration = 0.9) {
  MOTION ? map.flyTo(latlng, zoom, { duration, easeLinearity: 0.2 }) : map.setView(latlng, zoom, { animate: false });
}
function flyToBounds(map, bounds, opts = {}) {
  MOTION ? map.flyToBounds(bounds, { duration: 0.9, easeLinearity: 0.2, ...opts }) : map.fitBounds(bounds, { ...opts, animate: false });
}

// Round zoom buttons, "show all", optional locate, and pins that shrink to dots when zoomed far out.
// A neighbourhood's page and counts must find its homes however the listing spells the area
const HOOD_TERMS = { 'sarjapura road': ['sarjapur'], 'hsr layout': ['hsr'], 'btm layout': ['btm'], 'mg road': ['mg road', 'm g road', 'm.g. road', 'mahatma gandhi road'], 'electronic city': ['electronic city', 'electronics city'], 'kadubeesanahalli': ['kadubeesanahalli', 'kadubisanahalli'], 'doddanekkundi': ['doddanekkundi', 'doddanekundi'], 'mahadevapura': ['mahadevapura', 'mahadevpura'], 'bannerghatta road': ['bannerghatta'], 'jp nagar': ['jp nagar', 'j p nagar', 'j.p. nagar', 'j. p. nagar'] };
const hoodTerms = name => HOOD_TERMS[String(name).toLowerCase()] || [String(name).toLowerCase()];
const inHood = (area, name) => { const a = String(area || '').toLowerCase(); return hoodTerms(name).some(t => a.includes(t)); };

// Numbered clusters whose centres fall close together get nudged apart so no count is hidden.
// Only the drawing moves, by a few pixels; the cluster stays where it is on the map.
function declutterClusters(map) {
  const pane = map.getPane('markerPane');
  let timer = 0;
  const run = () => {
    const els = [...pane.querySelectorAll('.mcl')];
    els.forEach(e => { e.style.transform = ''; });
    const pts = els.map(e => { const r = e.getBoundingClientRect(); return { e, x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 + 5, dx: 0, dy: 0 }; }).filter(p => p.r > 5);
    for (let pass = 0; pass < 8; pass++) {
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i], b = pts[j];
        let vx = (b.x + b.dx) - (a.x + a.dx), vy = (b.y + b.dy) - (a.y + a.dy);
        const d = Math.hypot(vx, vy) || 1, gap = a.r + b.r - d;
        if (gap <= 0) continue;
        vx /= d; vy /= d;
        a.dx -= vx * gap / 2; a.dy -= vy * gap / 2; b.dx += vx * gap / 2; b.dy += vy * gap / 2;
      }
    }
    pts.forEach(p => { if (p.dx || p.dy) p.e.style.transform = `translate(${p.dx.toFixed(1)}px, ${p.dy.toFixed(1)}px)`; });
  };
  new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(run, 280); }).observe(pane, { childList: true });
  map.on('zoomend', () => { clearTimeout(timer); timer = setTimeout(run, 320); });
}

function enhanceMap(map, { fit, locate } = {}) {
  const Controls = L.Control.extend({
    options: { position: 'bottomright' },
    onAdd() {
      const el = L.DomUtil.create('div', 'map-ctl');
      el.innerHTML = `<button type="button" data-z="in" aria-label="Zoom in">${icon('plus', 18)}</button>
        <button type="button" data-z="out" aria-label="Zoom out">${icon('minus', 18)}</button>
        ${fit ? `<button type="button" data-z="fit" aria-label="Show all homes">${icon('expand', 16)}</button>` : ''}
        ${locate ? `<button type="button" data-z="me" aria-label="Go to my location">${icon('locate', 18)}</button>` : ''}`;
      L.DomEvent.disableClickPropagation(el);
      L.DomEvent.disableScrollPropagation(el);
      el.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b || b.disabled) return;
        const z = b.dataset.z;
        if (z === 'in') flyTo(map, map.getCenter(), Math.min(map.getZoom() + 1, map.getMaxZoom()), 0.45);
        if (z === 'out') flyTo(map, map.getCenter(), Math.max(map.getZoom() - 1, map.getMinZoom()), 0.45);
        if (z === 'fit') fit();
        if (z === 'me') locate(b);
      });
      const sync = () => {
        el.querySelector('[data-z="in"]').disabled = map.getZoom() >= map.getMaxZoom();
        el.querySelector('[data-z="out"]').disabled = map.getZoom() <= map.getMinZoom();
      };
      map.on('zoomend', sync);
      setTimeout(sync);
      return el;
    },
  });
  new Controls().addTo(map);
  const depth = () => map.getContainer().classList.toggle('far', map.getZoom() < 11.5);
  map.on('zoomend', depth);
  map.whenReady(depth);
}

// Centres the map on the viewer, if the browser lets us.
function locateMe(map, btn) {
  if (!navigator.geolocation) return showToast('Location isn’t available in this browser.', 'warning');
  btn?.classList.add('busy');
  navigator.geolocation.getCurrentPosition(
    pos => { btn?.classList.remove('busy'); flyTo(map, [pos.coords.latitude, pos.coords.longitude], 14); },
    () => { btn?.classList.remove('busy'); showToast('Couldn’t get your location. Check the browser’s permission.', 'warning'); },
    { timeout: 8000 },
  );
}

// Staggered fade-up for freshly rendered cards.
function animateIn(nodes) {
  if (!MOTION) return;
  [...nodes].forEach((el, i) => { el.style.setProperty('--i', Math.min(i, 8)); el.classList.add('enter'); });
}

function cityBounds(listings, city) {
  const pts = listings.filter(l => l.city === city).map(l => [l.lat, l.lng]);
  return pts.length ? L.latLngBounds(pts).pad(0.25) : null;
}

// Frames every listing in a city, or the city centre when it has none yet.
function showCity(map, listings, city, animate = true) {
  const b = cityBounds(listings, city);
  const c = CITIES[city] || CITIES.Bengaluru;
  if (b) animate ? flyToBounds(map, b, { maxZoom: 14 }) : map.fitBounds(b, { maxZoom: 14, animate: false });
  else animate ? flyTo(map, c.center, c.zoom) : map.setView(c.center, c.zoom, { animate: false });
}

// ---- Blog links stay hidden until at least one post is published ----
async function showBlogLinks(root = document) {
  const links = root.querySelectorAll('[data-blog-link]');
  if (!links.length) return;
  let n = null;
  try { const c = JSON.parse(sessionStorage.getItem('stayos.blogCount') || 'null'); if (c && Date.now() - c.at < 6e5) n = c.n; } catch {}
  if (n === null && typeof Auth !== 'undefined' && Auth.client) {
    const { count } = await Auth.client.from('blog_posts').select('id', { count: 'exact', head: true }).eq('status', 'published');
    n = count || 0;
    try { sessionStorage.setItem('stayos.blogCount', JSON.stringify({ n, at: Date.now() })); } catch {}
  }
  links.forEach(a => { a.hidden = !n; });
}
document.addEventListener('DOMContentLoaded', () => showBlogLinks());

// ---- Light and dark: dark by default, the choice is remembered in this browser ----
const Theme = {
  current: () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'),
  set(t) {
    if (t === 'light') document.documentElement.dataset.theme = 'light'; else delete document.documentElement.dataset.theme;
    try { localStorage.setItem('stayos.theme', t); } catch {}
    document.querySelectorAll('[data-theme-toggle]').forEach(b => Theme.paint(b));
  },
  toggle() { Theme.set(Theme.current() === 'light' ? 'dark' : 'light'); },
  paint(b) {
    const dark = Theme.current() === 'dark';
    b.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    b.title = b.getAttribute('aria-label');
    if (b.dataset.themeToggle === 'text') b.textContent = dark ? 'Light mode' : 'Dark mode';
    else b.innerHTML = dark ? ICON_SUN : ICON_MOON;
  },
};
const ICON_SUN = '<svg class="ico" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const ICON_MOON = '<svg class="ico" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
// Any element with data-theme-toggle becomes the switch
document.addEventListener('click', e => { const b = e.target.closest('[data-theme-toggle]'); if (b) { e.preventDefault(); Theme.toggle(); } });
const paintThemeToggles = (root = document) => root.querySelectorAll('[data-theme-toggle]').forEach(b => Theme.paint(b));
document.addEventListener('DOMContentLoaded', () => paintThemeToggles());

// Status toast: success, info, warning or error, always with an icon and one sentence.
let toastTimer;
const TOAST_ICON = { success: 'check', info: 'info', warning: 'alert', error: 'xcircle' };
function showToast(msg, kind = 'success') {
  let t = document.getElementById('toast');
  if (!t) {
    t = Object.assign(document.createElement('div'), { id: 'toast' });
    document.body.append(t);
  }
  const duration = kind === 'error' ? 5000 : 3200;
  t.className = 'toast ' + kind;
  t.style.setProperty('--life', duration + 'ms');
  t.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  t.innerHTML = `${icon(TOAST_ICON[kind] || 'check')}<span>${esc(msg)}</span><i class="toast-life" aria-hidden="true"></i>`;
  requestAnimationFrame(() => t.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), duration);
}

// Copies text, falling back to a hidden textarea where the Clipboard API is blocked.
function copyText(text) {
  const legacy = () => new Promise((resolve, reject) => {
    const ta = Object.assign(document.createElement('textarea'), { value: text });
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-100px;opacity:0';
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    ok ? resolve() : reject(new Error('copy blocked'));
  });
  return navigator.clipboard?.writeText ? navigator.clipboard.writeText(text).catch(legacy) : legacy();
}

// ---- Scroll reveals ----
// [data-reveal] fades up when it enters the viewport; [data-reveal="stagger"] reveals its children one by one.
function initReveal(root = document) {
  const els = [...root.querySelectorAll('[data-reveal]:not(.in)')];
  els.filter(el => el.dataset.reveal === 'stagger').forEach(setStagger);
  if (!MOTION || !('IntersectionObserver' in window)) {
    els.forEach(el => { el.classList.add('in'); el.dispatchEvent(new CustomEvent('reveal')); });
    return;
  }
  const io = new IntersectionObserver(entries => entries.forEach(en => {
    if (!en.isIntersecting) return;
    en.target.classList.add('in');
    en.target.dispatchEvent(new CustomEvent('reveal'));
    io.unobserve(en.target);
  }), { rootMargin: '0px 0px -8% 0px', threshold: 0.1 });
  els.forEach(el => io.observe(el));
}

// Numbers the children of an element so CSS can delay each one a little more.
function setStagger(el, max = 12) {
  [...el.children].forEach((c, i) => c.style.setProperty('--n', Math.min(i, max)));
}

// Counts a figure like "₹5,000" or "100%" up from zero, easing out.
function countUp(el, duration = 1100) {
  const m = el.textContent.match(/^(\D*)([\d,]+)(.*)$/);
  if (!m || !MOTION) return;
  const target = parseInt(m[2].replace(/,/g, ''), 10);
  if (!target) return;
  const start = performance.now();
  const step = now => {
    const p = Math.min(1, (now - start) / duration);
    el.textContent = m[1] + Math.round(target * (1 - Math.pow(1 - p, 3))).toLocaleString('en-IN') + m[3];
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---- Search suggestions ----
// Areas and cities that appear in the listings, with how many places each has.
function placeOptions(listings) {
  const areas = new Map(), cities = new Map();
  listings.forEach(l => {
    const a = areas.get(l.area.toLowerCase()) || { label: l.area, sub: l.city, type: 'area', city: l.city, count: 0 };
    a.count++; areas.set(l.area.toLowerCase(), a);
    const c = cities.get(l.city) || { label: l.city, sub: 'City', type: 'city', city: l.city, count: 0 };
    c.count++; cities.set(l.city, c);
  });
  return [...cities.values(), ...areas.values()];
}

// Common Bengaluru spellings and short forms people type, mapped to the names maps use
const PLACE_FIXES = {
  whitefeild: 'whitefield', whitfield: 'whitefield', marathalli: 'marathahalli', marthahalli: 'marathahalli', marathahali: 'marathahalli',
  kormangala: 'koramangala', koramangla: 'koramangala', kormanagala: 'koramangala', bannerghata: 'bannerghatta', banerghatta: 'bannerghatta',
  indranagar: 'indiranagar', indiranagr: 'indiranagar', jaynagar: 'jayanagar', jayangar: 'jayanagar', hebal: 'hebbal', bellendur: 'bellandur',
  belandur: 'bellandur', malleswaram: 'malleshwaram', maleshwaram: 'malleshwaram',
  mahadevpura: 'mahadevapura', kundanhalli: 'kundalahalli', banaswadi: 'banasawadi', sarjapur: 'sarjapura', electronics: 'electronic',
  ecity: 'electronic city', 'e-city': 'electronic city', marketcity: 'market city', bangalore: 'bengaluru', blr: 'bengaluru', hsr: 'hsr layout',
  btm: 'btm layout', bsk: 'banashankari', rr: 'rajarajeshwari', kalyannagar: 'kalyan nagar', rtnagar: 'rt nagar', hrbr: 'hrbr layout',
  bommanhalli: 'bommanahalli', bomanahalli: 'bommanahalli', domaluru: 'domlur', thanisandra: 'thanisandra', kadugodi: 'kadugodi',
};
// "whitefeild" → "whitefield", "ecity" → "electronic city"; leaves the rest alone
const fixPlaceQuery = q => String(q || '').trim().split(/\s+/).map(w => PLACE_FIXES[w.toLowerCase()] || w).join(' ');
// Letters and digits only, for comparing names
const normPlace = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// Edit distance, capped: enough to spot a slip of one or two letters
function editDistance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}
// Does a place name match what was typed, allowing a typo or two in longer words?
function placeMatches(label, q) {
  const L = normPlace(label), n = normPlace(q), f = normPlace(fixPlaceQuery(q));
  if (!n) return false;
  if (L.includes(n) || L.includes(f)) return true;
  if (n.length < 5) return false;
  const tol = n.length >= 8 ? 2 : 1;
  return L.split(' ').some((w, i, ws) => editDistance(ws.slice(i).join(' ').slice(0, n.length), n, tol) <= tol);
}

// Scroll a dropdown fully into view, clear of the phone tab bar at the bottom
function revealBelow(el) {
  const bar = document.querySelector('.rail');
  const barTop = bar && getComputedStyle(bar).position === 'fixed' && bar.getBoundingClientRect().top > innerHeight / 2 ? bar.getBoundingClientRect().top : innerHeight;
  const over = el.getBoundingClientRect().bottom - (barTop - 12);
  if (over <= 0) return;
  let sc = el.parentElement;
  while (sc && sc !== document.body && !(/(auto|scroll)/.test(getComputedStyle(sc).overflowY) && sc.scrollHeight > sc.clientHeight)) sc = sc.parentElement;
  (sc && sc !== document.body ? sc : window).scrollBy({ top: over, behavior: MOTION ? 'smooth' : 'auto' });
}

// Suggestion list under a search input: arrows move, Enter picks, Escape closes.
// getOptions gives instant local matches; optional getRemote(q) adds places from the map
// as you type (debounced), shown in their own group.
function attachSuggest(input, getOptions, onPick, getRemote) {
  const host = input.closest('.input');
  const box = document.createElement('div');
  box.className = 'suggest';
  box.id = input.id + '-suggest';
  box.setAttribute('role', 'listbox');
  box.hidden = true;
  host.style.position = 'relative';
  host.append(box);
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', box.id);
  input.setAttribute('aria-expanded', 'false');
  let items = [], idx = -1, seq = 0, loading = false, remoteTimer;

  const query = () => input.value.trim().toLowerCase();
  const mark = (text, q) => {
    const i = text.toLowerCase().indexOf(q);
    return i < 0 || !q ? esc(text) : esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length));
  };
  function row(o, i, q) {
    const place = o.type === 'place';
    const tail = place ? 'Map' : `${o.count} home${o.count === 1 ? '' : 's'}`;
    return `<div role="option" id="${box.id}-${i}" class="sg${i === idx ? ' on' : ''}${place ? ' place' : ''}" aria-selected="${i === idx}" data-i="${i}">
      ${icon(o.type === 'city' ? 'map' : place ? 'search' : 'pin')}<span><b>${mark(o.label, q)}</b><small>${esc(o.sub || '')}</small></span><em>${tail}</em></div>`;
  }
  function render() {
    const q = query();
    let html = '', group = null;
    items.forEach((o, i) => {
      const g = o.type === 'place' ? 'Places on the map' : 'Homes on StayOs';
      if (getRemote && g !== group) { html += `<div class="sg-head" role="presentation">${g}</div>`; group = g; }
      html += row(o, i, q);
    });
    if (loading) html += '<div class="sg-head sg-loading" role="presentation">Searching the map…</div>';
    box.innerHTML = html;
    box.hidden = !items.length && !loading;
    // The list grows as map results arrive, so keep it in view each time
    if (!box.hidden) requestAnimationFrame(() => revealBelow(box));
    input.setAttribute('aria-expanded', String(!box.hidden));
    if (idx >= 0) input.setAttribute('aria-activedescendant', `${box.id}-${idx}`); else input.removeAttribute('aria-activedescendant');
  }
  function update() {
    const q = query();
    const pos = o => { const i = o.label.toLowerCase().indexOf(q); return i < 0 ? 99 : i; };
    items = q ? getOptions().filter(o => placeMatches(o.label, q))
      .sort((a, b) => pos(a) - pos(b))
      .slice(0, getRemote ? 4 : 6) : [];
    idx = -1;
    clearTimeout(remoteTimer);
    const my = ++seq;
    loading = !!getRemote && q.length >= 3;
    if (loading) {
      remoteTimer = setTimeout(async () => {
        let places = [];
        try { places = await getRemote(input.value.trim()); } catch { /* the local matches still stand */ }
        if (my !== seq || document.activeElement !== input) return;
        const seen = new Set(items.map(o => o.label.toLowerCase()));
        items = items.concat(places.filter(p => !seen.has(p.label.toLowerCase())).slice(0, 5));
        loading = false;
        render();
      }, 280);
    }
    render();
  }
  function close() {
    seq++;
    clearTimeout(remoteTimer);
    items = [];
    loading = false;
    render();
  }
  function pick(o) {
    input.value = o.label;
    close();
    onPick(o);
  }
  input.addEventListener('input', update);
  input.addEventListener('focus', update);
  input.addEventListener('blur', () => setTimeout(close, 120));
  input.addEventListener('keydown', e => {
    if (box.hidden || !items.length) { if (e.key === 'Escape' && !box.hidden) close(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); idx = (idx + 1) % items.length; render(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); idx = (idx - 1 + items.length) % items.length; render(); }
    else if (e.key === 'Enter' && idx >= 0) { e.preventDefault(); pick(items[idx]); }
    else if (e.key === 'Escape') { e.stopPropagation(); close(); }
  });
  box.addEventListener('mousedown', e => {
    const r = e.target.closest('[data-i]');
    if (r) { e.preventDefault(); pick(items[+r.dataset.i]); }
  });
  return { close };
}

// ---- NeoPOP dropdowns ----
// Replaces how a native <select> looks and opens (native menus don't open in every
// embedded browser) while keeping the <select> as the source of truth: forms still
// read select.value, and setting select.value or form.reset() updates the button.
const SELECT_VALUE = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
function enhanceSelects(root = document) {
  root.querySelectorAll('.input select:not([data-dd])').forEach(enhanceSelect);
}
function enhanceSelect(sel) {
  sel.dataset.dd = '1';
  const host = sel.closest('.input');
  host.classList.add('dd');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'dd-btn';
  btn.setAttribute('aria-haspopup', 'listbox');
  btn.setAttribute('aria-expanded', 'false');
  const label = sel.id && document.querySelector(`label[for="${sel.id}"]`);
  if (label) { label.htmlFor = ''; label.addEventListener('click', () => btn.focus()); }
  btn.setAttribute('aria-label', sel.getAttribute('aria-label') || label?.textContent.trim() || 'Choose');
  const menu = document.createElement('div');
  menu.className = 'dd-menu';
  menu.setAttribute('role', 'listbox');
  menu.hidden = true;
  sel.tabIndex = -1;
  sel.setAttribute('aria-hidden', 'true');
  sel.after(btn, menu);
  let idx = -1;

  const opts = () => [...sel.options].filter(o => !o.disabled && !o.hidden);
  const refresh = () => {
    const o = sel.selectedOptions[0];
    btn.innerHTML = `<span class="${o && o.value === '' ? 'ph' : ''}">${esc(o ? o.text : 'Choose')}</span>${icon('chevronDown', 16)}`;
  };
  Object.defineProperty(sel, 'value', { configurable: true, get() { return SELECT_VALUE.get.call(this); }, set(v) { SELECT_VALUE.set.call(this, v); refresh(); } });
  sel.form?.addEventListener('reset', () => setTimeout(refresh));
  sel.addEventListener('change', refresh);

  function paint() {
    menu.querySelectorAll('.dd-opt').forEach((b, i) => {
      b.classList.toggle('hi', i === idx);
      if (i === idx) b.scrollIntoView({ block: 'nearest' });
    });
  }
  function open() {
    if (!menu.hidden) return;
    document.querySelectorAll('.dd-menu:not([hidden])').forEach(m => m.closeDd?.());
    const list = opts();
    menu.innerHTML = `<div class="dd-list">${list.map((o, i) => `<button type="button" role="option" class="dd-opt${o.selected ? ' on' : ''}" aria-selected="${o.selected}" data-i="${i}" style="--i:${i}">${esc(o.text)}${o.selected ? icon('check', 14) : ''}</button>`).join('')}</div>`;
    idx = Math.max(0, list.findIndex(o => o.selected));
    // Fit inside whatever scrolls around it (a drawer's form, say): open upwards when
    // there's more room above, otherwise scroll just enough to show the whole menu
    let box = host.parentElement;
    while (box && box !== document.body && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    const area = box && box !== document.body ? box.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    const r = host.getBoundingClientRect(), need = Math.min(280, list.length * 42 + 12) + 8;
    const below = area.bottom - r.bottom, above = r.top - area.top;
    menu.classList.toggle('up', below < need && above > below);
    menu.hidden = false;
    host.classList.add('open');
    btn.setAttribute('aria-expanded', 'true');
    paint();
    if (below < need && above <= below) menu.scrollIntoView({ block: 'nearest', behavior: MOTION ? 'smooth' : 'auto' });
    setTimeout(() => document.addEventListener('pointerdown', outside), 0);
  }
  function close() {
    if (menu.hidden) return;
    menu.hidden = true;
    host.classList.remove('open');
    btn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside);
  }
  menu.closeDd = close;
  function pick(i) {
    const o = opts()[i];
    close();
    btn.focus();
    if (!o || o.selected) return;
    sel.value = o.value;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const outside = e => { if (!host.contains(e.target)) close(); };

  btn.addEventListener('click', () => (menu.hidden ? open() : close()));
  menu.addEventListener('click', e => { const b = e.target.closest('.dd-opt'); if (b) pick(+b.dataset.i); });
  btn.addEventListener('keydown', e => {
    const n = opts().length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (menu.hidden) return open();
      idx = (idx + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
      paint();
    } else if ((e.key === 'Enter' || e.key === ' ') && !menu.hidden) { e.preventDefault(); pick(idx); }
    else if (e.key === 'Escape' && !menu.hidden) { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') close();
    else if (e.key.length === 1 && /\S/.test(e.key)) {
      // Jump to the first option starting with the typed letter
      const j = opts().findIndex(o => o.text.toLowerCase().startsWith(e.key.toLowerCase()));
      if (j >= 0) { if (menu.hidden) open(); idx = j; paint(); }
    }
  });
  refresh();
}

// Phones: mark a sideways-scrolling nav row while more links sit past its right edge (the CSS fades that edge)
(function () {
  function mark(nav) {
    const more = nav.scrollWidth - nav.clientWidth - nav.scrollLeft > 4;
    nav.classList.toggle('nav-more', more);
  }
  function wire() {
    document.querySelectorAll('.glassnav nav, header nav, .mainnav').forEach(nav => {
      if (nav.dataset.moreWired) return;
      nav.dataset.moreWired = '1';
      nav.addEventListener('scroll', () => mark(nav), { passive: true });
      mark(nav);
    });
  }
  const all = () => document.querySelectorAll('.glassnav nav, header nav, .mainnav').forEach(mark);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
  addEventListener('load', () => { wire(); all(); });
  addEventListener('resize', all);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(all);
})();
