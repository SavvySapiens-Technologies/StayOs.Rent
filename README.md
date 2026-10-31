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

## Who can see what

| Data | Read | Write |
| --- | --- | --- |
| Listings, reviews, flags | Anyone | The owner / the reviewer or flagger (after a visit) |
| Owner phone numbers | The owner, and visitors with an accepted visit | The owner |
| Visits | The visitor and the lister | Visitor requests or cancels; lister accepts or declines |
| Messages | The two people in the thread | Either of them, as themselves |
| Alerts, saved homes, compare | Only you | Only you |
