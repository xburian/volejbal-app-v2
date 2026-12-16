import React, { useState, useEffect, Suspense } from 'react';
import { SportEvent, SportType, User } from './types';
import * as storage from './services/storage';
import { CalendarView } from './components/CalendarView';
import { EventDetail } from './components/EventDetail';
import { EventList } from './components/EventList';
import { CreateEventModal } from './components/CreateEventModal';
import { ConfirmModal } from './components/ConfirmModal';
import { UnpaidBanner } from './components/UnpaidBanner';
import { LoginScreen } from './components/LoginScreen';
import { TeamLoginScreen } from './components/TeamLoginScreen';
import { SettingsDrawer } from './components/SettingsDrawer';
import { AppMenuDrawer } from './components/AppMenuDrawer';
import { IssueDrawer } from './components/IssueDrawer';
import { MobileBottomNav, MobileView } from './components/MobileBottomNav';
import { MobileHeader } from './components/MobileHeader';
import { ReloadToast, ReloadToastStatus } from './components/ReloadToast';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DevTestingToolbar } from './components/DevTestingToolbar';
import { ThemeToggle } from './components/ThemeToggle';
import { usePersistedAuth } from './hooks/usePersistedAuth';
import { useUrlState } from './hooks/useUrlState';
import { useDataLoading } from './hooks/useDataLoading';
import {
  Calendar as CalendarIcon,
  Trophy,
  Loader2,
  Settings,
  BarChart3,
  RefreshCw,
  Menu,
  User as UserIcon,
} from 'lucide-react';
import { isSameDay, startOfDay } from 'date-fns';
import { downloadICS } from './utils/icalExport';

const StatsPage = React.lazy(() =>
  import('./components/StatsPage').then(m => ({ default: m.StatsPage }))
);
const PlayerDashboard = React.lazy(() =>
  import('./components/PlayerDashboard/PlayerDashboard').then(m => ({
    default: m.PlayerDashboard,
  }))
);
const ReleaseNotesPage = React.lazy(() =>
  import('./components/ReleaseNotesPage').then(m => ({ default: m.ReleaseNotesPage }))
);

const LazyViewFallback: React.FC = () => (
  <div className="flex items-center justify-center py-20">
    <Loader2 className="animate-spin text-blue-600 dark:text-blue-400" size={32} />
  </div>
);

