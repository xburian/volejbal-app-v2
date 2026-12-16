import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { calculateDebts, groupDebtsByAccount, computeTeamUnpaidSummary, stripDiacriticsAscii } from './debt';
import { SportEvent, User, BankAccount } from '../types';

describe('calculateDebts', () => {
  const user: User = { id: 'u1', name: 'Alice' };

  const makeEvent = (overrides: Partial<SportEvent> = {}): SportEvent => ({
    id: 'e1',
    title: 'Game',
    date: '2026-03-20',
    time: '18:00',
    location: 'Hall',
    totalCost: 1000,
    accountNumber: '123/0100',
    participants: [],
    sportType: 'volejbal',
    ...overrides,
  });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-29T12:00:00'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns empty array when no events', () => {
    expect(calculateDebts([], user)).toEqual([]);
  });

  it('returns empty array when user has no participation', () => {
    const events = [makeEvent()];
    expect(calculateDebts(events, user)).toEqual([]);
  });

  it('returns empty array when user has paid', () => {
    const events = [makeEvent({
      participants: [{ userId: 'u1', name: 'Alice', status: 'joined', hasPaid: true }],
    })];
    expect(calculateDebts(events, user)).toEqual([]);
  });

  it('returns empty array when user declined', () => {
    const events = [makeEvent({
      participants: [{ userId: 'u1', name: 'Alice', status: 'declined', hasPaid: false }],
    })];
    expect(calculateDebts(events, user)).toEqual([]);
  });

  it('returns empty array for events less than 2 days ago', () => {
    const events = [makeEvent({
      date: '2026-03-28', // 1 day ago
      participants: [{ userId: 'u1', name: 'Alice', status: 'joined', hasPaid: false }],
    })];
    expect(calculateDebts(events, user)).toEqual([]);
  });

  it('detects unpaid debt for overdue event', () => {
    const events = [makeEvent({
      date: '2026-03-20', // 9 days ago
      totalCost: 1000,
      participants: [
        { userId: 'u1', name: 'Alice', status: 'joined', hasPaid: false },
        { userId: 'u2', name: 'Bob', status: 'joined', hasPaid: true },
      ],
    })];
    const debts = calculateDebts(events, user);
    expect(debts).toHaveLength(1);
    expect(debts[0].amount).toBe(500); // 1000 / 2
    expect(debts[0].daysOverdue).toBe(9);
  });

  it('rounds cost per person up', () => {
    const events = [makeEvent({
      date: '2026-03-20',
      totalCost: 1000,
      participants: [
        { userId: 'u1', name: 'Alice', status: 'joined', hasPaid: false },
        { userId: 'u2', name: 'Bob', status: 'joined', hasPaid: false },
        { userId: 'u3', name: 'Carl', status: 'joined', hasPaid: false },
      ],
    })];
    const debts = calculateDebts(events, user);
    expect(debts[0].amount).toBe(334); // ceil(1000/3)
  });

  it('calculates multiple debts across events', () => {
    const events = [
      makeEvent({
        id: 'e1', date: '2026-03-20', totalCost: 600,
        participants: [
          { userId: 'u1', name: 'Alice', status: 'joined', hasPaid: false },
          { userId: 'u2', name: 'Bob', status: 'joined', hasPaid: true },
        ],
      }),
      makeEvent({
        id: 'e2', date: '2026-03-15', totalCost: 900,
        participants: [
          { userId: 'u1', name: 'Alice', status: 'joined', hasPaid: false },
          { userId: 'u2', name: 'Bob', status: 'joined', hasPaid: true },
          { userId: 'u3', name: 'Carl', status: 'joined', hasPaid: true },
        ],
      }),
    ];
    const debts = calculateDebts(events, user);
    expect(debts).toHaveLength(2);
    expect(debts[0].amount).toBe(300); // 600/2
    expect(debts[1].amount).toBe(300); // 900/3
  });

  it('ignores declined participants in cost split', () => {
    const events = [makeEvent({
      date: '2026-03-20', totalCost: 1000,
      participants: [
        { userId: 'u1', name: 'Alice', status: 'joined', hasPaid: false },
        { userId: 'u2', name: 'Bob', status: 'declined', hasPaid: false },
      ],
    })];
    const debts = calculateDebts(events, user);
    expect(debts[0].amount).toBe(1000); // only 1 joined
  });

  it('returns empty array when user is on waitlist', () => {
    const events = [makeEvent({
      date: '2026-03-20',
      participants: [{ userId: 'u1', name: 'Alice', status: 'waitlist', hasPaid: false }],
    })];
    expect(calculateDebts(events, user)).toEqual([]);
  });

  it('ignores waitlisted participants in cost split', () => {
    const events = [makeEvent({
      date: '2026-03-20', totalCost: 1000,
      participants: [
        { userId: 'u1', name: 'Alice', status: 'joined', hasPaid: false },
        { userId: 'u2', name: 'Bob', status: 'joined', hasPaid: true },
        { userId: 'u3', name: 'Carl', status: 'waitlist', hasPaid: false },
      ],
    })];
    const debts = calculateDebts(events, user);
    expect(debts[0].amount).toBe(500); // 1000/2, waitlisted Carl excluded
  });

  it('calculates debts correctly for different sport types', () => {
    const events = [
      makeEvent({
        id: 'e1', date: '2026-03-20', totalCost: 500, sportType: 'tenis',
        participants: [
          { userId: 'u1', name: 'Alice', status: 'joined', hasPaid: false },
          { userId: 'u2', name: 'Bob', status: 'joined', hasPaid: true },
        ],
      }),
      makeEvent({
        id: 'e2', date: '2026-03-15', totalCost: 1000, sportType: 'volejbal',
        participants: [
          { userId: 'u1', name: 'Alice', status: 'joined', hasPaid: false },
          { userId: 'u2', name: 'Bob', status: 'joined', hasPaid: true },
        ],
      }),
    ];
    const debts = calculateDebts(events, user);
    expect(debts).toHaveLength(2);
    expect(debts[0].amount).toBe(250); // tenis: 500/2
    expect(debts[1].amount).toBe(500); // volejbal: 1000/2
  });

  it('accounts for joined guests and MultiSport discount in calculateDebts', () => {
    const msUser: User = { id: 'u1', name: 'Alice', hasMultisportCard: true };
    const events = [makeEvent({
      date: '2026-03-20',
      totalCost: 1000,
      multisportDiscount: 100,
      multisportMode: 'holder',
      participants: [
        { userId: 'u1', name: 'Alice', status: 'joined', hasPaid: false },
        { userId: 'u2', name: 'Bob', status: 'joined', hasPaid: false },
        { userId: 'u3', name: 'Carl', status: 'joined', hasPaid: true },
      ],
      guests: [
        { id: 'guest_1', name: 'Host', invitedByUserId: 'u2', invitedByName: 'Bob', status: 'joined', hasPaid: false, createdAt: 100 },
      ],
    })];
    // 4 headcount -> 250 base, Alice has MS holder discount 100 -> 150
    const debts = calculateDebts(events, msUser, [msUser]);
    expect(debts).toHaveLength(1);
    expect(debts[0].amount).toBe(150);
  });
});

