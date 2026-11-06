-- StayOs schema: accounts, listings, visits, messages, reviews, flags, alerts, saved lists,
-- moderation, move-out consent and notifications. Every table has row-level security.
-- People are identified by their account id (auth.uid()), never by email, so no table
-- that others can read reveals anyone's contact details.

-- ---------- Admins (moderators) ----------
create table public.admins (user_id uuid primary key references auth.users on delete cascade);
alter table public.admins enable row level security;
create policy "admins: see yourself" on public.admins for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

-- ---------- Profiles: one per account, made on first sign-in ----------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text check (length(name) <= 80),
  avatar_url text,
  role text not null default 'seeker' check (role in ('seeker', 'landlord', 'tenant')),
  city text not null default 'Bengaluru',
  phone text,                                   -- set from a verified number only
  phone_verified boolean not null default false,
  verified boolean not null default false,      -- owner checked by a moderator
  notify_email boolean not null default true,
  notify_whatsapp boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "profiles: read own, admins read all" on public.profiles for select to authenticated using (id = (select auth.uid()) or public.is_admin());
create policy "profiles: update own, admins update all" on public.profiles for update to authenticated
  using (id = (select auth.uid()) or public.is_admin()) with check (id = (select auth.uid()) or public.is_admin());

-- People edit their name, role, city and notification choices; the phone number comes only
-- from a verified sign-in phone, and only a moderator can mark someone verified.
create or replace function public.guard_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_setting('stayos.system', true) = 'on' then return new; end if;
  if not public.is_admin() then new.verified := old.verified; end if;
  new.phone := old.phone;
  new.phone_verified := old.phone_verified;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles for each row execute function public.guard_profile();

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name, avatar_url)
  values (new.id,
          left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)), 80),
          new.raw_user_meta_data ->> 'avatar_url')
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- A phone confirmed through Supabase Auth's SMS code becomes the profile's verified number
create or replace function public.sync_verified_phone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.phone_confirmed_at is distinct from old.phone_confirmed_at or new.phone is distinct from old.phone then
    perform set_config('stayos.system', 'on', true);
    update public.profiles set phone = nullif(new.phone, ''), phone_verified = new.phone_confirmed_at is not null where id = new.id;
  end if;
  return new;
end $$;
create trigger on_auth_user_phone after update on auth.users for each row execute function public.sync_verified_phone();

-- ---------- Listings: public to read, only the owner writes ----------
-- "data" holds the listing as the app uses it, minus the phone number (see listing_contacts).
create table public.listings (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  data jsonb not null,
  lat double precision,                   -- copied from data, for loading by map area
  lng double precision,
  status text not null default 'live',    -- copied from data
  owner_verified boolean not null default false,
  consent_status text check (consent_status in ('pending', 'approved', 'declined')),
  removed_at timestamptz,
  removed_reason text,
  updated_at timestamptz not null default now()
);
create index listings_owner_idx on public.listings (owner_id);
create index listings_area_idx on public.listings (lat, lng);
create index listings_updated_idx on public.listings (updated_at desc);
alter table public.listings enable row level security;
create policy "listings: anyone reads what isn't removed" on public.listings for select to anon, authenticated
  using (removed_at is null or owner_id = (select auth.uid()) or public.is_admin());
create policy "listings: owner inserts" on public.listings for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "listings: owner or admin updates" on public.listings for update to authenticated
  using (owner_id = (select auth.uid()) or public.is_admin()) with check (owner_id = (select auth.uid()) or public.is_admin());
create policy "listings: owner or admin deletes" on public.listings for delete to authenticated using (owner_id = (select auth.uid()) or public.is_admin());

-- Columns the app filters on come from "data"; verification, consent and removal are
-- set by moderators and landlords only
create or replace function public.prepare_listing() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.lat := nullif(new.data ->> 'lat', '')::double precision;
  new.lng := nullif(new.data ->> 'lng', '')::double precision;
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
create trigger listings_prepare before insert or update on public.listings for each row execute function public.prepare_listing();

-- A moderator verifying an owner marks all their listings
create or replace function public.sync_owner_verified() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.verified is distinct from old.verified then
    update public.listings set owner_verified = new.verified where owner_id = new.id;
  end if;
  return new;
end $$;
create trigger profiles_verified after update on public.profiles for each row execute function public.sync_owner_verified();

