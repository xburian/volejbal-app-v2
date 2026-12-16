import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useUrlState } from './useUrlState';

describe('useUrlState', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('defaults to null selectedEventId and calendar mobileView when URL and storage are empty', () => {
    const { result } = renderHook(() => useUrlState());

    expect(result.current.selectedEventId).toBeNull();
    expect(result.current.mobileView).toBe('calendar');
  });

  it('reads initial state from URL query params over localStorage', () => {
    localStorage.setItem('selectedEventId', 'stored-evt');
    localStorage.setItem('mobileView', 'stats');
    window.history.replaceState(null, '', '/?event=url-evt&view=detail');

    const { result } = renderHook(() => useUrlState());

    expect(result.current.selectedEventId).toBe('url-evt');
    expect(result.current.mobileView).toBe('detail');
  });

  it('falls back to localStorage when URL query params are absent', () => {
    localStorage.setItem('selectedEventId', 'stored-evt');
    localStorage.setItem('mobileView', 'profile');

    const { result } = renderHook(() => useUrlState());

    expect(result.current.selectedEventId).toBe('stored-evt');
    expect(result.current.mobileView).toBe('profile');
  });

  it('ignores invalid mobileView values in URL and localStorage', () => {
    localStorage.setItem('mobileView', 'invalid-view');
    window.history.replaceState(null, '', '/?view=bogus');

    const { result } = renderHook(() => useUrlState());

    expect(result.current.mobileView).toBe('calendar');
  });

  it('syncs selectedEventId and mobileView updates to URL and localStorage', () => {
    const replaceSpy = vi.spyOn(window.history, 'replaceState');
    const { result } = renderHook(() => useUrlState());

    act(() => {
      result.current.setSelectedEventId('evt-123');
      result.current.setMobileView('stats');
    });

    expect(localStorage.getItem('selectedEventId')).toBe('evt-123');
    expect(localStorage.getItem('mobileView')).toBe('stats');
    expect(window.location.search).toContain('event=evt-123');
    expect(window.location.search).toContain('view=stats');
    expect(replaceSpy).toHaveBeenCalled();

    act(() => {
      result.current.clearSelection();
      result.current.setMobileView('calendar');
    });

    expect(result.current.selectedEventId).toBeNull();
    expect(localStorage.getItem('selectedEventId')).toBeNull();
    expect(localStorage.getItem('mobileView')).toBe('calendar');
    expect(window.location.search).toBe('');

    replaceSpy.mockRestore();
  });

  it('handles localStorage errors gracefully during initial read', () => {
    const getItemSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Storage disabled');
    });

    const { result } = renderHook(() => useUrlState());
    expect(result.current.selectedEventId).toBeNull();
    expect(result.current.mobileView).toBe('calendar');

    getItemSpy.mockRestore();
  });
});
