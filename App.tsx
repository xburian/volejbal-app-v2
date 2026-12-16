import React, { useState, useEffect, useMemo } from 'react';
import { SportEvent, SportType, User, resolveSportConfig } from './types';
import * as storage from './services/storage';
import { CalendarView } from './components/CalendarView';
import { EventDetail } from './components/EventDetail';
import { EventList } from './components/EventList';
import { CreateEventModal } from './components/CreateEventModal';
import { ConfirmModal } from './components/ConfirmModal';
import { UnpaidBanner } from './components/UnpaidBanner';
import { UnpaidOverviewModal } from './components/UnpaidOverviewModal';
import { LoginScreen } from './components/LoginScreen';
import { TeamLoginScreen } from './components/TeamLoginScreen';
import { SettingsDrawer } from './components/SettingsDrawer';
import { AppMenuDrawer } from './components/AppMenuDrawer';
import { StatsPage } from './components/StatsPage';
import { ReleaseNotesPage } from './components/ReleaseNotesPage';
import { IssueDrawer } from './components/IssueDrawer';
import { MobileBottomNav, MobileView } from './components/MobileBottomNav';
import { MobileHeader } from './components/MobileHeader';
import { ReloadToast, ReloadToastStatus } from './components/ReloadToast';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DevTestingToolbar } from './components/DevTestingToolbar';
import { PlayerDashboard } from './components/PlayerDashboard/PlayerDashboard';
import { usePersistedAuth } from './hooks/usePersistedAuth';
import { useUrlState } from './hooks/useUrlState';
import { useDataLoading } from './hooks/useDataLoading';
import { Calendar as CalendarIcon, Trophy, Loader2, Settings, BarChart3, RefreshCw, Menu, User as UserIcon, Sparkles, X } from 'lucide-react';
import { isSameDay, startOfDay, format } from 'date-fns';
import { cs } from 'date-fns/locale';
import { downloadICS } from './utils/icalExport';
import { applyAttendanceChange } from './utils/attendance';
import { computeTeamUnpaidSummary } from './utils/debt';

const LS_DISMISSED_PROMOTIONS = 'dismissed_promotions_v1';

