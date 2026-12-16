import { SportEvent, Participant, User, SportConfig, EventGuest } from '../types';
import { getJoinedHeadcount } from './pricing';
import { updateTeamsForParticipantChange } from '../components/EventDetail/teamUtils';

export function guestsToParticipants(guests: EventGuest[] = []): Participant[] {
  return guests
    .filter(g => g.status === 'joined')
    .map(g => ({
      userId: g.id,
      name: `${g.name} (Host)`,
      status: 'joined' as const,
      hasPaid: g.hasPaid,
    }));
}

/**
 * Sort waitlisted participants in true FIFO order by `waitlistedAt` ascending,
 * falling back to original array order when timestamps are missing or equal.
 */
export function sortWaitlistFifo(participants: Participant[]): Participant[] {
  return participants
    .map((p, idx) => ({ p, idx }))
    .filter(({ p }) => p.status === 'waitlist')
    .sort((a, b) => {
      const ta = a.p.waitlistedAt ?? Number.MAX_SAFE_INTEGER;
      const tb = b.p.waitlistedAt ?? Number.MAX_SAFE_INTEGER;
      if (ta !== tb) return ta - tb;
      return a.idx - b.idx;
    })
    .map(({ p }) => p);
}

export interface AttendanceChangeInput {
  event: SportEvent;
  userId: string;
  targetUser: Pick<User, 'id' | 'name' | 'photoUrl'>;
  status: Participant['status'];
  sportConfig: SportConfig;
  now?: number;
}

export interface AttendanceChangeResult {
  updatedEvent: SportEvent;
  effectiveStatus: Participant['status'];
  wasWaitlisted: boolean;
  promotedParticipant: Participant | null;
  waitlistedAt?: number;
}

/**
 * Pure state transition for RSVP changes (used identically by EventCard quick-RSVP and EventDetail).
 */
export function applyAttendanceChange({
  event,
  userId,
  targetUser,
  status,
  sportConfig,
  now = Date.now(),
}: AttendanceChangeInput): AttendanceChangeResult {
  const prevParticipants = event.participants || [];
  const existing = prevParticipants.find(p => p.userId === userId);

  let effectiveStatus: Participant['status'] = status;
  let wasWaitlisted = false;

  if (status === 'joined') {
    const isAlreadyJoined = existing?.status === 'joined';
    const currentHeadcount = getJoinedHeadcount(event);
    if (!isAlreadyJoined && currentHeadcount >= sportConfig.maxPlayers) {
      effectiveStatus = 'waitlist';
      wasWaitlisted = true;
    }
  }

  const nextWaitlistedAt =
    effectiveStatus === 'waitlist' ? (existing?.waitlistedAt ?? now) : undefined;

  let nextParticipants: Participant[];
  if (existing) {
    nextParticipants = prevParticipants.map(p =>
      p.userId === userId
        ? {
            ...p,
            name: targetUser.name || p.name,
            photoUrl: targetUser.photoUrl ?? p.photoUrl,
            status: effectiveStatus,
            firstJoinedAt:
              effectiveStatus === 'joined' ? (p.firstJoinedAt ?? now) : p.firstJoinedAt,
            waitlistedAt: nextWaitlistedAt,
            promotedAt:
              effectiveStatus === 'declined' || effectiveStatus === 'maybe'
                ? undefined
                : p.promotedAt,
          }
        : p,
    );
  } else {
    nextParticipants = [
      ...prevParticipants,
      {
        userId,
        name: targetUser.name,
        photoUrl: targetUser.photoUrl,
        status: effectiveStatus,
        hasPaid: false,
        ...(effectiveStatus === 'joined' ? { firstJoinedAt: now } : {}),
        ...(nextWaitlistedAt !== undefined ? { waitlistedAt: nextWaitlistedAt } : {}),
      },
    ];
  }

  // True FIFO auto-promotion when a joined participant leaves or switches to maybe
  let promotedParticipant: Participant | null = null;
  if ((effectiveStatus === 'declined' || effectiveStatus === 'maybe') && existing?.status === 'joined') {
    const headcountAfterLeave = getJoinedHeadcount({ ...event, participants: nextParticipants });
    if (headcountAfterLeave < sportConfig.maxPlayers) {
      const waitlistedQueue = sortWaitlistFifo(nextParticipants);
      if (waitlistedQueue.length > 0) {
        const candidate = waitlistedQueue[0];
        const promoted: Participant = {
          ...candidate,
          status: 'joined',
          firstJoinedAt: candidate.firstJoinedAt ?? now,
          promotedAt: now,
          waitlistedAt: undefined,
        };
        promotedParticipant = promoted;
        nextParticipants = nextParticipants.map(p =>
          p.userId === promoted.userId ? promoted : p,
        );
      }
    }
  }

  const combinedJoined: Participant[] = [
    ...nextParticipants.filter(p => p.status === 'joined'),
    ...guestsToParticipants(event.guests),
  ];

  const teamUpdates: Partial<SportEvent> = {};
  if (event.teams) {
    const updatedTeams = updateTeamsForParticipantChange(event.teams, combinedJoined, sportConfig);
    if (updatedTeams === null) {
      teamUpdates.teams = undefined;
      teamUpdates.teamNames = undefined;
      teamUpdates.winningTeam = undefined;
    } else {
      teamUpdates.teams = updatedTeams;
    }
  }

  return {
    updatedEvent: {
      ...event,
      participants: nextParticipants,
      ...teamUpdates,
    },
    effectiveStatus,
    wasWaitlisted,
    promotedParticipant,
    waitlistedAt: nextWaitlistedAt,
  };
}
