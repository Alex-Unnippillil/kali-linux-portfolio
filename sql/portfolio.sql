-- For an empty portfolio project. Apply in one transaction with leaderboard.sql.
create table public.contact_messages (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  email text not null,
  message text not null,
  created_at timestamptz not null default now()
);
create index contact_recent on public.contact_messages (created_at desc);
create table public.app_events (
  id uuid default gen_random_uuid() primary key,
  app_slug text not null,
  event text not null,
  payload jsonb,
  created_at timestamptz not null default now()
);
create table public.notes (
  id uuid default gen_random_uuid() primary key,
  title text not null,
  content text not null,
  published boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.contact_messages enable row level security;
alter table public.app_events enable row level security;
alter table public.notes enable row level security;
revoke all on public.contact_messages, public.app_events, public.notes from public, anon, authenticated;
grant select, insert on public.contact_messages to service_role;
grant insert on public.app_events to service_role;
grant select (id, title, content, created_at, published) on public.notes to anon, authenticated;
create policy "published notes" on public.notes for select to anon, authenticated using (published);
