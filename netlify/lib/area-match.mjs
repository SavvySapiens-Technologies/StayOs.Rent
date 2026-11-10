// Which neighbourhood page a listing belongs to, for the edge functions.
// Matching is the same as HOOD_TERMS / inHood in assets/shared.js (change both together); the
// pages come from netlify/lib/areas.mjs, which tools/build_areas.py generates.
import areas from './areas.mjs';

export const HOOD_TERMS = { 'sarjapura road': ['sarjapur'], 'hsr layout': ['hsr'], 'btm layout': ['btm'], 'mg road': ['mg road', 'm g road', 'm.g. road', 'mahatma gandhi road'], 'electronic city': ['electronic city', 'electronics city'], 'kadubeesanahalli': ['kadubeesanahalli', 'kadubisanahalli'], 'doddanekkundi': ['doddanekkundi', 'doddanekundi'], 'mahadevapura': ['mahadevapura', 'mahadevpura'], 'bannerghatta road': ['bannerghatta'], 'jp nagar': ['jp nagar', 'j p nagar', 'j.p. nagar', 'j. p. nagar'] };
export const hoodTerms = name => HOOD_TERMS[String(name).toLowerCase()] || [String(name).toLowerCase()];
export const inHood = (area, name) => { const a = String(area || '').toLowerCase(); return hoodTerms(name).some(t => a.includes(t)); };

// The page for a listing: by area name first, then by pincode
export const areaFor = l => areas.find(a => inHood(l.area, a.name)) || areas.find(a => l.pincode && (a.pins || []).includes(String(l.pincode))) || null;
