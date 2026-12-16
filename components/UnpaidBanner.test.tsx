import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UnpaidBanner } from './UnpaidBanner';
import { BankAccount, DebtItem, SportEvent } from '../types';

const makeEvent = (id: string, title: string, date: string, selectedBankAccountId: string): SportEvent => ({
  id,
  title,
  date,
  time: '18:00',
  location: 'Hala',
  totalCost: 600,
  accountNumber: '',
  selectedBankAccountId,
  participants: [],
});

const bankAccounts: BankAccount[] = [
  { id: 'ba1', ownerName: 'Petr Novák', accountNumber: '123456789/0100', userId: 'u2' },
];

const debts: DebtItem[] = [
  { event: makeEvent('e1', 'Volejbal Čtvrtek', '2026-03-10', 'ba1'), amount: 200, daysOverdue: 15 },
  { event: makeEvent('e2', 'Volejbal Pondělí', '2026-03-17', 'ba1'), amount: 250, daysOverdue: 8 },
];

describe('UnpaidBanner', () => {
  it('returns null when debts array is empty', () => {
    const { container } = render(<UnpaidBanner debts={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('jumps to event payment tab when a debt row is clicked', async () => {
    const user = userEvent.setup();
    const onSelectEvent = vi.fn();
    render(<UnpaidBanner debts={debts} bankAccounts={bankAccounts} onSelectEvent={onSelectEvent} />);

    await user.click(screen.getByTestId('unpaid-banner-toggle'));
    await user.click(screen.getByTestId('unpaid-debt-row-e1'));

    expect(onSelectEvent).toHaveBeenCalledWith('e1', 'payment');
  });

  it('expands combined SPAYD QR panel, copies account, and marks debts paid', async () => {
    const user = userEvent.setup();
    const writeTextSpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    const onMarkDebtsPaid = vi.fn().mockResolvedValue(undefined);
    render(
      <UnpaidBanner
        debts={debts}
        bankAccounts={bankAccounts}
        onMarkDebtsPaid={onMarkDebtsPaid}
      />
    );

    await user.click(screen.getByTestId('unpaid-banner-toggle'));
    await user.click(screen.getByTestId('unpaid-combined-qr-toggle'));

    expect(screen.getByTestId('unpaid-combined-qr-panel')).toBeInTheDocument();
    expect(screen.getByText(/Kombinovaná QR platba \(450 Kč\)/)).toBeInTheDocument();

    await user.click(screen.getByTestId('copy-group-account-123456789/0100'));
    expect(writeTextSpy).toHaveBeenCalledWith('123456789/0100');

    await user.click(screen.getByTestId('mark-my-debts-paid-btn'));
    expect(onMarkDebtsPaid).toHaveBeenCalledWith(['e1', 'e2']);
  });
});
