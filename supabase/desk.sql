-- SING Desk public links + morning email. Run once after deploying the `desk` function.
-- Fast token lookups for client and vendor links
create index if not exists docs_share_token on public.docs ((data->'share'->>'token')) where kind = 'event';
create index if not exists docs_vshare_token on public.docs ((data->'vshare'->>'token')) where kind = 'event';
-- Morning email at 7:00 New York time (11:00 / 12:00 UTC; 11:00 UTC = 7am EDT, 6am EST)
create extension if not exists pg_cron;
create extension if not exists pg_net;
-- Replace <DIGEST_KEY> with the same value set as the function secret DIGEST_KEY.
select cron.schedule('sing-desk-digest', '0 11 * * *', $$
  select net.http_post(url := 'https://gjfqawtihiqbavwxcbgy.supabase.co/functions/v1/desk?action=digest',
    headers := '{"Content-Type":"application/json","x-desk-key":"<DIGEST_KEY>"}'::jsonb, body := '{}'::jsonb)
$$);
