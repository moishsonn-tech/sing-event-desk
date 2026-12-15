-- Create the team's logins with NO password (they sign in with an emailed code only).
-- Safe to re-run: skips emails that already exist.
with new_users as (
  insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, created_at, updated_at,
                          raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous,
                          confirmation_token, recovery_token, email_change_token_new, email_change,
                          email_change_token_current, phone_change, phone_change_token, reauthentication_token)
  select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', m.email, now(), now(), now(),
         '{"provider":"email","providers":["email"]}', jsonb_build_object('name', m.name), false, false,
         '', '', '', '', '', '', '', ''
  from public.members m
  where m.active and not exists (select 1 from auth.users u where lower(u.email) = m.email)
  returning id, email
)
insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select n.id::text, n.id, jsonb_build_object('sub', n.id::text, 'email', n.email, 'email_verified', true), 'email', now(), now(), now()
from new_users n;

select u.email, u.email_confirmed_at is not null as confirmed, u.encrypted_password is null or u.encrypted_password = '' as no_password,
       (select count(*) from auth.identities i where i.user_id = u.id) as identities
from auth.users u order by u.email;