-- ---------- Visits: the visitor asks, the owner accepts or declines ----------
create table public.visits (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  listing_id text not null,
  owner_id uuid references auth.users on delete cascade,
  visitor_id uuid not null default auth.uid() references auth.users on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  start_at timestamptz not null,
  mins int not null check (mins between 5 and 600),
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index visits_listing_idx on public.visits (listing_id);
create index visits_owner_idx on public.visits (owner_id);
create index visits_visitor_idx on public.visits (visitor_id);
alter table public.visits enable row level security;
create policy "visits: people on the visit read" on public.visits for select to authenticated
  using (visitor_id = (select auth.uid()) or owner_id = (select auth.uid()));
create policy "visits: visitor requests" on public.visits for insert to authenticated
  with check (visitor_id = (select auth.uid()) and status = 'pending');
create policy "visits: people on the visit update" on public.visits for update to authenticated
  using (visitor_id = (select auth.uid()) or owner_id = (select auth.uid()))
  with check (visitor_id = (select auth.uid()) or owner_id = (select auth.uid()));

-- The owner on a visit is always the listing's real owner; who and what never change;
-- a visitor can only cancel, and only the owner accepts or declines
create or replace function public.guard_visit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.owner_id := (select l.owner_id from public.listings l where l.id = new.listing_id);
    return new;
  end if;
  if new.listing_id <> old.listing_id or new.visitor_id <> old.visitor_id or new.owner_id is distinct from old.owner_id then
    raise exception 'A visit''s home and people can''t be changed';
  end if;
  if auth.uid() = old.visitor_id and old.owner_id is distinct from auth.uid()
     and new.status <> old.status and new.status <> 'cancelled' then
    raise exception 'Only the lister can accept or decline a visit';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger visits_guard before insert or update on public.visits for each row execute function public.guard_visit();

-- ---------- Contact numbers: the owner, and visitors with an accepted visit ----------
create table public.listing_contacts (
  listing_id text primary key references public.listings on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  phone text not null check (phone ~ '^[0-9]{10,13}$')
);
alter table public.listing_contacts enable row level security;
create policy "contacts: owner and confirmed visitors read" on public.listing_contacts for select to authenticated
  using (owner_id = (select auth.uid())
         or exists (select 1 from public.visits v where v.listing_id = listing_contacts.listing_id
                    and v.visitor_id = (select auth.uid()) and v.status = 'accepted'));
create policy "contacts: owner inserts" on public.listing_contacts for insert to authenticated
  with check (owner_id = (select auth.uid())
              and exists (select 1 from public.listings l where l.id = listing_id and l.owner_id = (select auth.uid())));
create policy "contacts: owner updates" on public.listing_contacts for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "contacts: owner deletes" on public.listing_contacts for delete to authenticated using (owner_id = (select auth.uid()));

-- ---------- Message threads: one per renter per listing ----------
create table public.threads (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  listing_id text not null,
  owner_id uuid references auth.users on delete cascade,
  renter_id uuid not null default auth.uid() references auth.users on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index threads_owner_idx on public.threads (owner_id);
create index threads_renter_idx on public.threads (renter_id);
alter table public.threads enable row level security;
create policy "threads: people in it read" on public.threads for select to authenticated
  using (renter_id = (select auth.uid()) or owner_id = (select auth.uid()));
create policy "threads: renter starts" on public.threads for insert to authenticated with check (renter_id = (select auth.uid()));
create policy "threads: people in it update" on public.threads for update to authenticated
  using (renter_id = (select auth.uid()) or owner_id = (select auth.uid()))
  with check (renter_id = (select auth.uid()) or owner_id = (select auth.uid()));

create or replace function public.guard_thread() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.owner_id := (select l.owner_id from public.listings l where l.id = new.listing_id);
    return new;
  end if;
  if new.listing_id <> old.listing_id or new.renter_id <> old.renter_id or new.owner_id is distinct from old.owner_id then
    raise exception 'A thread''s home and people can''t be changed';
  end if;
  return new;
end $$;
create trigger threads_guard before insert or update on public.threads for each row execute function public.guard_thread();

create or replace function public.in_thread(t text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.threads th where th.id = t and auth.uid() in (th.renter_id, th.owner_id))
$$;

create table public.messages (
  id bigint generated always as identity primary key,
  thread_id text not null references public.threads on delete cascade,
  from_id uuid not null default auth.uid() references auth.users on delete cascade,
  text text not null check (length(text) between 1 and 4000),
  at timestamptz not null default now()
);
create index messages_thread_idx on public.messages (thread_id, at);
alter table public.messages enable row level security;
create policy "messages: people in the thread read" on public.messages for select to authenticated using (public.in_thread(thread_id));
create policy "messages: people in the thread send as themselves" on public.messages for insert to authenticated
  with check (from_id = (select auth.uid()) and public.in_thread(thread_id));

create table public.thread_reads (
  thread_id text not null references public.threads on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  at timestamptz not null default now(),
  primary key (thread_id, user_id)
);
alter table public.thread_reads enable row level security;
create policy "reads: people in the thread read" on public.thread_reads for select to authenticated using (public.in_thread(thread_id));
create policy "reads: mark own" on public.thread_reads for insert to authenticated with check (user_id = (select auth.uid()) and public.in_thread(thread_id));
create policy "reads: update own" on public.thread_reads for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------- Reviews: only after an accepted visit has happened ----------
create table public.reviews (
  listing_id text not null,
  by_id uuid not null default auth.uid() references auth.users on delete cascade,
  owner_id uuid references auth.users on delete set null,
  data jsonb not null,
  at timestamptz not null default now(),
  primary key (listing_id, by_id)
);
alter table public.reviews enable row level security;
create policy "reviews: anyone reads" on public.reviews for select to anon, authenticated using (true);
create policy "reviews: confirmed visitors write" on public.reviews for insert to authenticated
  with check (by_id = (select auth.uid())
              and exists (select 1 from public.visits v where v.listing_id = reviews.listing_id and v.visitor_id = (select auth.uid())
                          and v.status = 'accepted' and v.start_at + make_interval(mins => v.mins) < now()));
create policy "reviews: edit own" on public.reviews for update to authenticated using (by_id = (select auth.uid())) with check (by_id = (select auth.uid()));
create policy "reviews: delete own, admins delete any" on public.reviews for delete to authenticated using (by_id = (select auth.uid()) or public.is_admin());

-- The lister a review counts towards is the listing's real owner
create or replace function public.prepare_review() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.owner_id := (select l.owner_id from public.listings l where l.id = new.listing_id);
  return new;
end $$;
create trigger reviews_prepare before insert or update on public.reviews for each row execute function public.prepare_review();

-- ---------- Flags: only after a visit's time has passed ----------
create table public.flags (
  listing_id text not null,
  by_id uuid not null default auth.uid() references auth.users on delete cascade,
  reason text not null check (reason in ('suspicious', 'fake', 'other')),
  data jsonb not null,
  at timestamptz not null default now(),
  primary key (listing_id, by_id)
);
alter table public.flags enable row level security;
create policy "flags: anyone reads" on public.flags for select to anon, authenticated using (true);
create policy "flags: past visitors write" on public.flags for insert to authenticated
  with check (by_id = (select auth.uid())
              and exists (select 1 from public.visits v where v.listing_id = flags.listing_id and v.visitor_id = (select auth.uid())
                          and v.status <> 'cancelled' and v.start_at < now()));
create policy "flags: edit own" on public.flags for update to authenticated using (by_id = (select auth.uid())) with check (by_id = (select auth.uid()));
create policy "flags: delete own, admins dismiss" on public.flags for delete to authenticated using (by_id = (select auth.uid()) or public.is_admin());

-- ---------- Search alerts and small per-person lists (saved homes, compare) ----------
create table public.alerts (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  data jsonb not null
);
create index alerts_user_idx on public.alerts (user_id);
alter table public.alerts enable row level security;
create policy "alerts: own" on public.alerts for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.user_lists (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  key text not null check (key in ('saved', 'compare')),
  value jsonb not null default '[]',
  primary key (user_id, key)
);
alter table public.user_lists enable row level security;
create policy "lists: own" on public.user_lists for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------- Move-out consent: the landlord says yes or no from a private link ----------
create table public.move_out_consents (
  listing_id text primary key references public.listings on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  landlord_name text check (length(landlord_name) <= 80),
  landlord_contact text check (length(landlord_contact) <= 120),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  note text check (length(note) <= 500),
  responded_at timestamptz
);
alter table public.move_out_consents enable row level security;
create policy "consents: the tenant who listed it" on public.move_out_consents for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid())
              and exists (select 1 from public.listings l where l.id = listing_id and l.owner_id = (select auth.uid())));

