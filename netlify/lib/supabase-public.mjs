// The Supabase project URL and publishable key, for the share-preview and sitemap functions.
// Netlify environment variables (SUPABASE_URL, SUPABASE_ANON_KEY) win when set; otherwise the
// values come from the site's own assets/config.js, so there is one place to change them.
// Both are public by design: row-level security decides what anyone can read.

let cached = null;
export async function supabasePublic(origin) {
  const envUrl = Netlify.env.get('SUPABASE_URL'), envKey = Netlify.env.get('SUPABASE_ANON_KEY');
  if (envUrl && envKey) return { url: envUrl, key: envKey, from: 'env' };
  if (cached) return cached;
  try {
    const js = await (await fetch(`${origin}/assets/config.js`)).text();
    const url = js.match(/supabaseUrl:\s*'([^']+)'/)?.[1], key = js.match(/supabaseKey:\s*'([^']+)'/)?.[1];
    if (url && key) return (cached = { url, key, from: 'config' });
  } catch {}
  return { url: '', key: '', from: 'none' };
}