const App: React.FC = () => {
  const { currentTeam, currentUser, loginTeam, logoutTeam, login, logout, updateUser } =
    usePersistedAuth();
  const { selectedEventId, setSelectedEventId, clearSelection, mobileView, setMobileView } =
    useUrlState();
  const {
    events,
    isLoading,
    isRefreshing,
    unpaidDebts,
    bankAccounts,
    setBankAccounts,
    sportConfigs,
    setSportConfigs,
    users,
    loadEvents,
    loadUsers,
    refreshAll,
    createEvent,
    createEventsBatch,
    updateEvent,
    deleteEvent,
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
  const [isAppMenuOpen, setIsAppMenuOpen] = useState(false);
  const [sportFilter, setSportFilter] = useState<SportType | null>(null);
  const [manualRefreshStatus, setManualRefreshStatus] = useState<ReloadToastStatus>('idle');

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
    setMobileView('profile');
    setShowProfile(true);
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

  const activeRefreshStatus: ReloadToastStatus =
    manualRefreshStatus !== 'idle'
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
        const toJoin = allCreated.filter(e =>
          autoAttendTypes.includes(e.sportType ?? 'volejbal')
        );
        if (toJoin.length > 0) {
          await Promise.all(
            toJoin.map(e => storage.updateAttendance(e.id, currentUser.id, 'joined'))
          );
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
    setSelectedEventId(eventId);
    setShowProfile(false);
    setShowStats(false);
    setShowChangelog(false);
    setMobileView('detail');
  };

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
  if (!currentUser)
    return (
      <LoginScreen
        onLogin={handleLogin}
        currentTeam={currentTeam}
        onLogoutTeam={handleLogoutTeam}
      />
    );

  const isUpcomingMode = selectedDate === null;
  const displayedEvents = isUpcomingMode
    ? events
        .filter(e => new Date(e.date) >= startOfDay(new Date()))
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    : events.filter(e => isSameDay(new Date(e.date), selectedDate));

  const selectedEvent = events.find(e => e.id === selectedEventId);
  const isFullWidthDesktopView = showStats || showProfile || showChangelog;

  const renderDesktopNavTabs = () => (
    <div className="flex items-center glass-pill-control p-1 rounded-2xl gap-1">
      <button
        type="button"
        onClick={() => {
          setShowStats(false);
          setShowChangelog(false);
          setShowProfile(false);
        }}
        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
          !showStats && !showChangelog && !showProfile
            ? 'glass-pill-active text-blue-600 dark:text-blue-400'
            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
        }`}
        data-testid="desktop-tab-events"
      >
        <CalendarIcon size={14} />
        Zápasy
      </button>
      <button
        type="button"
        onClick={() => {
          setShowStats(true);
          setShowChangelog(false);
          setShowProfile(false);
        }}
        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
          showStats
            ? 'glass-pill-active text-blue-600 dark:text-blue-400'
            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
        }`}
        data-testid="desktop-tab-stats"
      >
        <BarChart3 size={14} />
        Statistiky
      </button>
      <button
        type="button"
        onClick={() => {
          setShowProfile(true);
          setShowStats(false);
          setShowChangelog(false);
        }}
        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
          showProfile
            ? 'glass-pill-active text-blue-600 dark:text-blue-400'
            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
        }`}
        data-testid="desktop-tab-profile"
      >
        <UserIcon size={14} />
        Hráč
      </button>
    </div>
  );

  const renderDesktopUtilityActions = () => (
    <div className="flex items-center gap-1.5">
      <ThemeToggle variant="compact" />
      <button
        type="button"
        onClick={handleManualRefresh}
        disabled={isRefreshSpinning}
        className="w-9 h-9 flex items-center justify-center text-slate-500 dark:text-slate-300 hover:text-blue-600 dark:hover:text-cyan-400 hover:bg-white/70 dark:hover:bg-slate-800/70 rounded-xl transition-all disabled:opacity-60 cursor-pointer"
        title="Obnovit data"
        data-testid="desktop-refresh"
      >
        <RefreshCw
          size={16}
          className={`transition-transform duration-500 ${
            isRefreshSpinning ? 'animate-spin text-blue-600 dark:text-cyan-400' : ''
          }`}
        />
      </button>
      <button
        type="button"
        onClick={() => setIsSettingsOpen(true)}
        className="w-9 h-9 flex items-center justify-center text-slate-500 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-white/70 dark:hover:bg-slate-800/70 rounded-xl transition-all cursor-pointer"
        title="Nastavení"
        data-testid="desktop-settings"
      >
        <Settings size={16} />
      </button>
    </div>
  );

  const renderDesktopUserMenuButton = () => (
    <button
      type="button"
      onClick={() => setIsAppMenuOpen(true)}
      className="flex items-center gap-2 px-2.5 py-1.5 rounded-2xl hover:bg-white/70 dark:hover:bg-slate-800/70 transition-colors text-slate-700 dark:text-slate-200 group border border-transparent hover:border-slate-200/70 dark:hover:border-white/10 cursor-pointer"
      title="Menu profilu a týmu"
      data-testid="desktop-user-menu"
    >
      {currentUser.photoUrl ? (
        <img
          src={currentUser.photoUrl}
          alt={currentUser.name}
          className="w-7 h-7 rounded-full object-cover border border-slate-300 dark:border-slate-600"
        />
      ) : (
        <div className="w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-900/80 text-blue-700 dark:text-blue-200 font-bold text-xs flex items-center justify-center border border-blue-200 dark:border-blue-700/60">
          {currentUser.name.charAt(0).toUpperCase()}
        </div>
      )}
      <span className="text-sm font-medium text-slate-700 dark:text-slate-200 group-hover:text-slate-900 dark:group-hover:text-white">
        Ahoj, {currentUser.name}
      </span>
      <Menu
        size={16}
        className="text-slate-400 dark:text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200 shrink-0"
      />
    </button>
  );

  return (
    <div className="min-h-screen flex flex-col md:flex-row text-slate-900 dark:text-slate-100 relative">
      {/* Ambient Liquid Mesh Backdrop */}
      <div
        className="fixed inset-0 -z-10 pointer-events-none liquid-mesh-bg"
        aria-hidden="true"
      />

      {/* Loading Overlay — only on cold start without existing events */}
      {isLoading && events.length === 0 && (
        <div
          className="fixed inset-0 bg-white/50 dark:bg-slate-950/60 backdrop-blur-sm z-[100] flex items-center justify-center"
          data-testid="initial-loading-overlay"
        >
          <Loader2 className="animate-spin text-blue-600 dark:text-blue-400" size={48} />
        </div>
      )}

      {/* Dynamic Island top-center refresh toast */}
      <ReloadToast status={activeRefreshStatus} />

      {/* ═══════════════════════════════════════════ */}
      {/*  MOBILE LAYOUT (md:hidden)                 */}
      {/* ═══════════════════════════════════════════ */}
      <div className="md:hidden flex flex-col min-h-[100dvh] relative overflow-x-clip">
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

        {mobileView === 'calendar' && <UnpaidBanner debts={unpaidDebts} />}

        {/* Mobile: Calendar View */}
        {mobileView === 'calendar' && (
          <div className="flex-1 px-3 pt-3 pb-28 animate-fade-in-up space-y-2">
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
            />
          </div>
        )}

        {/* Mobile: Event Detail View (NO transform or backdrop-filter here so EventBottomActionDock's position: fixed never breaks) */}
        {mobileView === 'detail' && (
          <div className="flex-1 animate-fade-in min-h-[calc(100dvh-56px)]">
            {selectedEvent ? (
              <ErrorBoundary fallbackMessage="Chyba při zobrazení detailu události">
                <EventDetail
                  event={selectedEvent}
                  currentUser={currentUser}
                  bankAccounts={bankAccounts}
                  sportConfigs={sportConfigs}
                  allEvents={events}
                  allUsers={users}
                  onUpdate={updateEvent}
                  onDelete={handleRequestDelete}
                />
              </ErrorBoundary>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 space-y-4 p-8 min-h-[50vh]">
                <CalendarIcon size={32} className="text-slate-300 dark:text-slate-600" />
                <p className="text-center text-sm">Vyberte událost z kalendáře.</p>
              </div>
            )}
          </div>
        )}

        {/* Mobile: Stats View */}
        {mobileView === 'stats' && (
          <div className="flex-1 px-4 py-4 pb-28 animate-fade-in">
            <Suspense fallback={<LazyViewFallback />}>
              <StatsPage
                events={events}
                currentUser={currentUser}
                isLoading={isLoading}
                onClose={handleMobileBack}
                sportConfigs={sportConfigs}
              />
            </Suspense>
          </div>
        )}

        {/* Mobile: Changelog View */}
        {mobileView === 'changelog' && (
          <div className="flex-1 px-4 py-4 pb-28 animate-fade-in">
            <Suspense fallback={<LazyViewFallback />}>
              <ReleaseNotesPage onClose={handleMobileBack} />
            </Suspense>
          </div>
        )}

        {/* Mobile: Player Profile View */}
        {mobileView === 'profile' && (
          <div className="flex-1 px-4 py-4 pb-28 animate-fade-in">
            <Suspense fallback={<LazyViewFallback />}>
              <PlayerDashboard
                currentUser={currentUser}
                events={events}
                allUsers={users}
                onOpenSettings={() => setIsSettingsOpen(true)}
                onUpdateUser={handleUpdateProfile}
                onClose={handleMobileBack}
              />
            </Suspense>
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

      {/* Floating Glass Desktop Sidebar (shown in Events/Calendar workspace) */}
      {!isFullWidthDesktopView && (
        <aside className="hidden md:flex w-[390px] lg:w-[440px] flex-col m-3 rounded-3xl glass-surface-elevated h-[calc(100vh-24px)] sticky top-3 overflow-hidden shrink-0">
          {/* Desktop Header */}
          <div className="border-b border-slate-200/70 dark:border-white/10 bg-white/30 dark:bg-slate-900/30">
            <div className="px-5 pt-4 pb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 font-bold text-lg text-slate-900 dark:text-slate-100 min-w-0">
                <div className="bg-gradient-to-br from-blue-600 to-indigo-600 text-white p-2 rounded-xl shadow-sm shrink-0">
                  <Trophy size={19} />
                </div>
                <div className="min-w-0">
                  <div className="leading-tight truncate">Sport Plánovač</div>
                  {currentTeam && (
                    <div className="text-xs font-normal text-slate-500 dark:text-slate-400 truncate">
                      Tým:{' '}
                      <span className="font-semibold text-blue-600 dark:text-blue-400">
                        {currentTeam.name}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {renderDesktopUserMenuButton()}
            </div>

            {/* Segmented View Navigation + Quick Action Buttons */}
            <div className="px-5 pb-3.5 flex items-center justify-between gap-2">
              {renderDesktopNavTabs()}
              {renderDesktopUtilityActions()}
            </div>
          </div>

          <UnpaidBanner debts={unpaidDebts} />

          <div className="p-4 overflow-y-auto custom-scrollbar flex-1 space-y-4">
            <CalendarView
              currentDate={viewDate}
              selectedDate={selectedDate}
              onDateChange={handleDateSelect}
              onMonthChange={setViewDate}
              events={events}
            />
            <EventList
              events={displayedEvents}
              selectedEventId={selectedEventId}
              selectedDate={selectedDate}
              onSelectEvent={id => {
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
            />
          </div>
        </aside>
      )}

      {/* Desktop Main Content */}
      <main
        className={`hidden md:block flex-1 overflow-y-auto h-screen ${
          isFullWidthDesktopView ? 'p-4 md:p-6' : 'p-4 md:p-6 md:pl-2'
        }`}
      >
        {/* Top Floating Glass Nav Pill Bar for Full-Width Workspace (Stats / Profile / Changelog) */}
        {isFullWidthDesktopView && (
          <div
            data-testid="desktop-floating-nav"
            className="max-w-5xl mx-auto mb-6 glass-chrome border rounded-full px-3.5 py-2 flex items-center justify-between gap-3 sticky top-0 z-30"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-100 pl-1">
                <div className="bg-gradient-to-br from-blue-600 to-indigo-600 text-white p-1.5 rounded-xl shadow-xs">
                  <Trophy size={15} />
                </div>
                <span className="hidden lg:inline">Sport Plánovač</span>
              </div>
              {renderDesktopNavTabs()}
            </div>

            <div className="flex items-center gap-2">
              {renderDesktopUtilityActions()}
              {renderDesktopUserMenuButton()}
            </div>
          </div>
        )}

        {showChangelog ? (
          <Suspense fallback={<LazyViewFallback />}>
            <ReleaseNotesPage onClose={() => setShowChangelog(false)} />
          </Suspense>
        ) : showProfile ? (
          <Suspense fallback={<LazyViewFallback />}>
            <PlayerDashboard
              currentUser={currentUser}
              events={events}
              allUsers={users}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onUpdateUser={handleUpdateProfile}
              onClose={() => setShowProfile(false)}
            />
          </Suspense>
        ) : showStats ? (
          <Suspense fallback={<LazyViewFallback />}>
            <StatsPage
              events={events}
              currentUser={currentUser}
              isLoading={isLoading}
              onClose={() => setShowStats(false)}
              sportConfigs={sportConfigs}
            />
          </Suspense>
        ) : selectedEvent ? (
          <ErrorBoundary fallbackMessage="Chyba při zobrazení detailu události">
            <EventDetail
              event={selectedEvent}
              currentUser={currentUser}
              bankAccounts={bankAccounts}
              sportConfigs={sportConfigs}
              allEvents={events}
              allUsers={users}
              onUpdate={updateEvent}
              onDelete={handleRequestDelete}
            />
          </ErrorBoundary>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 space-y-4 min-h-[50vh]">
            <div className="w-16 h-16 glass-surface rounded-full flex items-center justify-center">
              <CalendarIcon size={32} className="text-slate-400 dark:text-slate-500" />
            </div>
            <p className="text-lg font-medium text-center max-w-sm">
              {isUpcomingMode
                ? 'Vyberte událost ze seznamu nadcházejících.'
                : 'Vyberte událost z vybraného dne.'}
            </p>
          </div>
        )}
      </main>

      {/* ═══ MODALS (shared) ═══ */}
      {isModalOpen && (
        <CreateEventModal
          selectedDate={selectedDate || new Date()}
          onClose={() => setIsModalOpen(false)}
          onCreate={handleCreateEvent}
          sportConfigs={sportConfigs}
          bankAccounts={bankAccounts}
        />
      )}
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
          onShowChangelog={() => {
            setShowChangelog(true);
            setMobileView('changelog');
          }}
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
          onOpenProfile={() => {
            setShowProfile(true);
            setShowStats(false);
            setShowChangelog(false);
            setMobileView('profile');
          }}
          onOpenIssues={() => setShowIssueDrawer(true)}
          onOpenChangelog={() => {
            setShowChangelog(true);
            setShowStats(false);
            setMobileView('changelog');
          }}
          onExportICS={() => downloadICS(events)}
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
