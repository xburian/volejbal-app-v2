import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ReleaseNotesPage } from './ReleaseNotesPage';

describe('ReleaseNotesPage', () => {
  it('renders release history with current badge and triggers onClose', () => {
    const onClose = vi.fn();
    render(<ReleaseNotesPage onClose={onClose} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Seznam změn' })).toBeInTheDocument();
    expect(screen.getByText('Aktuální')).toBeInTheDocument();
    expect(screen.getByText('Sport Plánovač — vytvořeno s ❤️ pro hráče')).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Zavřít'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
