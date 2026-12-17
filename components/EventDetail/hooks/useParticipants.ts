import { useState } from 'react';
import { SportEvent, Participant, User, SportConfig } from '@/types.ts';
import * as storage from '@/services/storage.ts';
import { updateTeamsForParticipantChange } from '../teamUtils';

interface UseParticipantsProps {
  event: SportEvent;
  currentUser: User;
  sportConfig: SportConfig;
  onUpdate: (event: SportEvent) => void;
  onLocalUpdate?: (event: SportEvent) => void;
}

export function useParticipants({ event, currentUser, sportConfig, onUpdate, onLocalUpdate }: UseParticipantsProps) {
  const applyLocalUpdate = onLocalUpdate ?? onUpdate;
  const [isLoading, setIsLoading] = useState(false);
  const [isMarkingAllPaid, setIsMarkingAllPaid] = useState(false);
  const [savingUsers, setSavingUsers] = useState<Set<string>>(new Set());
  const [capacityError, setCapacityError] = useState<string | null>(null);

  const startSaving = (userId: string) => setSavingUsers(prev => new Set(prev).add(userId));
  const stopSaving = (userId: string) => setSavingUsers(prev => { const next = new Set(prev); next.delete(userId); return next; });

  const currentUserParticipant = event.participants.find(p => p.userId === currentUser.id);
  const isCurrentUserJoined = currentUserParticipant?.status === 'joined';

  const refreshEventData = async () => {
    setIsLoading(true);
    try {
      const allEvents = await storage.getEvents();
      const refreshed = allEvents.find(e => e.id === event.id);
      if (refreshed) {
        applyLocalUpdate(refreshed);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleStatusChange = async (userId: string, status: Participant['status']) => {
    setCapacityError(null);
    let effectiveStatus = status;
    if (status === 'joined') {
      const currentJoined = event.participants.filter(p => p.status === 'joined');
      const isAlreadyJoined = currentJoined.some(p => p.userId === userId);
      if (!isAlreadyJoined && currentJoined.length >= sportConfig.maxPlayers) {
        effectiveStatus = 'waitlist';
        setCapacityError(`Kapacita ${sportConfig.maxPlayers} hráčů je plná — zařazeni do čekací listiny.`);
        setTimeout(() => setCapacityError(null), 3000);
      }
    }

    const prevParticipants = event.participants;
    const existing = prevParticipants.find(p => p.userId === userId);

    let optimisticParticipants: Participant[];
    if (existing) {
      optimisticParticipants = prevParticipants.map(p =>
        p.userId === userId ? { ...p, status: effectiveStatus } : p
      );
    } else {
      optimisticParticipants = [
        ...prevParticipants,
        { userId, name: currentUser.name, photoUrl: currentUser.photoUrl, status: effectiveStatus, hasPaid: false },
      ];
    }

    // Auto-promote first waitlisted user when someone leaves/declines
    let promotedUserId: string | null = null;
    if ((status === 'declined' || status === 'maybe') && existing?.status === 'joined') {
      const waitlisted = optimisticParticipants.filter(p => p.status === 'waitlist');
      if (waitlisted.length > 0) {
        const promoted = waitlisted[0];
        promotedUserId = promoted.userId;
        optimisticParticipants = optimisticParticipants.map(p =>
          p.userId === promoted.userId ? { ...p, status: 'joined' as const } : p
        );
      }
    }

    // Update teams to reflect participant change
    const optimisticJoined = optimisticParticipants.filter(p => p.status === 'joined');
    const updatedTeams = updateTeamsForParticipantChange(event.teams, optimisticJoined, sportConfig);
    const teamUpdates: Partial<SportEvent> = {};
    if (event.teams) {
      if (updatedTeams === null) {
        teamUpdates.teams = undefined;
        teamUpdates.teamNames = undefined;
        teamUpdates.winningTeam = undefined;
      } else {
        teamUpdates.teams = updatedTeams;
      }
    }
    applyLocalUpdate({ ...event, participants: optimisticParticipants, ...teamUpdates });
    startSaving(userId);

    try {
      await storage.updateAttendance(event.id, userId, effectiveStatus);
      if (promotedUserId) {
        await storage.updateAttendance(event.id, promotedUserId, 'joined').catch(() => {});
      }
      const allEvents = await storage.getEvents();
      const refreshed = allEvents.find(e => e.id === event.id);
      if (refreshed) applyLocalUpdate(refreshed);
    } catch {
      applyLocalUpdate({ ...event, participants: prevParticipants });
    } finally {
      stopSaving(userId);
    }
  };

  const handlePaymentToggle = async (userId: string, currentStatus: boolean) => {
    const participant = event.participants.find(p => p.userId === userId);
    if (!participant) return;

    const prevParticipants = event.participants;
    const optimisticParticipants = prevParticipants.map(p =>
      p.userId === userId ? { ...p, hasPaid: !currentStatus } : p
    );
    applyLocalUpdate({ ...event, participants: optimisticParticipants });
    startSaving(userId);

    try {
      await storage.updateAttendance(event.id, userId, participant.status, !currentStatus);
    } catch {
      applyLocalUpdate({ ...event, participants: prevParticipants });
    } finally {
      stopSaving(userId);
    }
  };

  const handleMarkAllPaid = async () => {
    const unpaidJoined = event.participants.filter(p => p.status === 'joined' && !p.hasPaid);
    if (unpaidJoined.length === 0) return;

    const unpaidIds = unpaidJoined.map(p => p.userId);
    const unpaidSet = new Set(unpaidIds);
    const prevParticipants = event.participants;
    const optimisticParticipants = prevParticipants.map(p =>
      p.status === 'joined' && unpaidSet.has(p.userId) ? { ...p, hasPaid: true } : p
    );

    applyLocalUpdate({ ...event, participants: optimisticParticipants });
    setIsMarkingAllPaid(true);
    setSavingUsers(prev => {
      const next = new Set(prev);
      unpaidIds.forEach(id => next.add(id));
      return next;
    });

    try {
      await storage.markAllParticipantsPaid(event.id, unpaidIds);
    } catch {
      applyLocalUpdate({ ...event, participants: prevParticipants });
    } finally {
      setIsMarkingAllPaid(false);
      setSavingUsers(prev => {
        const next = new Set(prev);
        unpaidIds.forEach(id => next.delete(id));
        return next;
      });
    }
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
  };
}

export type ParticipantsState = ReturnType<typeof useParticipants>;

