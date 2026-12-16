import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { UnpaidBanner } from './UnpaidBanner';
import { DebtItem, SportEvent } from '../types';

const makeEvent = (id: string, title: string, date: string): SportEvent => ({
  id,
  title,
  date,
  time: '18:00',
  location: 'Hala',
  totalCost: 1000,
  accountNumber: '123/0100',
  participants: [],
});

const makeDebt = (id: string, title: string, date: string, amount: number, daysOverdue: number): DebtItem => ({
  event: makeEvent(id, title, date),
  amount,
  daysOverdue,
});

describe('UnpaidBanner', () => {
  it('renders nothing when debts array is empty', () => {
    const { container } = render(<UnpaidBanner debts={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('displays singular Czech grammar for 1 unpaid event', () => {
    const debts = [makeDebt('e1', 'Volejbal pondělí', '2026-05-01', 250, 4)];
    render(<UnpaidBanner debts={debts} />);

    expect(screen.getByText('Máte 1 nezaplacené událost')).toBeInTheDocument();
    expect(screen.getByText('250 Kč')).toBeInTheDocument();
  });

  it('displays plural Czech grammar for 2-4 unpaid events and sums total debt', () => {
    const debts = [
      makeDebt('e1', 'Volejbal 1', '2026-05-01', 200, 5),
      makeDebt('e2', 'Volejbal 2', '2026-05-03', 300, 3),
    ];
    render(<UnpaidBanner debts={debts} />);

    expect(screen.getByText('Máte 2 nezaplacené události')).toBeInTheDocument();
    expect(screen.getByText('500 Kč')).toBeInTheDocument();
  });

  it('displays genitive plural Czech grammar for 5+ unpaid events', () => {
    const debts = Array.from({ length: 5 }, (_, i) =>
      makeDebt(`e${i}`, `Akce ${i}`, '2026-05-01', 100, i + 2)
    );
    render(<UnpaidBanner debts={debts} />);

    expect(screen.getByText('Máte 5 nezaplacené událostí')).toBeInTheDocument();
    expect(screen.getByText('500 Kč')).toBeInTheDocument();
  });

  it('expands and collapses the debt details list on click', () => {
    const debts = [
      makeDebt('e1', 'Pondělní volejbal', '2026-05-01', 250, 7),
      makeDebt('e2', 'Středeční tenis', '2026-05-06', 150, 2),
    ];
    render(<UnpaidBanner debts={debts} />);

    // Initially collapsed
    expect(screen.queryByText('Seznam dlužných akcí')).not.toBeInTheDocument();
    expect(screen.queryByText('Pondělní volejbal')).not.toBeInTheDocument();

    // Click to expand
    fireEvent.click(screen.getByText('Máte 2 nezaplacené události'));

    expect(screen.getByText('Seznam dlužných akcí')).toBeInTheDocument();
    expect(screen.getByText('Pondělní volejbal')).toBeInTheDocument();
    expect(screen.getByText('Středeční tenis')).toBeInTheDocument();
    expect(screen.getByText('7 dní po')).toBeInTheDocument();
    expect(screen.getByText('2 dní po')).toBeInTheDocument();
    expect(screen.getByText('250 Kč')).toBeInTheDocument();
    expect(screen.getByText('150 Kč')).toBeInTheDocument();

    // Click again to collapse
    fireEvent.click(screen.getByText('Máte 2 nezaplacené události'));
    expect(screen.queryByText('Seznam dlužných akcí')).not.toBeInTheDocument();
  });
});
