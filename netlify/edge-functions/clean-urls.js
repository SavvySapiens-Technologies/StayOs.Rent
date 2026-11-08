// Old links ending in .html go to the clean address with a permanent redirect:
// /dashboard.html?mode=list -> /dashboard?mode=list, /rent/koramangala.html -> /rent/koramangala.
// Netlify already serves /dashboard from dashboard.html, so no rewrite rules are needed, and this
// only runs for the .html paths listed below (never for the clean ones), so it can't loop.
export default async (request) => {
  const url = new URL(request.url);
  if (!url.pathname.endsWith('.html')) return;
  let clean = url.pathname.slice(0, -5);
  if (clean.endsWith('/index')) clean = clean.slice(0, -5);
  url.pathname = clean || '/';
  return Response.redirect(url.toString(), 301);
};

export const config = {
  path: [
    '/index.html', '/dashboard.html', '/home.html', '/tenant.html', '/landlord.html', '/admin.html',
    '/login.html', '/signup.html', '/legal.html', '/consent.html', '/about.html', '/contact.html', '/resources.html', '/rent/*.html',
  ],
};
