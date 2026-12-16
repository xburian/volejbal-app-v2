import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useParticipants } from './useParticipants';
import * as storage from '@/services/storage.ts';
import { SportConfig, SportEvent, User } from '@/types.ts';

vi.mock('@/services/storage.ts', () => ({
  getEvents: vi.fn(),
  updateAttendance: vi.fn(),
  markAllParticipantsPaid: vi.fn(),
}));

const currentUser: User = { id: 'u1', name: 'Jan Novák' };

const sportConfig: SportConfig = {
  type: 'volejbal',
  label: 'Volejbal',
  maxPlayers: 2,
  minPlayers: 1,
  defaultCost: 200,
  defaultLocation: 'Hala',
  teamSize: null,
};

const makeEvent = (participants: SportEvent['participants'] = [], extra: Partial<SportEvent> = {}): SportEvent => ({
  id: 'evt-1',
  title: 'Volejbal',
  date: '2026-06-15',
  time: '18:00',
  location: 'Hala',
  totalCost: 600,
  accountNumber: '123/0100',
  participants,
  ...extra,
});

describe('useParticipants', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(storage.updateAttendance).mockResolvedValue();
    vi.mocked(storage.markAllParticipantsPaid).mockResolvedValue();
    vi.mocked(storage.getEvents).mockResolvedValue([]);
  });

  it('refreshes event data from storage and updates parent', async () => {
    const refreshedEvent = makeEvent([{ userId: 'u1', name: 'Jan Novák', status: 'joined', hasPaid: true }]);
    vi.mocked(storage.getEvents).mockResolvedValue([refreshedEvent]);
    const onUpdate = vi.fn();

    const { result } = renderHook(() =>
      useParticipants({ event: makeEvent(), currentUser, sportConfig, onUpdate })
    );

    await act(async () => {
      await result.current.refreshEventData();
    });

    expect(onUpdate).toHaveBeenCalledWith(refreshedEvent);
    expect(result.current.isLoading).toBe(false);
  });

  it('adds user as joined optimistically and syncs refreshed state', async () => {
    const initial = makeEvent([]);
    const synced = makeEvent([{ userId: 'u1', name: 'Jan Novák', status: 'joined', hasPaid: false }]);
    vi.mocked(storage.getEvents).mockResolvedValue([synced]);
    const onUpdate = vi.fn();

    const { result } = renderHook(() =>
      useParticipants({ event: initial, currentUser, sportConfig, onUpdate })
    );

    await act(async () => {
      await result.current.handleStatusChange('u1', 'joined');
    });

    expect(storage.updateAttendance).toHaveBeenCalledWith('evt-1', 'u1', 'joined');
    expect(onUpdate).toHaveBeenLastCalledWith(synced);
  });

  it('places user on waitlist when capacity is full and promotes waitlisted user when joined player declines', async () => {
    const fullEvent = makeEvent([
      { userId: 'u2', name: 'Petr', status: 'joined', hasPaid: false },
      { userId: 'u3', name: 'Karel', status: 'joined', hasPaid: false },
    ]);
    const onUpdate = vi.fn();

    const { result: fullHook } = renderHook(() =>
      useParticipants({ event: fullEvent, currentUser, sportConfig, onUpdate })
    );

    await act(async () => {
      await fullHook.current.handleStatusChange('u1', 'joined');
    });

    expect(storage.updateAttendance).toHaveBeenCalledWith('evt-1', 'u1', 'waitlist');
    expect(onUpdate.mock.calls[0][0].participants.find((p: any) => p.userId === 'u1')?.status).toBe('waitlist');

    // Now u2 declines while u1 is on waitlist -> u1 should be auto-promoted to joined
    vi.clearAllMocks();
    vi.mocked(storage.updateAttendance).mockResolvedValue();
    vi.mocked(storage.getEvents).mockResolvedValue([]);

    const withWaitlist = makeEvent([
      { userId: 'u2', name: 'Petr', status: 'joined', hasPaid: false },
      { userId: 'u3', name: 'Karel', status: 'joined', hasPaid: false },
      { userId: 'u1', name: 'Jan Novák', status: 'waitlist', hasPaid: false },
    ]);

    const { result: promoteHook } = renderHook(() =>
      useParticipants({ event: withWaitlist, currentUser, sportConfig, onUpdate })
    );

    await act(async () => {
      await promoteHook.current.handleStatusChange('u2', 'declined');
    });

    expect(storage.updateAttendance).toHaveBeenCalledWith('evt-1', 'u1', 'joined');
    expect(storage.updateAttendance).toHaveBeenCalledWith('evt-1', 'u2', 'declined');
    const optimistic = onUpdate.mock.calls[0][0].participants;
    expect(optimistic.find((p: any) => p.userId === 'u1')?.status).toBe('joined');
    expect(optimistic.find((p: any) => p.userId === 'u2')?.status).toBe('declined');
  });

  it('rolls back participant status when storage.updateAttendance rejects', async () => {
    vi.mocked(storage.updateAttendance).mockRejectedValueOnce(new Error('Network error'));
    const initial = makeEvent([{ userId: 'u1', name: 'Jan Novák', status: 'joined', hasPaid: false }]);
    const onUpdate = vi.fn();

    const { result } = renderHook(() =>
      useParticipants({ event: initial, currentUser, sportConfig, onUpdate })
    );

    await act(async () => {
      await result.current.handleStatusChange('u1', 'declined');
    });

    expect(onUpdate).toHaveBeenLastCalledWith(initial);
  });

  it('toggles payment and marks all unpaid joined participants as paid with rollback on error', async () => {
    const initial = makeEvent([
      { userId: 'u1', name: 'Jan Novák', status: 'joined', hasPaid: false },
      { userId: 'u2', name: 'Petr', status: 'joined', hasPaid: false },
      { userId: 'u3', name: 'Karel', status: 'declined', hasPaid: false },
    ]);
    const onUpdate = vi.fn();

    const { result } = renderHook(() =>
      useParticipants({ event: initial, currentUser, sportConfig, onUpdate })
    );

    // Toggle single payment
    await act(async () => {
      await result.current.handlePaymentToggle('u1', false);
    });
    expect(storage.updateAttendance).toHaveBeenCalledWith('evt-1', 'u1', 'joined', true);
    expect(onUpdate.mock.calls[0][0].participants.find((p: any) => p.userId === 'u1')?.hasPaid).toBe(true);

    // Mark all paid
    await act(async () => {
      await result.current.handleMarkAllPaid();
    });
    expect(storage.markAllParticipantsPaid).toHaveBeenCalledWith('evt-1', ['u1', 'u2']);

    // Rollback when markAllParticipantsPaid fails
    vi.mocked(storage.markAllParticipantsPaid).mockRejectedValueOnce(new Error('Fail'));
    await act(async () => {
      await result.current.handleMarkAllPaid();
    });
    expect(onUpdate).toHaveBeenLastCalledWith(initial);

    // Rollback when handlePaymentToggle fails
    vi.mocked(storage.updateAttendance).mockRejectedValueOnce(new Error('Toggle fail'));
    await act(async () => {
      await result.current.handlePaymentToggle('u1', false);
    });
    expect(onUpdate).toHaveBeenLastCalledWith(initial);
  });

  it('updates or clears teams when participants leave an event that already has teams', async () => {
    const withTeams = makeEvent(
      [
        { userId: 'u1', name: 'Jan Novák', status: 'joined', hasPaid: false },
        { userId: 'u2', name: 'Petr', status: 'joined', hasPaid: false },
      ],
      {
        teams: [[{ userId: 'u1', name: 'Jan Novák' }], [{ userId: 'u2', name: 'Petr' }]],
        teamNames: ['Modří', 'Červení'],
        winningTeam: 0,
      }
    );
    const onUpdate = vi.fn();

    const { result } = renderHook(() =>
      useParticipants({ event: withTeams, currentUser, sportConfig, onUpdate })
    );

    await act(async () => {
      await result.current.handleStatusChange('u1', 'declined');
    });

    // Only 1 joined left -> teams cleared
    expect(onUpdate.mock.calls[0][0]).toMatchObject({
      teams: undefined,
      teamNames: undefined,
      winningTeam: undefined,
    });
  });
});
