declare module 'pokersolver' {
    export class Hand {
        solve(cards: string[]): SolvedHand;
        static winners(hands: SolvedHand[]): SolvedHand[];
    }
    
    export interface SolvedHand {
        cardPool: string[];
        cards: string[];
        suits: string[];
        values: number[];
        wilds: string[];
        name: string; // e.g. "Two Pair"
        descr: string; // e.g. "Two Pair, A's & Q's"
        rank: number;
        toString(): string;
    }
}
