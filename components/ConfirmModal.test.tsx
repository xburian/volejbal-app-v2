import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ConfirmModal } from './ConfirmModal';

describe('ConfirmModal', () => {
  it('renders nothing when isOpen is false', () => {
    const { container } = render(
      <ConfirmModal
        isOpen={false}
        title="Smazat?"
        message="Opravdu?"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders title, message and triggers onConfirm / onCancel', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmModal
        isOpen={true}
        title="Smazat událost?"
        message="Tato akce je nevratná."
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    expect(screen.getByText('Smazat událost?')).toBeInTheDocument();
    expect(screen.getByText('Tato akce je nevratná.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Zrušit' }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Smazat' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
