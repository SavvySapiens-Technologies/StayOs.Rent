// One standard share preview for every property link. WhatsApp, Google, X, LinkedIn and
// Facebook read a page's tags without running its JavaScript, so the edge functions put the
// listing's own title, description, photo and keywords into the HTML before it's sent.
// Every home gets the same shape of card:
//   title        "1 BHK for rent in Koramangala, Bengaluru · ₹25,000/month"
//   description  "<listing title>. Semi-furnished · ₹1,00,000 deposit · listed by the owner. …"
//   image        the first listing photo, or the StayOs card (1200×630) when there is none

import { supabasePublic } from './supabase-public.mjs';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rupees = n => '₹' + Number(n || 0).toLocaleString('en-IN');
const FALLBACK_ALT = 'StayOs: your next home is someone’s move-out. Bengaluru, free to use.';

export const cleanId = s => String(s || '').replace(/[^\w-]/g, '').slice(0, 40);

// The monthly charges that count towards a home's monthly total, by kind of home. This mirrors
// CHARGES (money: 'month') and monthlyTotal in assets/shared.js, which the edge can't import
// because it touches the page; change both together.
const MONTHLY = [
  { key: 'maintenance', label: 'Maintenance', for: ['room', 'rk', 'flat', 'large', 'penthouse'] },
  { key: 'cook', label: 'Cook & cleaning share', for: ['room'] },
  { key: 'parkingFee', label: 'Parking charge', for: ['flat', 'large', 'penthouse'] },
  { key: 'club', label: 'Club & amenities', for: ['large', 'penthouse'] },
];
const homeGroup = l => l.kind !== 'Full flat' ? 'room' : l.config === '1 RK' ? 'rk' : l.config === 'Penthouse' ? 'penthouse' : l.config === '3 BHK' || l.config === '4 BHK' ? 'large' : 'flat';
// Rent, each monthly charge with an amount, and their sum
export function monthlyCost(l) {
  const g = homeGroup(l);
  const lines = MONTHLY.filter(c => c.for.includes(g) && +l.charges?.[c.key]).map(c => ({ label: c.label, amount: +l.charges[c.key] }));
  return { rent: +l.rent || 0, lines, total: (+l.rent || 0) + lines.reduce((t, c) => t + c.amount, 0) };
}

export async function fetchListing(origin, id) {
  const { url: base, key } = await supabasePublic(origin);
  if (!base || !key) return { error: `missing:${base ? '' : 'url '}${key ? '' : 'key'}`.trim() };
  try {
    const res = await fetch(`${base}/rest/v1/listings?id=eq.${id}&select=data`, { headers: { apikey: key } });
    const l = (await res.json())?.[0]?.data;
    if (!l || l.status === 'removed') return { error: `not-found:${res.status}` };
    return { listing: l };
  } catch (e) { return { error: 'error:' + String(e.message || e).slice(0, 60) }; }
}

// The standard card for one home
export function preview(l, origin, id) {
  const area = l.area || 'Bengaluru';
  const kind = l.kind === 'Full flat' ? l.config || 'Full flat' : l.config ? `${l.kind} in a ${l.config}` : l.kind || 'Home';
  // Only the lister's first name, as on the listing itself
  const by = l.ownerName ? String(l.ownerName).trim().split(/\s+/)[0] : '';
  const rented = l.status === 'rented';
  const title = `${kind} for rent in ${area}, Bengaluru · ${rupees(l.rent)}/month${rented ? ' (rented)' : ''}`;
  const facts = [l.furnishing, l.deposit ? `${rupees(l.deposit)} deposit` : '', by ? `listed by ${by}` : ''].filter(Boolean).join(' · ');
  const name = String(l.title || '').trim().replace(/[.!]+$/, '');
  const desc = `${name ? name + '. ' : ''}${facts ? facts[0].toUpperCase() + facts.slice(1) + '. ' : ''}See the monthly total, house rules, nearby hospitals and visiting hours on StayOs. No StayOs fees, free to use.`;
  const photos = (l.photos || []).filter(p => typeof p === 'string' && p.startsWith('https://'));
  const keywords = [
    `${kind} for rent in ${area}`, `flats for rent in ${area}`, `rooms for rent in ${area}`, `house for rent in ${area}`,
    l.kind === 'Full flat' && l.config ? `${l.config} for rent in Bangalore` : '',
    l.moveOut ? `lease takeover ${area}` : '', l.moveOut ? `replacement flatmate ${area}` : '',
    l.kind && l.kind !== 'Full flat' ? `PG alternative ${area}` : '', l.furnishing ? `${l.furnishing} flat ${area}` : '',
    l.pincode ? `rent ${l.pincode}` : '', `flats for rent ${area}`, 'rent in Bengaluru', 'flats for rent in Bangalore', 'StayOs',
  ].filter((k, i, all) => k && all.findIndex(o => o.toLowerCase() === k.toLowerCase()) === i);
  return {
    title, desc, kind, by, keywords,
    canonical: `${origin}/home?id=${id}`,
    image: photos[0] || `${origin}/assets/og.png`,
    imageAlt: photos[0] ? `${kind} in ${area}, Bengaluru: photo from the listing` : FALLBACK_ALT,
    isFallbackImage: !photos[0],
    photos,
  };
}

// Writes the card into the page's <head>, replacing whatever generic tags it had
export function applyPreview(html, p) {
  // Function replacers: a listing's text must never be read as a replacement pattern ($&, $`)
  const set = (re, tag) => { html = re.test(html) ? html.replace(re, () => tag) : html.replace('</head>', () => tag + '\n</head>'); };
  set(/<title>[^<]*<\/title>/, `<title>${esc(p.title)} — StayOs</title>`);
  set(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(p.desc)}">`);
  set(/<meta name="keywords"[^>]*>/, `<meta name="keywords" content="${esc(p.keywords.join(', '))}">`);
  set(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${esc(p.canonical)}">`);
  set(/<meta property="og:type"[^>]*>/, '<meta property="og:type" content="website">');
  set(/<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${esc(p.canonical)}">`);
  set(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(p.title)}">`);
  set(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(p.desc)}">`);
  set(/<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${esc(p.image)}">`);
  set(/<meta property="og:image:alt"[^>]*>/, `<meta property="og:image:alt" content="${esc(p.imageAlt)}">`);
  // The size is only known for the StayOs card; for a listing photo the sites measure it themselves
  html = html.replace(/<meta property="og:image:(?:width|height)"[^>]*>/g, '');
  if (p.isFallbackImage) set(/<meta property="og:image:alt"[^>]*>/, `<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(p.imageAlt)}">`);
  set(/<meta name="twitter:card"[^>]*>/, '<meta name="twitter:card" content="summary_large_image">');
  set(/<meta name="twitter:title"[^>]*>/, `<meta name="twitter:title" content="${esc(p.title)}">`);
  set(/<meta name="twitter:description"[^>]*>/, `<meta name="twitter:description" content="${esc(p.desc)}">`);
  set(/<meta name="twitter:image"[^>]*>/, `<meta name="twitter:image" content="${esc(p.image)}">`);
  set(/<meta name="twitter:image:alt"[^>]*>/, `<meta name="twitter:image:alt" content="${esc(p.imageAlt)}">`);
  return html;
}