-- Tenants can change the landlord's details but not the answer
create or replace function public.guard_consent() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_setting('stayos.system', true) = 'on' then return new; end if;
  if tg_op = 'INSERT' then new.status := 'pending'; new.responded_at := null; new.note := null;
  else new.status := old.status; new.responded_at := old.responded_at; new.note := old.note; new.token := old.token;
  end if;
  return new;
end $$;
create trigger consents_guard before insert or update on public.move_out_consents for each row execute function public.guard_consent();

-- What the landlord sees on the consent page (no sign-in: the link is the key)
create or replace function public.consent_info(t uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', l.data ->> 'title', 'area', l.data ->> 'area', 'rent', (l.data ->> 'rent')::int,
    'from', l.data ->> 'from', 'tenant', split_part(coalesce(p.name, 'Your tenant'), ' ', 1),
    'landlord', c.landlord_name, 'status', c.status, 'listing', l.id)
  from public.move_out_consents c
  join public.listings l on l.id = c.listing_id
  left join public.profiles p on p.id = c.owner_id
  where c.token = t
$$;

create or replace function public.respond_consent(t uuid, decision text, msg text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare lid text;
begin
  if decision not in ('approved', 'declined') then raise exception 'Answer approved or declined'; end if;
  perform set_config('stayos.system', 'on', true);
  update public.move_out_consents set status = decision, note = left(msg, 500), responded_at = now()
    where token = t returning listing_id into lid;
  if lid is null then raise exception 'This link isn''t valid any more'; end if;
  update public.listings set consent_status = decision where id = lid;
  return decision;
end $$;
grant execute on function public.consent_info(uuid), public.respond_consent(uuid, text, text) to anon, authenticated;

-- ---------- Notifications: an inbox per person, filled by triggers; email goes out from an Edge Function ----------
create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  kind text not null,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  emailed_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
create policy "notifications: own" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "notifications: mark own read" on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.notify(uid uuid, k text, t text, b text, href text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, kind, title, body, link)
  select uid, k, t, b, href where uid is not null and uid is distinct from auth.uid()
$$;
revoke execute on function public.notify(uuid, text, text, text, text) from public, anon, authenticated;

create or replace function public.on_visit_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare home text := coalesce(new.data ->> 'listingTitle', 'your home');
begin
  if tg_op = 'INSERT' then
    perform public.notify(new.owner_id, 'visit_requested', 'New visit request', coalesce(new.data ->> 'visitorName', 'A renter') || ' wants to visit ' || home || '.', 'dashboard.html?mode=list&view=visits');
  elsif new.status <> old.status then
    if new.status in ('accepted', 'declined') then
      perform public.notify(new.visitor_id, 'visit_' || new.status, 'Visit ' || new.status, 'Your visit to ' || home || ' was ' || new.status || '.', 'dashboard.html?mode=search&view=visits');
    elsif new.status = 'cancelled' then
      perform public.notify(new.owner_id, 'visit_cancelled', 'Visit cancelled', coalesce(new.data ->> 'visitorName', 'A renter') || ' cancelled their visit to ' || home || '.', 'dashboard.html?mode=list&view=visits');
    end if;
  end if;
  return new;
end $$;
create trigger visits_notify after insert or update on public.visits for each row execute function public.on_visit_change();

-- One message notification per conversation until it's read, so a chat doesn't flood the inbox
create or replace function public.on_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare th public.threads; other uuid;
begin
  select * into th from public.threads where id = new.thread_id;
  other := case when new.from_id = th.renter_id then th.owner_id else th.renter_id end;
  if other is null or exists (select 1 from public.notifications n where n.user_id = other and n.kind = 'message'
                              and n.link = 'dashboard.html?view=messages&thread=' || new.thread_id and n.read_at is null) then
    return new;
  end if;
  perform public.notify(other, 'message', 'New message', 'About ' || coalesce(th.data ->> 'listingTitle', 'a home') || ': ' || left(new.text, 140), 'dashboard.html?view=messages&thread=' || new.thread_id);
  return new;
end $$;
create trigger messages_notify after insert on public.messages for each row execute function public.on_message();

-- A home going live is checked against everyone's alerts (same rules as the app's alertMatches)
create or replace function public.on_listing_live() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a record; d jsonb := new.data; kind text := new.data ->> 'kind'; cfg text := new.data ->> 'config'; q text;
begin
  if new.status <> 'live' or new.removed_at is not null then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'live' and old.removed_at is null then return new; end if;
  for a in select al.user_id, al.data from public.alerts al where coalesce((al.data ->> 'on')::boolean, true) and al.user_id <> new.owner_id loop
    if coalesce(a.data ->> 'maxRent', '') ~ '^[0-9]+$' and (d ->> 'rent')::numeric > (a.data ->> 'maxRent')::numeric then continue; end if;
    if coalesce(a.data ->> 'size', 'any') <> 'any' then
      if a.data ->> 'size' = 'room' then
        if kind = 'Full flat' then continue; end if;
      elsif kind is distinct from 'Full flat' then continue;
      elsif a.data ->> 'size' = '3 BHK+' then
        if cfg is null or cfg not in ('3 BHK', '4 BHK', 'Penthouse') then continue; end if;
      elsif cfg is distinct from a.data ->> 'size' then continue;
      end if;
    end if;
    q := '%' || replace(replace(coalesce(a.data ->> 'area', ''), '%', ''), '_', '') || '%';
    if q <> '%%' and not (coalesce(d ->> 'area', '') ilike q or coalesce(d ->> 'society', '') ilike q
                          or coalesce(d ->> 'title', '') ilike q or coalesce(d ->> 'pincode', '') ilike q) then
      continue;
    end if;
    perform public.notify(a.user_id, 'alert_match', 'A home matches your alert', (d ->> 'title') || ', ' || (d ->> 'area') || ' · ₹' || (d ->> 'rent') || '/month', 'home.html?id=' || new.id);
  end loop;
  return new;
