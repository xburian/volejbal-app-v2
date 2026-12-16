import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { usePhotoUpload } from './usePhotoUpload';
import * as storage from '@/services/storage.ts';
import { compressImageFile } from '@/utils/imageCompression.ts';
import { User } from '@/types.ts';

vi.mock('@/services/storage.ts', () => ({
  uploadUserPhoto: vi.fn(),
  deleteUserPhoto: vi.fn(),
}));

vi.mock('@/utils/imageCompression.ts', () => ({
  compressImageFile: vi.fn(),
}));

const currentUser: User = { id: 'u1', name: 'Jan Novák' };

describe('usePhotoUpload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(compressImageFile).mockResolvedValue('data:image/jpeg;base64,compressed');
    vi.mocked(storage.uploadUserPhoto).mockResolvedValue('/api/photos?id=u1');
    vi.mocked(storage.deleteUserPhoto).mockResolvedValue();
  });

  it('ignores empty file selection', async () => {
    const refreshEventData = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => usePhotoUpload({ currentUser, refreshEventData }));

    await act(async () => {
      await result.current.handlePhotoChange({ target: { files: [] } } as any);
    });

    expect(compressImageFile).not.toHaveBeenCalled();
    expect(result.current.photoError).toBeNull();
  });

  it('rejects files larger than 2MB', async () => {
    const refreshEventData = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => usePhotoUpload({ currentUser, refreshEventData }));

    const largeFile = { size: 2 * 1024 * 1024 + 1 } as File;
    await act(async () => {
      await result.current.handlePhotoChange({ target: { files: [largeFile] } } as any);
    });

    expect(result.current.photoError).toBe('Obrázek je příliš velký. Maximum je 2MB.');
    expect(compressImageFile).not.toHaveBeenCalled();
  });

  it('compresses, uploads photo, and refreshes event data on valid file', async () => {
    const refreshEventData = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => usePhotoUpload({ currentUser, refreshEventData }));

    const file = { size: 1024 } as File;
    await act(async () => {
      await result.current.handlePhotoChange({ target: { files: [file] } } as any);
    });

    expect(compressImageFile).toHaveBeenCalledWith(file, {
      maxWidth: 160,
      maxHeight: 160,
      quality: 0.82,
    });
    expect(storage.uploadUserPhoto).toHaveBeenCalledWith('u1', 'data:image/jpeg;base64,compressed');
    expect(refreshEventData).toHaveBeenCalledTimes(1);
    expect(result.current.isUploadingPhoto).toBe(false);
    expect(result.current.photoError).toBeNull();
  });

  it('sets photoError when compression or upload fails', async () => {
    vi.mocked(compressImageFile).mockRejectedValueOnce(new Error('bad image'));
    const refreshEventData = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => usePhotoUpload({ currentUser, refreshEventData }));

    await act(async () => {
      await result.current.handlePhotoChange({ target: { files: [{ size: 500 } as File] } } as any);
    });

    expect(result.current.photoError).toBe('Chyba při nahrávání nebo optimalizaci obrázku.');
    expect(result.current.isUploadingPhoto).toBe(false);
  });

  it('removes photo and handles delete errors', async () => {
    const refreshEventData = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => usePhotoUpload({ currentUser, refreshEventData }));

    await act(async () => {
      await result.current.handleRemovePhoto();
    });

    expect(storage.deleteUserPhoto).toHaveBeenCalledWith('u1');
    expect(refreshEventData).toHaveBeenCalledTimes(1);
    expect(result.current.photoError).toBeNull();

    vi.mocked(storage.deleteUserPhoto).mockRejectedValueOnce(new Error('delete failed'));
    await act(async () => {
      await result.current.handleRemovePhoto();
    });
    expect(result.current.photoError).toBe('Chyba při mazání obrázku.');
    expect(result.current.isUploadingPhoto).toBe(false);
  });
});
