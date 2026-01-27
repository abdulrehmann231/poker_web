'use client';

import { useEffect, useState, use } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { Database } from '@/types/supabase';
import { PokerGame } from '@/lib/poker';
import Card from '@/components/game/Card';

type Player = Database['public']['Tables']['players']['Row'];
type GameState = Database['public']['Tables']['game_states']['Row'];

export default function GameRoom({ params }: { params: Promise<{ slug: string }> }) {
  const resolvedParams = use(params);
  const { slug } = resolvedParams;
  const router = useRouter();

  const [playerId, setPlayerId] = useState<string | null>(null);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [loading, setLoading] = useState(true);

  // Load Initial Data
  useEffect(() => {
    const storedPlayerId = localStorage.getItem(`poker_player_id_${slug}`);
    if (!storedPlayerId) {
      router.push(`/join/${slug}`);
      return;
    }
    setPlayerId(storedPlayerId);

    const fetchData = async () => {
      // Get Room
      const { data: room, error } = await supabase.from('rooms').select('id').eq('slug', slug).single();
      if (error || !room) {
        alert('Room error');
        router.push('/');
        return;
      }
      setRoomId(room.id);

      // Get Players
      const { data: currentPlayers } = await supabase
        .from('players')
        .select('*')
        .eq('room_id', room.id)
        .order('joined_at', { ascending: true });
      
      if (currentPlayers) setPlayers(currentPlayers);

      // Get Game State
      const { data: state } = await supabase
        .from('game_states')
        .select('*')
        .eq('room_id', room.id)
        .single();
      
      if (state) setGameState(state);
      
      setLoading(false);
    };

    fetchData();
  }, [slug, router]);

  // Realtime Subscription
  useEffect(() => {
    if (!roomId) return;

    const channel = supabase
      .channel(`room_${roomId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players', filter: `room_id=eq.${roomId}` }, 
        (payload) => {
           if (payload.eventType === 'INSERT') {
             setPlayers(prev => [...prev, payload.new as Player]);
           } else if (payload.eventType === 'UPDATE') {
             setPlayers(prev => prev.map(p => p.id === payload.new.id ? payload.new as Player : p));
           }
           // Handle Delete/Leave
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_states', filter: `room_id=eq.${roomId}` }, 
        (payload) => {
           setGameState(payload.new as GameState);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId]);

  const handleStartGame = async () => {
    if (!roomId || players.length < 2) return;
    
    // 1. Setup Logic
    const deck = PokerGame.shuffleDeck(PokerGame.createDeck());
    
    // 2. Deal Cards (2 per player)
    // We start from Player 0 (Host) or randomize button. 
    // For MVP: Player 1 (index 0) is Dealer Button.
    
    const updates = players.map(p => {
        const hand = [deck.pop()!, deck.pop()!];
        return {
            id: p.id,
            hand: hand, 
            status: 'active'
        };
    });

    // 3. Update Players Hands in DB
    await Promise.all(updates.map(u => 
        supabase.from('players').update({ hand: u.hand, status: 'active' }).eq('id', u.id)
    ));

    // 4. Initial Blinds & State
    // Dealer is Index 0. SB is Index 1. BB is Index 2.
    // If only 2 players (Heads Up): Dealer is SB. Other is BB.
    
    const playerCount = players.length;
    let dealerIndex = 0;
    let sbIndex = (dealerIndex + 1) % playerCount;
    let bbIndex = (dealerIndex + 2) % playerCount;
    let firstActionIndex = (dealerIndex + 3) % playerCount;

    if (playerCount === 2) {
        // Heads up special rules: Dealer is SB.
        sbIndex = dealerIndex;
        bbIndex = (dealerIndex + 1) % playerCount;
        firstActionIndex = dealerIndex; // Dealer acts first pre-flop in heads up? Actually usually SB acts first pre-flop (which is Dealer).
    }

    const sbAmount = 10;
    const bbAmount = 20;

    // Deduct Blinds from Chips (TODO: Check if they have enough)
    // Update Pot
    const initialState = {
        room_id: roomId,
        deck: deck,
        community_cards: [],
        pot: sbAmount + bbAmount,
        current_player_id: players[firstActionIndex].id,
        dealer_id: players[dealerIndex].id,
        small_blind: sbAmount,
        big_blind: bbAmount,
        round_stage: 'pre_flop',
        updated_at: new Date().toISOString()
    };

    const { error } = await supabase.from('game_states').upsert(initialState);
    if (error) console.error('Start Game Error', error);
  };

  const handleAction = async (action: 'fold' | 'check' | 'call' | 'raise', amount?: number) => {
      if (!playerId || !roomId) return;
      try {
          // Import dynamically or use a server action bridge if needed? 
          // Server Actions can be imported directly in client components in Next 14.
          const { submitPlayerAction } = await import('@/app/actions/gameActions');
          await submitPlayerAction(roomId, playerId, action, amount || 0);
      } catch (e: any) {
          alert(e.message);
      }
  };

  if (loading) return <div className="h-screen flex items-center justify-center text-[var(--accent-gold)]">Loading Table...</div>;

  const me = players.find(p => p.id === playerId);
  const isHost = me?.id === players[0]?.id; // Simple host logic: first player

  return (
    <div className="min-h-screen bg-[var(--bg-felt)] relative overflow-hidden flex flex-col">
       {/* DEBUG INFO (Remove later) */}
       {/* <div className="absolute top-0 left-0 bg-black/50 text-xs p-2 z-50 text-white">
          Players: {players.length} | Room: {slug}
       </div> */}

       {/* HEADER */}
       <header className="p-4 flex justify-between items-center glass-panel m-2">
          <div className="text-[var(--accent-gold)] font-bold">Room: {slug}</div>
          <div className="flex gap-2 text-sm text-gray-300">
             <span>Pot: <span className="text-white font-bold">${gameState?.pot || 0}</span></span>
          </div>
       </header>

       {/* MAIN TABLE AREA */}
       <div className="flex-1 flex flex-col items-center justify-center relative p-4">
          
          {/* Waiting State */}
          {(!gameState && players.length < 2) && (
              <div className="text-center animate-fade-in">
                 <h2 className="text-2xl text-white mb-4">Waiting for players...</h2>
                 <p className="text-gray-300 mb-6">Share the room name: <strong className="text-[var(--accent-gold)]">{slug}</strong></p>
              </div>
          )}

          {(!gameState && players.length >= 2) && (
             <div className="text-center animate-fade-in">
                 <h2 className="text-2xl text-white mb-4">Ready to Deal?</h2>
                 {isHost ? (
                    <button onClick={handleStartGame} className="btn-primary max-w-xs mx-auto">
                        Start Game ({players.length} Players)
                    </button>
                 ) : (
                    <p className="text-gray-400">Waiting for host to start...</p>
                 )}
             </div>
          )}

          {/* TABLE VISUALS (Placeholder) */}
          {gameState && (
             <div className="w-full max-w-lg aspect-[3/4] bg-[#356e48] rounded-[10rem] border-[16px] border-[#254b32] shadow-2xl relative flex items-center justify-center">
                 <div className="absolute inset-0 rounded-[9rem] border-4 border-[#4a8f5d] opacity-50 pointer-events-none"></div>
                 
                 {/* Community Cards */}
                 <div className="flex gap-2">
                    {/* Placeholder Community Cards for now */}
                    {(gameState.community_cards as string[] || []).map((card, i) => (
                        <Card key={i} card={card} />
                    ))}
                    {/* Fill remaining spots if < 5 */}
                    {Array.from({ length: 5 - ((gameState.community_cards as string[])?.length || 0) }).map((_, i) => (
                        <div key={`empty-${i}`} className="w-12 h-16 bg-white/10 rounded border border-white/20 flex items-center justify-center text-xs text-white/30">
                           
                        </div>
                    ))}
                 </div>
             </div>
          )}
       </div>

       {/* PLAYER CONTROLS (Bottom Fixed) */}
       <div className="h-24 bg-[var(--bg-panel)] border-t border-[var(--glass-border)] p-4 flex items-center justify-between">
            <div className="text-white">
                <div className="text-sm text-gray-400">You</div>
                <div className="font-bold">{me?.name}</div>
                <div className="text-[var(--accent-gold)]">${me?.chips}</div>
            </div>
            
            {gameState ? (
                <div className="flex gap-2">
                    <button onClick={() => handleAction('fold')} className="px-4 py-2 bg-gray-700 rounded text-white font-bold">Fold</button>
                    <button onClick={() => handleAction('check')} className="px-4 py-2 bg-gray-700 rounded text-white font-bold">Check</button>
                    <button onClick={() => handleAction('call')} className="px-4 py-2 bg-[var(--accent-green)] rounded text-black font-bold">Call</button>
                    <button onClick={() => {
                        const amount = parseInt(prompt("Raise to total bet of:", String((gameState.current_turn_bet || 0) + 20)) || "0");
                        if(amount > 0) handleAction('raise', amount);
                    }} className="px-4 py-2 bg-[var(--accent-gold)] rounded text-black font-bold">Raise</button>
                </div>
            ) : (
                <div className="text-sm text-gray-500 italic"> waiting for round... </div>
            )}
       </div>
    </div>
  );
}