end $$;
create trigger listings_alerts after insert or update on public.listings for each row execute function public.on_listing_live();

create or replace function public.on_consent_answer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status <> old.status and new.status in ('approved', 'declined') then
    insert into public.notifications (user_id, kind, title, body, link)
    values (new.owner_id, 'consent_' || new.status, 'Your landlord ' || new.status || ' the handover',
            coalesce(new.landlord_name, 'Your landlord') || ' ' || new.status || ' listing your move-out.' || coalesce(' "' || new.note || '"', ''),
            'dashboard.html?mode=list&view=mine');
  end if;
  return new;
end $$;
create trigger consents_notify after update on public.move_out_consents for each row execute function public.on_consent_answer();

-- ---------- Moderation: owners to verify, with their contact details (moderators only) ----------
create or replace function public.admin_owners() returns table (
  id uuid, name text, email text, role text, phone text, phone_verified boolean, verified boolean, listings bigint, flags bigint, joined timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, u.email::text, p.role, p.phone, p.phone_verified, p.verified,
         (select count(*) from public.listings l where l.owner_id = p.id),
         (select count(*) from public.flags f join public.listings l on l.id = f.listing_id where l.owner_id = p.id),
         p.created_at
  from public.profiles p join auth.users u on u.id = p.id
  where public.is_admin() and exists (select 1 from public.listings l where l.owner_id = p.id)
  order by p.verified, p.created_at desc
$$;
revoke execute on function public.admin_owners() from public, anon;
grant execute on function public.admin_owners() to authenticated;

-- ---------- Delete my account: every row, then the sign-in itself ----------
-- Photos are removed from Storage by the app first (it owns the folder).
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first'; end if;
  delete from public.visits where listing_id in (select id from public.listings where owner_id = me);
  delete from public.threads where listing_id in (select id from public.listings where owner_id = me);
  delete from auth.users where id = me;   -- cascades to every row that references the account
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------- Live updates for the other side of a conversation or visit ----------
alter publication supabase_realtime add table public.messages, public.visits, public.threads, public.thread_reads, public.notifications, public.move_out_consents;

-- ---------- Listing photos: public to view, each person uploads into their own folder ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-photos', 'listing-photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
-- Seeing your own files is needed to replace a photo (upload with upsert) and to delete your account
create policy "photos: see own" on storage.objects for select to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "photos: upload to own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "photos: replace own" on storage.objects for update to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "photos: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
