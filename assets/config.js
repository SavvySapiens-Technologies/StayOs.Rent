// Public Supabase settings. The publishable key is meant to ship to browsers;
// row-level security in supabase/migrations decides who can read and write what.
// Leave both empty to run StayOs as a single-browser demo with a guest account.
window.STAYOS_CONFIG = {
  supabaseUrl: 'https://qkunwaftkfzllhcbtptq.supabase.co',
  supabaseKey: 'sb_publishable_X5nxhKgkS2kf1lMR8NQXWg_FFRUOgEi',
  // Usage counts (Plausible or a compatible host): the site name as registered there
  analyticsDomain: '',
  analyticsHost: 'https://plausible.io',
  // Map images: leave empty for OpenStreetMap's free servers (fine for testing only).
  // For launch use a provider URL with your key, e.g. MapTiler:
  // 'https://api.maptiler.com/maps/streets-v2/256/{z}/{x}/{y}.png?key=YOUR_KEY'
  tilesUrl: '',
  tilesAttribution: '',
};
