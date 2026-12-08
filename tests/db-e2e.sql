-- Checks schema.sql's security and save rules on a real Postgres. Prints PASS/FAIL lines.
\set QUIET on
\pset tuples_only on
\pset format unaligned

insert into members (email, member_id, name) values
  ('moshe@singentertainment.net', 'moshe', 'Moshe'),
  ('ilan@singentertainment.net',  'ilan',  'Ilan'),
  ('gone@singentertainment.net',  'gone',  'Former');
update members set active = false where member_id = 'gone';

create temp table r (n serial, line text);
grant all on r to public; grant all on sequence r_n_seq to public;
create function pg_temp.ok(c boolean, name text) returns void language sql as
  $$ insert into r(line) values ((case when c then 'PASS ' else 'FAIL ' end) || name) $$;
create function pg_temp.as_user(email text) returns void language sql as
  $$ select set_config('request.jwt.claims', json_build_object('email', email, 'sub', gen_random_uuid())::text, false) $$;

-- Moshe creates a project
set role authenticated; select pg_temp.as_user('moshe@singentertainment.net');
select pg_temp.ok((save_doc('event','e1','{"name":"Winter Lights"}',0)->>'rev')::int = 1, 'member creates a record (rev 1)');
select pg_temp.ok((save_doc('event','e1','{"name":"Winter Lights"}',0)->>'conflict')::boolean, 'creating an id that already exists is refused');
select pg_temp.ok((save_doc('event','e1','{"name":"Winter Lights Concert"}',1)->>'rev')::int = 2, 'member updates with the right rev');
select pg_temp.ok((select count(*) from docs) = 1, 'member can read data');
select pg_temp.ok((select updated_by from docs where id='e1') = 'moshe', 'update is stamped with who made it');

-- Ilan edits from an old screen: must not overwrite Moshe's change
select pg_temp.as_user('ILAN@singentertainment.net');
select pg_temp.ok((save_doc('event','e1','{"name":"stale"}',1)->>'conflict')::boolean
  and (save_doc('event','e1','{"name":"stale"}',1)->'data'->>'name') = 'Winter Lights Concert',
  'stale edit is refused and returns the current version (no silent overwrite)');
select pg_temp.ok((save_doc('event','e1','{"name":"Winter Lights Concert","guests":550}',2)->>'rev')::int = 3, 'email match ignores capital letters');

-- direct table writes are refused even for members
do $$ begin
  begin insert into docs(kind,id,data) values ('event','x','{}'); perform pg_temp.ok(false,'direct insert refused');
  exception when others then perform pg_temp.ok(true,'direct insert refused'); end;
  begin update docs set data='{}' where id='e1'; perform pg_temp.ok((select data->>'name' from docs where id='e1') is not null,'direct update refused');
  exception when others then perform pg_temp.ok(true,'direct update refused'); end;
  begin delete from doc_history; perform pg_temp.ok((select count(*) from doc_history) > 0,'history cannot be erased');
  exception when others then perform pg_temp.ok(true,'history cannot be erased'); end;
  begin insert into members(email,member_id,name) values ('x@evil.com','x','X'); perform pg_temp.ok(false,'member cannot add new logins');
  exception when others then perform pg_temp.ok(true,'member cannot add new logins'); end;
end $$;

-- delete keeps history; restore by saving again
select pg_temp.ok((delete_doc('event','e1',3)->>'rev')::int = 4, 'member deletes with the right rev');
select pg_temp.ok((select deleted from docs where id='e1'), 'delete is a soft delete');
select pg_temp.ok((select count(*) from doc_history where id='e1') = 4, 'every version is kept in history');

-- outsiders
select pg_temp.as_user('stranger@gmail.com');
select pg_temp.ok((select count(*) from docs) = 0 and (select count(*) from members) = 0 and (select count(*) from doc_history) = 0, 'signed-in stranger sees nothing');
do $$ begin
  begin perform save_doc('event','e9','{}',0); perform pg_temp.ok(false,'signed-in stranger cannot write');
  exception when others then perform pg_temp.ok(true,'signed-in stranger cannot write'); end;
end $$;
select pg_temp.as_user('gone@singentertainment.net');
select pg_temp.ok((select count(*) from docs) = 0, 'deactivated member sees nothing');
select pg_temp.as_user('moshe@singentertainment.net.evil.com');
select pg_temp.ok((select count(*) from docs) = 0, 'look-alike email sees nothing');
reset role;

set role anon; select set_config('request.jwt.claims', '', false);
do $$ begin
  begin perform count(*) from docs; perform pg_temp.ok(false,'logged-out visitor cannot read');
  exception when others then perform pg_temp.ok(true,'logged-out visitor cannot read'); end;
  begin perform save_doc('event','e9','{}',0); perform pg_temp.ok(false,'logged-out visitor cannot write');
  exception when others then perform pg_temp.ok(true,'logged-out visitor cannot write'); end;
end $$;
reset role;

select line from r order by n;
select (select count(*) from r where line like 'FAIL%') || ' failed, ' || (select count(*) from r where line like 'PASS%') || ' passed';
