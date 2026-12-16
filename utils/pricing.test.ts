import { describe, it, expect } from 'vitest';
import { calculateEventPricing, getParticipantShare, getJoinedHeadcount } from './pricing';
import { SportEvent, SportConfig, User } from '../types';

const makeEvent = (overrides: Partial<SportEvent> = {}): SportEvent => ({
  id: 'e1',
  title: 'Volejbal',
  date: '2026-05-10',
  time: '18:00',
  location: 'Hala',
  totalCost: 1000,
  accountNumber: '123/0100',
  sportType: 'volejbal',
  participants: [
    { userId: 'u1', name: 'Alice', status: 'joined', hasPaid: false },
    { userId: 'u2', name: 'Bob', status: 'joined', hasPaid: false },
    { userId: 'u3', name: 'Carl', status: 'joined', hasPaid: false },
    { userId: 'u4', name: 'Dana', status: 'joined', hasPaid: false },
  ],
  ...overrides,
});

const users: User[] = [
  { id: 'u1', name: 'Alice', hasMultisportCard: true },
  { id: 'u2', name: 'Bob', hasMultisportCard: false },
  { id: 'u3', name: 'Carl', hasMultisportCard: false },
  { id: 'u4', name: 'Dana', hasMultisportCard: false },
];

describe('pricing engine', () => {
  it('computes equal split when discount is 0', () => {
    const res = calculateEventPricing(makeEvent(), users);
    expect(res).toEqual({
      effectiveTotalCost: 1000,
      regularCostPerPerson: 250,
      multisportCostPerPerson: 250,
      totalDiscount: 0,
      multisportCount: 1,
      totalHeadcount: 4,
    });
  });

  it('applies pool mode discount across all joined players', () => {
    const event = makeEvent({ multisportDiscount: 100, multisportMode: 'pool' });
    const res = calculateEventPricing(event, users);
    expect(res).toEqual({
      effectiveTotalCost: 900,
      regularCostPerPerson: 225,
      multisportCostPerPerson: 225,
      totalDiscount: 100,
      multisportCount: 1,
      totalHeadcount: 4,
    });
  });

  it('applies holder mode discount only to MultiSport cardholders', () => {
    const event = makeEvent({ multisportDiscount: 100, multisportMode: 'holder' });
    const res = calculateEventPricing(event, users);
    expect(res).toEqual({
      effectiveTotalCost: 900,
      regularCostPerPerson: 250,
      multisportCostPerPerson: 150,
      totalDiscount: 100,
      multisportCount: 1,
      totalHeadcount: 4,
    });
    expect(getParticipantShare(event, 'u1', users)).toBe(150);
    expect(getParticipantShare(event, 'u2', users)).toBe(250);
  });

  it('clamps discounts and costs to >= 0 when discount exceeds total cost', () => {
    const allMsUsers: User[] = users.map(u => ({ ...u, hasMultisportCard: true }));
    const event = makeEvent({ totalCost: 300, multisportDiscount: 200, multisportMode: 'pool' });
    const res = calculateEventPricing(event, allMsUsers);
    expect(res.effectiveTotalCost).toBe(0);
    expect(res.totalDiscount).toBe(300);
    expect(res.regularCostPerPerson).toBe(0);
    expect(res.multisportCostPerPerson).toBe(0);
  });

  it('clamps holder share to >= 0 when discount exceeds individual share', () => {
    const event = makeEvent({ totalCost: 400, multisportDiscount: 250, multisportMode: 'holder' });
    const res = calculateEventPricing(event, users);
    expect(res.regularCostPerPerson).toBe(100);
    expect(res.multisportCostPerPerson).toBe(0);
    expect(res.totalDiscount).toBe(100);
    expect(res.effectiveTotalCost).toBe(300);
  });

  it('includes joined guests in headcount and excludes waitlist/maybe/declined', () => {
    const event = makeEvent({
      totalCost: 1000,
      participants: [
        { userId: 'u1', name: 'Alice', status: 'joined', hasPaid: false },
        { userId: 'u2', name: 'Bob', status: 'maybe', hasPaid: false },
        { userId: 'u3', name: 'Carl', status: 'waitlist', hasPaid: false },
        { userId: 'u4', name: 'Dana', status: 'declined', hasPaid: false },
      ],
      guests: [
        { id: 'guest_1', name: 'Honza +1', invitedByUserId: 'u1', invitedByName: 'Alice', status: 'joined', hasPaid: false, createdAt: 100 },
        { id: 'guest_2', name: 'Pepa +1', invitedByUserId: 'u1', invitedByName: 'Alice', status: 'waitlist', hasPaid: false, createdAt: 101 },
      ],
    });
    expect(getJoinedHeadcount(event)).toBe(2);
    const res = calculateEventPricing(event, users);
    expect(res.totalHeadcount).toBe(2);
    expect(res.regularCostPerPerson).toBe(500);
  });

  it('prefers event snapshot over sportConfig so historical debts do not change', () => {
    const event = makeEvent({ multisportDiscount: 50, multisportMode: 'holder' });
    const config: SportConfig = {
      type: 'volejbal',
      label: 'Volejbal',
      maxPlayers: 12,
      defaultCost: 1000,
      defaultLocation: 'Hala',
      teamSize: null,
      multisportDiscount: 200,
      multisportMode: 'pool',
    };
    const res = calculateEventPricing(event, users, config);
    expect(res.totalDiscount).toBe(50);
    expect(res.regularCostPerPerson).toBe(250);
    expect(res.multisportCostPerPerson).toBe(200);
  });

  it('handles 0 joined participants gracefully', () => {
    const event = makeEvent({ participants: [], totalCost: 800 });
    const res = calculateEventPricing(event, users);
    expect(res.totalHeadcount).toBe(0);
    expect(res.regularCostPerPerson).toBe(0);
    expect(res.multisportCostPerPerson).toBe(0);
    expect(res.effectiveTotalCost).toBe(800);
  });
});
