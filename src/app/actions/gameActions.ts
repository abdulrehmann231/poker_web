
'use server';

import { createClient } from '@supabase/supabase-js';
import { Database } from '@/types/supabase';
import { PokerGame } from '@/lib/poker';

// Initialize Supabase Client for Server Side
const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

type GameState = Database['public']['Tables']['game_states']['Row'];
type Player = Database['public']['Tables']['players']['Row'];


/**
 * Handle player actions (Fold, Check, Call, Raise)
 */
export async function submitPlayerAction(
    roomId: string, 
    playerId: string, 
    action: 'fold' | 'check' | 'call' | 'raise', 
    amount: number = 0
) {
    console.log(`Action: ${action} by ${playerId} in room ${roomId}`);

    // 1. Fetch Current State (Locking logic ideally needed, but for now we rely on Supabase atomicity where possible, or optimistically)
    // Fetch Game State
    const { data: gameStateData, error: stateError } = await supabase.from('game_states').select('*').eq('room_id', roomId).single();
    if (stateError || !gameStateData) throw new Error("Game state not found");
    const gameState = gameStateData as GameState;

    // Fetch players to determine order and next turn
    const { data: playersData, error: playersError } = await supabase
        .from('players')
        .select('*')
        .eq('room_id', roomId)
        .order('joined_at', { ascending: true }); // Must maintain consistent order
    
    if (playersError || !playersData) throw new Error("Players not found");
    const players = playersData as Player[];

    // VALIDATION
    if (gameState.current_player_id !== playerId) {
        throw new Error("Not your turn!");
    }

    const player = players.find(p => p.id === playerId);
    if (!player) throw new Error("Player not found");
    
    const currentBet = gameState.current_turn_bet || 0;
    const playerBet = player.current_round_bet || 0;
    
    // ACTION PROCESSING
    let newPot = gameState.pot;
    let newPlayerChips = player.chips;
    let newPlayerBet = playerBet;
    let newPlayerStatus = player.status;
    let newLastAction = "";
    let nextStageBet = currentBet; // The bet to match for next players

    // Amount needed to call
    const toCall = currentBet - playerBet;

    if (action === 'fold') {
        newPlayerStatus = 'folded';
        newLastAction = `${player.name} folded`;
    } 
    else if (action === 'check') {
        if (toCall > 0) throw new Error("Cannot check, must call " + toCall);
        newLastAction = `${player.name} checked`;
    } 
    else if (action === 'call') {
        if (newPlayerChips < toCall) {
            // All-in logic (simplified for now)
            newPot += newPlayerChips;
            newPlayerBet += newPlayerChips;
            newPlayerChips = 0;
            newLastAction = `${player.name} calls (All-in)`;
        } else {
            newPot += toCall;
            newPlayerBet += toCall;
            newPlayerChips -= toCall;
            newLastAction = `${player.name} calls ${toCall}`;
        }
    } 
    else if (action === 'raise') {
        // Amount passed is the TOTAL bet they want to be at? Or the raise amount?
        // Let's assume 'amount' is the TOTAL bet they want to set (e.g., raise to 200)
        // Or raise BY amount? Standard UI usually is "Raise To".
        
        // Let's assume Raise BY X (on top of current bet). 
        // No, standard API usually takes "Raise To".
        // Let's enforce Raise To in input.
        
        const raiseTo = amount;
        if (raiseTo <= currentBet) throw new Error("Raise must be greater than current bet");
        const addedChips = raiseTo - playerBet;
        
        if (newPlayerChips < addedChips) throw new Error("Not enough chips");
        
        newPot += addedChips;
        newPlayerBet = raiseTo;
        newPlayerChips -= addedChips;
        nextStageBet = raiseTo;
        newLastAction = `${player.name} raises to ${raiseTo}`;
    }

    // UPDATE PLAYER
    await supabase.from('players').update({
        chips: newPlayerChips,
        current_round_bet: newPlayerBet,
        status: newPlayerStatus
    }).eq('id', playerId);

    // DETERMINE NEXT PLAYER
    // Find index of current player
    const currentIndex = players.findIndex(p => p.id === playerId);
    let nextIndex = (currentIndex + 1) % players.length;
    let activePlayers = players.filter(p => p.status !== 'folded' && p.status !== 'sitting_out');
    
    // Check if Round Complete
    // Round is complete if:
    // 1. All active players have acted (we need to track who acted? 'last_acted_at' isn't enough). 
    //    Ideally we reset 'acted_this_round' flag. But we can infer: 
    //    If everyone's bet == nextStageBet (except all-ins).
    //    AND everyone has had a chance to act.
    
    // Simplification for MVP:
    // If we just raised, everyone else needs to act again.
    // If we checked/called/folded, we check if everyone matches the bet.
    
    // We need to find the next active player who hasn't folded.
    // AND who either hasn't matched the bet OR hasn't acted if bet is 0.
    
    // Let's simplify: Just find next active player.
    // Then check if THAT next player has already matched the bet AND everyone has acted.
    // Actually, handling "End of Round" properly requires knowing if everyone *had a chance*.
    // A simple heuristic: 
    // Pass turn to next available player.
    // If updates caused everyone to be equal, deal next street.
    
    // ISSUE: How do we know if the Big Blind checked their option? 
    // Let's assume common state: `last_raiser_id` or similar.
    
    // Alternative:
    // Loop through players starting from next.
    // If we find someone with bet < nextStageBet -> It is their turn (Call/Fold).
    // If everyone matches, check if everyone has acted. 
    // If bet > 0, matching is enough? No, if A bets, B calls, C calls -> A shouldn't act again unless raised.
    
    // Let's just find the next ACTIVE player first.
    let loopCount = 0;
    while (
        (players[nextIndex].status === 'folded' || players[nextIndex].status === 'sitting_out' || players[nextIndex].chips === 0) 
        && loopCount < players.length
    ) {
        nextIndex = (nextIndex + 1) % players.length;
        loopCount++;
    }

    // If only one player left -> Winner
    const activeSurvivors = players.filter(p => p.status === 'active' && p.chips > 0);
    // Note: 'active' check above needs to be careful about reference. We haven't updated 'players' array in memory with the new status of current player.
    // Let's update local array clone.
    const updatedPlayers = [...players];
    // Cast strict type to fix lints
    (updatedPlayers[currentIndex] as any) = { ...player, chips: newPlayerChips, current_round_bet: newPlayerBet, status: newPlayerStatus };
    const survivors = updatedPlayers.filter(p => p.status !== 'folded' && p.status !== 'sitting_out');
    
    if (survivors.length === 1) {
        // ROUND WINNER (Fold victory)
        // Give pot to survivor
        const winner = survivors[0];
        await supabase.from('players').update({ chips: winner.chips + newPot }).eq('id', winner.id);
        // Reset Game
         await supabase.from('game_states').update({
            pot: 0,
            community_cards: [],
            round_stage: 'showdown', // or waiting
            current_turn_bet: 0,
            last_action: `${winner.name} wins ${newPot} (others folded)`
         }).eq('room_id', roomId);
         
         // In real app, wait 3s then deal next hand.
         return;
    }

    // CHECK FOR ROUND END
    // Round ends if all active non-all-in players have bets equal to nextStageBet.
    // AND (crucial) everyone has had a chance.
    // We can assume if `action` was 'check' or 'call' or 'fold', and now everyone is equal, round ends.
    // If `action` was 'raise', round DOES NOT end.
    
    let isRoundOver = false;
    if (action !== 'raise') {
        const canRoundEnd = survivors.every(p => {
            if (p.chips === 0) return true; // All-in players are done
            return (p.current_round_bet || 0) === nextStageBet;
        });
        
        if (canRoundEnd) isRoundOver = true;
    }

    if (isRoundOver) {
        // NEXT STREET
        console.log("Round Over! Moving to next street.");
        
        let nextStage = '';
        let dealCount = 0;
        const currentStage = gameState.round_stage;
        const currentCommunityCards = gameState.community_cards as string[] || [];
        const deck = gameState.deck as string[] || [];

        if (currentStage === 'pre_flop') {
            nextStage = 'flop';
            dealCount = 3;
        } else if (currentStage === 'flop') {
            nextStage = 'turn';
            dealCount = 1;
        } else if (currentStage === 'turn') {
            nextStage = 'river';
            dealCount = 1;
        } else if (currentStage === 'river') {
            nextStage = 'showdown';
            dealCount = 0;
        }

        // Deal Cards
        const newCommunityCards = [...currentCommunityCards];
        for(let i=0; i<dealCount; i++) {
            if(deck.length > 0) newCommunityCards.push(deck.pop()!);
        }

        if (nextStage === 'showdown') {
             // Handle Showdown logic (Winner evaluation)
             await supabase.from('game_states').update({
                community_cards: newCommunityCards,
                deck: deck,
                last_action: "Evaluating Winner..."
             }).eq('room_id', roomId);
             
             // Need to fetch latest hands (using updatedPlayers which has current state)
             // Calculate winners
             const Hand = require('pokersolver').Hand;
             
             const activePlayersForShowdown = updatedPlayers.filter(
                 p => p.status !== 'folded' && p.status !== 'sitting_out'
             );

             // Map players to their hands
             const solverHands = activePlayersForShowdown.map(p => {
                 const holeCards = p.hand || [];
                 const fullHand = [...holeCards, ...newCommunityCards];
                 return Hand.solve(fullHand);
             });
             
             const winners = Hand.winners(solverHands); // Returns array of SolvedHand objects
             
             // Identify winner IDs (pokersolver doesn't keep ID, so we need to match cards back or use index if order preserved)
             // Problem: 'winners' returns new objects. We need to match by card string representation or pass object reference?
             // Helper: PokerSolver allows attaching custom data?
             // Workaround: We match by the description/string or re-index.
             
             // Better approach:
             // Construct hands with player ID attached if library supported it.
             // Since it doesn't, we'll iterate and check who owns the winning hand string/cards.
             
             const winnerIds: string[] = [];
             
             // Map back winners to players
             // winners[0].cards is the best 5 card hand.
             // This is tricky because multiple players might have same best 5 cards (Split pot).
             // We can check if `solverHands[i]` is in `winners`.
             
             activePlayersForShowdown.forEach((p, index) => {
                 const solved = solverHands[index];
                 // Check if this solved hand is considered a winner
                 // .winners() returns the actual objects from the input array if references are kept?
                 // Let's verify: documentation says "returns array of winning hands". Usually references.
                 if (winners.includes(solved)) {
                     winnerIds.push(p.id);
                 }
             });
             
             // Distribute Pot
             const splitPot = Math.floor(newPot / winnerIds.length);
             const winnerNames = activePlayersForShowdown.filter(p => winnerIds.includes(p.id)).map(p => p.name).join(', ');
             
             // Update Winners Chips
             for (const wid of winnerIds) {
                 const w = updatedPlayers.find(p => p.id === wid);
                 if(w) {
                     await supabase.from('players').update({ chips: w.chips + splitPot }).eq('id', wid);
                 }
             }

             // Final State Update
              await supabase.from('game_states').update({
                round_stage: 'showdown',
                pot: 0,
                current_turn_bet: 0,
                last_action: `Showdown! Winner: ${winnerNames} (${winners[0].descr})`,
                current_player_id: null
             }).eq('room_id', roomId);

        } else {
             // Reset Bets for next round
             await supabase.from('players').update({ current_round_bet: 0 }).eq('room_id', roomId);
             
             // Find next player to act (Small Blind or first active after dealer)
             // Find Dealer index
             const dealerId = gameState.dealer_id;
             const dealerIndex = updatedPlayers.findIndex(p => p.id === dealerId);
             
             let firstActorIndex = (dealerIndex + 1) % updatedPlayers.length;
             // Find first active
             let safety = 0;
             while(
                 (updatedPlayers[firstActorIndex].status === 'folded' || updatedPlayers[firstActorIndex].status === 'sitting_out' || updatedPlayers[firstActorIndex].chips === 0)
                 && safety < updatedPlayers.length
             ) {
                 firstActorIndex = (firstActorIndex + 1) % updatedPlayers.length;
                 safety++;
             }

             await supabase.from('game_states').update({
                 round_stage: nextStage,
                 community_cards: newCommunityCards,
                 deck: deck, // Updated deck
                 pot: newPot,
                 current_turn_bet: 0,
                 current_player_id: updatedPlayers[firstActorIndex].id,
                 last_action: `Dealing ${nextStage}`
             }).eq('room_id', roomId);
        }

    } else {
        // NEXT PLAYER TURN (Same Round)
        await supabase.from('game_states').update({
            pot: newPot,
            current_turn_bet: nextStageBet,
            current_player_id: players[nextIndex].id,
            last_action: newLastAction
        }).eq('room_id', roomId);
    }
}
