import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as storage from './storage';
import { SportEvent } from '../types';

// Spy on fetch to guarantee tests never hit the real API
const fetchSpy = vi.spyOn(globalThis, 'fetch');

describe('Storage Service (localStorage)', () => {
  beforeEach(() => {
    localStorage.clear();
    fetchSpy.mockClear();
  });

  afterEach(() => {
    // Verify no API calls were made — all operations used localStorage
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  // ---- Users ----

  describe('Users', () => {
    it('creates and retrieves a user', async () => {
      const user = await storage.createUser('Alice');
      expect(user.name).toBe('Alice');
      expect(user.id).toBeDefined();

      const users = await storage.getUsers();
      expect(users).toHaveLength(1);
      expect(users[0]).toEqual(user);
    });

    it('creates a user with photo URL', async () => {
      const photoUrl = 'data:image/png;base64,abc123';
      const user = await storage.createUser('Bob', photoUrl);
      expect(user.photoUrl).toBe(photoUrl);

      const fetched = await storage.getUser(user.id);
      expect(fetched?.photoUrl).toBe(photoUrl);
    });

    it('getUser returns undefined for non-existent ID', async () => {
      const result = await storage.getUser('non-existent-id');
      expect(result).toBeUndefined();
    });

    it('throws error when creating duplicate user name', async () => {
      await storage.createUser('Alice');
      await expect(storage.createUser('Alice')).rejects.toThrow('Uživatel s tímto jménem již existuje.');
      // Case insensitive + trimmed
      await expect(storage.createUser('alice ')).rejects.toThrow();
      await expect(storage.createUser(' ALICE')).rejects.toThrow();
    });

    it('updates a user', async () => {
      const user = await storage.createUser('Alice');
      const updated = await storage.updateUser(user.id, { name: 'Alice Updated' });

      expect(updated.name).toBe('Alice Updated');
      expect(updated.id).toBe(user.id);

      const fetched = await storage.getUser(user.id);
      expect(fetched?.name).toBe('Alice Updated');
    });

    it('updates user photo URL', async () => {
      const user = await storage.createUser('Alice');
      expect(user.photoUrl).toBeUndefined();

      const updated = await storage.updateUser(user.id, { photoUrl: 'new-photo.jpg' });
      expect(updated.photoUrl).toBe('new-photo.jpg');
    });

    it('throws error when updating non-existent user', async () => {
      await expect(storage.updateUser('fake-id', { name: 'X' })).rejects.toThrow('Uživatel nenalezen.');
    });

    it('deletes a user', async () => {
      const user = await storage.createUser('ToDelete');
      expect(await storage.getUsers()).toHaveLength(1);

      await storage.deleteUser(user.id);
      expect(await storage.getUsers()).toHaveLength(0);
      expect(await storage.getUser(user.id)).toBeUndefined();
    });

    it('creates multiple users and retrieves all', async () => {
      await storage.createUser('User1');
      await storage.createUser('User2');
      await storage.createUser('User3');

      const users = await storage.getUsers();
      expect(users).toHaveLength(3);
      expect(users.map(u => u.name).sort()).toEqual(['User1', 'User2', 'User3']);
    });
  });

  // ---- Events ----

  describe('Events', () => {
    const makeEvent = (overrides: Partial<SportEvent> = {}): SportEvent => ({
      id: 'evt-' + Date.now() + Math.random(),
      title: 'Test Match',
      date: '2024-06-15',
      time: '18:00',
      location: 'Gym',
      totalCost: 200,
      accountNumber: '123456/0100',
      participants: [],
      ...overrides,
    });

    it('creates and retrieves an event', async () => {
      const events = await storage.createEvent(makeEvent({ id: 'evt-1', title: 'Match A' }));
      expect(events).toHaveLength(1);
      expect(events[0].title).toBe('Match A');
      expect(events[0].participants).toEqual([]);
    });

    it('creates multiple events', async () => {
      await storage.createEvent(makeEvent({ id: 'evt-1' }));
      const events = await storage.createEvent(makeEvent({ id: 'evt-2' }));
      expect(events).toHaveLength(2);
    });

    it('updates an event', async () => {
      await storage.createEvent(makeEvent({ id: 'evt-upd', title: 'Old Title', totalCost: 100 }));

      const updated = await storage.updateEvent(makeEvent({
        id: 'evt-upd',
        title: 'New Title',
        totalCost: 300,
      }));

      const evt = updated.find(e => e.id === 'evt-upd');
      expect(evt?.title).toBe('New Title');
      expect(evt?.totalCost).toBe(300);
    });

    it('preserves other event fields on update', async () => {
      await storage.createEvent(makeEvent({
        id: 'evt-merge',
        title: 'Original',
        location: 'Hall A',
        description: 'Important game',
      }));

      const updated = await storage.updateEvent(makeEvent({
        id: 'evt-merge',
        title: 'Updated',
        location: 'Hall A',
      }));

      const evt = updated.find(e => e.id === 'evt-merge');
      expect(evt?.title).toBe('Updated');
      expect(evt?.location).toBe('Hall A');
    });

    it('deletes an event', async () => {
      await storage.createEvent(makeEvent({ id: 'evt-keep' }));
      await storage.createEvent(makeEvent({ id: 'evt-del' }));

      const remaining = await storage.deleteEvent('evt-del');
      expect(remaining).toHaveLength(1);
      expect(remaining[0].id).toBe('evt-keep');
    });

    it('returns empty array when no events exist', async () => {
      const events = await storage.getEvents();
      expect(events).toEqual([]);
    });
  });

  // ---- Attendance ----

  describe('Attendance', () => {
    const createTestSetup = async () => {
      const user = await storage.createUser('Player');
      await storage.createEvent({
        id: 'evt-att',
        title: 'Game',
        date: '2024-01-01',
        time: '12:00',
        location: 'Loc',
        totalCost: 500,
        accountNumber: '',
        participants: [],
      });
      return user;
    };

    it('joins an event', async () => {
      const user = await createTestSetup();
      await storage.updateAttendance('evt-att', user.id, 'joined');

      const events = await storage.getEvents();
      const participant = events[0].participants.find(p => p.userId === user.id);
      expect(participant?.status).toBe('joined');
      expect(participant?.hasPaid).toBe(false);
      expect(participant?.name).toBe('Player');
    });

    it('declines an event', async () => {
      const user = await createTestSetup();
      await storage.updateAttendance('evt-att', user.id, 'declined');

      const events = await storage.getEvents();
      const participant = events[0].participants.find(p => p.userId === user.id);
      expect(participant?.status).toBe('declined');
    });

    it('sets maybe status', async () => {
      const user = await createTestSetup();
      await storage.updateAttendance('evt-att', user.id, 'maybe');

      const events = await storage.getEvents();
      const participant = events[0].participants.find(p => p.userId === user.id);
      expect(participant?.status).toBe('maybe');
    });

    it('transitions status: maybe → joined → declined', async () => {
      const user = await createTestSetup();

      await storage.updateAttendance('evt-att', user.id, 'maybe');
      let events = await storage.getEvents();
      expect(events[0].participants[0].status).toBe('maybe');

      await storage.updateAttendance('evt-att', user.id, 'joined');
      events = await storage.getEvents();
      expect(events[0].participants[0].status).toBe('joined');

      await storage.updateAttendance('evt-att', user.id, 'declined');
      events = await storage.getEvents();
      expect(events[0].participants[0].status).toBe('declined');
    });

    it('marks payment', async () => {
      const user = await createTestSetup();
      await storage.updateAttendance('evt-att', user.id, 'joined');

      // Initially unpaid
      let events = await storage.getEvents();
      expect(events[0].participants[0].hasPaid).toBe(false);

      // Mark as paid
      await storage.updateAttendance('evt-att', user.id, 'joined', true);
      events = await storage.getEvents();
      expect(events[0].participants[0].hasPaid).toBe(true);
    });

    it('supports multiple participants per event', async () => {
      const user1 = await storage.createUser('Player1');
      const user2 = await storage.createUser('Player2');
      const user3 = await storage.createUser('Player3');
      await storage.createEvent({
        id: 'evt-multi',
        title: 'Team Game',
        date: '2024-01-01',
        time: '12:00',
        location: 'Court',
        totalCost: 600,
        accountNumber: '',
        participants: [],
      });

      await storage.updateAttendance('evt-multi', user1.id, 'joined');
      await storage.updateAttendance('evt-multi', user2.id, 'declined');
      await storage.updateAttendance('evt-multi', user3.id, 'maybe');

      const events = await storage.getEvents();
      const evt = events.find(e => e.id === 'evt-multi')!;
      expect(evt.participants).toHaveLength(3);

      const p1 = evt.participants.find(p => p.userId === user1.id);
      const p2 = evt.participants.find(p => p.userId === user2.id);
      const p3 = evt.participants.find(p => p.userId === user3.id);
      expect(p1?.status).toBe('joined');
      expect(p2?.status).toBe('declined');
      expect(p3?.status).toBe('maybe');
    });

    it('hydrates participant names and photos from user data', async () => {
      const user = await storage.createUser('Alice', 'photo.jpg');
      await storage.createEvent({
        id: 'evt-hydrate',
        title: 'Game',
        date: '2024-01-01',
        time: '12:00',
        location: 'Loc',
        totalCost: 100,
        accountNumber: '',
        participants: [],
      });
      await storage.updateAttendance('evt-hydrate', user.id, 'joined');

      const events = await storage.getEvents();
      const participant = events[0].participants[0];
      expect(participant.name).toBe('Alice');
      expect(participant.photoUrl).toBe('photo.jpg');
    });

    it('shows "Neznámý" for attendance with deleted user', async () => {
      const user = await storage.createUser('Ghost');
      await storage.createEvent({
        id: 'evt-ghost',
        title: 'Game',
        date: '2024-01-01',
        time: '12:00',
        location: 'Loc',
        totalCost: 100,
        accountNumber: '',
        participants: [],
      });
      await storage.updateAttendance('evt-ghost', user.id, 'joined');

      // Manually remove user but keep attendance (simulating orphaned record)
      const users = JSON.parse(localStorage.getItem('volleyball_users_db_v1') || '[]');
      localStorage.setItem('volleyball_users_db_v1', JSON.stringify(users.filter((u: any) => u.id !== user.id)));

      const events = await storage.getEvents();
      const participant = events[0].participants[0];
      expect(participant.name).toBe('Neznámý');
    });
  });

  // ---- Cascade Deletes ----

  describe('Cascade deletes', () => {
    it('removes user attendance records when user is deleted', async () => {
      const user = await storage.createUser('ToDelete');
      const otherUser = await storage.createUser('Keeper');
      await storage.createEvent({
        id: 'evt-cascade',
        title: 'Game',
        date: '2024-01-01',
        time: '12:00',
        location: 'Loc',
        totalCost: 100,
        accountNumber: '',
        participants: [],
      });

      await storage.updateAttendance('evt-cascade', user.id, 'joined');
      await storage.updateAttendance('evt-cascade', otherUser.id, 'joined');

      // Verify both are participants
      let events = await storage.getEvents();
      expect(events[0].participants).toHaveLength(2);

      // Delete user
      await storage.deleteUser(user.id);

      // Verify only otherUser remains
      events = await storage.getEvents();
      expect(events[0].participants).toHaveLength(1);
      expect(events[0].participants[0].userId).toBe(otherUser.id);
      expect(await storage.getUser(user.id)).toBeUndefined();
    });

    it('removes event attendance records when event is deleted', async () => {
      const user = await storage.createUser('Player');
      await storage.createEvent({
        id: 'evt-to-delete',
        title: 'Game 1',
        date: '2024-01-01',
        time: '12:00',
        location: 'Loc',
        totalCost: 100,
        accountNumber: '',
        participants: [],
      });
      await storage.createEvent({
        id: 'evt-to-keep',
        title: 'Game 2',
        date: '2024-01-02',
        time: '12:00',
        location: 'Loc',
        totalCost: 100,
        accountNumber: '',
        participants: [],
      });

      await storage.updateAttendance('evt-to-delete', user.id, 'joined');
      await storage.updateAttendance('evt-to-keep', user.id, 'joined');

      // Delete event
      const remaining = await storage.deleteEvent('evt-to-delete');

      // Kept event still has attendance
      expect(remaining).toHaveLength(1);
      expect(remaining[0].id).toBe('evt-to-keep');
      expect(remaining[0].participants).toHaveLength(1);

      // Verify attendance for deleted event is gone from localStorage
      const allAttendance = JSON.parse(localStorage.getItem('volleyball_attendance_db_v1') || '[]');
      const orphaned = allAttendance.filter((a: any) => a.eventId === 'evt-to-delete');
      expect(orphaned).toHaveLength(0);
    });

    it('marks multiple participants as paid in localStorage via markAllParticipantsPaid', async () => {
      const u1 = await storage.createUser('Player 1');
      const u2 = await storage.createUser('Player 2');
      const u3 = await storage.createUser('Player 3');
      await storage.createEvent({
        id: 'evt-bulk-pay',
        title: 'Bulk Pay Game',
        date: '2024-01-03',
        time: '18:00',
        location: 'Hall',
        totalCost: 300,
        accountNumber: '',
        participants: [],
      });

      await storage.updateAttendance('evt-bulk-pay', u1.id, 'joined', false);
      await storage.updateAttendance('evt-bulk-pay', u2.id, 'joined', false);
      await storage.updateAttendance('evt-bulk-pay', u3.id, 'declined', false);

      await storage.markAllParticipantsPaid('evt-bulk-pay', [u1.id, u2.id]);

      const events = await storage.getEvents();
      const evt = events.find(e => e.id === 'evt-bulk-pay')!;
      expect(evt.participants.find(p => p.userId === u1.id)?.hasPaid).toBe(true);
      expect(evt.participants.find(p => p.userId === u2.id)?.hasPaid).toBe(true);
      expect(evt.participants.find(p => p.userId === u3.id)?.hasPaid).toBe(false);
    });
  });

  // ---- Sport Configs ----

  describe('Sport Configs', () => {
    it('returns default configs when none stored', async () => {
      const configs = await storage.getSportConfigs();
      expect(configs.length).toBeGreaterThan(0);
      expect(configs[0].type).toBe('volejbal');
      expect(configs[0].maxPlayers).toBe(12);
      expect(configs[0].minPlayers).toBe(6);
    });

    it('persists and retrieves updated configs and normalizes legacy minPlayers', async () => {
      localStorage.setItem('sport_configs_db_v1', JSON.stringify([
        { type: 'volejbal', label: 'Volejbal', maxPlayers: 10, defaultCost: 1000, defaultLocation: 'Hala', teamSize: null },
        { type: 'tenis', label: 'Tenis', maxPlayers: 4, defaultCost: 500, defaultLocation: 'Tenisový kurt', teamSize: 2 },
      ]));

      const configs = await storage.getSportConfigs();
      expect(configs.find(c => c.type === 'volejbal')?.minPlayers).toBe(6);
      expect(configs.find(c => c.type === 'tenis')?.minPlayers).toBe(2);

      const updated = configs.map(c =>
        c.type === 'tenis' ? { ...c, maxPlayers: 6, minPlayers: 4 } : c
      );
      await storage.updateSportConfigs(updated);

      const fetched = await storage.getSportConfigs();
      const tenis = fetched.find(c => c.type === 'tenis');
      expect(tenis?.maxPlayers).toBe(6);
      expect(tenis?.minPlayers).toBe(4);
    });
  });

  // ---- Teams & Auth Session ----

  describe('Teams & Auth Session', () => {
    it('sets session and retrieves tokens and current team', () => {
      const mockTeam = { id: 'team-abc', name: 'ABC Team', createdAt: '2026-01-01' };
      storage.setSession('test-access', 'test-refresh', mockTeam);

      expect(storage.getAccessToken()).toBe('test-access');
      expect(storage.getRefreshToken()).toBe('test-refresh');
      expect(storage.getCurrentTeam()).toEqual(mockTeam);
    });

    it('clears session and tokens', () => {
      const mockTeam = { id: 'team-abc', name: 'ABC Team', createdAt: '2026-01-01' };
      storage.setSession('test-access', 'test-refresh', mockTeam);
      storage.clearTeamSession();

      expect(storage.getAccessToken()).toBeNull();
      expect(storage.getRefreshToken()).toBeNull();
      expect(storage.getCurrentTeam()).toBeNull();
    });

    it('getTeams returns default team in local/test mode', async () => {
      const teams = await storage.getTeams();
      expect(teams.length).toBeGreaterThanOrEqual(1);
      expect(teams[0].name).toBe('nahravame-si');
    });

    it('loginTeam logs in and persists session in local/test mode', async () => {
      const res = await storage.loginTeam('team-nahravame-si', '1234');
      expect(res.accessToken).toBeDefined();
      expect(res.refreshToken).toBeDefined();
      expect(res.team.id).toBe('team-nahravame-si');
      expect(storage.getCurrentTeam()?.id).toBe('team-nahravame-si');
    });

    it('createTeam creates and persists a new team in local/test mode', async () => {
      const res = await storage.createTeam('Nový Tým Brno', 'heslo123');
      expect(res.team.name).toBe('Nový Tým Brno');
      expect(storage.getCurrentTeam()?.name).toBe('Nový Tým Brno');

      const allTeams = await storage.getTeams();
      expect(allTeams.some(t => t.name === 'Nový Tým Brno')).toBe(true);
    });
  });

  // ---- Backward Compat ----

  describe('Backward compatibility', () => {
    it('hydrates events without sportType with volejbal fallback', async () => {
      const rawEvents = [{
        id: 'evt-old',
        title: 'Legacy Game',
        date: '2024-01-01',
        time: '12:00',
        location: 'Old Hall',
        totalCost: 500,
        accountNumber: '',
      }];
      localStorage.setItem('volleyball_events_db_v1', JSON.stringify(rawEvents));

      const events = await storage.getEvents();
      expect(events[0].sportType).toBe('volejbal');
    });
  });

  // ---- Compacted Statistics ----

  describe('Compacted Statistics', () => {
    it('computes compacted stats locally when API is disabled', async () => {
      const user = await storage.createUser('Stat Player');
      await storage.createEvent({
        id: 'evt-stat-1',
        title: 'Past Game',
        date: '2024-01-01',
        time: '18:00',
        location: 'Hala',
        totalCost: 300,
        accountNumber: '',
        participants: [],
      });
      await storage.updateAttendance('evt-stat-1', user.id, 'joined');

      const stats = await storage.getCompactedStats();
      expect(stats.version).toBe(1);
      expect(stats.pastEventsCount).toBe(1);
      expect(stats.bySport.all.userStats[user.id]).toBeDefined();
      expect(stats.bySport.all.userStats[user.id].name).toBe('Stat Player');

      const recomputeResult = await storage.recomputeStats();
      expect(recomputeResult.success).toBe(true);
      expect(recomputeResult.stats.pastEventsCount).toBe(1);
    });
  });

  // ---- Photos, Bank Accounts, Issues & Edge Cases (localStorage) ----

  describe('Photos, Bank Accounts, Issues & Local Edge Cases', () => {
    it('uploads and deletes user photo in localStorage', async () => {
      const user = await storage.createUser('Foto');
      const url = await storage.uploadUserPhoto(user.id, 'data:image/png;base64,ABC');
      expect(url).toBe('data:image/png;base64,ABC');
      let users = await storage.getUsers();
      expect(users.find(u => u.id === user.id)?.photoUrl).toBe('data:image/png;base64,ABC');

      await storage.deleteUserPhoto(user.id);
      users = await storage.getUsers();
      expect(users.find(u => u.id === user.id)?.photoUrl).toBeUndefined();

      // Missing user should be a safe no-op
      expect(await storage.uploadUserPhoto('missing', 'data:image/png;base64,XYZ')).toBe('data:image/png;base64,XYZ');
      await expect(storage.deleteUserPhoto('missing')).resolves.toBeUndefined();
    });

    it('creates bank accounts, trims fields, and rejects duplicate userId', async () => {
      expect(await storage.getBankAccounts()).toEqual([]);
      const acc = await storage.createBankAccount('  Jan  ', '  123/0100  ', 'u1');
      expect(acc.ownerName).toBe('Jan');
      expect(acc.accountNumber).toBe('123/0100');
      expect(acc.userId).toBe('u1');
      expect(await storage.getBankAccounts()).toHaveLength(1);

      await expect(storage.createBankAccount('Jan 2', '999/0100', 'u1')).rejects.toThrow(
        'Již máte nastavený bankovní účet.'
      );
    });

    it('handles localStorage issues CRUD and throws on missing issue update', async () => {
      expect(await storage.getIssues()).toEqual([]);
      const created = await storage.createIssue({
        id: 'iss-1',
        title: 'Chyba',
        description: 'Popis',
        tag: 'bug',
        authorId: 'u1',
        authorName: 'Jan',
      });
      expect(created.status).toBe('todo');
      expect(await storage.getIssues()).toHaveLength(1);

      const updated = await storage.updateIssue('iss-1', { status: 'done', title: 'Hotovo' });
      expect(updated.status).toBe('done');
      expect(updated.title).toBe('Hotovo');

      await expect(storage.updateIssue('missing', { status: 'done' })).rejects.toThrow('Issue not found');

      await storage.deleteIssue('iss-1');
      expect(await storage.getIssues()).toEqual([]);
    });

    it('markAllParticipantsPaid creates joined+paid records for users without existing attendance', async () => {
      const u1 = await storage.createUser('Novy');
      await storage.createEvent({
        id: 'evt-new-paid',
        title: 'Paid Event',
        date: '2026-07-01',
        time: '18:00',
        location: 'Hala',
        totalCost: 200,
        accountNumber: '',
        participants: [],
      });
      await storage.markAllParticipantsPaid('evt-new-paid', [u1.id]);
      const events = await storage.getEvents();
      const p = events.find(e => e.id === 'evt-new-paid')!.participants.find(x => x.userId === u1.id);
      expect(p?.status).toBe('joined');
      expect(p?.hasPaid).toBe(true);
    });

    it('changeTeamPassword resolves in local mode and session getters handle malformed storage', async () => {
      await expect(storage.changeTeamPassword('old', 'new')).resolves.toBeUndefined();
      localStorage.setItem('current_team', '{broken-json');
      expect(storage.getCurrentTeam()).toBeNull();
      localStorage.setItem('team_access_token', 'ls-tok');
      localStorage.setItem('team_refresh_token', 'ls-ref');
      storage.setSession(null, null);
      expect(storage.getAccessToken()).toBeNull();
      expect(storage.getRefreshToken()).toBeNull();
      localStorage.setItem('team_access_token', 'ls-tok-only');
      expect(storage.getAccessToken()).toBe('ls-tok-only');
    });
  });
});

describe('Storage Service (API mode)', () => {
  const mockJsonResponse = (data: any, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  beforeEach(() => {
    vi.stubEnv('VITEST', '');
    delete (window as any).__VITEST__;
    localStorage.clear();
    storage.clearTeamSession();
    fetchSpy.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    storage.clearTeamSession();
  });

  it('sends Authorization Bearer header on authenticated API requests', async () => {
    storage.setSession('my-access-token', 'my-refresh-token', {
      id: 't1',
      name: 'Team 1',
      createdAt: '2026-01-01',
    });

    fetchSpy.mockResolvedValueOnce(mockJsonResponse([{ id: 'u1', name: 'Jan' }]));

    const users = await storage.getUsers();
    expect(users).toEqual([{ id: 'u1', name: 'Jan' }]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('/api/users');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer my-access-token');
  });

  it('uses a single refresh mutex across concurrent 401 responses and retries both requests', async () => {
    storage.setSession('expired-token', 'valid-refresh', {
      id: 't1',
      name: 'Team 1',
      createdAt: '2026-01-01',
    });

    let refreshCount = 0;
    fetchSpy.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const authHeader = (init?.headers as Record<string, string>)?.Authorization;

      if (url === '/api/auth') {
        refreshCount++;
        return mockJsonResponse({ accessToken: 'fresh-access', refreshToken: 'fresh-refresh' }, 200);
      }

      if (authHeader === 'Bearer expired-token') {
        return mockJsonResponse({ error: 'Token expired' }, 401);
      }

      if (url === '/api/users' && authHeader === 'Bearer fresh-access') {
        return mockJsonResponse([{ id: 'u1', name: 'Jan' }], 200);
      }
      if (url === '/api/events' && authHeader === 'Bearer fresh-access') {
        return mockJsonResponse([{ id: 'e1', title: 'Match' }], 200);
      }

      return mockJsonResponse({ error: 'Unexpected' }, 500);
    });

    const [users, events] = await Promise.all([storage.getUsers(), storage.getEvents()]);

    expect(refreshCount).toBe(1);
    expect(users).toEqual([{ id: 'u1', name: 'Jan' }]);
    expect(events).toEqual([{ id: 'e1', title: 'Match' }]);
    expect(storage.getAccessToken()).toBe('fresh-access');
    expect(storage.getRefreshToken()).toBe('fresh-refresh');
  });

  it('calls clearTeamSession when refresh endpoint returns 401 or 403', async () => {
    storage.setSession('expired-token', 'revoked-refresh', {
      id: 't1',
      name: 'Team 1',
      createdAt: '2026-01-01',
    });

    fetchSpy
      .mockResolvedValueOnce(mockJsonResponse({ error: 'Unauthorized' }, 401)) // initial /users
      .mockResolvedValueOnce(mockJsonResponse({ error: 'Revoked' }, 403));     // /auth refresh

    await expect(
      storage.createUser('Jan')
    ).rejects.toThrow('Unauthorized');

    expect(storage.getAccessToken()).toBeNull();
    expect(storage.getRefreshToken()).toBeNull();
    expect(storage.getCurrentTeam()).toBeNull();
  });

  it('does not clear session on network error during token refresh', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    storage.setSession('expired-token', 'valid-refresh', {
      id: 't1',
      name: 'Team 1',
      createdAt: '2026-01-01',
    });

    fetchSpy
      .mockResolvedValueOnce(mockJsonResponse({ error: 'Unauthorized' }, 401))
      .mockRejectedValueOnce(new Error('Network down'));

    await expect(storage.createUser('Jan')).rejects.toThrow('Unauthorized');

    // Session tokens preserved for retry when network recovers
    expect(storage.getAccessToken()).toBe('expired-token');
    expect(storage.getRefreshToken()).toBe('valid-refresh');
    expect(storage.getCurrentTeam()?.id).toBe('t1');
    warnSpy.mockRestore();
  });

  it('caches users/events/bankAccounts within TTL and refetches after expiry or invalidation', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-01T10:00:00Z'));

    fetchSpy
      .mockResolvedValueOnce(mockJsonResponse([{ id: 'u1', name: 'A' }]))
      .mockResolvedValueOnce(mockJsonResponse([{ id: 'u1', name: 'B' }]))
      .mockResolvedValueOnce(mockJsonResponse([{ id: 'e1', title: 'E1' }]))
      .mockResolvedValueOnce(mockJsonResponse([{ id: 'e1', title: 'E2' }]))
      .mockResolvedValueOnce(mockJsonResponse([{ id: 'b1', ownerName: 'Owner', accountNumber: '1/0100', userId: 'u1' }]))
      .mockResolvedValueOnce(mockJsonResponse([{ id: 'b2', ownerName: 'Owner2', accountNumber: '2/0100', userId: 'u2' }]));

    // Users: 60s TTL
    expect(await storage.getUsers()).toHaveLength(1);
    expect(await storage.getUsers()).toHaveLength(1); // cached
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(60_001);
    const refreshedUsers = await storage.getUsers();
    expect(refreshedUsers[0].name).toBe('B');
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    // Events: 30s TTL
    expect((await storage.getEvents())[0].title).toBe('E1');
    expect((await storage.getEvents())[0].title).toBe('E1'); // cached
    expect(fetchSpy).toHaveBeenCalledTimes(3);

    vi.advanceTimersByTime(30_001);
    expect((await storage.getEvents())[0].title).toBe('E2');
    expect(fetchSpy).toHaveBeenCalledTimes(4);

    // Bank accounts: 30s TTL + manual invalidation
    expect((await storage.getBankAccounts())[0].id).toBe('b1');
    expect((await storage.getBankAccounts())[0].id).toBe('b1'); // cached
    expect(fetchSpy).toHaveBeenCalledTimes(5);

    storage.invalidateBankAccountsCache();
    expect((await storage.getBankAccounts())[0].id).toBe('b2');
    expect(fetchSpy).toHaveBeenCalledTimes(6);
  });

  it('serializes undefined fields as null in updateEvent and handles CRUD API calls', async () => {
    storage.setSession('tok', 'ref');
    fetchSpy.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/events' && init?.method === 'PUT') {
        return mockJsonResponse({ ok: true });
      }
      if (url === '/api/events' && (!init?.method || init.method === 'GET')) {
        return mockJsonResponse([]);
      }
      if (url === '/api/events' && init?.method === 'POST') {
        return mockJsonResponse({ ok: true });
      }
      if (url === '/api/events-batch' && init?.method === 'POST') {
        return mockJsonResponse({ success: true });
      }
      if (url.startsWith('/api/events?id=') && init?.method === 'DELETE') {
        return mockJsonResponse({ ok: true });
      }
      if (url === '/api/attendance' && init?.method === 'PUT') {
        return mockJsonResponse({ ok: true });
      }
      if (url === '/api/photos' && init?.method === 'POST') {
        return mockJsonResponse({ photoUrl: '/api/photos?id=u1&v=1' });
      }
      if (url.startsWith('/api/photos?id=') && init?.method === 'DELETE') {
        return mockJsonResponse({ success: true });
      }
      if (url === '/api/sport-configs' && init?.method === 'PUT') {
        return mockJsonResponse([{ type: 'volejbal', label: 'Volejbal', maxPlayers: 12, minPlayers: 6, defaultCost: 200, defaultLocation: 'Hala' }]);
      }
      if (url === '/api/stats' && init?.method === 'POST') {
        return mockJsonResponse({ success: true, stats: { version: 1, pastEventsCount: 0 } });
      }
      if (url === '/api/stats?refresh=true') {
        return mockJsonResponse({ version: 1, pastEventsCount: 2 });
      }
      return mockJsonResponse({});
    });

    await storage.updateEvent({
      id: 'e1',
      title: 'Hra',
      date: '2026-06-01',
      time: '18:00',
      location: 'Hala',
      totalCost: 500,
      accountNumber: '',
      participants: [],
      winningTeam: undefined,
    });

    const putCall = fetchSpy.mock.calls.find(([u, i]) => u === '/api/events' && i?.method === 'PUT');
    expect(putCall).toBeDefined();
    expect(JSON.parse(String(putCall![1]?.body)).winningTeam).toBeNull();

    await storage.createEvent({
      id: 'e2',
      title: 'Hra 2',
      date: '2026-06-02',
      time: '18:00',
      location: 'Hala',
      totalCost: 500,
      accountNumber: '',
      participants: [],
    });
    await storage.createEventsBatch([{
      id: 'e3',
      title: 'Hra 3',
      date: '2026-06-03',
      time: '18:00',
      location: 'Hala',
      totalCost: 500,
      accountNumber: '',
      participants: [],
    }]);
    await storage.deleteEvent('e3');
    await storage.updateAttendance('e1', 'u1', 'joined', true);
    await storage.markAllParticipantsPaid('e1', ['u1', 'u2']);

    const photoUrl = await storage.uploadUserPhoto('u1', 'data:image/png;base64,AA==');
    expect(photoUrl).toBe('/api/photos?id=u1&v=1');
    await storage.deleteUserPhoto('u1');

    const configs = await storage.updateSportConfigs([
      { type: 'volejbal', label: 'Volejbal', maxPlayers: 12, minPlayers: 6, defaultCost: 200, defaultLocation: 'Hala', teamSize: null },
    ]);
    expect(configs).toHaveLength(1);

    const stats = await storage.getCompactedStats(true);
    expect(stats.pastEventsCount).toBe(2);
    const recomputed = await storage.recomputeStats();
    expect(recomputed.success).toBe(true);
  });

  it('handles loginTeam, logoutTeamSession, and changeTeamPassword in API mode', async () => {
    const team = { id: 't1', name: 'Tým 1', createdAt: '2026-01-01' };

    fetchSpy
      .mockResolvedValueOnce(mockJsonResponse({ accessToken: 'a1', refreshToken: 'r1', team }))
      .mockResolvedValueOnce(mockJsonResponse({ success: true, accessToken: 'a2', refreshToken: 'r2' }))
      .mockResolvedValueOnce(mockJsonResponse({ success: true }));

    const loginRes = await storage.loginTeam('t1', 'pass');
    expect(loginRes.accessToken).toBe('a1');
    expect(storage.getAccessToken()).toBe('a1');

    await storage.changeTeamPassword('pass', 'new-pass');
    expect(storage.getAccessToken()).toBe('a2');
    expect(storage.getRefreshToken()).toBe('r2');

    await storage.logoutTeamSession();
    expect(storage.getAccessToken()).toBeNull();
    expect(storage.getCurrentTeam()).toBeNull();
  });

  it('handles issues, teams, bank accounts, sport configs, and user mutations in API mode', async () => {
    storage.setSession('tok', 'ref');
    fetchSpy.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/users' && init?.method === 'PUT') return mockJsonResponse({ id: 'u1', name: 'Renamed' });
      if (url.startsWith('/api/users?id=') && init?.method === 'DELETE') return mockJsonResponse({});
      if (url === '/api/bank-accounts' && init?.method === 'POST') return mockJsonResponse({ id: 'ba1', ownerName: 'Jan', accountNumber: '1/0100', userId: 'u1' });
      if (url === '/api/sport-configs' && (!init?.method || init.method === 'GET')) {
        return mockJsonResponse([{ type: 'volejbal', label: 'Volejbal', maxPlayers: 12, defaultCost: 200, defaultLocation: 'Hala' }]);
      }
      if (url === '/api/issues' && (!init?.method || init.method === 'GET')) return mockJsonResponse([{ id: 'i1', title: 'Bug' }]);
      if (url === '/api/issues' && init?.method === 'POST') return mockJsonResponse({ id: 'i2', title: 'New', status: 'todo' });
      if (url === '/api/issues' && init?.method === 'PUT') return mockJsonResponse({ id: 'i2', title: 'New', status: 'done' });
      if (url.startsWith('/api/issues?id=') && init?.method === 'DELETE') return mockJsonResponse({ success: true });
      if (url === '/api/teams' && (!init?.method || init.method === 'GET')) return mockJsonResponse([{ id: 't1', name: 'Tým', createdAt: '2026-01-01' }]);
      if (url === '/api/teams' && init?.method === 'POST') return mockJsonResponse({ accessToken: 'ta', refreshToken: 'tr', team: { id: 't2', name: 'New Team', createdAt: '2026-01-01' } });
      return mockJsonResponse({});
    });

    expect((await storage.updateUser('u1', { name: 'Renamed' })).name).toBe('Renamed');
    await storage.deleteUser('u1');
    expect((await storage.createBankAccount('Jan', '1/0100', 'u1')).id).toBe('ba1');
    expect((await storage.getSportConfigs())[0].minPlayers).toBe(6);

    expect(await storage.getIssues()).toHaveLength(1);
    expect((await storage.createIssue({ id: 'i2', title: 'New', description: '', tag: 'bug', authorId: 'u1', authorName: 'Jan' })).status).toBe('todo');
    expect((await storage.updateIssue('i2', { status: 'done' })).status).toBe('done');
    await storage.deleteIssue('i2');

    expect((await storage.getTeams())[0].id).toBe('t1');
    const createdTeam = await storage.createTeam('New Team', 'pw');
    expect(createdTeam.team.id).toBe('t2');
    expect(storage.getAccessToken()).toBe('ta');
  });

  it('falls back gracefully when GET endpoints fail in API mode', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchSpy.mockRejectedValue(new Error('Offline'));

    expect(await storage.getUsers()).toEqual([]);
    expect(await storage.getEvents()).toEqual([]);
    expect(await storage.getBankAccounts()).toEqual([]);
    expect((await storage.getSportConfigs()).length).toBeGreaterThan(0);
    expect(await storage.getIssues()).toEqual([]);
    expect((await storage.getTeams())[0].name).toBe('nahravame-si');

    errSpy.mockRestore();
  });
});
