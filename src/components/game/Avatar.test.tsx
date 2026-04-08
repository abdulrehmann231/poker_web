import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import Avatar from '@/components/game/Avatar';

describe('Avatar', () => {
  it('should render an img element', () => {
    render(<Avatar seed="test-player" />);
    const img = screen.getByRole('img');
    expect(img).toBeInTheDocument();
  });

  it('should use seed in avatar URL', () => {
    const seed = 'player-one';
    render(<Avatar seed={seed} />);
    const img = screen.getByRole('img') as HTMLImageElement;
    expect(img.src).toContain(encodeURIComponent(seed));
  });

  it('should render with custom size', () => {
    const size = 64;
    const { container } = render(<Avatar seed="test" size={size} />);
    const wrapper = container.firstChild as HTMLElement;
    expect(wrapper.style.width).toBe(`${size}px`);
    expect(wrapper.style.height).toBe(`${size}px`);
  });

  it('should apply custom className', () => {
    const { container } = render(<Avatar seed="test" className="my-avatar" />);
    expect(container.querySelector('.my-avatar')).toBeInTheDocument();
  });

  it('should have correct alt text', () => {
    render(<Avatar seed="player-123" />);
    const img = screen.getByRole('img');
    expect(img).toHaveAttribute('alt', 'avatar');
  });

  it('should use dicebear API URL', () => {
    render(<Avatar seed="user" />);
    const img = screen.getByRole('img') as HTMLImageElement;
    expect(img.src).toContain('api.dicebear.com');
    expect(img.src).toContain('adventurer');
  });
});
