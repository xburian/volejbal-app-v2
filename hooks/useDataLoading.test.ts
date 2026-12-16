import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useDataLoading } from './useDataLoading';
import * as storage from '@/services/storage.ts';
import { SportEvent, User } from '@/types.ts';

vi.mock('@/services/storage.ts', () => ({
  getEvents: vi.fn(),
  getUsers: vi.fn(),
  getBankAccounts: vi.fn(),
  getSportConfigs: vi.fn(),
  createEvent: vi.fn(),
  createEventsBatch: vi.fn(),
  updateEvent: vi.fn(),
  deleteEvent: vi.fn(),
}));

const user: User = { id: 'u1', name: 'Jan' };

const makeEvent = (id: string): SportEvent => ({
  id,
  title: `Event ${id}`,
  date: '2099-06-01',
  time: '18:00',
  location: 'Hala',
  totalCost: 600,
  accountNumber: '123/0100',
  participants: [],
});

describe('useDataLoading', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(storage.getEvents).mockResolvedValue([]);
    vi.mocked(storage.getUsers).mockResolvedValue([]);
    vi.mocked(storage.getBankAccounts).mockResolvedValue([]);
    vi.mocked(storage.getSportConfigs).mockResolvedValue([]);
  });

  it('does not fetch when currentUser is null', () => {
    renderHook(() => useDataLoading({ currentUser: null }));
    expect(storage.getEvents).not.toHaveBeenCalled();
  });

  it('loads all data on initial login and handles CRUD mutations', async () => {
    const e1 = makeEvent('e1');
    const e2 = makeEvent('e2');
    vi.mocked(storage.getEvents).mockResolvedValue([e1]);
    vi.mocked(storage.getUsers).mockResolvedValue([user]);
    vi.mocked(storage.createEvent).mockResolvedValue([e1, e2]);
    vi.mocked(storage.createEventsBatch).mockResolvedValue([e1, e2]);
    vi.mocked(storage.updateEvent).mockResolvedValue([{ ...e1, title: 'Updated' }]);
    vi.mocked(storage.deleteEvent).mockResolvedValue([]);

    const { result } = renderHook(() => useDataLoading({ currentUser: user }));

    await waitFor(() => {
      expect(result.current.events).toHaveLength(1);
    });
    expect(result.current.users).toEqual([user]);

    await act(async () => {
      await result.current.createEvent(e2);
    });
    expect(result.current.events).toHaveLength(2);

    await act(async () => {
      await result.current.createEventsBatch([e2]);
    });
    expect(result.current.events).toHaveLength(2);

    await act(async () => {
      await result.current.updateEvent({ ...e1, title: 'Updated' });
    });
    expect(result.current.events[0].title).toBe('Updated');

    await act(async () => {
      await result.current.deleteEvent('e1');
    });
    expect(result.current.events).toEqual([]);
  });

  it('refreshes in background on visibilitychange only after 30s throttle', async () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(100_000);
    renderHook(() => useDataLoading({ currentUser: user }));

    await waitFor(() => {
      expect(storage.getEvents).toHaveBeenCalledTimes(1);
    });

    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });

    // Within 30s -> throttled
    nowSpy.mockReturnValue(110_000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(storage.getEvents).toHaveBeenCalledTimes(1);

    // After 30s -> triggers background refresh
    nowSpy.mockReturnValue(131_000);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(storage.getEvents).toHaveBeenCalledTimes(2);

    nowSpy.mockRestore();
  });

  it('catches storage errors without crashing', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(storage.getEvents).mockRejectedValueOnce(new Error('events err'));
    vi.mocked(storage.getUsers).mockRejectedValueOnce(new Error('users err'));
    vi.mocked(storage.getBankAccounts).mockRejectedValueOnce(new Error('bank err'));
    vi.mocked(storage.getSportConfigs).mockRejectedValueOnce(new Error('cfg err'));

    const { result } = renderHook(() => useDataLoading({ currentUser: user }));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.events).toEqual([]);
    errSpy.mockRestore();
  });
});
