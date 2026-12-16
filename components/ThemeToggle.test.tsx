import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeToggle } from './ThemeToggle';

describe('ThemeToggle', () => {
  beforeEach(() => {
    localStorage.removeItem('app_theme');
    document.documentElement.classList.remove('dark');
    document.documentElement.removeAttribute('data-theme');
  });

  it('renders compact mode buttons with accessible labels and switches theme', async () => {
    const user = userEvent.setup();
    render(<ThemeToggle variant="compact" />);

    const group = screen.getByRole('group', { name: 'Vzhled aplikace' });
    expect(group).toBeInTheDocument();

    const darkBtn = screen.getByTestId('theme-option-dark');
    const lightBtn = screen.getByTestId('theme-option-light');
    const systemBtn = screen.getByTestId('theme-option-system');

    expect(systemBtn).toHaveAttribute('aria-pressed', 'true');

    await user.click(darkBtn);
    expect(darkBtn).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('app_theme')).toBe('dark');

    await user.click(lightBtn);
    expect(lightBtn).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('app_theme')).toBe('light');
  });

  it('renders full mode with Czech labels and >=44px touch targets', async () => {
    const user = userEvent.setup();
    render(<ThemeToggle variant="full" />);

    expect(screen.getByText('Světlý')).toBeInTheDocument();
    expect(screen.getByText('Systém')).toBeInTheDocument();
    expect(screen.getByText('Tmavý')).toBeInTheDocument();

    const darkBtn = screen.getByTestId('theme-option-dark');
    expect(darkBtn.className).toContain('min-h-[44px]');

    await user.click(darkBtn);
    expect(darkBtn).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });
});
