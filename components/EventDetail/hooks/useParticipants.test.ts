import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useParticipants } from './useParticipants';
import { SportEvent, User, SportConfig } from '@/types.ts';
import * as storage from '@/services/storage.ts';

vi.mock('@/services/storage.ts', () => ({
  getEvents: vi.fn(),
  updateAttendance: vi.fn(),
  markAllParticipantsPaid: vi.fn(),
}));

const currentUser: User = { id: 'u1', name: 'Lukáš' };

const sportConfig: SportConfig = {
  type: 'tenis',
  label: 'Tenis',
  maxPlayers: 2,
  minPlayers: 2,
  defaultCost: 400,
  defaultLocation: 'Kurt',
  teamSize: 1,
};

const makeEvent = (participants: SportEvent['participants']): SportEvent => ({
  id: 'e1',
  title: 'Tenis',
  date: '2026-06-01',
  time: '18:00',
  location: 'Kurt',
  totalCost: 400,
  accountNumber: '123/0100',
  participants,
  sportType: 'tenis',
});

describe('useParticipants', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('preserves capacityError when maxPlayers is reached and puts user on waitlist', async () => {
    const event = makeEvent([
      { userId: 'u2', name: 'Bob', status: 'joined', hasPaid: false },
      { userId: 'u3', name: 'Carl', status: 'joined', hasPaid: false },
    ]);
    vi.mocked(storage.updateAttendance).mockResolvedValue(undefined);
    vi.mocked(storage.getEvents).mockResolvedValue([event]);

    const onUpdate = vi.fn();
    const { result } = renderHook(() =>
      useParticipants({ event, currentUser, sportConfig, onUpdate })
    );

    await act(async () => {
      await result.current.handleStatusChange('u1', 'joined');
    });

    expect(result.current.capacityError).toContain('Kapacita 2 hráčů je plná');
    expect(storage.updateAttendance).toHaveBeenCalledWith('e1', 'u1', 'waitlist');
  });

  it('awaits waitlist auto-promotion before refreshing events', async () => {
    const callOrder: string[] = [];
    const event = makeEvent([
      { userId: 'u1', name: 'Lukáš', status: 'joined', hasPaid: false },
      { userId: 'u2', name: 'Bob', status: 'joined', hasPaid: false },
      { userId: 'u3', name: 'Carl', status: 'waitlist', hasPaid: false },
    ]);

    vi.mocked(storage.updateAttendance).mockImplementation(async (_eId, uId, status) => {
      callOrder.push(`att:${uId}:${status}`);
    });
    vi.mocked(storage.getEvents).mockImplementation(async () => {
      callOrder.push('getEvents');
      return [event];
    });

    const { result } = renderHook(() =>
      useParticipants({ event, currentUser, sportConfig, onUpdate: vi.fn() })
    );

    await act(async () => {
      await result.current.handleStatusChange('u1', 'declined');
    });

    expect(callOrder).toEqual(['att:u1:declined', 'att:u3:joined', 'getEvents']);
  });

  it('resets isLoading in finally even when refreshEventData fails', async () => {
    const event = makeEvent([]);
    vi.mocked(storage.getEvents).mockRejectedValue(new Error('Network error'));

    const { result } = renderHook(() =>
      useParticipants({ event, currentUser, sportConfig, onUpdate: vi.fn() })
    );

    await expect(
      act(async () => {
        await result.current.refreshEventData();
      })
    ).rejects.toThrow('Network error');

    expect(result.current.isLoading).toBe(false);
  });

  it('uses onLocalUpdate instead of onUpdate when provided', async () => {
    const event = makeEvent([
      { userId: 'u1', name: 'Lukáš', status: 'joined', hasPaid: false },
    ]);
    vi.mocked(storage.updateAttendance).mockResolvedValue(undefined);
    vi.mocked(storage.markAllParticipantsPaid).mockResolvedValue(undefined);

    const onUpdate = vi.fn();
    const onLocalUpdate = vi.fn();

    const { result } = renderHook(() =>
      useParticipants({ event, currentUser, sportConfig, onUpdate, onLocalUpdate })
    );

    await act(async () => {
      await result.current.handlePaymentToggle('u1', false);
    });
    await act(async () => {
      await result.current.handleMarkAllPaid();
    });

    expect(onLocalUpdate).toHaveBeenCalledTimes(2);
    expect(onUpdate).not.toHaveBeenCalled();
  });
});
