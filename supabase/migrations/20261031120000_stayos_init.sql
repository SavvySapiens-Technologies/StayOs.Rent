-- StayOs: profiles, listings, visits, messages, reviews, flags, alerts and per-user lists.
-- Every table has row-level security; people are identified by their signed-in email,
-- which is what the app keys its data by.

-- The signed-in person's email, lower-cased ('' when signed out)
create or replace function public.my_email() returns text
language sql stable set search_path = '' as $$
  select lower(coalesce(auth.jwt() ->> 'email', ''))
$$;

-- ---------- Profiles: one per account, made on first sign-in ----------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text not null unique,
  name text,
  avatar_url text,
  role text not null default 'seeker' check (role in ('seeker', 'landlord', 'tenant')),
  city text not null default 'Bengaluru',
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "profiles: read own" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "profiles: update own" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, name, avatar_url)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Listings: public to read, only the owner writes ----------
-- `data` holds the listing as the app uses it, minus the phone number (see listing_contacts).
create table public.listings (
  id text primary key,
  owner_email text not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index listings_owner_idx on public.listings (owner_email);
alter table public.listings enable row level security;
create policy "listings: anyone reads" on public.listings for select to anon, authenticated using (true);
create policy "listings: owner inserts" on public.listings for insert to authenticated with check (owner_email = (select public.my_email()));
create policy "listings: owner updates" on public.listings for update to authenticated using (owner_email = (select public.my_email())) with check (owner_email = (select public.my_email()));
create policy "listings: owner deletes" on public.listings for delete to authenticated using (owner_email = (select public.my_email()));

-- ---------- Visits: the visitor asks, the owner accepts or declines ----------
create table public.visits (
  id text primary key,
  listing_id text not null,
  owner_email text,
  visitor_email text not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  start_at timestamptz not null,
  mins int not null check (mins between 5 and 600),
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index visits_listing_idx on public.visits (listing_id);
create index visits_owner_idx on public.visits (owner_email);
create index visits_visitor_idx on public.visits (visitor_email);
alter table public.visits enable row level security;
create policy "visits: people on the visit read" on public.visits for select to authenticated
  using (visitor_email = (select public.my_email()) or owner_email = (select public.my_email()));
-- The owner on a request must be the listing's real owner (or none, for sample homes)
create policy "visits: visitor requests" on public.visits for insert to authenticated
  with check (
    visitor_email = (select public.my_email()) and status = 'pending'
    and owner_email is not distinct from (select l.owner_email from public.listings l where l.id = listing_id)
  );
create policy "visits: people on the visit update" on public.visits for update to authenticated
  using (visitor_email = (select public.my_email()) or owner_email = (select public.my_email()))
  with check (visitor_email = (select public.my_email()) or owner_email = (select public.my_email()));

-- Who and what a visit is about never changes, and a visitor can only cancel their own request
create or replace function public.guard_visit() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.listing_id <> old.listing_id or new.visitor_email <> old.visitor_email
     or new.owner_email is distinct from old.owner_email then
    raise exception 'A visit''s home and people can''t be changed';
  end if;
  if public.my_email() = old.visitor_email and old.owner_email is distinct from public.my_email()
     and new.status <> old.status and new.status <> 'cancelled' then
    raise exception 'Only the lister can accept or decline a visit';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger visits_guard before update on public.visits for each row execute function public.guard_visit();

-- ---------- Contact numbers: the owner, and visitors with an accepted visit ----------
create table public.listing_contacts (
  listing_id text primary key references public.listings on delete cascade,
  owner_email text not null,
  phone text not null
);
alter table public.listing_contacts enable row level security;
create policy "contacts: owner and confirmed visitors read" on public.listing_contacts for select to authenticated
  using (
    owner_email = (select public.my_email())
    or exists (select 1 from public.visits v where v.listing_id = listing_contacts.listing_id
               and v.visitor_email = (select public.my_email()) and v.status = 'accepted')
  );
create policy "contacts: owner inserts" on public.listing_contacts for insert to authenticated
  with check (owner_email = (select public.my_email())
              and exists (select 1 from public.listings l where l.id = listing_id and l.owner_email = (select public.my_email())));
create policy "contacts: owner updates" on public.listing_contacts for update to authenticated
  using (owner_email = (select public.my_email())) with check (owner_email = (select public.my_email()));
create policy "contacts: owner deletes" on public.listing_contacts for delete to authenticated using (owner_email = (select public.my_email()));

-- ---------- Message threads: one per renter per listing ----------
create table public.threads (
  id text primary key,
  listing_id text not null,
  owner_email text,
  renter_email text not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index threads_owner_idx on public.threads (owner_email);
create index threads_renter_idx on public.threads (renter_email);
alter table public.threads enable row level security;
create policy "threads: people in it read" on public.threads for select to authenticated
  using (renter_email = (select public.my_email()) or owner_email = (select public.my_email()));
create policy "threads: renter starts" on public.threads for insert to authenticated
  with check (
    renter_email = (select public.my_email())
    and owner_email is not distinct from (select l.owner_email from public.listings l where l.id = listing_id)
  );
create policy "threads: people in it update" on public.threads for update to authenticated
  using (renter_email = (select public.my_email()) or owner_email = (select public.my_email()))
  with check (renter_email = (select public.my_email()) or owner_email = (select public.my_email()));

create or replace function public.guard_thread() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.listing_id <> old.listing_id or new.renter_email <> old.renter_email
     or new.owner_email is distinct from old.owner_email then
    raise exception 'A thread''s home and people can''t be changed';
  end if;
  return new;
end $$;
create trigger threads_guard before update on public.threads for each row execute function public.guard_thread();

create or replace function public.in_thread(t text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.threads th where th.id = t
                 and (th.renter_email = public.my_email() or th.owner_email = public.my_email()))
$$;

create table public.messages (
  id bigint generated always as identity primary key,
  thread_id text not null references public.threads on delete cascade,
  from_email text not null,
  text text not null check (length(text) between 1 and 4000),
  at timestamptz not null default now()
);
create index messages_thread_idx on public.messages (thread_id, at);
alter table public.messages enable row level security;
create policy "messages: people in the thread read" on public.messages for select to authenticated using (public.in_thread(thread_id));
create policy "messages: people in the thread send as themselves" on public.messages for insert to authenticated
  with check (from_email = (select public.my_email()) and public.in_thread(thread_id));

create table public.thread_reads (
  thread_id text not null references public.threads on delete cascade,
  email text not null,
  at timestamptz not null default now(),
  primary key (thread_id, email)
);
alter table public.thread_reads enable row level security;
create policy "reads: people in the thread read" on public.thread_reads for select to authenticated using (public.in_thread(thread_id));
create policy "reads: mark own" on public.thread_reads for insert to authenticated with check (email = (select public.my_email()) and public.in_thread(thread_id));
create policy "reads: update own" on public.thread_reads for update to authenticated using (email = (select public.my_email())) with check (email = (select public.my_email()));

-- ---------- Reviews: only after an accepted visit has happened ----------
create table public.reviews (
  listing_id text not null,
  by_email text not null,
  owner_email text,
  data jsonb not null,
  at timestamptz not null default now(),
  primary key (listing_id, by_email)
);
alter table public.reviews enable row level security;
create policy "reviews: anyone reads" on public.reviews for select to anon, authenticated using (true);
create policy "reviews: confirmed visitors write" on public.reviews for insert to authenticated
  with check (
    by_email = (select public.my_email())
    and exists (select 1 from public.visits v where v.listing_id = reviews.listing_id and v.visitor_email = (select public.my_email())
                and v.status = 'accepted' and v.start_at + make_interval(mins => v.mins) < now())
    and owner_email is not distinct from (select l.owner_email from public.listings l where l.id = listing_id)
  );
create policy "reviews: edit own" on public.reviews for update to authenticated
  using (by_email = (select public.my_email()))
  with check (by_email = (select public.my_email())
              and owner_email is not distinct from (select l.owner_email from public.listings l where l.id = listing_id));
create policy "reviews: delete own" on public.reviews for delete to authenticated using (by_email = (select public.my_email()));

-- ---------- Flags: only after a visit's time has passed ----------
create table public.flags (
  listing_id text not null,
  by_email text not null,
  reason text not null check (reason in ('suspicious', 'fake', 'other')),
  data jsonb not null,
  at timestamptz not null default now(),
  primary key (listing_id, by_email)
);
alter table public.flags enable row level security;
create policy "flags: anyone reads" on public.flags for select to anon, authenticated using (true);
create policy "flags: past visitors write" on public.flags for insert to authenticated
  with check (
    by_email = (select public.my_email())
    and exists (select 1 from public.visits v where v.listing_id = flags.listing_id and v.visitor_email = (select public.my_email())
                and v.status <> 'cancelled' and v.start_at < now())
  );
create policy "flags: edit own" on public.flags for update to authenticated
  using (by_email = (select public.my_email())) with check (by_email = (select public.my_email()));
create policy "flags: delete own" on public.flags for delete to authenticated using (by_email = (select public.my_email()));

-- ---------- Search alerts and small per-person lists (saved homes, compare) ----------
create table public.alerts (
  id text primary key,
  user_email text not null,
  data jsonb not null
);
create index alerts_user_idx on public.alerts (user_email);
alter table public.alerts enable row level security;
create policy "alerts: own" on public.alerts for all to authenticated
  using (user_email = (select public.my_email())) with check (user_email = (select public.my_email()));

create table public.user_lists (
  email text not null,
  key text not null check (key in ('saved', 'compare')),
  value jsonb not null default '[]',
  primary key (email, key)
);
alter table public.user_lists enable row level security;
create policy "lists: own" on public.user_lists for all to authenticated
  using (email = (select public.my_email())) with check (email = (select public.my_email()));

-- ---------- Live updates for the other side of a conversation or visit ----------
alter publication supabase_realtime add table public.messages, public.visits, public.threads, public.thread_reads;

-- ---------- Listing photos: public to view, each person uploads into their own folder ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-photos', 'listing-photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy "photos: upload to own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "photos: replace own" on storage.objects for update to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "photos: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
