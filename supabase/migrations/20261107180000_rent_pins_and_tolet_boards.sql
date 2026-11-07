-- Community map data: what people pay (rent pins) and To-Let boards spotted on the street.
-- Anyone can see both; signing in is needed to add, people remove their own, admins remove any.

-- ---------- What people pay ----------
create table public.rent_pins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  lat double precision not null check (lat between 12.6 and 13.4),
  lng double precision not null check (lng between 77.2 and 78.0),
  rent integer not null check (rent between 1000 and 500000),
  config text not null check (config in ('Room', '1 RK', '1 BHK', '2 BHK', '3 BHK', '4 BHK+')),
  furnishing text check (furnishing in ('Fully furnished', 'Semi-furnished', 'Unfurnished')),
  maintenance integer check (maintenance between 0 and 100000),
  bills integer check (bills between 0 and 100000),          -- electricity, water, internet and the like, per month
  deposit integer check (deposit between 0 and 5000000),
  area text check (char_length(area) <= 80),
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_reason text check (char_length(removed_reason) <= 200)
);
create index rent_pins_area_idx on public.rent_pins (lat, lng);
create index rent_pins_user_idx on public.rent_pins (user_id);
alter table public.rent_pins enable row level security;
create policy "rent pins: add your own" on public.rent_pins for insert to authenticated
  with check (user_id = (select auth.uid()) and removed_at is null);
create policy "rent pins: see your own, admins see all" on public.rent_pins for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
create policy "rent pins: remove your own or as admin" on public.rent_pins for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
create policy "rent pins: admins moderate" on public.rent_pins for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- The public map gets pins blurred to about 100 m and no account id, so nobody's home is pinpointed
create view public.rent_pins_public with (security_invoker = false) as
  select id, round(lat::numeric, 3)::float8 as lat, round(lng::numeric, 3)::float8 as lng,
         rent, config, furnishing, maintenance, bills, deposit, area, created_at
  from public.rent_pins where removed_at is null;
revoke all on public.rent_pins_public from public;
grant select on public.rent_pins_public to anon, authenticated;

-- ---------- To-Let boards ----------
create table public.tolet_boards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  lat double precision not null check (lat between 12.6 and 13.4),
  lng double precision not null check (lng between 77.2 and 78.0),
  accuracy integer check (accuracy between 0 and 100000),     -- metres, from the phone's GPS
  photo_url text not null check (photo_url like 'https://qkunwaftkfzllhcbtptq.supabase.co/storage/v1/object/public/tolet-photos/%'),
  note text check (char_length(note) <= 200),
  kind text not null default 'Not sure' check (kind in ('Flat', 'Room', 'House', 'Shop or office', 'Not sure')),
  area text check (char_length(area) <= 80),
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_reason text check (char_length(removed_reason) <= 200)
);
create index tolet_boards_area_idx on public.tolet_boards (lat, lng);
create index tolet_boards_user_idx on public.tolet_boards (user_id);
alter table public.tolet_boards enable row level security;
create policy "tolet: add your own" on public.tolet_boards for insert to authenticated
  with check (user_id = (select auth.uid()) and removed_at is null);
create policy "tolet: see your own, admins see all" on public.tolet_boards for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
create policy "tolet: remove your own or as admin" on public.tolet_boards for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
create policy "tolet: admins moderate" on public.tolet_boards for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create view public.tolet_boards_public with (security_invoker = false) as
  select id, lat, lng, accuracy, photo_url, note, kind, area, created_at
  from public.tolet_boards where removed_at is null;
revoke all on public.tolet_boards_public from public;
grant select on public.tolet_boards_public to anon, authenticated;

-- ---------- A daily cap per person, so nobody floods the map ----------
create or replace function public.community_daily_cap() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n integer; cap integer := case tg_table_name when 'rent_pins' then 5 else 30 end;
begin
  if public.is_admin() then return new; end if;
  execute format('select count(*) from public.%I where user_id = $1 and created_at > now() - interval ''1 day''', tg_table_name)
    into n using new.user_id;
  if n >= cap then
    raise exception 'daily_limit' using hint = format('You can add %s a day. Try again tomorrow.', cap);
  end if;
  new.created_at := now();
  return new;
end $$;
create trigger rent_pins_cap before insert on public.rent_pins for each row execute function public.community_daily_cap();
create trigger tolet_boards_cap before insert on public.tolet_boards for each row execute function public.community_daily_cap();

-- ---------- To-Let photos ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tolet-photos', 'tolet-photos', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy "tolet photos: upload to own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'tolet-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "tolet photos: see own" on storage.objects for select to authenticated
  using (bucket_id = 'tolet-photos' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()));
create policy "tolet photos: delete own or as admin" on storage.objects for delete to authenticated
  using (bucket_id = 'tolet-photos' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()));
