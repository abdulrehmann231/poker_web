
export const SUITS = ['h', 'd', 'c', 's']; // hearts, diamonds, clubs, spades
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];

export type Card = string; // e.g., "Ah", "Td"

export class PokerGame {
    static createDeck(): Card[] {
        const deck: Card[] = [];
        for (const s of SUITS) {
            for (const r of RANKS) {
                deck.push(r + s);
            }
        }
        return deck;
    }

    static shuffleDeck(deck: Card[]): Card[] {
        const newDeck = [...deck];
        for (let i = newDeck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [newDeck[i], newDeck[j]] = [newDeck[j], newDeck[i]];
        }
        return newDeck;
    }

    // Determine the winner logic will go here later using 'pokersolver'
}
