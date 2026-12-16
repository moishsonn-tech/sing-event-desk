-- SING Event Desk: QuickBooks Online connection (run once in the SQL editor, after setup-all.sql).
-- Tokens live only here. RLS on with no policies + no grants = invisible to the app and to anyone
-- signed in; only the qbo edge function (service role) reads or writes them.
create table if not exists public.qbo_conn (
  id            int primary key default 1 check (id = 1),     -- one QuickBooks company for SING
  realm_id      text not null,
  company       text,
  access_token  text not null,
  refresh_token text not null,
  access_exp    timestamptz not null,
  refresh_exp   timestamptz not null,
  connected_by  text,
  updated_at    timestamptz not null default now()
);
create table if not exists public.qbo_state (                -- one-time OAuth "state" values (10 minutes)
  state      text primary key,
  member     text not null,
  created_at timestamptz not null default now()
);
alter table public.qbo_conn  enable row level security;
alter table public.qbo_state enable row level security;
revoke all on public.qbo_conn, public.qbo_state from anon, authenticated;
