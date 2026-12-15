-- SING Event Desk: database + security rules (Supabase / Postgres 15+)
--
-- Model: every record the app keeps (venue, vendor, project, standard list, task, inbox item,
-- settings) is one row in `docs`, holding the same JSON shape the app already uses.
-- Security:
--   * Only people in `members` (by login email) can read anything. Nobody else, signed in or not.
--   * Nobody writes tables directly. Writes go through save_doc() / delete_doc(), which check
--     membership, enforce a revision number (two people editing the same record cannot silently
--     overwrite each other), and keep every previous version in doc_history (undo + audit trail).
--   * members is changed only by the service role (the owner, through Claude / the dashboard).


-- ---------------------------------------------------------------- members (who may sign in)
create table if not exists public.members (
  email      text primary key check (email = lower(email) and email like '%@%'),
  member_id  text not null unique,          -- matches the app's team ids: moshe, ilan, eli, chaim
  name       text not null,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function public.my_email() returns text
language sql stable as $$ select lower(coalesce(auth.jwt()->>'email', '')) $$;

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where active and email = public.my_email())
$$;

create or replace function public.my_member_id() returns text
language sql stable security definer set search_path = public as $$
  select member_id from members where active and email = public.my_email()
$$;

-- ---------------------------------------------------------------- docs (all app data)
create table if not exists public.docs (
  kind       text not null check (kind in ('venue','vendor','event','template','task','inbox','settings')),
  id         text not null check (length(id) between 1 and 80),
  data       jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 1000000),
  rev        integer not null default 1,
  deleted    boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by text,
  primary key (kind, id)
);

create table if not exists public.doc_history (
  hid        bigint generated always as identity primary key,
  kind       text not null,
  id         text not null,
  rev        integer not null,
  data       jsonb not null,
  deleted    boolean not null,
  changed_at timestamptz not null default now(),
  changed_by text
);
create index if not exists doc_history_doc on public.doc_history (kind, id, rev desc);

-- ---------------------------------------------------------------- row security
alter table public.members     enable row level security;
alter table public.docs        enable row level security;
alter table public.doc_history enable row level security;

drop policy if exists members_read on public.members;
create policy members_read on public.members for select to authenticated using (public.is_member());

drop policy if exists docs_read on public.docs;
create policy docs_read on public.docs for select to authenticated using (public.is_member());

drop policy if exists history_read on public.doc_history;
create policy history_read on public.doc_history for select to authenticated using (public.is_member());

-- No insert/update/delete policies: direct writes are refused for everyone but the service role.
revoke insert, update, delete, truncate on public.members, public.docs, public.doc_history from anon, authenticated;
revoke all on public.members, public.docs, public.doc_history from anon;

-- ---------------------------------------------------------------- writes
-- save_doc: create (base_rev = 0) or update (base_rev = the rev the app last saw).
-- Returns {"ok":true,"rev":n} or {"ok":false,"conflict":true,"rev":n,"data":{...current...}}.
create or replace function public.save_doc(p_kind text, p_id text, p_data jsonb, p_base_rev integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cur docs%rowtype; who text := public.my_member_id();
begin
  if who is null then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into cur from docs where kind = p_kind and id = p_id for update;
  if not found then
    if p_base_rev <> 0 then
      return jsonb_build_object('ok', false, 'conflict', true, 'rev', 0, 'data', null);
    end if;
    insert into docs (kind, id, data, rev, updated_by) values (p_kind, p_id, p_data, 1, who);
    insert into doc_history (kind, id, rev, data, deleted, changed_by) values (p_kind, p_id, 1, p_data, false, who);
    return jsonb_build_object('ok', true, 'rev', 1);
  end if;
  if cur.rev <> p_base_rev then
    return jsonb_build_object('ok', false, 'conflict', true, 'rev', cur.rev,
                              'data', case when cur.deleted then null else cur.data end);
  end if;
  if cur.data = p_data and not cur.deleted then
    return jsonb_build_object('ok', true, 'rev', cur.rev);
  end if;
  update docs set data = p_data, rev = cur.rev + 1, deleted = false, updated_at = now(), updated_by = who
   where kind = p_kind and id = p_id;
  insert into doc_history (kind, id, rev, data, deleted, changed_by) values (p_kind, p_id, cur.rev + 1, p_data, false, who);
  return jsonb_build_object('ok', true, 'rev', cur.rev + 1);
end $$;

create or replace function public.delete_doc(p_kind text, p_id text, p_base_rev integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cur docs%rowtype; who text := public.my_member_id();
begin
  if who is null then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into cur from docs where kind = p_kind and id = p_id for update;
  if not found or cur.deleted then return jsonb_build_object('ok', true, 'rev', coalesce(cur.rev, 0)); end if;
  if cur.rev <> p_base_rev then
    return jsonb_build_object('ok', false, 'conflict', true, 'rev', cur.rev, 'data', cur.data);
  end if;
  update docs set deleted = true, rev = cur.rev + 1, updated_at = now(), updated_by = who
   where kind = p_kind and id = p_id;
  insert into doc_history (kind, id, rev, data, deleted, changed_by) values (p_kind, p_id, cur.rev + 1, cur.data, true, who);
  return jsonb_build_object('ok', true, 'rev', cur.rev + 1);
end $$;

revoke execute on function public.save_doc(text, text, jsonb, integer), public.delete_doc(text, text, integer) from public, anon;
grant  execute on function public.save_doc(text, text, jsonb, integer), public.delete_doc(text, text, integer) to authenticated;
revoke execute on function public.is_member(), public.my_member_id() from anon;

-- ---------------------------------------------------------------- live updates (Supabase only)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'docs') then
    execute 'alter publication supabase_realtime add table public.docs';
  end if;
end $$;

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

insert into public.members (email, member_id, name) values
  ('moshe@singentertainment.net','moshe','Moshe'),
  ('ilan@singentertainment.net','ilan','Ilan'),
  ('eli@singentertainment.net','eli','Eli'),
  ('chaim@singentertainment.net','chaim','Chaim')
on conflict (email) do update set active = true, name = excluded.name, member_id = excluded.member_id;
select 'members' as t, count(*) from public.members union all select 'policies', count(*) from pg_policies where tablename in ('docs','members','doc_history','objects') and policyname not like '%x%' ;
