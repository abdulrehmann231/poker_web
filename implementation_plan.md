# Poker Web App - Implementation Plan

## 1. Project Overview

A mobile-responsive, real-time multiplayer Poker (Texas Hold'em) web application designed for friends. Built with Next.js and Supabase.

## 2. Tech Stack

- **Frontend**: Next.js 14+ (App Router), TypeScript
- **Styling**: Vanilla CSS (CSS Modules) for maximum design control and "premium" aesthetics.
- **Database**: Supabase (PostgreSQL)
- **Realtime**: Supabase Realtime (for game state synchronization)
- **State Management**: React Context + Optimistic UI updates

## 3. Core Features

### A. Lobby & Authentication (No Login)

- **Create Game**: User enters a unique "Game Name". System checks availability.
- **Join Game**: User enters the "Game Name".
- **Player Profile**:
  - Display Name
  - Gender (for avatar selection)
  - Buy-in amount (initial bankroll)
- **Spectator Mode**: Ability to watch if joining mid-hand.

### B. The Game Table (Mobile First)

- **Layout**: Portrait-optimized for mobile.
  - **Top**: Opponents (avatars, stack sizes, status).
  - **Center**: Community Cards (Flop, Turn, River) & Pot size.
  - **Bottom**: Player's Hand (hole cards) & Action controls.
- **Visuals**:
  - Premium dark mode aesthetic.
  - Smooth animations for card dealing and chip movements.
  - Glassmorphism effects for UI panels.

### C. Poker Logic

- **Texas Hold'em Rules**:
  - Blinds (Small/Big).
  - Betting rounds: Pre-flop, Flop, Turn, River.
  - Actions: Check, Call, Fold, Raise (Slider/Input), All-in.
- **Complex Scenarios**:
  - **Side Pots**: Automatically calculated when a player goes all-in with fewer chips than others.
  - **Split Pots**: For ties.
  - **Kicker**: Correct hand evaluation logic.
- **Mid-Game Joining**:
  - New players are seated but "Sit Out" until the current hand finishes.
  - Auto-posting blinds if configured.

### D. Banking System

- **Bank**: Infinite bank for friendly games.
- **Borrow**: Player can request more chips from the bank.
- **Return**: Player can return chips to the bank.
- **Ledger**: detailed history of who borrowed what (for settling up real money later).

## 4. Database Schema (Supabase)

### `rooms`

- `id` (UUID)
- `slug` (Unique Game Name)
- `created_at`
- `status` (waiting, playing, paused)

### `players`

- `id` (UUID)
- `room_id`
- `name`
- `avatar_config`
- `chips` (current stack)
- `status` (active, folded, sitting_out)
- `net_balance` (total borrowed - total returned)

### `game_states`

- `room_id`
- `community_cards` (JSON)
- `pot` (Int)
- `current_player_index`
- `dealer_index`
- `round_stage` (pre_flop, flop, turn, river, showdown)
- `side_pots` (JSON)

## 5. Implementation Phases

### Phase 1: Setup & Design

- Initialize Next.js project.
- Create global CSS variables for the color palette.
- Set up Supabase client.

### Phase 2: Game Loop Engine

- Implement the "Poker Brain" (deck shuffling, hand dealing, winner evaluation).
- Build the State Machine for game flow.

### Phase 3: UI Development

- Build the Lobby logic.
- Create the Game Table UI components.
- Connect UI to Supabase Realtime.

### Phase 4: Polish

- Add animations (dealing cards).
- Add sound effects (chips clinking, cards shuffling).
- SEO & Meta tags.

## 6. Next Steps

1. User approves the plan.
2. We initialize the codebase.
3. We set up the Supabase project credentials.
