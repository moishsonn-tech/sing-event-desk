-- Private file store for PDFs, contracts, riders, W-9s. Run after schema.sql (Supabase only: needs the storage schema).
-- Only active team members can upload or open files. Nobody can overwrite or delete through the app,
-- so a mistaken or malicious "Remove" only unlinks the file from the project; the file itself stays.
insert into storage.buckets (id, name, public, file_size_limit)
values ('files', 'files', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

drop policy if exists sing_files_read on storage.objects;
create policy sing_files_read on storage.objects for select to authenticated
  using (bucket_id = 'files' and public.is_member());

drop policy if exists sing_files_add on storage.objects;
create policy sing_files_add on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and public.is_member() and (storage.foldername(name))[1] = 'events');
