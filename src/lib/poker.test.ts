import { describe, it, expect } from 'vitest';
import { PokerGame, SUITS, RANKS } from '@/lib/poker';

describe('PokerGame', () => {
  describe('createDeck', () => {
    it('should create a deck with 52 cards', () => {
      const deck = PokerGame.createDeck();
      expect(deck).toHaveLength(52);
    });

    it('should contain all suits', () => {
      const deck = PokerGame.createDeck();
      SUITS.forEach(suit => {
        const suitCards = deck.filter(card => card.endsWith(suit));
        expect(suitCards).toHaveLength(13);
      });
    });

    it('should contain all ranks', () => {
      const deck = PokerGame.createDeck();
      RANKS.forEach(rank => {
        const rankCards = deck.filter(card => card.startsWith(rank));
        expect(rankCards).toHaveLength(4);
      });
    });

    it('should create unique cards', () => {
      const deck = PokerGame.createDeck();
      const uniqueCards = new Set(deck);
      expect(uniqueCards.size).toBe(52);
    });
  });

  describe('shuffleDeck', () => {
    it('should return a deck with 52 cards', () => {
      const deck = PokerGame.createDeck();
      const shuffled = PokerGame.shuffleDeck(deck);
      expect(shuffled).toHaveLength(52);
    });

    it('should contain all original cards', () => {
      const deck = PokerGame.createDeck();
      const shuffled = PokerGame.shuffleDeck(deck);
      const sortedOriginal = [...deck].sort();
      const sortedShuffled = [...shuffled].sort();
      expect(sortedShuffled).toEqual(sortedOriginal);
    });

    it('should not modify the original deck', () => {
      const deck = PokerGame.createDeck();
      const originalDeck = [...deck];
      PokerGame.shuffleDeck(deck);
      expect(deck).toEqual(originalDeck);
    });

    it('should potentially produce different order', () => {
      const deck = PokerGame.createDeck();
      let allSameOrder = true;
      for (let i = 0; i < 10; i++) {
        const shuffled = PokerGame.shuffleDeck(deck);
        if (JSON.stringify(shuffled) !== JSON.stringify(deck)) {
          allSameOrder = false;
          break;
        }
      }
      expect(allSameOrder).toBe(false);
    });
  });
});
