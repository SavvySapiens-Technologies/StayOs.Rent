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
   `supabase/migrations/20261031120000_stayos_init.sql`, then the later files in
   `supabase/migrations/` in date order. They create the tables, row-level security, live
   updates, the `listing-photos` and `blog-images` storage buckets, the blog and the admin
   statistics.
2. **Keys.** Put the project URL and the publishable (anon) key in `assets/config.js`.
   Both are meant to be public; row-level security protects the data.
3. **Google.** In Google Cloud Console → APIs & Services → Credentials, create an OAuth
   client ID of type *Web application*:
   - Authorised JavaScript origins: `https://stayos.rent`, `https://www.stayos.rent`, `http://localhost:5173`
   - Authorised redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`

   Then in Supabase → Authentication → Sign In / Providers → Google, turn it on and paste the
   client ID and client secret. Also put the client ID in `googleClientId` in `assets/config.js`:
   the login and signup pages then show Google's own button, so Google's sign-in says
   stayos.rent rather than the Supabase project's address (the redirect sign-in stays as a
   fallback).
4. **Redirects.** In Supabase → Authentication → URL Configuration set the Site URL to
   `https://stayos.rent` and add these redirect URLs:
   `https://stayos.rent/**`, `https://www.stayos.rent/**`, `https://*--stayosrent.netlify.app/**`,
   `http://localhost:5173/**`.

5. **Netlify environment variables.** In Netlify → Site configuration → Environment
   variables add `SUPABASE_URL` and `SUPABASE_ANON_KEY` (same values as in `config.js`). The
   share-preview edge function (`netlify/edge-functions/home-meta.js`) and the sitemap
   (`netlify/functions/sitemap.mjs`) use them to read public listings.
6. **Moderators.** Add a moderator by inserting their account id into `public.admins`
   (SQL Editor: `insert into public.admins values ('<user id from Authentication → Users>');`).
   They then use `/admin.html`. After the first one, admins can make others admins from the
   console's Users tab.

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
| `tenant.html` | The renter's overview: visits, alert matches, saved homes, messages |
| `landlord.html` | The lister's overview: visit requests to accept, each home's state, renew / pause / mark rented, move-out approval, messages |
| `admin.html` | The StayOs team's console: users, properties by locality, moderation, statistics, and the blog editor with image uploads |
| `/blog/`, `/blog/<slug>` | The public blog (the edge function adds the article, metadata and feed at `/blog/rss.xml`) |
| `login.html`, `signup.html` | Google sign-in. Renters land on `tenant.html`, owners and outgoing tenants on `landlord.html` |
| `legal.html` | Privacy and terms |

## Search engines and AI assistants

- `llms.txt` and `llms-full.txt` summarise StayOs for AI assistants. `llms-full.txt` is built
  from the site's own FAQ and neighbourhood text: `python3 tools/build_llms_full.py`.
- `rent/` holds one page per Bengaluru neighbourhood, generated by `python3 tools/build_areas.py`
  (edit the `AREAS` list there to add one, then rerun both scripts).
- `tools/seo.py` adds keywords, Twitter/X cards, image sizes and alt text, locale and Bengaluru
  geo tags to every page, inside a `<!-- seo -->` block (rerun it after editing a page's head;
  `build_areas.py` runs it). The keyword lists there follow what renters search for on the big
  rental sites (NoBroker, Housing.com, MagicBricks, 99acres, Zolo, Stanza Living, Colive).
- Every property link, `/home?id=…` or the map's `/dashboard?listing=…`, gets the same share
  card from `netlify/lib/listing-meta.mjs`: "1 BHK for rent in Koramangala, Bengaluru · ₹25,000/month",
  the listing title, furnishing, deposit and who listed it, and the first photo (or the StayOs
  card when there is none).
- **Blog guides.** The articles live in `content/blog/*.md` (front matter plus Markdown) and their
  covers and figures in `assets/blog/`, drawn by `node tools/blog-art.mjs`.
  `python3 tools/build_blog_seed.py` turns them into `assets/blog-posts.js`, which ships them with
  the site: the blog list, each post page, the RSS feed and the sitemap show them next to the
  posts written in the admin console, so they go live with the next deploy. It also writes
  `supabase/migrations/20261108120000_seed_blog_posts.sql`, which copies them into the database
  if you'd rather edit them in the admin console (a database post with the same slug wins).
- `robots.txt` welcomes search and AI crawlers and keeps private pages out; `/sitemap.xml`
  lists every page and every live home.
- After launch, add the site to Google Search Console and Bing Webmaster Tools and submit
  the sitemap there.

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
