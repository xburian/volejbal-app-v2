import { Participant, SportConfig, TeamMember, TEAM_COLOR_NAMES } from '@/types.ts';

/** Pick two random distinct team color names using Fisher-Yates shuffle */
export const pickRandomTeamNames = (): [string, string] => {
  const pool = [...TEAM_COLOR_NAMES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return [pool[0], pool[1]];
};

/**
 * Incrementally update existing teams when participants join or leave.
 * - Removes team members who are no longer in the joined list.
 * - Adds new joined participants to the smaller team (respecting sportConfig.teamSize cap).
 * - Keeps existing assignments stable (no full re-shuffle).
 * Returns null if teams don't exist, there aren't enough players, or either team is empty.
 */
export const updateTeamsForParticipantChange = (
  currentTeams: [TeamMember[], TeamMember[]] | undefined,
  newJoined: Participant[],
  sportConfig: SportConfig,
): [TeamMember[], TeamMember[]] | null => {
  if (!currentTeams) return null;

  const joinedIds = new Set(newJoined.map(p => p.userId));

  // Remove players who left from their teams
  let team0 = currentTeams[0].filter(m => joinedIds.has(m.userId));
  let team1 = currentTeams[1].filter(m => joinedIds.has(m.userId));

  // Find newly joined players not yet assigned to any team
  const assignedIds = new Set([...team0, ...team1].map(m => m.userId));
  const newPlayers = newJoined.filter(p => !assignedIds.has(p.userId));

  const teamSize = sportConfig.teamSize;

  // Add each new player to the smaller team while respecting teamSize cap
  for (const p of newPlayers) {
    if (teamSize !== null && team0.length >= teamSize && team1.length >= teamSize) {
      break;
    }
    const member: TeamMember = { userId: p.userId, name: p.name, photoUrl: p.photoUrl };
    if (teamSize !== null) {
      if (team0.length < teamSize && (team0.length <= team1.length || team1.length >= teamSize)) {
        team0 = [...team0, member];
      } else if (team1.length < teamSize) {
        team1 = [...team1, member];
      }
    } else if (team0.length <= team1.length) {
      team0 = [...team0, member];
    } else {
      team1 = [...team1, member];
    }
  }

  // If not enough players for teams or either team became empty, clear them
  const minPlayers = teamSize !== null ? teamSize * 2 : 2;
  if (team0.length + team1.length < minPlayers) return null;
  if (team0.length === 0 || team1.length === 0) return null;

  return [team0, team1];
};

