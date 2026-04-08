import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import Card from '@/components/game/Card';

describe('Card', () => {
  it('should render a card with correct rank and suit', () => {
    render(<Card card="Ah" />);
    expect(screen.getAllByText('A')).toHaveLength(2);
    expect(screen.getByText('♥')).toBeInTheDocument();
  });

  it('should render different suit icons correctly', () => {
    const suits: Record<string, string> = {
      'h': '♥',
      'd': '♦',
      'c': '♣',
      's': '♠'
    };
    
    Object.entries(suits).forEach(([suit, icon]) => {
      const { container } = render(<Card card={`K${suit}`} />);
      expect(container.textContent).toContain(icon);
    });
  });

  it('should render face cards correctly', () => {
    const faceCards = ['Jc', 'Qd', 'Kh'];
    faceCards.forEach(card => {
      render(<Card card={card} />);
      expect(screen.getAllByText(card[0])).toHaveLength(2);
    });
  });

  it('should render number cards correctly', () => {
    const numberCards = ['2h', '5d', '9s'];
    numberCards.forEach(card => {
      render(<Card card={card} />);
      expect(screen.getAllByText(card[0])).toHaveLength(2);
    });
  });

  it('should render empty div when card is not provided', () => {
    const { container } = render(<Card card="" />);
    expect(container.firstChild).toBeInTheDocument();
  });

  it('should render empty div when card is undefined', () => {
    const { container } = render(<Card card={undefined as unknown as string} />);
    expect(container.firstChild).toBeInTheDocument();
  });

  it('should apply custom className', () => {
    const { container } = render(<Card card="As" className="custom-class" />);
    expect(container.querySelector('.custom-class')).toBeInTheDocument();
  });
});
