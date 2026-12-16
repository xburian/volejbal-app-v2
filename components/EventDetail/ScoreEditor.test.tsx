import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ScoreEditor } from './ScoreEditor';
import type { ScoreTracking } from './hooks/useScoreTracking';
import { SportEvent } from '@/types';

const makeEvent = (overrides: Partial<SportEvent> = {}): SportEvent => ({
  id: 'evt-1',
  title: 'Volejbal',
  date: '2026-06-01',
  time: '18:00',
  location: 'Hala',
  totalCost: 1000,
  accountNumber: '123/0100',
  participants: [],
  ...overrides,
});

const makeTracking = (overrides: Partial<ScoreTracking> = {}): ScoreTracking => ({
  setScores: [],
  isEditingScore: false,
  handleAddSet: vi.fn(),
  handleRemoveSet: vi.fn(),
  handleSetScoreChange: vi.fn(),
  handleSaveScore: vi.fn(),
  handleCancelScore: vi.fn(),
  handleStartEditScore: vi.fn(),
  resetScores: vi.fn(),
  ...overrides,
});

describe('ScoreEditor', () => {
  it('renders empty state and "Zadat skóre" button when no score exists', () => {
    const tracking = makeTracking();
    render(<ScoreEditor event={makeEvent()} scoreTracking={tracking} />);

    expect(screen.getByText('Zatím žádné skóre.')).toBeInTheDocument();
    const editBtn = screen.getByTestId('score-edit-btn');
    expect(editBtn).toHaveTextContent('Zadat skóre');

    fireEvent.click(editBtn);
    expect(tracking.handleStartEditScore).toHaveBeenCalledTimes(1);
  });

  it('renders existing sets, team names, and set tally when score exists', () => {
    const tracking = makeTracking();
    const event = makeEvent({
      teamNames: ['Modří', 'Červení'],
      score: [[25, 20], [18, 25], [15, 12]],
    });
    render(<ScoreEditor event={event} scoreTracking={tracking} />);

    expect(screen.getByTestId('score-edit-btn')).toHaveTextContent('Upravit');
    expect(screen.getByText('Modří')).toBeInTheDocument();
    expect(screen.getByText('Červení')).toBeInTheDocument();
    expect(screen.getByTestId('score-display-set-0')).toHaveTextContent('Set 125:20');
    expect(screen.getByTestId('score-display-set-1')).toHaveTextContent('Set 218:25');
    expect(screen.getByTestId('score-display-set-2')).toHaveTextContent('Set 315:12');
    expect(screen.getByText('na sety')).toBeInTheDocument();
    // 2:1 tally
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('renders editing UI and wires input changes, add/remove set, save, and cancel callbacks', () => {
    const tracking = makeTracking({
      isEditingScore: true,
      setScores: [['25', '20'], ['10', '12']],
    });
    render(<ScoreEditor event={makeEvent()} scoreTracking={tracking} />);

    // Default team names when omitted
    expect(screen.getByText('Tým 1')).toBeInTheDocument();
    expect(screen.getByText('Tým 2')).toBeInTheDocument();

    const input0 = screen.getByTestId('score-set-0-team-0') as HTMLInputElement;
    const input1 = screen.getByTestId('score-set-1-team-1') as HTMLInputElement;
    expect(input0.value).toBe('25');
    expect(input1.value).toBe('12');

    fireEvent.change(input0, { target: { value: '26' } });
    expect(tracking.handleSetScoreChange).toHaveBeenCalledWith(0, 0, '26');

    fireEvent.change(input1, { target: { value: '15' } });
    expect(tracking.handleSetScoreChange).toHaveBeenCalledWith(1, 1, '15');

    fireEvent.click(screen.getByTestId('score-remove-set-1'));
    expect(tracking.handleRemoveSet).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByTestId('score-add-set-btn'));
    expect(tracking.handleAddSet).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('score-save-btn'));
    expect(tracking.handleSaveScore).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('score-cancel-btn'));
    expect(tracking.handleCancelScore).toHaveBeenCalledTimes(1);
  });
});
