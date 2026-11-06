-- Blog posts with cover and inline images, and the numbers the admin console shows.

-- ---------- Admins can add and remove other admins ----------
create policy "admins: admins see all" on public.admins for select to authenticated using (public.is_admin());
create policy "admins: admins add" on public.admins for insert to authenticated with check (public.is_admin());
create policy "admins: admins remove others" on public.admins for delete to authenticated
  using (public.is_admin() and user_id <> (select auth.uid()));

-- ---------- Blog ----------
create table public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 90),
  title text not null check (length(title) between 3 and 140),
  excerpt text check (length(excerpt) <= 300),
  body text not null default '' check (length(body) <= 60000),
  cover_url text check (cover_url is null or cover_url ~ '^https://'),
  cover_alt text check (length(cover_alt) <= 200),
  tags text[] not null default '{}',
  seo_title text check (length(seo_title) <= 70),
  seo_description text check (length(seo_description) <= 170),
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  author_id uuid references auth.users on delete set null default auth.uid(),
  author_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index blog_posts_published_idx on public.blog_posts (status, published_at desc);
alter table public.blog_posts enable row level security;
create policy "blog: anyone reads published" on public.blog_posts for select to anon, authenticated
  using (status = 'published' or public.is_admin());
create policy "blog: admins write" on public.blog_posts for insert to authenticated with check (public.is_admin());
create policy "blog: admins edit" on public.blog_posts for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "blog: admins delete" on public.blog_posts for delete to authenticated using (public.is_admin());

-- Publishing stamps the date once; every save stamps updated_at
create or replace function public.prepare_post() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.status = 'published' and new.published_at is null then new.published_at := now(); end if;
  return new;
end $$;
create trigger blog_posts_prepare before insert or update on public.blog_posts for each row execute function public.prepare_post();

-- Images for posts: public to view, only admins upload
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('blog-images', 'blog-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;
create policy "blog images: admins upload" on storage.objects for insert to authenticated with check (bucket_id = 'blog-images' and public.is_admin());
create policy "blog images: admins see" on storage.objects for select to authenticated using (bucket_id = 'blog-images' and public.is_admin());
create policy "blog images: admins replace" on storage.objects for update to authenticated using (bucket_id = 'blog-images' and public.is_admin());
create policy "blog images: admins delete" on storage.objects for delete to authenticated using (bucket_id = 'blog-images' and public.is_admin());

-- ---------- Admin console numbers (counts only, no private content) ----------
create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare out jsonb;
begin
  if not public.is_admin() then raise exception 'Moderators only'; end if;
  select jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'users_by_role', (select coalesce(jsonb_object_agg(role, n), '{}') from (select role, count(*) n from public.profiles group by role) r),
    'signups_30d', (select coalesce(jsonb_agg(jsonb_build_object('day', g.day::date, 'n', coalesce(s.n, 0)) order by g.day), '[]')
                    from generate_series(current_date - 29, current_date, interval '1 day') as g(day)
                    left join (select created_at::date as joined, count(*) as n from public.profiles group by 1) s on s.joined = g.day::date),
    'listings', (select count(*) from public.listings),
    'listings_live', (select count(*) from public.listings where status = 'live' and removed_at is null),
    'listings_by_status', (select coalesce(jsonb_object_agg(k, n), '{}') from (
        select case when removed_at is not null then 'removed' else status end k, count(*) n from public.listings group by 1) s),
    'listings_by_area', (select coalesce(jsonb_agg(jsonb_build_object('area', area, 'n', n, 'live', live, 'avg_rent', avg_rent) order by n desc), '[]') from (
        select coalesce(nullif(data ->> 'area', ''), 'Unknown') area, count(*) n,
               count(*) filter (where status = 'live' and removed_at is null) live,
               round(avg(nullif(data ->> 'rent', '')::numeric)) avg_rent
        from public.listings group by 1 order by 2 desc limit 15) a),
    'move_outs', (select count(*) from public.listings where (data ->> 'moveOut')::boolean),
    'visits', (select count(*) from public.visits),
    'visits_by_status', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from public.visits group by 1) v),
    'conversations', (select count(*) from public.threads),
    'messages', (select count(*) from public.messages),
    'reviews', (select count(*) from public.reviews),
    'flags', (select count(*) from public.flags),
    'alerts', (select count(*) from public.alerts),
    'posts', (select count(*) from public.blog_posts),
    'posts_published', (select count(*) from public.blog_posts where status = 'published')
  ) into out;
  return out;
end $$;

-- Every account, for the Users tab
create or replace function public.admin_users() returns table (
  id uuid, name text, email text, role text, city text, phone text, phone_verified boolean, verified boolean,
  is_admin boolean, listings bigint, visits bigint, joined timestamptz, last_seen timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, u.email::text, p.role, p.city, p.phone, p.phone_verified, p.verified,
         exists (select 1 from public.admins a where a.user_id = p.id),
         (select count(*) from public.listings l where l.owner_id = p.id),
         (select count(*) from public.visits v where v.visitor_id = p.id),
         p.created_at, u.last_sign_in_at
  from public.profiles p join auth.users u on u.id = p.id
  where public.is_admin()
  order by p.created_at desc
$$;
revoke execute on function public.admin_stats(), public.admin_users() from public, anon;
grant execute on function public.admin_stats(), public.admin_users() to authenticated;
