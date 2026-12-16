import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PaymentSection } from './PaymentSection';
import { BankAccount, SportEvent } from '@/types.ts';

const baseEvent: SportEvent = {
  id: 'e1',
  title: 'Volejbal',
  date: '2026-06-10',
  time: '18:00',
  location: 'Hala',
  totalCost: 1000,
  accountNumber: '123456789/0100',
  selectedBankAccountId: 'ba1',
  participants: [],
};

const bankAccounts: BankAccount[] = [
  { id: 'ba1', ownerName: 'Jan Novák', accountNumber: '123456789/0100', userId: 'u1' },
  { id: 'ba2', ownerName: 'Petr Svoboda', accountNumber: '987654321/0800', userId: 'u2' },
];

describe('PaymentSection', () => {
  it('renders bank account selector, QR code, and multisport badge when data is valid', () => {
    const onCopy = vi.fn();
    const onBankChange = vi.fn();

    render(
      <PaymentSection
        event={baseEvent}
        bankAccounts={bankAccounts}
        effectiveAccountNumber="123456789/0100"
        selectedAccountOwner="Jan Novák"
        iban="CZ6508000000192000145399"
        qrString="SPD*1.0*ACC:CZ6508000000192000145399*AM:250.00*CC:CZK"
        costPerPerson={250}
        countJoined={4}
        isCopied={false}
        onCopyToClipboard={onCopy}
        onBankAccountChange={onBankChange}
        multisportUsers={[{ name: 'Jan Novák' }, { name: 'Eva' }]}
      />
    );

    expect(screen.getByText('250 Kč')).toBeInTheDocument();
    expect(screen.getByText('🎫 2× Multisport')).toBeInTheDocument();
    expect(screen.getByText('QR Platba')).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Zkopírovat číslo účtu'));
    expect(onCopy).toHaveBeenCalledTimes(1);

    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: 'ba2' } });
    expect(onBankChange).toHaveBeenCalledWith('ba2');
  });

  it('shows Czech validation messages for missing participants, missing account, or invalid IBAN', () => {
    const { rerender } = render(
      <PaymentSection
        event={baseEvent}
        bankAccounts={[]}
        effectiveAccountNumber=""
        selectedAccountOwner=""
        iban={null}
        qrString={null}
        costPerPerson={0}
        countJoined={0}
        isCopied={true}
        onCopyToClipboard={vi.fn()}
        onBankAccountChange={vi.fn()}
      />
    );

    expect(screen.getByText('Přidejte účastníky pro výpočet ceny.')).toBeInTheDocument();

    rerender(
      <PaymentSection
        event={baseEvent}
        bankAccounts={[]}
        effectiveAccountNumber=""
        selectedAccountOwner=""
        iban={null}
        qrString={null}
        costPerPerson={500}
        countJoined={2}
        isCopied={false}
        onCopyToClipboard={vi.fn()}
        onBankAccountChange={vi.fn()}
      />
    );
    expect(screen.getByText('Vyberte bankovní účet.')).toBeInTheDocument();

    rerender(
      <PaymentSection
        event={baseEvent}
        bankAccounts={bankAccounts}
        effectiveAccountNumber="invalid"
        selectedAccountOwner="Jan"
        iban={null}
        qrString={null}
        costPerPerson={500}
        countJoined={2}
        isCopied={true}
        onCopyToClipboard={vi.fn()}
        onBankAccountChange={vi.fn()}
      />
    );
    expect(screen.getByText('Neplatný formát pro QR platbu')).toBeInTheDocument();
    expect(screen.getByText('Nelze vygenerovat QR kód (chybné číslo účtu).')).toBeInTheDocument();
  });
});
