import { useState } from 'react';
import { SportEvent, Participant, User, SportConfig, EventGuest } from '@/types.ts';
import * as storage from '@/services/storage.ts';
import { applyAttendanceChange, guestsToParticipants, sortWaitlistFifo } from '@/utils/attendance.ts';
import { getJoinedHeadcount } from '@/utils/pricing.ts';
import { updateTeamsForParticipantChange } from '../teamUtils';

interface UseParticipantsProps {
  event: SportEvent;
  currentUser: User;
  sportConfig: SportConfig;
  allUsers?: User[];
  onUpdate: (event: SportEvent) => void;
}

export function useParticipants({
  event,
  currentUser,
  sportConfig,
  allUsers = [],
  onUpdate,
}: UseParticipantsProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [isMarkingAllPaid, setIsMarkingAllPaid] = useState(false);
  const [savingUsers, setSavingUsers] = useState<Set<string>>(new Set());
  const [capacityError, setCapacityError] = useState<string | null>(null);

  const startSaving = (userId: string) => setSavingUsers(prev => new Set(prev).add(userId));
  const stopSaving = (userId: string) =>
    setSavingUsers(prev => {
      const next = new Set(prev);
      next.delete(userId);
      return next;
    });

  const currentUserParticipant = event.participants.find(p => p.userId === currentUser.id);
  const isCurrentUserJoined = currentUserParticipant?.status === 'joined';

  const refreshEventData = async () => {
    setIsLoading(true);
    const allEvents = await storage.getEvents();
    const refreshed = allEvents.find(e => e.id === event.id);
    if (refreshed) {
      onUpdate(refreshed);
    }
    setIsLoading(false);
  };

  const handleStatusChange = async (userId: string, status: Participant['status']) => {
    const targetUser =
      allUsers.find(u => u.id === userId) ||
      event.participants.find(p => p.userId === userId) ||
      (userId === currentUser.id ? currentUser : { id: userId, name: 'Hráč' });

    const targetUserObj: Pick<User, 'id' | 'name' | 'photoUrl'> = {
      id: userId,
      name: targetUser.name,
      photoUrl: targetUser.photoUrl,
    };

    const result = applyAttendanceChange({
      event,
      userId,
      targetUser: targetUserObj,
      status,
      sportConfig,
    });

    if (result.wasWaitlisted) {
      setCapacityError(`Kapacita ${sportConfig.maxPlayers} hráčů je plná — zařazeni do čekací listiny.`);
      setTimeout(() => setCapacityError(null), 3000);
    } else {
      setCapacityError(null);
    }

    const prevEvent = event;
    onUpdate(result.updatedEvent);
    startSaving(userId);

    try {
      const extra: { waitlistedAt?: number; promotedAt?: number | null } = {};
      if (result.waitlistedAt !== undefined) extra.waitlistedAt = result.waitlistedAt;
      if (result.effectiveStatus === 'declined' || result.effectiveStatus === 'maybe') {
        extra.promotedAt = null;
      }

      await storage.updateAttendance(
        event.id,
        userId,
        result.effectiveStatus,
        undefined,
        Object.keys(extra).length > 0 ? extra : undefined,
      );

      if (result.promotedParticipant) {
        await storage
          .updateAttendance(
            event.id,
            result.promotedParticipant.userId,
            'joined',
            undefined,
            { promotedAt: result.promotedParticipant.promotedAt },
          )
          .catch(() => {});
      }

      const allEvents = await storage.getEvents();
      const refreshed = allEvents.find(e => e.id === event.id);
      if (refreshed) onUpdate(refreshed);
    } catch {
      onUpdate(prevEvent);
    } finally {
      stopSaving(userId);
    }
  };

  const handlePaymentToggle = async (userId: string, currentStatus: boolean) => {
    const participant = event.participants.find(p => p.userId === userId);
    if (!participant) return;

    const prevParticipants = event.participants;
    const optimisticParticipants = prevParticipants.map(p =>
      p.userId === userId ? { ...p, hasPaid: !currentStatus } : p,
    );
    onUpdate({ ...event, participants: optimisticParticipants });
    startSaving(userId);

    try {
      await storage.updateAttendance(event.id, userId, participant.status, !currentStatus);
    } catch {
      onUpdate({ ...event, participants: prevParticipants });
    } finally {
      stopSaving(userId);
    }
  };

  const handleMarkAllPaid = async () => {
    const unpaidJoined = event.participants.filter(p => p.status === 'joined' && !p.hasPaid);
    const unpaidGuests = (event.guests || []).filter(g => g.status === 'joined' && !g.hasPaid);
    if (unpaidJoined.length === 0 && unpaidGuests.length === 0) return;

    const unpaidIds = unpaidJoined.map(p => p.userId);
    const unpaidSet = new Set(unpaidIds);
    const prevEvent = event;
    const optimisticParticipants = event.participants.map(p =>
      p.status === 'joined' && unpaidSet.has(p.userId) ? { ...p, hasPaid: true } : p,
    );
    const optimisticGuests = unpaidGuests.length > 0
      ? (event.guests || []).map(g => (g.status === 'joined' ? { ...g, hasPaid: true } : g))
      : event.guests;

    onUpdate({
      ...event,
      participants: optimisticParticipants,
      ...(optimisticGuests !== undefined ? { guests: optimisticGuests } : {}),
    });
    setIsMarkingAllPaid(true);
    setSavingUsers(prev => {
      const next = new Set(prev);
      unpaidIds.forEach(id => next.add(id));
      return next;
    });

    try {
      if (unpaidIds.length > 0) {
        await storage.markAllParticipantsPaid(event.id, unpaidIds);
      }
      if (unpaidGuests.length > 0) {
        await storage.updateEvent({
          ...event,
          participants: optimisticParticipants,
          guests: optimisticGuests,
        });
      }
    } catch {
      onUpdate(prevEvent);
    } finally {
      setIsMarkingAllPaid(false);
      setSavingUsers(prev => {
        const next = new Set(prev);
        unpaidIds.forEach(id => next.delete(id));
        return next;
      });
    }
  };

  const handleAddGuest = async (rawName: string) => {
    const name = rawName.trim();
    if (!name) return;

    const currentHeadcount = getJoinedHeadcount(event);
    const status: EventGuest['status'] =
      currentHeadcount >= sportConfig.maxPlayers ? 'waitlist' : 'joined';

    const guestId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? `guest_${crypto.randomUUID()}`
        : `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    const newGuest: EventGuest = {
      id: guestId,
      name,
      invitedByUserId: currentUser.id,
      invitedByName: currentUser.name,
      status,
      hasPaid: false,
      createdAt: Date.now(),
    };

    const nextGuests = [...(event.guests || []), newGuest];
    const combinedJoined = [
      ...event.participants.filter(p => p.status === 'joined'),
      ...guestsToParticipants(nextGuests),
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

    onUpdate({ ...event, guests: nextGuests, ...teamUpdates });
  };

  const handleRemoveGuest = async (guestId: string) => {
    const prevGuests = event.guests || [];
    const targetGuest = prevGuests.find(g => g.id === guestId);
    if (!targetGuest) return;

    let nextGuests = prevGuests.filter(g => g.id !== guestId);
    let nextParticipants = event.participants;

    // Auto-promote FIFO waitlisted player if a joined guest freed a spot
    if (targetGuest.status === 'joined') {
      const headcountAfter = getJoinedHeadcount({ ...event, guests: nextGuests });
      if (headcountAfter < sportConfig.maxPlayers) {
        const waitlisted = sortWaitlistFifo(nextParticipants);
        if (waitlisted.length > 0) {
          const promotedAt = Date.now();
          const candidate = waitlisted[0];
          nextParticipants = nextParticipants.map(p =>
            p.userId === candidate.userId
              ? { ...p, status: 'joined' as const, firstJoinedAt: p.firstJoinedAt ?? promotedAt, promotedAt, waitlistedAt: undefined }
              : p,
          );
          storage.updateAttendance(event.id, candidate.userId, 'joined', undefined, { promotedAt }).catch(() => {});
        } else {
          // Promote first waitlisted guest if any
          const firstWaitGuest = nextGuests.find(g => g.status === 'waitlist');
          if (firstWaitGuest) {
            nextGuests = nextGuests.map(g =>
              g.id === firstWaitGuest.id ? { ...g, status: 'joined' as const } : g,
            );
          }
        }
      }
    }

    const combinedJoined = [
      ...nextParticipants.filter(p => p.status === 'joined'),
      ...guestsToParticipants(nextGuests),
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

    onUpdate({
      ...event,
      participants: nextParticipants,
      guests: nextGuests,
      ...teamUpdates,
    });
  };

  const handleToggleGuestPaid = (guestId: string) => {
    const prevGuests = event.guests || [];
    const nextGuests = prevGuests.map(g =>
      g.id === guestId ? { ...g, hasPaid: !g.hasPaid } : g,
    );
    onUpdate({ ...event, guests: nextGuests });
  };

  return {
    isLoading,
    isMarkingAllPaid,
    savingUsers,
    capacityError,
    currentUserParticipant,
    isCurrentUserJoined,
    refreshEventData,
    handleStatusChange,
    handlePaymentToggle,
    handleMarkAllPaid,
    handleAddGuest,
    handleRemoveGuest,
    handleToggleGuestPaid,
  };
}

export type ParticipantsState = ReturnType<typeof useParticipants>;
