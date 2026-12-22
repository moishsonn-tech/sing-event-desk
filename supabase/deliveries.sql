-- SING Event Desk: delivery tracker (A Night For Chaim, Dec 22 2026 and later runs)
-- dl_trucks: one row per truck; token = the driver's private link (long random, never in any page).
-- dl_stops:  one row per house. Members read everything (live). Drivers never touch tables: the
--            `desk` function checks their token and changes only their own truck's stops.
-- Safe to re-run.

create table if not exists public.dl_trucks (
  id        int primary key,
  run       text not null default 'nfc-2026',
  name      text not null,
  token     text not null unique check (token ~ '^[A-Za-z0-9_-]{32,64}$'),
  driver    text,
  last_seen timestamptz
);

create table if not exists public.dl_stops (
  id         text primary key,
  truck      int not null references public.dl_trucks(id) on delete cascade,
  seq        int not null,
  party      text,
  host       text not null,
  addr       text not null,
  city       text,
  zip        text,
  phones     jsonb not null default '[]',
  textto     jsonb not null default '[]',
  eta        text,
  win        text,
  note       text,
  flag       text,
  lat        double precision,
  lon        double precision,
  status     text not null default 'open' check (status in ('open','done','problem')),
  drv_note   text check (length(drv_note) <= 500),
  done_at    timestamptz,
  updated_at timestamptz not null default now(),
  updated_by text,
  unique (truck, seq)
);

alter table public.dl_trucks enable row level security;
alter table public.dl_stops  enable row level security;
drop policy if exists dl_stops_read on public.dl_stops;
create policy dl_stops_read on public.dl_stops for select to authenticated using (public.is_member());
-- trucks: no policy -> members cannot read tokens through the API either; only the service role can.
revoke all on public.dl_trucks from anon, authenticated;
revoke all on public.dl_stops  from anon;
revoke insert, update, delete, truncate on public.dl_stops from authenticated;
grant select on public.dl_stops to authenticated;

-- members change a stop from the master screen (undo a mistaken tap, mark a problem)
create or replace function public.dl_set(p_id text, p_status text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text := public.my_member_id();
begin
  if who is null then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_status not in ('open','done','problem') then raise exception 'bad status'; end if;
  update dl_stops set status = p_status,
         drv_note = coalesce(left(p_note, 500), drv_note),
         done_at = case when p_status = 'done' then coalesce(done_at, now()) else null end,
         updated_at = now(), updated_by = who
   where id = p_id;
  return jsonb_build_object('ok', found);
end $$;
revoke execute on function public.dl_set(text, text, text) from public, anon;
grant  execute on function public.dl_set(text, text, text) to authenticated;

-- truck names + last check-in for the master screen, without the tokens
create or replace function public.dl_trucks_view()
returns table (id int, name text, driver text, last_seen timestamptz)
language sql stable security definer set search_path = public as $$
  select id, name, driver, last_seen from dl_trucks where public.is_member() order by id
$$;
revoke execute on function public.dl_trucks_view() from public, anon;
grant  execute on function public.dl_trucks_view() to authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'dl_stops') then
    execute 'alter publication supabase_realtime add table public.dl_stops';
  end if;
end $$;

-- master screen link (no sign-in, owner's choice): anyone holding this long token sees all trucks.
create table if not exists public.dl_master (token text primary key check (token ~ '^[A-Za-z0-9_-]{32,64}$'), run text not null default 'nfc-2026');
alter table public.dl_master enable row level security;
revoke all on public.dl_master from anon, authenticated;

-- live truck position, only when the driver taps "Share my location" on their page
alter table public.dl_trucks add column if not exists lat double precision;
alter table public.dl_trucks add column if not exists lon double precision;
alter table public.dl_trucks add column if not exists acc real;
alter table public.dl_trucks add column if not exists pos_at timestamptz;

-- 2026-12-22: driver marks whether a USB was left with the TV
alter table public.dl_stops add column if not exists usb boolean not null default false;
alter table public.dl_stops add column if not exists usb_at timestamptz;
