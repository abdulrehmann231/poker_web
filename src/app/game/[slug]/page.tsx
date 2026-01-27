'use client';

import { useEffect, useState, use, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { Database } from '@/types/supabase';
import { PokerGame } from '@/lib/poker';
import Card from '@/components/game/Card';
import Avatar from '@/components/game/Avatar';
import { soundManager } from '@/lib/sounds';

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

  // Ref to track previous state for sound triggers
  const prevGameState = useRef<GameState | null>(null);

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
      
      if (state) {
          setGameState(state);
          prevGameState.current = state;
      }
      
      setLoading(false);
    };

    fetchData();
  }, [slug, router]);

  // Sound Effect Logic
  useEffect(() => {
      if (!gameState || !prevGameState.current) return;
      
      const prev = prevGameState.current;
      const curr = gameState;

      // 1. Play "Your Turn" sound
      if (prev.current_player_id !== curr.current_player_id && curr.current_player_id === playerId) {
          soundManager.playYourTurn();
      }

      // 2. Play "Chips" sound (Pot increase)
      if (curr.pot > prev.pot) {
          soundManager.playChips();
      }

      // 3. Play "Card Deal" (Community cards increase)
      const prevCards = (prev.community_cards as string[])?.length || 0;
      const currCards = (curr.community_cards as string[])?.length || 0;
      if (currCards > prevCards) {
          soundManager.playCardDeal();
      }
      
      // 4. Play "Win" sound (Showdown)
      if (prev.round_stage !== 'showdown' && curr.round_stage === 'showdown') {
          soundManager.playWin();
      }

      prevGameState.current = curr;
  }, [gameState, playerId]);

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
    const updates = players.map(p => {
        // Only deal to active/sitting_in players? For now deal to everyone except sitting out.
        if (p.status === 'sitting_out') return { id: p.id, hand: [], status: 'sitting_out' };

        const hand = [deck.pop()!, deck.pop()!];
        return {
            id: p.id,
            hand: hand, 
            status: 'active'
        };
    });

    // 3. Update Players Hands in DB
    await Promise.all(updates.map(u => 
        supabase.from('players').update({ hand: u.hand, status: u.status }).eq('id', u.id)
    ));

    // 4. Initial Blinds & State
    // Rotate Dealer: If gameState exists, find current dealer and move next.
    let dealerIndex = 0;
    if (gameState && gameState.dealer_id) {
         const currentDealerIndex = players.findIndex(p => p.id === gameState.dealer_id);
         if (currentDealerIndex !== -1) {
             dealerIndex = (currentDealerIndex + 1) % players.length;
         }
    }
    
    const playerCount = players.length;
    let sbIndex = (dealerIndex + 1) % playerCount;
    let bbIndex = (dealerIndex + 2) % playerCount;
    let firstActionIndex = (dealerIndex + 3) % playerCount;

    if (playerCount === 2) {
        // Heads up special rules: Dealer is SB.
        sbIndex = dealerIndex;
        bbIndex = (dealerIndex + 1) % playerCount;
        firstActionIndex = dealerIndex; 
    }

    const sbAmount = 10;
    const bbAmount = 20;

    // Deduct Blinds (Update their round bet and total chips)
    // NOTE: This logic needs to be atomic ideally, but we do it simply here.
    const sbPlayer = players[sbIndex];
    const bbPlayer = players[bbIndex];

    await supabase.from('players').update({ 
        chips: sbPlayer.chips - sbAmount, 
        current_round_bet: sbAmount 
    }).eq('id', sbPlayer.id);

    await supabase.from('players').update({ 
        chips: bbPlayer.chips - bbAmount, 
        current_round_bet: bbAmount 
    }).eq('id', bbPlayer.id);


    // Update Pot
    const initialState = {
        room_id: roomId,
        deck: deck,
        community_cards: [],
        pot: sbAmount + bbAmount,
        current_turn_bet: bbAmount, // The amount to call is the BB
        current_player_id: players[firstActionIndex].id,
        dealer_id: players[dealerIndex].id,
        small_blind: sbAmount,
        big_blind: bbAmount,
        round_stage: 'pre_flop',
        updated_at: new Date().toISOString(),
        last_action: 'New Hand Dealt'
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
          
          // Optimistic Sound Feedback
          if (action === 'fold') soundManager.playFold();
          else if (action === 'check') soundManager.playCheck();
          else soundManager.playChips();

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

          {gameState && gameState.round_stage === 'showdown' && (
              <div className="absolute top-20 z-10 flex flex-col items-center animate-fade-in bg-black/80 p-4 rounded-xl border border-[var(--accent-gold)]">
                  <h3 className="text-[var(--accent-gold)] font-bold text-xl mb-2">Hand Over</h3>
                  <div className="text-white mb-4 text-center max-w-xs">{gameState.last_action}</div>
                  {isHost ? (
                      <button onClick={handleStartGame} className="px-6 py-3 bg-[var(--accent-gold)] text-black font-bold rounded-lg shadow-lg hover:scale-105 transition-transform">
                          Deal Next Hand ➡️
                      </button>
                  ) : (
                      <p className="text-gray-400 text-sm">Waiting for host...</p>
                  )}
              </div>
          )}

          {/* TABLE VISUALS (Placeholder) */}
          {gameState && (
             <div className="w-full max-w-lg aspect-[3/4] bg-[#356e48] rounded-[10rem] border-[16px] border-[#254b32] shadow-2xl relative flex items-center justify-center">
                 <div className="absolute inset-0 rounded-[9rem] border-4 border-[#4a8f5d] opacity-50 pointer-events-none"></div>

                 {/* Opponents (Simple absolute positioning for max 6 players on this table shape) */}
                 {players.filter(p => p.id !== playerId).map((p, i, arr) => {
                     // Calculate position based on index length
                     // Simple hardcoded positions for now or angle based.
                     // Let's use simple flex/absolute logic or fixed classes based on array index for MVP stability.
                     // Actually, distributing them in a circle is best.
                     const angle = (270 + (i * (360 / (arr.length + 1)))) % 360; // Start from top? No, let's distribute evenly.
                     // But simpler:
                     // Top, TopRight, TopLeft, etc.
                     // Let's just place them absolute based on percentage.
                     // For MVP, just putting them in a grid around or standard Poker positions is hard with dynamic count.
                     // Let's reuse standard "8-max" positions mapped to current opponent count.
                     
                     // Radial distribution:
                     const totalOpponents = arr.length;
                     const radius = 180; // px shift from center
                     const radian = ((i + 0.5) / totalOpponents) * 2 * Math.PI - (Math.PI / 2); // Start top
                     const x = Math.cos(radian) * radius; // Spread horizontally more?
                     const y = Math.sin(radian) * radius * 0.8; // Oval shape

                     return (
                         <div 
                            key={p.id}
                            className="absolute flex flex-col items-center gap-1 transition-all duration-500"
                            style={{ 
                                transform: `translate(${x}px, ${y}px)` 
                            }}
                         >
                            <Avatar seed={p.avatar} className={`border-2 ${gameState?.current_player_id === p.id ? 'border-[var(--accent-gold)] shadow-[0_0_15px_var(--accent-gold)]' : 'border-gray-500'}`} />
                            <div className="bg-black/60 px-2 rounded flex flex-col items-center">
                                <span className="text-white text-xs font-bold max-w-[80px] truncate">{p.name}</span>
                                <span className="text-[var(--accent-gold)] text-xs">${p.chips}</span>
                            </div>
                            {/* Opponent Cards (Backs) */}
                            {p.status === 'active' && <div className="flex -space-x-4 mt-1">
                                <div className="w-6 h-9 bg-blue-800 rounded border border-white/20"></div>
                                <div className="w-6 h-9 bg-blue-800 rounded border border-white/20"></div>
                            </div>}
                            {/* Bet Bubble */}
                            {(p.current_round_bet || 0) > 0 && (
                                <div className="absolute -top-4 rounded-full bg-black/80 text-[var(--accent-gold)] text-xs px-2 py-0.5 border border-[var(--accent-gold)]">
                                    ${p.current_round_bet}
                                </div>
                            )}
                         </div>
                     );
                 })}
                 
                 <div className="absolute inset-0 rounded-[9rem] border-4 border-[#4a8f5d] opacity-50 pointer-events-none"></div>
                 
                 {/* Community Cards */}
                 <div className="flex gap-2">
                    {/* Placeholder Community Cards for now */}
                    {(gameState.community_cards as string[] || []).map((card, i) => (
                        <Card key={`${card}-${i}`} card={card} index={i} />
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
