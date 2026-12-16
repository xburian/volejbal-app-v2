import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { useScoreTracking } from './useScoreTracking';
import { SportEvent } from '@/types';

const makeEvent = (score?: [number, number][]): SportEvent => ({
  id: 'evt-1',
  title: 'Volejbal',
  date: '2026-06-01',
  time: '18:00',
  location: 'Hala',
  totalCost: 1000,
  accountNumber: '123/0100',
  participants: [],
  score,
});

describe('useScoreTracking', () => {
  it('initializes with empty setScores and isEditingScore false', () => {
    const onUpdate = vi.fn();
    const { result } = renderHook(() => useScoreTracking({ event: makeEvent(), onUpdate }));

    expect(result.current.setScores).toEqual([]);
    expect(result.current.isEditingScore).toBe(false);
  });

  it('starts editing with one empty set when event has no existing score', () => {
    const onUpdate = vi.fn();
    const { result } = renderHook(() => useScoreTracking({ event: makeEvent(), onUpdate }));

    act(() => {
      result.current.handleStartEditScore();
    });

    expect(result.current.isEditingScore).toBe(true);
    expect(result.current.setScores).toEqual([['', '']]);
  });

  it('starts editing pre-populated with existing sets as strings', () => {
    const onUpdate = vi.fn();
    const { result } = renderHook(() =>
      useScoreTracking({ event: makeEvent([[25, 20], [18, 25]]), onUpdate })
    );

    act(() => {
      result.current.handleStartEditScore();
    });

    expect(result.current.isEditingScore).toBe(true);
    expect(result.current.setScores).toEqual([['25', '20'], ['18', '25']]);
  });

  it('adds, removes, and strips non-digits from set scores', () => {
    const onUpdate = vi.fn();
    const { result } = renderHook(() => useScoreTracking({ event: makeEvent(), onUpdate }));

    act(() => {
      result.current.handleStartEditScore();
    });
    act(() => {
      result.current.handleAddSet();
    });
    expect(result.current.setScores).toEqual([['', ''], ['', '']]);

    act(() => {
      result.current.handleSetScoreChange(0, 0, '25abc');
      result.current.handleSetScoreChange(0, 1, '19!');
      result.current.handleSetScoreChange(1, 0, '10');
    });
    expect(result.current.setScores).toEqual([['25', '19'], ['10', '']]);

    act(() => {
      result.current.handleRemoveSet(1);
    });
    expect(result.current.setScores).toEqual([['25', '19']]);
  });

  it('saves valid non-zero sets and filters out 0:0 sets', () => {
    const onUpdate = vi.fn();
    const event = makeEvent();
    const { result } = renderHook(() => useScoreTracking({ event, onUpdate }));

    act(() => {
      result.current.handleStartEditScore();
      result.current.handleAddSet();
    });
    act(() => {
      result.current.handleSetScoreChange(0, 0, '25');
      result.current.handleSetScoreChange(0, 1, '22');
      // second set remains empty -> [0, 0] -> filtered out
    });
    act(() => {
      result.current.handleSaveScore();
    });

    expect(onUpdate).toHaveBeenCalledWith({
      ...event,
      score: [[25, 22]],
    });
    expect(result.current.isEditingScore).toBe(false);
  });

  it('sets score to undefined when all sets are empty or zero on save', () => {
    const onUpdate = vi.fn();
    const event = makeEvent([[25, 20]]);
    const { result } = renderHook(() => useScoreTracking({ event, onUpdate }));

    act(() => {
      result.current.handleStartEditScore();
    });
    act(() => {
      result.current.handleRemoveSet(0);
    });
    act(() => {
      result.current.handleSaveScore();
    });

    expect(onUpdate).toHaveBeenCalledWith({
      ...event,
      score: undefined,
    });
    expect(result.current.isEditingScore).toBe(false);
  });

  it('cancels editing and restores event score (or empty when none)', () => {
    const onUpdate = vi.fn();
    const eventWithScore = makeEvent([[25, 21]]);
    const { result } = renderHook(() => useScoreTracking({ event: eventWithScore, onUpdate }));

    act(() => {
      result.current.handleStartEditScore();
    });
    act(() => {
      result.current.handleSetScoreChange(0, 0, '99');
      result.current.handleAddSet();
    });
    act(() => {
      result.current.handleCancelScore();
    });

    expect(result.current.isEditingScore).toBe(false);
    expect(result.current.setScores).toEqual([['25', '21']]);
    expect(onUpdate).not.toHaveBeenCalled();

    const { result: emptyResult } = renderHook(() => useScoreTracking({ event: makeEvent(), onUpdate }));
    act(() => {
      emptyResult.current.handleStartEditScore();
    });
    act(() => {
      emptyResult.current.handleCancelScore();
    });
    expect(emptyResult.current.setScores).toEqual([]);
  });

  it('resets scores via resetScores', () => {
    const onUpdate = vi.fn();
    const { result } = renderHook(() => useScoreTracking({ event: makeEvent([[25, 20]]), onUpdate }));

    act(() => {
      result.current.handleStartEditScore();
    });
    expect(result.current.isEditingScore).toBe(true);

    act(() => {
      result.current.resetScores();
    });
    expect(result.current.isEditingScore).toBe(false);
    expect(result.current.setScores).toEqual([]);
  });
});
