// Usage counts: page views and a handful of named events (search, save, message, visit
// request, listing published). No cookies and no personal data; off until assets/config.js
// names a Plausible-compatible site, and never counted on localhost.
const Analytics = (() => {
  const cfg = window.STAYOS_CONFIG || {};
  const on = !!cfg.analyticsDomain && !/^(localhost|127\.|\[::1\])/.test(location.hostname);
  const endpoint = (cfg.analyticsHost || 'https://plausible.io') + '/api/event';
  // Sign-in codes in the address bar never leave the page
  const page = () => location.href.split('#')[0].replace(/([?&])(code|state|error_description)=[^&]*&?/g, '$1').replace(/[?&]$/, '');

  function track(name, props) {
    if (!on) return;
    const body = JSON.stringify({ name, url: page(), domain: cfg.analyticsDomain, referrer: document.referrer || null, props });
    try {
      if (!navigator.sendBeacon?.(endpoint, new Blob([body], { type: 'text/plain' }))) fetch(endpoint, { method: 'POST', body, keepalive: true });
    } catch {}
  }

  track('pageview');
  // Any element with data-track="event_name" counts when clicked
  document.addEventListener('click', e => { const t = e.target.closest?.('[data-track]'); if (t) track(t.dataset.track); }, true);
  return { track };
})();