describe('groupDebtsByAccount', () => {
  it('groups debts by bank account and produces ASCII SPAYD QR with MSG <= 60 chars', () => {
    const accounts: BankAccount[] = [
      { id: 'ba1', ownerName: 'Petr Novák', accountNumber: '123456789/0100', userId: 'u2' },
      { id: 'ba2', ownerName: 'Jana Malá', accountNumber: '987654321/0800', userId: 'u3' },
    ];
    const makeEvt = (id: string, date: string, selectedBankAccountId: string): SportEvent => ({
      id,
      title: 'Volejbal Žluťásek čtvrtek',
      date,
      time: '18:00',
      location: 'Hala',
      totalCost: 600,
      accountNumber: '',
      selectedBankAccountId,
      participants: [],
    });

    const grouped = groupDebtsByAccount([
      { event: makeEvt('e1', '2026-03-10', 'ba1'), amount: 200, daysOverdue: 19 },
      { event: makeEvt('e2', '2026-03-17', 'ba1'), amount: 250, daysOverdue: 12 },
      { event: makeEvt('e3', '2026-03-20', 'ba2'), amount: 300, daysOverdue: 9 },
    ], accounts);

    expect(grouped).toHaveLength(2);
    const g1 = grouped.find(g => g.accountNumber === '123456789/0100')!;
    expect(g1.totalAmount).toBe(450);
    expect(g1.eventIds).toEqual(['e1', 'e2']);
    expect(g1.ownerName).toBe('Petr Novák');
    expect(g1.spaydString).toContain('AM:450.00');
    const msgPart = g1.spaydString!.split('MSG:')[1];
    expect(msgPart.length).toBeLessThanOrEqual(60);
    expect(/^[\x20-\x7E]*$/.test(msgPart)).toBe(true);
  });

  it('strips diacritics and asterisks cleanly', () => {
    expect(stripDiacriticsAscii('Příliš*žluťoučký kůň úpěl')).toBe('Prilis zlutoucky kun upel');
  });
});

describe('computeTeamUnpaidSummary', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-29T12:00:00'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('aggregates unpaid past events per player sorted by total owed', () => {
    const allUsers: User[] = [
      { id: 'u1', name: 'Alice' },
      { id: 'u2', name: 'Bob' },
      { id: 'u3', name: 'Carl' },
    ];
    const events: SportEvent[] = [
      {
        id: 'e1',
        title: 'Pondělí',
        date: '2026-03-20',
        time: '18:00',
        location: 'Hala',
        totalCost: 900,
        accountNumber: '123/0100',
        participants: [
          { userId: 'u1', name: 'Alice', status: 'joined', hasPaid: false },
          { userId: 'u2', name: 'Bob', status: 'joined', hasPaid: false },
          { userId: 'u3', name: 'Carl', status: 'joined', hasPaid: true },
        ],
      },
      {
        id: 'e2',
        title: 'Středa',
        date: '2026-03-25',
        time: '18:00',
        location: 'Hala',
        totalCost: 400,
        accountNumber: '123/0100',
        participants: [
          { userId: 'u2', name: 'Bob', status: 'joined', hasPaid: false },
          { userId: 'u3', name: 'Carl', status: 'joined', hasPaid: true },
        ],
      },
      {
        id: 'e-future',
        title: 'Budoucí',
        date: '2026-04-05',
        time: '18:00',
        location: 'Hala',
        totalCost: 600,
        accountNumber: '123/0100',
        participants: [
          { userId: 'u1', name: 'Alice', status: 'joined', hasPaid: false },
        ],
      },
    ];

    const summary = computeTeamUnpaidSummary(events, allUsers);
    expect(summary).toHaveLength(2);
    expect(summary[0].userId).toBe('u2');
    expect(summary[0].totalAmount).toBe(500); // 300 + 200
    expect(summary[0].unpaidCount).toBe(2);
    expect(summary[1].userId).toBe('u1');
    expect(summary[1].totalAmount).toBe(300);
    expect(summary[1].unpaidCount).toBe(1);
  });
});
