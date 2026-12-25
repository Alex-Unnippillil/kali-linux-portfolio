-- Fresh portfolio project only. Abort on a name collision to preserve existing data.
create table public.leaderboard (
  id uuid default gen_random_uuid() primary key,
  game text not null check (char_length(game) between 1 and 64),
  username text not null check (char_length(username) between 1 and 50),
  score integer not null check (score >= 0),
  created_at timestamptz not null default now()
);
create index leaderboard_ranking on public.leaderboard (game, score desc, created_at);
alter table public.leaderboard enable row level security;
revoke all on public.leaderboard from public, anon, authenticated;
grant select (game, username, score, created_at) on public.leaderboard to anon, authenticated;
grant insert, select on public.leaderboard to service_role;
create policy "public rankings" on public.leaderboard
  for select to anon, authenticated using (true);
