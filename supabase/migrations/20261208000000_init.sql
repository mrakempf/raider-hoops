-- Raider Hoops: accounts, roles and team data.
-- Every team record (player, game, drill, practice, play, scout, film, settings) is one row in `items`.

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique not null,
  role text not null check (role in ('admin', 'coach', 'player', 'parent')),
  display_name text not null default '',
  player_id text,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public
as $$ select role from public.profiles where id = auth.uid() $$;

-- True until the first account exists, so the app can show the one-time "create admin" screen.
create or replace function public.needs_setup() returns boolean
language sql stable security definer set search_path = public
as $$ select not exists (select 1 from public.profiles) $$;
grant execute on function public.needs_setup() to anon, authenticated;

drop policy if exists "profiles: self or staff" on public.profiles;
create policy "profiles: self or staff" on public.profiles for select
  using (id = auth.uid() or public.my_role() in ('admin', 'coach'));

create table if not exists public.items (
  collection text not null,
  id text not null,
  data jsonb not null,
  ord double precision not null default 0,
  client text,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (collection, id)
);
alter table public.items enable row level security;
alter table public.items replica identity full;

-- Staff and players read everything; parents only games, roster and team settings.
drop policy if exists "items: read" on public.items;
create policy "items: read" on public.items for select using (
  public.my_role() in ('admin', 'coach', 'player')
  or (public.my_role() = 'parent' and collection in ('games', 'players', 'settings'))
);
drop policy if exists "items: staff insert" on public.items;
create policy "items: staff insert" on public.items for insert with check (public.my_role() in ('admin', 'coach'));
drop policy if exists "items: staff update" on public.items;
create policy "items: staff update" on public.items for update
  using (public.my_role() in ('admin', 'coach')) with check (public.my_role() in ('admin', 'coach'));
drop policy if exists "items: staff delete" on public.items;
create policy "items: staff delete" on public.items for delete using (public.my_role() in ('admin', 'coach'));

-- Expose the tables to the API (row-level security above still decides who sees what).
grant usage on schema public to anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.items to authenticated;
grant execute on function public.my_role() to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.items;
exception when duplicate_object then null; end $$;