function readDismissedPromotions(): string[] {
  try {
    const raw = localStorage.getItem(LS_DISMISSED_PROMOTIONS);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const App: React.FC = () => {
  const { currentTeam, currentUser, loginTeam, logoutTeam, login, logout, updateUser } = usePersistedAuth();
  const { selectedEventId, setSelectedEventId, clearSelection, mobileView, setMobileView } = useUrlState();
  const {
    events, isLoading, isRefreshing, unpaidDebts, bankAccounts, setBankAccounts,
    sportConfigs, setSportConfigs, users, loadEvents, loadUsers, refreshAll, createEvent, createEventsBatch, updateEvent, deleteEvent,
  } = useDataLoading({ currentUser });

  const [viewDate, setViewDate] = useState<Date>(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [eventToDelete, setEventToDelete] = useState<string | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showChangelog, setShowChangelog] = useState(false);
  const [showIssueDrawer, setShowIssueDrawer] = useState(false);
  const [showUnpaidOverview, setShowUnpaidOverview] = useState(false);
  const [isAppMenuOpen, setIsAppMenuOpen] = useState(false);
  const [sportFilter, setSportFilter] = useState<SportType | null>(null);
  const [manualRefreshStatus, setManualRefreshStatus] = useState<ReloadToastStatus>('idle');
  const [detailInitialTab, setDetailInitialTab] = useState<'roster' | 'game' | 'payment' | undefined>(undefined);
  const [savingRsvpEventIds, setSavingRsvpEventIds] = useState<Set<string>>(new Set());
  const [dismissedPromotions, setDismissedPromotions] = useState<string[]>(() => readDismissedPromotions());

  // Auto-select first upcoming event
  useEffect(() => {
    if (!currentUser || events.length === 0 || selectedEventId) return;
    const today = startOfDay(new Date());
    const upcoming = events
      .filter(e => new Date(e.date) >= today)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    if (upcoming.length > 0) setSelectedEventId(upcoming[0].id);
  }, [currentUser, events, selectedEventId, setSelectedEventId]);

  // ── Handlers ──

  const handleTeamLogin = (team: any, accessToken: string, refreshToken: string) => {
    loginTeam(team, accessToken, refreshToken);
  };

  const handleLogoutTeam = () => {
    logoutTeam();
    clearSelection();
    setMobileView('calendar');
  };

  // On new session open, if user hasn't seen profile yet and no explicit view in URL, show player profile
  useEffect(() => {
    if (!currentUser) return;
    try {
      const sessionSeen = sessionStorage.getItem('seen_profile_session');
      if (!sessionSeen) {
        sessionStorage.setItem('seen_profile_session', 'true');
        const searchParams = new URLSearchParams(window.location.search);
        const hasExplicitParam = searchParams.has('view') || searchParams.has('event');
        if (!hasExplicitParam) {
          setShowProfile(true);
          setMobileView('profile');
        }
      }
    } catch {
      // ignore storage errors
    }
  }, [currentUser, setMobileView]);

  const handleLogin = (user: NonNullable<typeof currentUser>) => {
    login(user);
    setSelectedDate(null);
    setViewDate(new Date());
    try {
      sessionStorage.setItem('seen_profile_session', 'true');
    } catch {
      // ignore storage errors
    }
    const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const hasExplicitEvent = searchParams?.has('event') ?? false;
    const hasExplicitView = searchParams?.has('view') ?? false;
    if (hasExplicitEvent) {
      setShowProfile(false);
      setMobileView('detail');
    } else if (!hasExplicitView) {
      setMobileView('profile');
      setShowProfile(true);
    }
    setShowStats(false);
    setShowChangelog(false);
  };

  const handleLogout = () => {
    logout();
    clearSelection();
    setMobileView('calendar');
  };

  const handleUserUpdate = (updatedUser: NonNullable<typeof currentUser>) => {
    updateUser(updatedUser);
    loadEvents();
  };

  const handleUpdateProfile = async (updated: Partial<User>) => {
    if (!currentUser) return;
    try {
      const savedUser = await storage.updateUser(currentUser.id, updated);
      updateUser(savedUser);
      await loadUsers();
    } catch (err) {
      console.error('Failed to update user profile in storage:', err);
      updateUser({ ...currentUser, ...updated });
      throw err;
    }
  };

  const handleManualRefresh = async () => {
    setManualRefreshStatus('loading');
    const minSpin = new Promise(resolve => setTimeout(resolve, 600));
    try {
      await Promise.all([refreshAll(true), minSpin]);
      setManualRefreshStatus('success');
      setTimeout(() => {
        setManualRefreshStatus('idle');
      }, 2200);
    } catch {
      setManualRefreshStatus('idle');
    }
  };

  const activeRefreshStatus: ReloadToastStatus = manualRefreshStatus !== 'idle'
    ? manualRefreshStatus
    : isRefreshing
      ? 'loading'
      : 'idle';

  const isRefreshSpinning = manualRefreshStatus === 'loading' || isRefreshing;

  const handleCreateEvent = async (newEventOrBatch: SportEvent | SportEvent[]) => {
    try {
      if (Array.isArray(newEventOrBatch)) {
        await createEventsBatch(newEventOrBatch);
        setIsModalOpen(false);
        const first = newEventOrBatch[0];
        setSelectedEventId(first.id);
        if (selectedDate) {
          setSelectedDate(new Date(first.date));
          setViewDate(new Date(first.date));
        }
      } else {
        await createEvent(newEventOrBatch);
        setIsModalOpen(false);
        setSelectedEventId(newEventOrBatch.id);
        if (selectedDate) {
          setSelectedDate(new Date(newEventOrBatch.date));
          setViewDate(new Date(newEventOrBatch.date));
        }
      }
      setMobileView('detail');

      const autoAttendTypes = currentUser?.autoAttendSportTypes ?? [];
      if (autoAttendTypes.length > 0 && currentUser) {
        const allCreated = Array.isArray(newEventOrBatch) ? newEventOrBatch : [newEventOrBatch];
        const toJoin = allCreated.filter(e => autoAttendTypes.includes(e.sportType ?? 'volejbal'));
        if (toJoin.length > 0) {
          await Promise.all(toJoin.map(e => storage.updateAttendance(e.id, currentUser.id, 'joined')));
          storage.invalidateEventsCache();
          await loadEvents();
        }
      }
    } catch (error: any) {
      console.error('Failed to create event(s):', error);
      alert(error.message || 'Nepodařilo se vytvořit události.');
    }
  };

  const handleRequestDelete = (id: string) => setEventToDelete(id);

  const confirmDelete = async () => {
    if (!eventToDelete) return;
    await deleteEvent(eventToDelete);
    if (selectedEventId === eventToDelete) {
      clearSelection();
      setMobileView('calendar');
    }
    setEventToDelete(null);
  };

  const handleDateSelect = (date: Date) => {
    setSelectedDate(date);
    setViewDate(date);
    setShowProfile(false);
    setShowStats(false);
    setShowChangelog(false);
    const eventsOnDay = events
      .filter(e => isSameDay(new Date(e.date), date))
      .sort((a, b) => a.time.localeCompare(b.time));
    setSelectedEventId(eventsOnDay.length > 0 ? eventsOnDay[0].id : null);
  };

  const handleShowUpcoming = () => {
    setSelectedDate(null);
    setViewDate(new Date());
    setShowProfile(false);
    setShowStats(false);
    setShowChangelog(false);
    clearSelection();
  };

  const handleMobileEventSelect = (eventId: string) => {
    setDetailInitialTab(undefined);
    setSelectedEventId(eventId);
    setShowProfile(false);
    setShowStats(false);
    setShowChangelog(false);
    setMobileView('detail');
  };

  const handleSelectEventWithTab = (eventId: string, initialTab?: 'roster' | 'game' | 'payment') => {
    setDetailInitialTab(initialTab);
    setSelectedEventId(eventId);
    setShowProfile(false);
    setShowStats(false);
    setShowChangelog(false);
    setMobileView('detail');
  };

  const handleMarkMyDebtsPaid = async (eventIds: string[]) => {
    if (!currentUser || eventIds.length === 0) return;
    await storage.markUserEventsPaid(currentUser.id, eventIds, true);
    await loadEvents(true);
  };

  const handleMarkUserEventsPaid = async (userId: string, eventIds: string[]) => {
    await storage.markUserEventsPaid(userId, eventIds, true);
    await loadEvents(true);
  };

  const handleQuickRsvp = async (eventId: string, status: 'joined' | 'declined') => {
    if (!currentUser) return;
    const event = events.find(e => e.id === eventId);
    if (!event) return;

    const sportConfig = resolveSportConfig(event.sportType, sportConfigs);
    const result = applyAttendanceChange({
      event,
      userId: currentUser.id,
      targetUser: currentUser,
      status,
      sportConfig,
    });

    setSavingRsvpEventIds(prev => new Set(prev).add(eventId));
    try {
      const extra: { waitlistedAt?: number; promotedAt?: number | null } = {};
      if (result.waitlistedAt !== undefined) extra.waitlistedAt = result.waitlistedAt;
      if (result.effectiveStatus === 'declined' || result.effectiveStatus === 'maybe') {
        extra.promotedAt = null;
      }

      await storage.updateAttendance(
        eventId,
        currentUser.id,
        result.effectiveStatus,
        undefined,
        Object.keys(extra).length > 0 ? extra : undefined,
      );

      if (result.promotedParticipant) {
        await storage
          .updateAttendance(
            eventId,
            result.promotedParticipant.userId,
            'joined',
            undefined,
            { promotedAt: result.promotedParticipant.promotedAt },
          )
          .catch(() => {});
      }

      if (result.updatedEvent.teams !== event.teams) {
        await updateEvent(result.updatedEvent);
      } else {
        await loadEvents(true);
      }
    } finally {
      setSavingRsvpEventIds(prev => {
        const next = new Set(prev);
        next.delete(eventId);
        return next;
      });
    }
  };

  const handleDismissPromotion = (eventId: string) => {
    setDismissedPromotions(prev => {
      const next = prev.includes(eventId) ? prev : [...prev, eventId];
      try {
        localStorage.setItem(LS_DISMISSED_PROMOTIONS, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const promotedEvents = useMemo(() => {
    if (!currentUser) return [];
    const today = startOfDay(new Date());
    return events.filter(e => {
      if (dismissedPromotions.includes(e.id)) return false;
      if (new Date(e.date) < today) return false;
      const p = e.participants?.find(part => part.userId === currentUser.id);
      return Boolean(p && p.status === 'joined' && p.promotedAt);
    });
  }, [currentUser, events, dismissedPromotions]);

  const unpaidPlayersCount = useMemo(() => {
    if (!currentUser || events.length === 0) return 0;
    return computeTeamUnpaidSummary(events, users, sportConfigs).length;
  }, [currentUser, events, users, sportConfigs]);

  const handleMobileNavigate = (view: MobileView) => {
    setShowStats(view === 'stats');
    setShowChangelog(view === 'changelog');
    setShowProfile(view === 'profile');
    setMobileView(view);
  };

  const handleMobileBack = () => {
    setMobileView('calendar');
    setShowStats(false);
    setShowChangelog(false);
    setShowProfile(false);
  };

  // ── Derived state ──

  if (!currentTeam) return <TeamLoginScreen onLoginTeam={handleTeamLogin} />;
  if (!currentUser) return <LoginScreen onLogin={handleLogin} currentTeam={currentTeam} onLogoutTeam={handleLogoutTeam} />;

  const isUpcomingMode = selectedDate === null;
  const displayedEvents = isUpcomingMode
    ? events
        .filter(e => new Date(e.date) >= startOfDay(new Date()))
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    : events.filter(e => isSameDay(new Date(e.date), selectedDate));

  const selectedEvent = events.find(e => e.id === selectedEventId);

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row text-slate-900">
      {/* Loading Overlay — only on cold start without existing events */}
      {isLoading && events.length === 0 && (
        <div className="fixed inset-0 bg-white/50 backdrop-blur-sm z-[100] flex items-center justify-center" data-testid="initial-loading-overlay">
          <Loader2 className="animate-spin text-blue-600" size={48} />
        </div>
      )}

      {/* Non-blocking background / manual refresh indicator toast */}
      <ReloadToast status={activeRefreshStatus} />

      {/* ═══════════════════════════════════════════ */}
      {/*  MOBILE LAYOUT (md:hidden)                 */}
      {/* ═══════════════════════════════════════════ */}
      <div className="md:hidden flex flex-col min-h-[100dvh] bg-slate-100 relative overflow-x-clip">
        <MobileHeader
          mobileView={mobileView}
          currentUser={currentUser}
          currentTeam={currentTeam}
          selectedEvent={selectedEvent}
          onBack={handleMobileBack}
          onLogout={handleLogout}
          onLogoutTeam={handleLogoutTeam}
          onRefresh={handleManualRefresh}
          isRefreshing={isRefreshSpinning}
          onOpenMenu={() => setIsAppMenuOpen(true)}
        />

        {mobileView === 'calendar' && (
          <UnpaidBanner
            debts={unpaidDebts}
            bankAccounts={bankAccounts}
            onSelectEvent={handleSelectEventWithTab}
            onMarkDebtsPaid={handleMarkMyDebtsPaid}
          />
        )}

        {mobileView === 'calendar' && promotedEvents.length > 0 && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-3 space-y-1.5" data-testid="waitlist-promotion-banner">
            {promotedEvents.map(ev => (
              <div key={ev.id} className="flex items-center justify-between gap-2 text-xs text-emerald-900">
                <button
                  type="button"
                  onClick={() => handleSelectEventWithTab(ev.id)}
                  className="flex items-center gap-2 text-left font-semibold hover:underline cursor-pointer min-w-0"
                >
                  <Sparkles size={14} className="text-emerald-600 shrink-0" />
                  <span className="truncate">
                    Uvolnilo se místo! Jsi přihlášen(a) z čekačky na {ev.title} ({format(new Date(ev.date), 'd. M.', { locale: cs })}).
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDismissPromotion(ev.id)}
                  data-testid={`dismiss-promotion-${ev.id}`}
                  className="p-1 text-emerald-600 hover:text-emerald-900 rounded cursor-pointer shrink-0"
                  title="Zavřít oznámení"
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Mobile: Calendar View */}
        {mobileView === 'calendar' && (
          <div className="flex-1 pb-28 animate-fade-in-up bg-slate-50">
            <CalendarView
              currentDate={viewDate}
              selectedDate={selectedDate}
              onDateChange={handleDateSelect}
              onMonthChange={setViewDate}
              events={events}
              initialMode="week"
            />
            <EventList
              events={displayedEvents}
              selectedEventId={selectedEventId}
              selectedDate={selectedDate}
              onSelectEvent={handleMobileEventSelect}
              onDeleteEvent={handleRequestDelete}
              onShowUpcoming={handleShowUpcoming}
              onCreateEvent={() => setIsModalOpen(true)}
              showChevron
              showAddButton={false}
              sportConfigs={sportConfigs}
              sportFilter={sportFilter}
              onSportFilterChange={setSportFilter}
              currentUser={currentUser}
              allUsers={users}
              onQuickRsvp={handleQuickRsvp}
              savingRsvpEventIds={savingRsvpEventIds}
            />
          </div>
        )}

        {/* Mobile: Event Detail View */}
        {mobileView === 'detail' && (
          <div className="flex-1 animate-slide-in-right bg-white min-h-[calc(100dvh-56px)]">
            {selectedEvent ? (
              <ErrorBoundary fallbackMessage="Chyba při zobrazení detailu události">
                <EventDetail
                  event={selectedEvent}
                  currentUser={currentUser}
                  bankAccounts={bankAccounts}
                  sportConfigs={sportConfigs}
                  allEvents={events}
                  allUsers={users}
                  initialTab={detailInitialTab}
                  onUpdate={updateEvent}
                  onDelete={handleRequestDelete}
                  onOpenUnpaidOverview={() => setShowUnpaidOverview(true)}
                />
              </ErrorBoundary>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 space-y-4 p-8 min-h-[50vh]">
                <CalendarIcon size={32} className="text-slate-300" />
                <p className="text-center text-sm">Vyberte událost z kalendáře.</p>
              </div>
            )}
          </div>
        )}

        {/* Mobile: Stats View */}
        {mobileView === 'stats' && (
          <div className="flex-1 px-4 py-4 pb-28 animate-slide-in-right bg-slate-50">
            <StatsPage
              events={events}
              currentUser={currentUser}
              isLoading={isLoading}
              onClose={handleMobileBack}
              sportConfigs={sportConfigs}
            />
          </div>
        )}

        {/* Mobile: Changelog View */}
        {mobileView === 'changelog' && (
          <div className="flex-1 px-4 py-4 pb-28 animate-slide-in-right bg-slate-50">
            <ReleaseNotesPage onClose={handleMobileBack} />
          </div>
        )}

        {/* Mobile: Player Profile View */}
        {mobileView === 'profile' && (
          <div className="flex-1 px-4 py-4 pb-28 animate-slide-in-right bg-slate-50">
            <PlayerDashboard
              currentUser={currentUser}
              events={events}
              allUsers={users}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onUpdateUser={handleUpdateProfile}
              onClose={handleMobileBack}
            />
          </div>
        )}

        {mobileView !== 'detail' && (
          <MobileBottomNav
            activeView={mobileView}
            onNavigate={handleMobileNavigate}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onCreateEvent={() => setIsModalOpen(true)}
          />
        )}
      </div>

      {/* ═══════════════════════════════════════════ */}
      {/*  DESKTOP LAYOUT (hidden md:flex/md:block)  */}
      {/* ═══════════════════════════════════════════ */}

      {/* Desktop Sidebar */}
      <div className="hidden md:flex w-[400px] lg:w-[450px] flex-col bg-white border-r border-slate-200 h-screen sticky top-0 overflow-hidden">
        {/* Desktop Header */}
        <div className="border-b border-slate-100 bg-slate-50">
          <div className="px-6 pt-5 pb-3 flex items-center justify-between">
            <div className="flex items-center gap-3 font-bold text-xl text-slate-800">
              <div className="bg-blue-600 text-white p-2 rounded-lg shadow-sm"><Trophy size={20} /></div>
              <div>
                <div className="leading-tight">Sport Plánovač</div>
                {currentTeam && (
                  <div className="text-xs font-normal text-slate-500">
                    Tým: <span className="font-semibold text-blue-600">{currentTeam.name}</span>
                  </div>
                )}
              </div>
            </div>

            {/* User Greeting & Menu Trigger */}
            <button
              onClick={() => setIsAppMenuOpen(true)}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-slate-200/60 transition-colors text-slate-700 group border border-transparent hover:border-slate-300/60"
              title="Menu profilu a týmu"
              data-testid="desktop-user-menu"
            >
              {currentUser.photoUrl ? (
                <img
                  src={currentUser.photoUrl}
                  alt={currentUser.name}
                  className="w-7 h-7 rounded-full object-cover border border-slate-300"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center border border-blue-200">
                  {currentUser.name.charAt(0).toUpperCase()}
                </div>
              )}
              <span className="text-sm font-medium text-slate-600 group-hover:text-slate-900">
                Ahoj, {currentUser.name}
              </span>
              <Menu size={16} className="text-slate-400 group-hover:text-slate-600 shrink-0" />
            </button>
          </div>

          {/* Segmented View Navigation + Quick Action Buttons */}
          <div className="px-6 pb-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center bg-slate-200/70 p-1 rounded-xl gap-1">
              <button
                onClick={() => { setShowStats(false); setShowChangelog(false); setShowProfile(false); }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                  !showStats && !showChangelog && !showProfile
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                data-testid="desktop-tab-events"
              >
                <CalendarIcon size={14} />
                Zápasy
              </button>
              <button
                onClick={() => { setShowStats(true); setShowChangelog(false); setShowProfile(false); }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                  showStats
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                data-testid="desktop-tab-stats"
              >
                <BarChart3 size={14} />
                Statistiky
              </button>
              <button
                onClick={() => { setShowProfile(true); setShowStats(false); setShowChangelog(false); }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                  showProfile
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                data-testid="desktop-tab-profile"
              >
                <UserIcon size={14} />
                Hráč
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button 
                onClick={handleManualRefresh} 
                disabled={isRefreshSpinning}
                className="p-2 text-slate-400 hover:text-cyan-600 hover:bg-cyan-50 rounded-lg transition-all disabled:opacity-60" 
                title="Obnovit data"
                data-testid="desktop-refresh"
              >
                <RefreshCw size={17} className={`transition-transform duration-500 ${isRefreshSpinning ? 'animate-spin text-cyan-600' : ''}`} />
              </button>
              <button 
                onClick={() => setIsSettingsOpen(true)} 
                className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all" 
                title="Nastavení"
                data-testid="desktop-settings"
              >
                <Settings size={17} />
              </button>
            </div>
          </div>
        </div>

        <UnpaidBanner
          debts={unpaidDebts}
          bankAccounts={bankAccounts}
          onSelectEvent={handleSelectEventWithTab}
          onMarkDebtsPaid={handleMarkMyDebtsPaid}
        />

        {promotedEvents.length > 0 && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2.5 space-y-1.5" data-testid="desktop-waitlist-promotion-banner">
            {promotedEvents.map(ev => (
              <div key={ev.id} className="flex items-center justify-between gap-2 text-xs text-emerald-900">
                <button
                  type="button"
                  onClick={() => handleSelectEventWithTab(ev.id)}
                  className="flex items-center gap-1.5 text-left font-semibold hover:underline cursor-pointer min-w-0"
                >
                  <Sparkles size={13} className="text-emerald-600 shrink-0" />
                  <span className="truncate">
                    Přesunuto z čekačky: {ev.title} ({format(new Date(ev.date), 'd. M.', { locale: cs })})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDismissPromotion(ev.id)}
                  className="p-1 text-emerald-600 hover:text-emerald-900 rounded cursor-pointer shrink-0"
                  title="Zavřít oznámení"
                >
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="p-4 overflow-y-auto custom-scrollbar flex-1">
          <div className="mb-6">
            <CalendarView
              currentDate={viewDate}
              selectedDate={selectedDate}
              onDateChange={handleDateSelect}
              onMonthChange={setViewDate}
              events={events}
            />
          </div>
          <EventList
            events={displayedEvents}
            selectedEventId={selectedEventId}
            selectedDate={selectedDate}
            onSelectEvent={id => {
              setDetailInitialTab(undefined);
              setSelectedEventId(id);
              setShowProfile(false);
              setShowStats(false);
              setShowChangelog(false);
            }}
            onDeleteEvent={handleRequestDelete}
            onShowUpcoming={handleShowUpcoming}
            onCreateEvent={() => setIsModalOpen(true)}
            sportConfigs={sportConfigs}
            sportFilter={sportFilter}
            onSportFilterChange={setSportFilter}
            currentUser={currentUser}
            allUsers={users}
            onQuickRsvp={handleQuickRsvp}
            savingRsvpEventIds={savingRsvpEventIds}
          />
        </div>
      </div>

      {/* Desktop Main Content */}
      <div className="hidden md:block flex-1 bg-slate-100 p-4 md:p-8 overflow-y-auto h-screen">
        {showChangelog ? (
          <ReleaseNotesPage onClose={() => setShowChangelog(false)} />
        ) : showProfile ? (
          <PlayerDashboard
            currentUser={currentUser}
            events={events}
            allUsers={users}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onUpdateUser={handleUpdateProfile}
            onClose={() => setShowProfile(false)}
          />
        ) : showStats ? (
          <StatsPage events={events} currentUser={currentUser} isLoading={isLoading} onClose={() => setShowStats(false)} sportConfigs={sportConfigs} />
        ) : selectedEvent ? (
          <ErrorBoundary fallbackMessage="Chyba při zobrazení detailu události">
            <EventDetail
              event={selectedEvent}
              currentUser={currentUser}
              bankAccounts={bankAccounts}
              sportConfigs={sportConfigs}
              allEvents={events}
              allUsers={users}
              initialTab={detailInitialTab}
              onUpdate={updateEvent}
              onDelete={handleRequestDelete}
              onOpenUnpaidOverview={() => setShowUnpaidOverview(true)}
            />
          </ErrorBoundary>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-slate-400 space-y-4 min-h-[50vh]">
            <div className="w-16 h-16 bg-slate-200 rounded-full flex items-center justify-center">
              <CalendarIcon size={32} className="text-slate-400" />
            </div>
            <p className="text-lg font-medium text-center max-w-sm">
              {isUpcomingMode ? 'Vyberte událost ze seznamu nadcházejících.' : 'Vyberte událost z vybraného dne.'}
            </p>
          </div>
        )}
      </div>

      {/* ═══ MODALS (shared) ═══ */}
      {isModalOpen && (
        <CreateEventModal
          selectedDate={selectedDate || new Date()}
          onClose={() => setIsModalOpen(false)}
          onCreate={handleCreateEvent}
          sportConfigs={sportConfigs}
          bankAccounts={bankAccounts}
          recentEvents={events}
        />
      )}
      <UnpaidOverviewModal
        isOpen={showUnpaidOverview}
        onClose={() => setShowUnpaidOverview(false)}
        events={events}
        allUsers={users}
        sportConfigs={sportConfigs}
        bankAccounts={bankAccounts}
        onMarkUserEventsPaid={handleMarkUserEventsPaid}
        onSelectEvent={handleSelectEventWithTab}
      />
      <ConfirmModal
        isOpen={!!eventToDelete}
        title="Smazat událost?"
        message="Opravdu chcete tuto událost nenávratně odstranit? Přijdete o seznam účastníků i záznamy o platbách."
        onConfirm={confirmDelete}
        onCancel={() => setEventToDelete(null)}
      />
      {currentUser && (
        <SettingsDrawer
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          currentUser={currentUser}
          currentTeam={currentTeam}
          bankAccounts={bankAccounts}
          onBankAccountsChange={setBankAccounts}
          onUserUpdate={handleUserUpdate}
          onShowChangelog={() => { setShowChangelog(true); setMobileView('changelog'); }}
          onShowIssues={() => setShowIssueDrawer(true)}
          sportConfigs={sportConfigs}
          onSportConfigsChange={setSportConfigs}
        />
      )}
      <IssueDrawer
        isOpen={showIssueDrawer}
        onClose={() => setShowIssueDrawer(false)}
        currentUser={currentUser}
      />
      {currentUser && (
        <AppMenuDrawer
          isOpen={isAppMenuOpen}
          onClose={() => setIsAppMenuOpen(false)}
          currentUser={currentUser}
          currentTeam={currentTeam}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenProfile={() => { setShowProfile(true); setShowStats(false); setShowChangelog(false); setMobileView('profile'); }}
          onOpenUnpaidOverview={() => setShowUnpaidOverview(true)}
          unpaidPlayersCount={unpaidPlayersCount}
          onOpenIssues={() => setShowIssueDrawer(true)}
          onOpenChangelog={() => { setShowChangelog(true); setShowStats(false); setMobileView('changelog'); }}
          onExportICS={() => downloadICS(events)}
          onRefreshData={handleManualRefresh}
          isRefreshing={isRefreshSpinning}
          onLogoutTeam={handleLogoutTeam}
          onLogoutUser={handleLogout}
        />
      )}
      {import.meta.env.DEV && (
        <DevTestingToolbar onTeamSwitch={handleTeamLogin} onDataRefresh={refreshAll} />
      )}
    </div>
  );
};

export default App;
