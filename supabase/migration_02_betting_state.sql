-- Add columns to track betting progress in the current round
ALTER TABLE public.game_states ADD COLUMN current_turn_bet int DEFAULT 0; -- The amount to call
ALTER TABLE public.players ADD COLUMN current_round_bet int DEFAULT 0; -- How much player has put in this round
