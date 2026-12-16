import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useOverlayKeybindings } from './useOverlayKeybindings';

describe('useOverlayKeybindings', () => {
  beforeEach(() => {
    document.body.style.overflow = '';
  });

  it('locks body scroll when open and restores on close', () => {
    const onClose = vi.fn();
    const { rerender, unmount } = renderHook(
      ({ isOpen }) => useOverlayKeybindings(isOpen, onClose),
      { initialProps: { isOpen: true } }
    );

    expect(document.body.style.overflow).toBe('hidden');

    rerender({ isOpen: false });
    expect(document.body.style.overflow).toBe('');

    unmount();
  });

  it('calls onClose on Escape key when open', () => {
    const onClose = vi.fn();
    renderHook(() => useOverlayKeybindings(true, onClose));

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not call onClose on Escape when closed', () => {
    const onClose = vi.fn();
    renderHook(() => useOverlayKeybindings(false, onClose));

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onClose).not.toHaveBeenCalled();
  });
});
