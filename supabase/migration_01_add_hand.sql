-- Add hand column to players to store hole cards
ALTER TABLE public.players ADD COLUMN hand jsonb DEFAULT '[]';

-- Add last_acted_at for timeout logic if needed
ALTER TABLE public.players ADD COLUMN last_acted_at timestamp with time zone;
