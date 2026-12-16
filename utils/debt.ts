import { SportEvent, DebtItem, User, BankAccount, SportConfig, resolveSportConfig } from '../types';
import { differenceInCalendarDays } from 'date-fns';
import { convertToCZIBAN } from './iban';
import { calculateEventPricing, getParticipantShare } from './pricing';

export interface GroupedAccountDebt {
  accountKey: string;
  accountNumber: string;
  ownerName: string;
  iban: string | null;
  totalAmount: number;
  eventIds: string[];
  debts: DebtItem[];
  spaydString: string | null;
}

export interface PlayerUnpaidDebtItem {
  event: SportEvent;
  amount: number;
  daysOverdue: number;
}

export interface TeamUnpaidPlayerSummary {
  userId: string;
  name: string;
  photoUrl?: string;
  totalAmount: number;
  unpaidCount: number;
  items: PlayerUnpaidDebtItem[];
}

/**
 * Strip diacritics and non-ASCII characters (and SPAYD `*` delimiter) for SPAYD MSG field.
 */
export function stripDiacriticsAscii(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\*/g, ' ')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Build a Czech SPAYD QR string with ASCII/diacritics-stripped MSG <= 60 chars.
 */
export function buildSpaydString(
  accountNumber: string,
  amount: number,
  message: string,
): string | null {
  const iban = convertToCZIBAN(accountNumber);
  if (!iban || amount <= 0) return null;
  const cleanMsg = stripDiacriticsAscii(message).slice(0, 60);
  const formattedAmount = Number.isInteger(amount) ? `${amount}.00` : amount.toFixed(2);
  return `SPD*1.0*ACC:${iban}*AM:${formattedAmount}*CC:CZK*MSG:${cleanMsg}`;
}

/**
 * Calculate unpaid debts for a given user across all events.
 * Uses unified pricing engine (guests + MultiSport snapshot/config).
 */
export function calculateDebts(
  events: SportEvent[],
  currentUser: User,
  allUsers: User[] = [],
  sportConfigs: SportConfig[] = [],
): DebtItem[] {
  const today = new Date();
  const debts: DebtItem[] = [];
  const effectiveUsers = allUsers.some(u => u.id === currentUser.id)
    ? allUsers
    : [...allUsers, currentUser];

  events.forEach(event => {
    const eventDate = new Date(event.date);
    const diff = differenceInCalendarDays(today, eventDate);

    // Not overdue yet (event is today or in the future, or only 1 day ago)
    if (diff <= 1) return;

    const myParticipation = event.participants.find(p => p.userId === currentUser.id);

    // Only count if user joined AND has NOT paid
    if (!myParticipation || myParticipation.status !== 'joined' || myParticipation.hasPaid) return;

    const sportConfig = resolveSportConfig(event.sportType, sportConfigs);
    const amount = getParticipantShare(event, currentUser.id, effectiveUsers, sportConfig);
    if (amount <= 0) return;

    debts.push({ event, amount, daysOverdue: diff });
  });

  return debts;
}

/**
 * Group a user's debts by effective recipient bank account and generate a combined SPAYD QR per account.
 */
export function groupDebtsByAccount(
  debts: DebtItem[],
  bankAccounts: BankAccount[] = [],
): GroupedAccountDebt[] {
  const groups = new Map<string, {
    accountNumber: string;
    ownerName: string;
    debts: DebtItem[];
  }>();

  for (const debt of debts) {
    const selectedAccount = debt.event.selectedBankAccountId
      ? bankAccounts.find(a => a.id === debt.event.selectedBankAccountId)
      : bankAccounts.find(a => a.accountNumber === debt.event.accountNumber);

    const accountNumber = (selectedAccount?.accountNumber || debt.event.accountNumber || '').trim();
    const ownerName = selectedAccount?.ownerName || '';
    const key = accountNumber ? accountNumber.replace(/\s+/g, '') : '__no_account__';

    if (!groups.has(key)) {
      groups.set(key, { accountNumber, ownerName, debts: [] });
    }
    const existing = groups.get(key)!;
    if (!existing.ownerName && ownerName) {
      existing.ownerName = ownerName;
    }
    existing.debts.push(debt);
  }

  return Array.from(groups.entries()).map(([accountKey, group]) => {
    const totalAmount = group.debts.reduce((sum, d) => sum + d.amount, 0);
    const eventIds = group.debts.map(d => d.event.id);
    const iban = group.accountNumber ? convertToCZIBAN(group.accountNumber) : null;

    const datesPart = group.debts
      .map(d => {
        const parts = d.event.date.split('-');
        return parts.length === 3 ? `${Number(parts[2])}.${Number(parts[1])}.` : d.event.date;
      })
      .join(',');
    const rawMsg = `Dluh ${group.debts.length}x (${datesPart})`;
    const spaydString = group.accountNumber
      ? buildSpaydString(group.accountNumber, totalAmount, rawMsg)
      : null;

    return {
      accountKey,
      accountNumber: group.accountNumber,
      ownerName: group.ownerName,
      iban,
      totalAmount,
      eventIds,
      debts: group.debts,
      spaydString,
    };
  });
}

/**
 * Compute per-player unpaid summary across all past events for organizer debt collection.
 */
export function computeTeamUnpaidSummary(
  events: SportEvent[],
  allUsers: User[],
  sportConfigs: SportConfig[] = [],
): TeamUnpaidPlayerSummary[] {
  const today = new Date();
  const userMap = new Map(allUsers.map(u => [u.id, u]));
  const summaryMap = new Map<string, TeamUnpaidPlayerSummary>();

  for (const event of events) {
    const diff = differenceInCalendarDays(today, new Date(event.date + 'T00:00:00'));
    if (diff < 1) continue; // Only past events (before today)

    const sportConfig = resolveSportConfig(event.sportType, sportConfigs);
    const pricing = calculateEventPricing(event, allUsers, sportConfig);
    if (pricing.totalHeadcount === 0) continue;

    for (const p of event.participants || []) {
      if (p.status !== 'joined' || p.hasPaid) continue;
      const user = userMap.get(p.userId);
      const amount = user?.hasMultisportCard
        ? pricing.multisportCostPerPerson
        : pricing.regularCostPerPerson;
      if (amount <= 0) continue;

      if (!summaryMap.has(p.userId)) {
        summaryMap.set(p.userId, {
          userId: p.userId,
          name: user?.name || p.name,
          photoUrl: user?.photoUrl ?? p.photoUrl,
          totalAmount: 0,
          unpaidCount: 0,
          items: [],
        });
      }

      const entry = summaryMap.get(p.userId)!;
      entry.totalAmount += amount;
      entry.unpaidCount += 1;
      entry.items.push({ event, amount, daysOverdue: diff });
    }
  }

  return Array.from(summaryMap.values())
    .map(entry => ({
      ...entry,
      items: entry.items.sort((a, b) => b.daysOverdue - a.daysOverdue),
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount || a.name.localeCompare(b.name, 'cs'));
}
