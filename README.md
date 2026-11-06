# StayOs

Rooms, flats and move-outs across Bengaluru on one map, straight from the person with the keys.
Plain HTML, CSS and JavaScript with Leaflet and OpenStreetMap; Supabase for sign-in and data;
deployed on Netlify from `main`.

## Run it locally

```bash
python3 serve.py
```

Then open http://localhost:5173. With `assets/config.js` left empty the site runs as a
single-browser demo: everyone is a guest and data stays in localStorage.

## Connect Supabase and Google sign-in

1. **Database.** In the Supabase project, open SQL Editor and run
   `supabase/migrations/20261031120000_stayos_init.sql`. It creates the tables, row-level
   security, live updates and the `listing-photos` storage bucket.
2. **Keys.** Put the project URL and the publishable (anon) key in `assets/config.js`.
   Both are meant to be public; row-level security protects the data.
3. **Google.** In Google Cloud Console → APIs & Services → Credentials, create an OAuth
   client ID of type *Web application*:
   - Authorised JavaScript origins: `https://stayos-rent.netlify.app`, `http://localhost:5173`
   - Authorised redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`

   Then in Supabase → Authentication → Sign In / Providers → Google, turn it on and paste the
   client ID and client secret.
4. **Redirects.** In Supabase → Authentication → URL Configuration set the Site URL to
   `https://stayos-rent.netlify.app` and add these redirect URLs:
   `https://stayos-rent.netlify.app/**`, `https://*--stayos-rent.netlify.app/**`,
   `http://localhost:5173/**`.

5. **Netlify environment variables.** In Netlify → Site configuration → Environment
   variables add `SUPABASE_URL` and `SUPABASE_ANON_KEY` (same values as in `config.js`). The
   share-preview edge function (`netlify/edge-functions/home-meta.js`) and the sitemap
   (`netlify/functions/sitemap.mjs`) use them to read public listings.
6. **Moderators.** Add a moderator by inserting their account id into `public.admins`
   (SQL Editor: `insert into public.admins values ('<user id from Authentication → Users>');`).
   They then use `/admin.html` to remove fake listings, dismiss flags and verify owners.

## Optional services

| Service | What it switches on | Where to set it |
| --- | --- | --- |
| **Resend** (email) | Emails for visit requests and answers, messages, matching homes and landlord answers | Deploy `supabase/functions/notify-email`, set its secrets `RESEND_API_KEY`, `MAIL_FROM`, `SITE_URL`, `WEBHOOK_SECRET`, then add a Database Webhook on `notifications` INSERT that calls it with header `x-webhook-secret` |
| **SMS provider** (Twilio, MessageBird, Vonage or Textlocal) | Phone number verification in Your account | Supabase → Authentication → Providers → Phone |
| **Map tiles** (MapTiler, Stadia, Mapbox) | Production map images instead of OpenStreetMap's free servers | `tilesUrl` and `tilesAttribution` in `assets/config.js` |
| **Plausible** (or compatible) | Cookie-free usage counts: page views, searches, saves, messages, visit requests, listings | `analyticsDomain` in `assets/config.js` |

Nearby places, place search and routes go through `netlify/functions/osm.mjs` on the live
site, which caches each area on Netlify's CDN so the free OpenStreetMap services are hit
once per area rather than once per visitor.

## Pages

| Page | What it's for |
| --- | --- |
| `index.html` | Landing page |
| `dashboard.html` | The map: explore, list, visits, messages, saved, alerts, account |
| `home.html?id=…` | One home on its own page, for sharing and search engines |
| `consent.html?t=…` | A landlord approves or declines a tenant's move-out (private link) |
| `admin.html` | Moderation (moderators only) |
| `login.html`, `signup.html` | Google sign-in |
| `legal.html` | Privacy and terms |

## Who can see what

| Data | Read | Write |
| --- | --- | --- |
| Listings, reviews, flags | Anyone | The owner / the reviewer or flagger (after a visit) |
| Owner phone numbers | The owner, and visitors with an accepted visit | The owner |
| Visits | The visitor and the lister | Visitor requests or cancels; lister accepts or declines |
| Messages | The two people in the thread | Either of them, as themselves |
| Alerts, saved homes, compare, notifications | Only you | Only you |
| Move-out consent link | The tenant who listed it, and whoever they send it to | The landlord answers; the tenant edits the landlord's details |

People are identified by their account id, never their email, so nothing others can read
reveals contact details.
