-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. ROOMS TABLE
create table public.rooms (
  id uuid default gen_random_uuid() primary key,
  slug text not null unique,
  status text default 'waiting', -- 'waiting', 'playing', 'paused'
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 2. PLAYERS TABLE
create table public.players (
  id uuid default gen_random_uuid() primary key,
  room_id uuid references public.rooms(id) on delete cascade not null,
  name text not null,
  avatar text default 'default',
  chips int default 1000,
  net_balance int default 0, -- Tracks how much they are up or down
  status text default 'active', -- 'active', 'folded', 'sitting_out', 'eliminated'
  is_host boolean default false,
  joined_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 3. GAME STATES TABLE (One per room)
create table public.game_states (
  room_id uuid references public.rooms(id) on delete cascade primary key,
  deck jsonb default '[]',
  community_cards jsonb default '[]',
  pot int default 0,
  current_player_id uuid, -- Whose turn is it
  dealer_id uuid, -- Who is the dealer button
  small_blind int default 10,
  big_blind int default 20,
  round_stage text default 'pre_flop', -- 'pre_flop', 'flop', 'turn', 'river', 'showdown'
  last_action text, -- Description of last move (e.g. "Ahmed raised to 200")
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Enable Realtime for these tables
alter publication supabase_realtime add table public.rooms;
alter publication supabase_realtime add table public.players;
alter publication supabase_realtime add table public.game_states;

-- RLS Policies (For a simple friendly app without auth, we might keep it open or public)
-- For now, enabling public access to keep "No Login" requirement simple.
-- Ideally, we would use anonymous auth, but user said "no login".

alter table public.rooms enable row level security;
create policy "Public rooms access" on public.rooms for all using (true) with check (true);

alter table public.players enable row level security;
create policy "Public players access" on public.players for all using (true) with check (true);

alter table public.game_states enable row level security;
create policy "Public game_states access" on public.game_states for all using (true) with check (true);
