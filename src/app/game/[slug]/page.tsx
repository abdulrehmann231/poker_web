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
  const [raiseAmount, setRaiseAmount] = useState('');
  const [showRaiseInput, setShowRaiseInput] = useState(false);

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

    const deck = PokerGame.shuffleDeck(PokerGame.createDeck());

    const updates = players.map(p => {
        if (p.status === 'sitting_out') return { id: p.id, hand: [], status: 'sitting_out' };

        const hand = [deck.pop()!, deck.pop()!];
        return {
            id: p.id,
            hand: hand,
            status: 'active'
        };
    });

    await Promise.all(updates.map(u =>
        supabase.from('players').update({ hand: u.hand, status: u.status }).eq('id', u.id)
    ));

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
        sbIndex = dealerIndex;
        bbIndex = (dealerIndex + 1) % playerCount;
        firstActionIndex = dealerIndex;
    }

    const sbAmount = 10;
    const bbAmount = 20;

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

    const initialState = {
        room_id: roomId,
        deck: deck,
        community_cards: [],
        pot: sbAmount + bbAmount,
        current_turn_bet: bbAmount,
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
          const { submitPlayerAction } = await import('@/app/actions/gameActions');

          if (action === 'fold') soundManager.playFold();
          else if (action === 'check') soundManager.playCheck();
          else soundManager.playChips();

          await submitPlayerAction(roomId, playerId, action, amount || 0);
          setShowRaiseInput(false);
          setRaiseAmount('');
      } catch (e: any) {
          alert(e.message);
      }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin text-6xl mb-4">🃏</div>
          <p className="text-amber-400 text-lg">Loading Table...</p>
        </div>
      </div>
    );
  }

  const me = players.find(p => p.id === playerId);
  const opponents = players.filter(p => p.id !== playerId);
  const isHost = me?.id === players[0]?.id;
  const isMyTurn = gameState?.current_player_id === playerId;
  const myHand = (me?.hand as string[]) || [];

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900 flex flex-col overflow-hidden">

      {/* HEADER */}
      <header className="safe-area-top px-4 py-3 flex items-center justify-between border-b border-white/10 backdrop-blur-md bg-black/30">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push('/')}
            className="text-gray-400 hover:text-white transition-colors"
          >
            ←
          </button>
          <div>
            <p className="text-xs text-gray-500">Room</p>
            <p className="text-sm font-bold text-white">{slug}</p>
          </div>
        </div>

        {gameState && (
          <div className="pot-display">
            💰 ${gameState.pot}
          </div>
        )}

        <div className="text-xs text-gray-400">
          {players.length} {players.length === 1 ? 'Player' : 'Players'}
        </div>
      </header>

      {/* MAIN GAME AREA */}
      <div className="flex-1 flex flex-col relative overflow-hidden">

        {/* Waiting State */}
        {!gameState && players.length < 2 && (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="text-center animate-fade-in">
              <div className="text-6xl mb-4 animate-pulse">⏳</div>
              <h2 className="text-2xl font-bold text-white mb-3">Waiting for Players...</h2>
              <p className="text-gray-400 mb-6">Share this room name with friends:</p>
              <div className="glass-panel px-6 py-4 inline-block border-0">
                <p className="text-2xl font-bold text-amber-400">{slug}</p>
              </div>
            </div>
          </div>
        )}

        {/* Ready to Start */}
        {!gameState && players.length >= 2 && (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="text-center animate-fade-in max-w-md">
              <div className="text-6xl mb-4">🎲</div>
              <h2 className="text-2xl font-bold text-white mb-4">Ready to Deal?</h2>
              <p className="text-gray-400 mb-6">{players.length} players at the table</p>

              {isHost ? (
                <button onClick={handleStartGame} className="btn-primary max-w-xs mx-auto">
                  🃏 Start Game
                </button>
              ) : (
                <div className="glass-panel px-6 py-4 border-0">
                  <p className="text-gray-400">Waiting for host to start...</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Showdown State */}
        {gameState && gameState.round_stage === 'showdown' && (
          <div className="absolute inset-0 flex items-center justify-center z-30 bg-black/60 backdrop-blur-sm p-6">
            <div className="glass-panel max-w-md w-full p-6 text-center">
              <div className="text-5xl mb-4">🏆</div>
              <h3 className="text-2xl font-bold text-amber-400 mb-3">Hand Complete</h3>
              <div className="text-white mb-6 bg-black/40 rounded-lg p-4">
                {gameState.last_action}
              </div>
              {isHost ? (
                <button onClick={handleStartGame} className="btn-primary">
                  Deal Next Hand →
                </button>
              ) : (
                <p className="text-gray-400">Waiting for next hand...</p>
              )}
            </div>
          </div>
        )}

        {/* ACTIVE GAME */}
        {gameState && gameState.round_stage !== 'showdown' && (
          <>
            {/* Poker Table */}
            <div className="flex-1 flex items-center justify-center p-4 relative">

              {/* Table Surface */}
              <div className="relative w-full max-w-md aspect-square">

                {/* Felt Table */}
                <div className="absolute inset-0 bg-gradient-to-br from-emerald-800 via-emerald-700 to-emerald-900 rounded-full border-8 border-emerald-950 shadow-2xl">
                  {/* Inner ring */}
                  <div className="absolute inset-4 border-2 border-emerald-600/30 rounded-full"></div>
                </div>

                {/* Community Cards - Center */}
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="flex gap-1.5 sm:gap-2 flex-wrap justify-center max-w-[280px]">
                    {(gameState.community_cards as string[] || []).map((card, i) => (
                      <Card key={`${card}-${i}`} card={card} index={i} />
                    ))}
                    {Array.from({ length: 5 - ((gameState.community_cards as string[])?.length || 0) }).map((_, i) => (
                      <div key={`empty-${i}`} className="w-12 h-16 sm:w-14 sm:h-20 card-placeholder"></div>
                    ))}
                  </div>
                </div>

                {/* Opponents - Positioned around table */}
                {opponents.map((player, i) => {
                  const totalOpponents = opponents.length;
                  const angle = ((i + 0.5) / totalOpponents) * 180 - 90; // Top arc
                  const radian = (angle * Math.PI) / 180;
                  const radius = 45; // percentage
                  const x = Math.cos(radian) * radius;
                  const y = Math.sin(radian) * radius * 0.6; // Flatten vertically

                  const isActive = gameState.current_player_id === player.id;
                  const isDealer = gameState.dealer_id === player.id;

                  return (
                    <div
                      key={player.id}
                      className="absolute transition-all duration-300"
                      style={{
                        left: `${50 + x}%`,
                        top: `${25 + y}%`,
                        transform: 'translate(-50%, -50%)'
                      }}
                    >
                      <div className={`flex flex-col items-center gap-1 ${isActive ? 'scale-105' : ''}`}>
                        <Avatar
                          seed={player.avatar}
                          className={`w-12 h-12 sm:w-14 sm:h-14 border-2 transition-all ${
                            isActive ? 'active-player-glow' : 'border-gray-600'
                          }`}
                        />
                        <div className={`player-badge text-center px-2 py-1 ${isActive ? 'active-player-glow' : ''}`}>
                          <p className="text-[10px] sm:text-xs font-bold text-white truncate max-w-[60px]">
                            {player.name}
                            {isDealer && ' 🔘'}
                          </p>
                          <p className="text-[10px] sm:text-xs text-amber-400 font-bold">
                            ${player.chips}
                          </p>
                        </div>

                        {/* Opponent Cards */}
                        {player.status === 'active' && (
                          <div className="flex -space-x-2 mt-1">
                            <div className="w-5 h-7 sm:w-6 sm:h-9 card-back rounded"></div>
                            <div className="w-5 h-7 sm:w-6 sm:h-9 card-back rounded"></div>
                          </div>
                        )}

                        {/* Bet Amount */}
                        {(player.current_round_bet || 0) > 0 && (
                          <div className="chip-display text-xs">
                            ${player.current_round_bet}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* My Cards - Above controls */}
            <div className="px-4 pb-3 flex justify-center">
              <div className="flex gap-2">
                {myHand.map((card, i) => (
                  <Card key={`my-${card}-${i}`} card={card} index={i} />
                ))}
                {myHand.length === 0 && (
                  <>
                    <div className="w-16 h-24 sm:w-20 sm:h-28 card-placeholder"></div>
                    <div className="w-16 h-24 sm:w-20 sm:h-28 card-placeholder"></div>
                  </>
                )}
              </div>
            </div>

            {/* Player Info Bar */}
            <div className="px-4 pb-2 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Avatar seed={me?.avatar || ''} className="w-10 h-10 border-2 border-amber-400" />
                <div>
                  <p className="text-xs text-gray-400">You</p>
                  <p className="text-sm font-bold text-white">{me?.name}</p>
                </div>
              </div>
              <div className="chip-display text-base">
                ${me?.chips}
              </div>
            </div>
          </>
        )}
      </div>

      {/* BOTTOM CONTROLS */}
      {gameState && gameState.round_stage !== 'showdown' && (
        <div className="safe-area-bottom backdrop-blur-md bg-black/40 border-t border-white/10 p-4">
          {isMyTurn ? (
            <>
              {/* Turn Indicator */}
              <div className="mb-3 text-center">
                <p className="text-amber-400 font-bold text-sm animate-pulse">
                  🎯 Your Turn
                </p>
              </div>

              {/* Raise Input */}
              {showRaiseInput && (
                <div className="mb-3 animate-slide-up">
                  <div className="flex gap-2">
                    <input
                      type="number"
                      value={raiseAmount}
                      onChange={(e) => setRaiseAmount(e.target.value)}
                      placeholder={`Min: $${(gameState.current_turn_bet || 0) + 20}`}
                      className="input-field flex-1 py-3"
                      min={(gameState.current_turn_bet || 0) + 20}
                      autoFocus
                    />
                    <button
                      onClick={() => {
                        const amount = parseInt(raiseAmount);
                        if (amount >= (gameState.current_turn_bet || 0) + 20) {
                          handleAction('raise', amount);
                        }
                      }}
                      className="btn-raise px-6 py-3 font-bold whitespace-nowrap"
                    >
                      Raise
                    </button>
                    <button
                      onClick={() => {
                        setShowRaiseInput(false);
                        setRaiseAmount('');
                      }}
                      className="btn-secondary px-4 py-3"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <button
                  onClick={() => handleAction('fold')}
                  className="btn-fold py-3 font-bold text-sm sm:text-base"
                >
                  Fold
                </button>
                <button
                  onClick={() => handleAction('check')}
                  className="btn-check py-3 font-bold text-sm sm:text-base"
                >
                  Check
                </button>
                <button
                  onClick={() => handleAction('call')}
                  className="btn-call py-3 font-bold text-sm sm:text-base"
                >
                  Call ${gameState.current_turn_bet || 0}
                </button>
                <button
                  onClick={() => setShowRaiseInput(!showRaiseInput)}
                  className="btn-raise py-3 font-bold text-sm sm:text-base"
                >
                  Raise
                </button>
              </div>
            </>
          ) : (
            <div className="text-center py-3">
              <p className="text-gray-500 text-sm">
                {gameState.current_player_id ?
                  `Waiting for ${players.find(p => p.id === gameState.current_player_id)?.name || 'player'}...` :
                  'Waiting...'
                }
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
