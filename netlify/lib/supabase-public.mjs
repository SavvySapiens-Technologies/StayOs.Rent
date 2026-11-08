// The Supabase project URL and publishable key, for the share-preview and sitemap functions.
// They come from the site's own assets/config.js, so there is one place to change them; Netlify
// environment variables (SUPABASE_URL, SUPABASE_ANON_KEY) are only a fallback if that can't be read.
// Both are public by design: row-level security decides what anyone can read.

let cached = null;
export async function supabasePublic(origin) {
  if (cached) return cached;
  // assets/config.js is the one source of truth, so a stale Netlify setting can't point these at the wrong database
  try {
    const js = await (await fetch(`${origin}/assets/config.js`)).text();
    const url = js.match(/supabaseUrl:\s*'([^']+)'/)?.[1], key = js.match(/supabaseKey:\s*'([^']+)'/)?.[1];
    if (url && key) return (cached = { url, key, from: 'config' });
  } catch {}
  const envUrl = Netlify.env.get('SUPABASE_URL'), envKey = Netlify.env.get('SUPABASE_ANON_KEY');
  if (envUrl && envKey) return { url: envUrl, key: envKey, from: 'env' };
  return { url: '', key: '', from: 'none' };
}
