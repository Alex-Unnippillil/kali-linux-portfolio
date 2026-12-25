-- Disposable PostgreSQL only. CREATE ROLE fails on an existing Supabase instance.
begin;
create role anon;
create role authenticated;
create role service_role bypassrls;
\ir ../portfolio.sql
\ir ../leaderboard.sql

insert into public.notes (title, content, published) values
  ('draft', 'private', false), ('published', 'example', true);
set local role service_role;
insert into public.contact_messages (name, email, message) values ('Fixture', 'test@example.invalid', 'local only');
insert into public.app_events (app_slug, event) values ('calculator', 'open');
insert into public.leaderboard (game, username, score) values ('2048', 'sample', 42);
reset role;

do $test$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if has_table_privilege(r, 'public.contact_messages', 'select,insert,update,delete')
      or has_table_privilege(r, 'public.app_events', 'select,insert,update,delete')
      or has_table_privilege(r, 'public.leaderboard', 'insert,update,delete')
      or has_table_privilege(r, 'public.notes', 'insert,update,delete') then
      raise exception 'Unexpected privileges for %', r;
    end if;
    execute format('set local role %I', r);
    if (select count(title) from public.notes) <> 1 or exists(select title from public.notes where title = 'draft')
      or (select count(username) from public.leaderboard where game = '2048' and score = 42) <> 1 then
      raise exception 'Public results differed for %', r;
    end if;
    reset role;
  end loop;
end $test$;
rollback;
