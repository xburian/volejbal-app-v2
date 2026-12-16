import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';

const ThrowError: React.FC<{ shouldThrow: boolean; message?: string }> = ({ shouldThrow, message }) => {
  if (shouldThrow) {
    throw new Error(message ?? 'Boom!');
  }
  return <div>Vše v pořádku</div>;
};

describe('ErrorBoundary', () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it('renders children when there is no error', () => {
    render(
      <ErrorBoundary>
        <div>Obsah stránky</div>
      </ErrorBoundary>
    );

    expect(screen.getByText('Obsah stránky')).toBeInTheDocument();
  });

  it('catches render errors and displays default fallback message and error text', () => {
    render(
      <ErrorBoundary>
        <ThrowError shouldThrow={true} message="Testovací selhání" />
      </ErrorBoundary>
    );

    expect(screen.getByText('Něco se pokazilo')).toBeInTheDocument();
    expect(screen.getByText('Testovací selhání')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Zkusit znovu/i })).toBeInTheDocument();
    expect(consoleErrorSpy).toHaveBeenCalled();
  });

  it('uses custom fallbackMessage when provided', () => {
    render(
      <ErrorBoundary fallbackMessage="Chyba při zobrazení detailu události">
        <ThrowError shouldThrow={true} message="Chyba dat" />
      </ErrorBoundary>
    );

    expect(screen.getByText('Chyba při zobrazení detailu události')).toBeInTheDocument();
    expect(screen.getByText('Chyba dat')).toBeInTheDocument();
  });

  it('resets error state when "Zkusit znovu" is clicked', () => {
    let shouldThrow = true;
    const ControlledChild = () => {
      if (shouldThrow) throw new Error('Dočasná chyba');
      return <div>Obnovený obsah</div>;
    };

    render(
      <ErrorBoundary>
        <ControlledChild />
      </ErrorBoundary>
    );

    expect(screen.getByText('Něco se pokazilo')).toBeInTheDocument();
    shouldThrow = false;

    fireEvent.click(screen.getByRole('button', { name: /Zkusit znovu/i }));

    expect(screen.getByText('Obnovený obsah')).toBeInTheDocument();
    expect(screen.queryByText('Něco se pokazilo')).not.toBeInTheDocument();
  });
});
