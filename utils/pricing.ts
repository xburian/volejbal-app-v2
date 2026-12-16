import { SportEvent, SportConfig, User } from '../types';

export interface EventPricing {
  effectiveTotalCost: number;
  regularCostPerPerson: number;
  multisportCostPerPerson: number;
  totalDiscount: number;
  multisportCount: number;
  totalHeadcount: number;
}

/**
 * Count joined registered participants plus joined guests ("+1" / host).
 */
export function getJoinedHeadcount(event: SportEvent): number {
  const joinedParticipants = (event.participants || []).filter(p => p.status === 'joined').length;
  const joinedGuests = (event.guests || []).filter(g => g.status === 'joined').length;
  return joinedParticipants + joinedGuests;
}

/**
 * Unified pricing engine for events, supporting joined guests and MultiSport discounts.
 * Snapshot fields on `event` (`multisportDiscount`, `multisportMode`) take precedence over
 * `sportConfig` so historical events are unaffected by later config changes.
 */
export function calculateEventPricing(
  event: SportEvent,
  allUsers: User[] = [],
  sportConfig?: SportConfig,
): EventPricing {
  const joinedParticipants = (event.participants || []).filter(p => p.status === 'joined');
  const joinedGuests = (event.guests || []).filter(g => g.status === 'joined');
  const totalHeadcount = joinedParticipants.length + joinedGuests.length;
  const totalCost = Math.max(0, Number(event.totalCost) || 0);

  const userMap = new Map(allUsers.map(u => [u.id, u]));
  const multisportCount = joinedParticipants.filter(
    p => userMap.get(p.userId)?.hasMultisportCard === true,
  ).length;

  const rawDiscount = event.multisportDiscount ?? sportConfig?.multisportDiscount ?? 0;
  const discountPerCard = Math.max(0, Number(rawDiscount) || 0);
  const mode: 'pool' | 'holder' =
    (event.multisportMode ?? sportConfig?.multisportMode) === 'holder' ? 'holder' : 'pool';

  if (totalCost === 0 || totalHeadcount === 0) {
    return {
      effectiveTotalCost: totalHeadcount === 0 ? totalCost : 0,
      regularCostPerPerson: 0,
      multisportCostPerPerson: 0,
      totalDiscount: 0,
      multisportCount,
      totalHeadcount,
    };
  }

  if (discountPerCard === 0 || multisportCount === 0) {
    const share = Math.ceil(totalCost / totalHeadcount);
    return {
      effectiveTotalCost: totalCost,
      regularCostPerPerson: share,
      multisportCostPerPerson: share,
      totalDiscount: 0,
      multisportCount,
      totalHeadcount,
    };
  }

  if (mode === 'pool') {
    const totalDiscount = Math.min(totalCost, multisportCount * discountPerCard);
    const effectiveTotalCost = Math.max(0, totalCost - totalDiscount);
    const perPerson = Math.max(0, Math.ceil(effectiveTotalCost / totalHeadcount));
    return {
      effectiveTotalCost,
      regularCostPerPerson: perPerson,
      multisportCostPerPerson: perPerson,
      totalDiscount,
      multisportCount,
      totalHeadcount,
    };
  }

  // mode === 'holder': cardholders receive the discount directly on their share
  const baseShare = totalCost / totalHeadcount;
  const regularCostPerPerson = Math.max(0, Math.ceil(baseShare));
  const multisportCostPerPerson = Math.max(0, Math.ceil(baseShare - discountPerCard));
  const effectivePerCardSaving = Math.min(regularCostPerPerson, discountPerCard);
  const totalDiscount = Math.min(totalCost, multisportCount * effectivePerCardSaving);
  const effectiveTotalCost = Math.max(0, totalCost - totalDiscount);

  return {
    effectiveTotalCost,
    regularCostPerPerson,
    multisportCostPerPerson,
    totalDiscount,
    multisportCount,
    totalHeadcount,
  };
}

/**
 * Return the payable share for a specific registered participant on an event.
 */
export function getParticipantShare(
  event: SportEvent,
  userId: string,
  allUsers: User[] = [],
  sportConfig?: SportConfig,
): number {
  const pricing = calculateEventPricing(event, allUsers, sportConfig);
  const user = allUsers.find(u => u.id === userId);
  return user?.hasMultisportCard ? pricing.multisportCostPerPerson : pricing.regularCostPerPerson;
}
