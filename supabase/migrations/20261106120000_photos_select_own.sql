-- Uploading with upsert and listing your own photos (account deletion) need a select policy
create policy "photos: see own" on storage.objects for select to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
