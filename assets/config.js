// Dark is the default look; a saved "light" choice applies before the page draws
try { if (localStorage.getItem('stayos.theme') === 'light') document.documentElement.dataset.theme = 'light'; } catch {}

// Public Supabase settings. The publishable key is meant to ship to browsers;
// row-level security in supabase/migrations decides who can read and write what.
// Leave both empty to run StayOs as a single-browser demo with a guest account.
window.STAYOS_CONFIG = {
  supabaseUrl: 'https://qkunwaftkfzllhcbtptq.supabase.co',
  supabaseKey: 'sb_publishable_05Ve7wzogmORYLf3c81tdg_3xfR9UhO',
  // Google sign-in button: the OAuth client ID (public). With it, Google's sign-in shows
  // this site's address instead of the Supabase project's.
  googleClientId: '384270048007-obssp5jqdupphus8jrfm993od01b6863.apps.googleusercontent.com',
  // Shown on the Contact Us page. Leave empty to hide the "Write to us" card.
  // hello@stayos.rent goes back here once the domain can receive mail (it has no MX records yet,
  // so mail to it bounces); while empty, /contact hides the "Write to us" option
  contactEmail: '',
  // Usage counts (Plausible or a compatible host): the site name as registered there
  analyticsDomain: '',
  analyticsHost: 'https://plausible.io',
  // Map images: leave empty for OpenStreetMap's free servers (fine for testing only).
  // For launch use a provider URL with your key, e.g. MapTiler:
  // 'https://api.maptiler.com/maps/streets-v2/256/{z}/{x}/{y}.png?key=YOUR_KEY'
  tilesUrl: '',
  tilesAttribution: '',
};
