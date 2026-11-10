-- Exact home pins stay private until a visit is confirmed.
-- The public listing (listings.data and its lat/lng columns) carries the pin rounded to
-- 3 decimals, about 110 m, which is what the map, the API, search engines and AI crawlers see.
-- The exact pin lives in listing_locations, readable like a phone number in listing_contacts:
-- by the owner, by admins, and by visitors whose visit the owner has accepted.

create table public.listing_locations (
  -- Deferred so the listing trigger can write the pin before the new listing row exists
  listing_id text primary key references public.listings on delete cascade deferrable initially deferred,
  owner_id uuid not null references auth.users on delete cascade,
  lat double precision not null,
  lng double precision not null,
  updated_at timestamptz not null default now()
);
alter table public.listing_locations enable row level security;
create policy "locations: owner, admins and confirmed visitors read" on public.listing_locations for select to authenticated
  using (owner_id = (select auth.uid()) or public.is_admin()
         or exists (select 1 from public.visits v where v.listing_id = listing_locations.listing_id
                    and v.visitor_id = (select auth.uid()) and v.status = 'accepted'));
-- No insert, update or delete policies: only the listing trigger below writes here.

-- The listing trigger now splits the pin: exact into listing_locations, rounded into the listing.
-- A save that carries the already-rounded public pin (an owner whose page didn't load the exact
-- one, pausing, renewing) keeps the stored exact pin; a pin with more precision, or one in a
-- different ~110 m cell, is a real move and replaces it.
create or replace function public.prepare_listing() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  in_lat double precision := nullif(new.data ->> 'lat', '')::double precision;
  in_lng double precision := nullif(new.data ->> 'lng', '')::double precision;
  pub_lat double precision := round(in_lat::numeric, 3)::double precision;
  pub_lng double precision := round(in_lng::numeric, 3)::double precision;
  moved boolean;
begin
  if in_lat is not null and in_lng is not null then
    moved := tg_op = 'INSERT'
      or in_lat <> pub_lat or in_lng <> pub_lng
      or old.lat is null or old.lng is null
      or pub_lat <> round(old.lat::numeric, 3)::double precision
      or pub_lng <> round(old.lng::numeric, 3)::double precision
      or not exists (select 1 from public.listing_locations ll where ll.listing_id = new.id);
    if moved then
      insert into public.listing_locations (listing_id, owner_id, lat, lng)
      values (new.id, case when tg_op = 'INSERT' then new.owner_id else old.owner_id end, in_lat, in_lng)
      on conflict (listing_id) do update set lat = excluded.lat, lng = excluded.lng, owner_id = excluded.owner_id, updated_at = now();
    end if;
    new.data := jsonb_set(jsonb_set(new.data, '{lat}', to_jsonb(pub_lat)), '{lng}', to_jsonb(pub_lng));
  end if;
  new.lat := pub_lat;
  new.lng := pub_lng;
  new.status := coalesce(nullif(new.data ->> 'status', ''), 'live');
  new.updated_at := now();
  new.owner_verified := coalesce((select p.verified from public.profiles p where p.id = new.owner_id), false);
  if tg_op = 'INSERT' then
    new.removed_at := null; new.removed_reason := null;
    new.consent_status := case when (new.data ->> 'moveOut')::boolean then 'pending' end;
  else
    new.owner_id := old.owner_id;
    if current_setting('stayos.system', true) is distinct from 'on' then
      new.consent_status := case when (new.data ->> 'moveOut')::boolean then coalesce(old.consent_status, 'pending') end;
    end if;
    if not public.is_admin() then
      new.removed_at := old.removed_at; new.removed_reason := old.removed_reason;
    end if;
  end if;
  return new;
end $$;

-- Existing listings: keep each exact pin privately, then round the public copy. The trigger is
-- off for this so listings don't look freshly updated (updated_at drives expiry and the sitemap).
insert into public.listing_locations (listing_id, owner_id, lat, lng)
select id, owner_id, (data ->> 'lat')::double precision, (data ->> 'lng')::double precision
from public.listings
where nullif(data ->> 'lat', '') is not null and nullif(data ->> 'lng', '') is not null
on conflict (listing_id) do nothing;

alter table public.listings disable trigger listings_prepare;
update public.listings
set lat = round((data ->> 'lat')::numeric, 3)::double precision,
    lng = round((data ->> 'lng')::numeric, 3)::double precision,
    data = jsonb_set(jsonb_set(data, '{lat}', to_jsonb(round((data ->> 'lat')::numeric, 3)::double precision)),
                     '{lng}', to_jsonb(round((data ->> 'lng')::numeric, 3)::double precision))
where nullif(data ->> 'lat', '') is not null and nullif(data ->> 'lng', '') is not null;
alter table public.listings enable trigger listings_prepare;
