import React, { useMemo, useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { SportEvent, User, BankAccount, SportConfig, SPORT_EMOJI, resolveSportConfig } from '@/types.ts';
import { convertToCZIBAN } from '@/utils/iban.ts';
import { Loader2, ChevronDown, AlertTriangle } from 'lucide-react';
import { format } from 'date-fns';
import { cs } from 'date-fns/locale';

import { useTeamManagement } from './hooks/useTeamManagement';
import { useScoreTracking } from './hooks/useScoreTracking';
import { useParticipants } from './hooks/useParticipants';
import { usePhotoUpload } from './hooks/usePhotoUpload';

import { EventDetailHeader } from './EventDetailHeader';
import { ParticipantList } from './ParticipantList';
import { WaitlistSection } from './WaitlistSection';
import { TeamSection } from './TeamSection';
import { PaymentSection } from './PaymentSection';
import { EventAwardsSection } from './EventAwardsSection';
import { EventBottomActionDock } from './EventBottomActionDock';
import { PublicPlayerModal } from '../PlayerDashboard/PublicPlayerModal';
import { computePlayerGamification } from '@/services/gamificationEngine';
import { ErrorBoundary } from '../ErrorBoundary';

interface EventDetailProps {
  event: SportEvent;
  currentUser: User;
  bankAccounts: BankAccount[];
  sportConfigs: SportConfig[];
  allEvents: SportEvent[];
  allUsers?: User[];
  onUpdate: (updatedEvent: SportEvent) => void;
  onDelete: (id: string) => void;
}

export const EventDetail: React.FC<EventDetailProps> = ({
  event,
  currentUser,
  bankAccounts = [],
  sportConfigs = [],
  allEvents = [],
  allUsers = [],
  onUpdate,
  onDelete,
}) => {
  // ── Cost, location & time editing state ──
  const [isEditingCost, setIsEditingCost] = useState(false);
  const [tempTotalCost, setTempTotalCost] = useState(String(event.totalCost));
  const [isEditingLocation, setIsEditingLocation] = useState(false);
  const [tempLocation, setTempLocation] = useState(event.location);
  const [isEditingTime, setIsEditingTime] = useState(false);
  const [tempTime, setTempTime] = useState(event.time);
  const [isCopied, setIsCopied] = useState(false);
  const [inspectingUserId, setInspectingUserId] = useState<string | null>(null);
  const [isHeaderExpanded, setIsHeaderExpanded] = useState(false);

  useEffect(() => {
    setTempTotalCost(String(event.totalCost));
    setIsEditingCost(false);
    setTempLocation(event.location);
    setIsEditingLocation(false);
    setTempTime(event.time);
    setIsEditingTime(false);
    setIsHeaderExpanded(false);
  }, [event.id, event.totalCost, event.location, event.time]);

  // ── Resolve sport config ──
  const sportConfig = useMemo(
    () => resolveSportConfig(event.sportType, sportConfigs),
    [event.sportType, sportConfigs],
  );

  // ── Derived participant data ──
  const sortedParticipants = useMemo(() => {
    const safe = Array.isArray(event.participants) ? event.participants : [];
    return [...safe].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'cs'));
  }, [event.participants]);
  const joinedParticipants = sortedParticipants.filter(p => p.status === 'joined');
  const waitlistedParticipants = sortedParticipants.filter(p => p.status === 'waitlist');
  const countJoined = joinedParticipants.length;
  const costPerPerson = countJoined > 0 ? Math.ceil(event.totalCost / countJoined) : 0;
  const isAtCapacity = countJoined >= sportConfig.maxPlayers;
  const isPastEvent = new Date(event.date + 'T23:59:59') < new Date();
  const minPlayers = sportConfig.minPlayers;
  const missingForMin = Math.max(0, minPlayers - countJoined);
  const isBelowMinPlayers = !isPastEvent && missingForMin > 0;

  // ── Bank account / QR derived data ──
  const selectedBankAccount = useMemo(() => {
    if (event.selectedBankAccountId) {
      return bankAccounts.find(a => a.id === event.selectedBankAccountId) || null;
    }
    return null;
  }, [event.selectedBankAccountId, bankAccounts]);

  const effectiveAccountNumber = selectedBankAccount?.accountNumber || event.accountNumber || '';
  const selectedAccountOwner = selectedBankAccount?.ownerName || '';
  const iban = useMemo(() => convertToCZIBAN(effectiveAccountNumber), [effectiveAccountNumber]);
  const qrString = iban
    ? `SPD*1.0*ACC:${iban}*AM:${costPerPerson}.00*CC:CZK*MSG:${sportConfig.label} ${event.date}`
    : null;

  // ── Hooks ──
  const scoreTracking = useScoreTracking({ event, onUpdate });

  const teamManagement = useTeamManagement({
    event,
    joinedParticipants,
    sportConfig,
    allEvents,
    onUpdate,
    onScoreReset: scoreTracking.resetScores,
  });

  const participants = useParticipants({ event, currentUser, sportConfig, onUpdate });

  const photoUpload = usePhotoUpload({
    currentUser,
    refreshEventData: participants.refreshEventData,
  });

  // ── Cost handlers ──
  const handleSaveCost = () => {
    onUpdate({ ...event, totalCost: Number(tempTotalCost) || 0 });
    setIsEditingCost(false);
  };

  const handleCancelCostEdit = () => {
    setTempTotalCost(String(event.totalCost));
    setIsEditingCost(false);
  };

  // ── Location handlers ──
  const handleSaveLocation = () => {
    const trimmed = tempLocation.trim();
    if (trimmed) {
      onUpdate({ ...event, location: trimmed });
    }
    setIsEditingLocation(false);
  };

  const handleCancelLocationEdit = () => {
    setTempLocation(event.location);
    setIsEditingLocation(false);
  };

  // ── Time handlers ──
  const handleSaveTime = () => {
    const trimmed = tempTime.trim();
    if (trimmed && trimmed !== event.time) {
      onUpdate({ ...event, time: trimmed });
    }
    setIsEditingTime(false);
  };

  const handleCancelTimeEdit = () => {
    setTempTime(event.time);
    setIsEditingTime(false);
  };

  const handleBankAccountChange = (value: string) => {
    const selected = bankAccounts.find(a => a.id === value);
    if (selected) {
      onUpdate({ ...event, selectedBankAccountId: selected.id, accountNumber: selected.accountNumber });
    }
  };

  const handleCopyToClipboard = async () => {
    if (effectiveAccountNumber) {
      try {
        await navigator.clipboard.writeText(effectiveAccountNumber);
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
      } catch (err) {
        console.error('Failed to copy:', err);
      }
    }
  };

  // ── Multisport card holders among joined participants ──
  const multisportUsers = useMemo(() => {
    return joinedParticipants
      .filter(p => {
        const user = allUsers.find(u => u.id === p.userId);
        return user?.hasMultisportCard === true;
      })
      .map(p => ({ name: p.name }));
  }, [joinedParticipants, allUsers]);

  // ── Formatted event date for collapsible mobile banner ──
  const formattedDate = useMemo(() => {
    try {
      const d = new Date(event.date + 'T00:00:00');
      const raw = format(d, 'EEE d. M.', { locale: cs });
      return raw.charAt(0).toUpperCase() + raw.slice(1);
    } catch {
      return event.date;
    }
  }, [event.date]);

  // ── Mobile Tab & Swipe Navigation State ──
  const [activeTab, setActiveTab] = useState<'roster' | 'game' | 'payment'>('roster');
  const [tabDirection, setTabDirection] = useState<'right' | 'left'>('right');
  const TABS: Array<'roster' | 'game' | 'payment'> = ['roster', 'game', 'payment'];
  const touchStartX = useRef<number>(0);
  const touchStartY = useRef<number>(0);
  const touchStartTime = useRef<number>(0);

  const handleTabChange = (nextTab: 'roster' | 'game' | 'payment') => {
    if (nextTab === activeTab) return;
    const currentIndex = TABS.indexOf(activeTab);
    const nextIndex = TABS.indexOf(nextTab);
    setTabDirection(nextIndex >= currentIndex ? 'right' : 'left');
    setActiveTab(nextTab);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('.overflow-x-auto, input, select, textarea, [data-no-swipe]')) {
      touchStartX.current = 0;
      return;
    }
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
    touchStartTime.current = Date.now();
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === 0) return;
    if (e.changedTouches.length !== 1) return;
    const touchEndX = e.changedTouches[0].clientX;
    const touchEndY = e.changedTouches[0].clientY;
    const deltaX = touchEndX - touchStartX.current;
    const deltaY = touchEndY - touchStartY.current;
    const elapsed = Date.now() - touchStartTime.current;

    touchStartX.current = 0;

    if (Math.abs(deltaX) >= 45 && Math.abs(deltaX) > Math.abs(deltaY) * 1.5 && elapsed < 600) {
      const currentIndex = TABS.indexOf(activeTab);
      if (deltaX < 0 && currentIndex < TABS.length - 1) {
        handleTabChange(TABS[currentIndex + 1]);
      } else if (deltaX > 0 && currentIndex > 0) {
        handleTabChange(TABS[currentIndex - 1]);
      }
    }
  };

  const handleTouchCancel = () => {
    touchStartX.current = 0;
  };

  // ── Action Dock Handlers ──
  const isWaitlisted = waitlistedParticipants.some(p => p.userId === currentUser.id);

  const handleJoinOrWaitlist = () => {
    participants.handleStatusChange(currentUser.id, 'joined');
  };

  const handleDecline = () => {
    participants.handleStatusChange(currentUser.id, 'declined');
  };

  const handleGoToPayment = () => {
    handleTabChange('payment');
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      try {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch {
        // Fallback for environments lacking smooth scroll support
      }
    }
  };

  // ── Inspected player for Public Profile Modal ──
  const inspectingUser = useMemo(() => {
    if (!inspectingUserId) return null;
    const found = allUsers.find(u => u.id === inspectingUserId);
    if (found) return found;
    const part = event.participants?.find(p => p.userId === inspectingUserId);
    if (part) {
      return {
        id: part.userId,
        name: part.name,
        photoUrl: part.photoUrl,
      } as User;
    }
    return null;
  }, [inspectingUserId, allUsers, event.participants]);

  const inspectingGamification = useMemo(() => {
    if (!inspectingUser) return null;
    const allTeamUserIds = allUsers.map(u => u.id);
    return computePlayerGamification(allEvents, inspectingUser.id, inspectingUser, allTeamUserIds);
  }, [inspectingUser, allEvents, allUsers]);

  const tabAnimationClass = tabDirection === 'right' ? 'animate-tab-slide-in-right' : 'animate-tab-slide-in-left';

  // IMPORTANT: On mobile (< md), this outer container intentionally avoids transform & backdrop-filter
  // so that EventBottomActionDock's `position: fixed` always anchors cleanly to the viewport.
  return (
    <div className="bg-transparent md:glass-surface-elevated md:rounded-3xl border-0 md:overflow-hidden flex flex-col md:h-full relative pb-28 md:pb-0">
      {participants.isLoading && (
        <div className="absolute inset-0 bg-white/50 dark:bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center">
          <Loader2 className="animate-spin text-blue-600 dark:text-blue-400" />
        </div>
      )}

      {/* Mobile Sticky Segmented Control (pinned under MobileHeader) */}
      <div
        className="md:hidden sticky top-[calc(56px+env(safe-area-inset-top,0px))] z-20 glass-chrome px-4 pt-2.5 pb-2 border-b"
        data-testid="event-detail-mobile-tabs"
      >
        <div className="glass-pill-control p-1 rounded-2xl flex items-center gap-1">
          <button
            type="button"
            data-testid="tab-roster"
            onClick={() => handleTabChange('roster')}
            className={`flex-1 py-2 px-2 min-h-[38px] text-xs font-bold rounded-xl transition-all duration-200 text-center cursor-pointer active:scale-95 ${
              activeTab === 'roster'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
            }`}
          >
            Účastníci ({countJoined})
          </button>
          <button
            type="button"
            data-testid="tab-game"
            onClick={() => handleTabChange('game')}
            className={`flex-1 py-2 px-2 min-h-[38px] text-xs font-bold rounded-xl transition-all duration-200 text-center cursor-pointer active:scale-95 ${
              activeTab === 'game'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
            }`}
          >
            Týmy & Skóre
          </button>
          <button
            type="button"
            data-testid="tab-payment"
            onClick={() => handleTabChange('payment')}
            className={`flex-1 py-2 px-2 min-h-[38px] text-xs font-bold rounded-xl transition-all duration-200 text-center cursor-pointer active:scale-95 ${
              activeTab === 'payment'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
            }`}
          >
            Platba ({costPerPerson} Kč)
          </button>
        </div>
      </div>

      {/* Mobile Collapsible Header Accordion Banner */}
      <div
        className="md:hidden border-b border-slate-200/70 dark:border-white/10 bg-white/80 dark:bg-slate-900/70"
        data-testid="event-detail-mobile-collapsible-header"
      >
        <button
          type="button"
          onClick={() => setIsHeaderExpanded(prev => !prev)}
          data-testid="event-detail-header-toggle"
          aria-expanded={isHeaderExpanded}
          className="w-full min-h-[44px] flex items-center justify-between px-4 py-2.5 bg-slate-50/80 dark:bg-slate-800/50 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 transition-colors text-left cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0 pr-2">
            <span className="text-sm shrink-0">
              {sportConfig?.type ? (SPORT_EMOJI[sportConfig.type] ?? '🏐') : '🏐'}
            </span>
            <span
              data-testid="mobile-header-summary"
              className="text-xs text-slate-700 dark:text-slate-200 font-semibold truncate"
            >
              {`${formattedDate} • ${event.time} • ${event.location} • ${costPerPerson} Kč/os.`}
            </span>
          </div>
          <div className="flex items-center gap-1 text-[11px] font-bold text-blue-600 dark:text-blue-400 shrink-0 ml-1">
            <span>{isHeaderExpanded ? 'Méně' : 'Info'}</span>
            <ChevronDown
              size={14}
              className={`transform transition-transform duration-200 ${isHeaderExpanded ? 'rotate-180' : ''}`}
            />
          </div>
        </button>
      </div>

      {/* Event Detail Header: Collapsible on mobile, always visible on desktop */}
      <div
        className={isHeaderExpanded ? 'block animate-fade-in' : 'hidden md:block'}
        data-testid="event-detail-header-container"
      >
        <ErrorBoundary fallbackMessage="Chyba v hlavičce">
          <EventDetailHeader
            event={event}
            sportConfig={sportConfig}
            countJoined={countJoined}
            costPerPerson={costPerPerson}
            isEditingCost={isEditingCost}
            tempTotalCost={tempTotalCost}
            onTempTotalCostChange={setTempTotalCost}
            onStartEditCost={() => setIsEditingCost(true)}
            onSaveCost={handleSaveCost}
            onCancelCostEdit={handleCancelCostEdit}
            isEditingTime={isEditingTime}
            tempTime={tempTime}
            onTempTimeChange={setTempTime}
            onStartEditTime={() => setIsEditingTime(true)}
            onSaveTime={handleSaveTime}
            onCancelTimeEdit={handleCancelTimeEdit}
            isEditingLocation={isEditingLocation}
            tempLocation={tempLocation}
            onTempLocationChange={setTempLocation}
            onStartEditLocation={() => setIsEditingLocation(true)}
            onSaveLocation={handleSaveLocation}
            onCancelLocationEdit={handleCancelLocationEdit}
            onDelete={onDelete}
          />
        </ErrorBoundary>
      </div>

      {/* Main Content Area */}
      <div
        className="p-4 sm:p-6 md:p-6 md:flex-1 md:overflow-y-auto pb-6 overscroll-contain custom-scrollbar touch-pan-y"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        data-testid="event-detail-swipeable-content"
      >
        {isBelowMinPlayers && (
          <div
            data-testid="min-players-warning-banner"
            role="status"
            className="mb-4 sm:mb-6 p-3.5 sm:p-4 bg-amber-50/90 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-700/50 rounded-2xl flex items-start gap-3 text-amber-900 dark:text-amber-100"
          >
            <div className="bg-amber-100 dark:bg-amber-900/70 text-amber-700 dark:text-amber-300 p-1.5 rounded-lg shrink-0 mt-0.5">
              <AlertTriangle size={18} />
            </div>
            <div className="min-w-0">
              <p className="font-bold text-sm">
                Nedostatek hráčů (přihlášeno {countJoined} z min. {minPlayers})
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-200/90 mt-0.5">
                Do minimálního počtu hráčů pro hru chybí ještě {missingForMin}{' '}
                {missingForMin === 1 ? 'hráč' : missingForMin < 5 ? 'hráči' : 'hráčů'}.
              </p>
            </div>
          </div>
        )}

        <div className="grid lg:grid-cols-2 gap-6 lg:gap-8">
          {/* Left Column: Participants & Teams */}
          <div className="flex flex-col gap-6">
            <div
              data-testid="tab-content-roster"
              className={
                activeTab === 'roster'
                  ? `flex flex-col gap-6 md:animate-none ${tabAnimationClass}`
                  : 'hidden md:flex md:flex-col md:gap-6'
              }
            >
              <ErrorBoundary fallbackMessage="Chyba v seznamu účastníků">
                <ParticipantList
                  sortedParticipants={sortedParticipants}
                  currentUser={currentUser}
                  sportConfig={sportConfig}
                  countJoined={countJoined}
                  costPerPerson={costPerPerson}
                  isAtCapacity={isAtCapacity}
                  isPastEvent={isPastEvent}
                  participants={participants}
                  photoUpload={photoUpload}
                  onSelectUser={setInspectingUserId}
                />
              </ErrorBoundary>

              <ErrorBoundary fallbackMessage="Chyba v čekací listině">
                <WaitlistSection
                  waitlistedParticipants={waitlistedParticipants}
                  currentUser={currentUser}
                />
              </ErrorBoundary>
            </div>

            <div
              data-testid="tab-content-game"
              className={
                activeTab === 'game'
                  ? `flex flex-col gap-6 md:animate-none ${tabAnimationClass}`
                  : 'hidden md:flex md:flex-col md:gap-6'
              }
            >
              <ErrorBoundary fallbackMessage="Chyba v sekci týmů">
                <TeamSection
                  event={event}
                  teamManagement={teamManagement}
                  scoreTracking={scoreTracking}
                  onSelectUser={setInspectingUserId}
                />
              </ErrorBoundary>

              <ErrorBoundary fallbackMessage="Chyba v ocenění zápasu">
                <EventAwardsSection
                  event={event}
                  allUsers={allUsers}
                  onUpdate={onUpdate}
                />
              </ErrorBoundary>
            </div>
          </div>

          {/* Right Column: Payment Info */}
          <div
            data-testid="tab-content-payment"
            className={
              activeTab === 'payment'
                ? `block md:animate-none ${tabAnimationClass}`
                : 'hidden md:block'
            }
          >
            <ErrorBoundary fallbackMessage="Chyba v platebních údajích">
              <PaymentSection
                event={event}
                bankAccounts={bankAccounts}
                effectiveAccountNumber={effectiveAccountNumber}
                selectedAccountOwner={selectedAccountOwner}
                iban={iban}
                qrString={qrString}
                costPerPerson={costPerPerson}
                countJoined={countJoined}
                isCopied={isCopied}
                onCopyToClipboard={handleCopyToClipboard}
                onBankAccountChange={handleBankAccountChange}
                multisportUsers={multisportUsers}
              />
            </ErrorBoundary>
          </div>
        </div>
      </div>

      {/* Floating Action Dock for Mobile */}
      <EventBottomActionDock
        isCurrentUserJoined={participants.isCurrentUserJoined}
        isWaitlisted={isWaitlisted}
        isAtCapacity={isAtCapacity}
        countJoined={countJoined}
        maxPlayers={sportConfig.maxPlayers}
        costPerPerson={costPerPerson}
        hasPaid={participants.currentUserParticipant?.hasPaid ?? false}
        isSaving={participants.savingUsers.has(currentUser.id)}
        onJoinOrWaitlist={handleJoinOrWaitlist}
        onDecline={handleDecline}
        onGoToPayment={handleGoToPayment}
      />

      {/* Public Player Profile Modal portaled to document.body */}
      {inspectingUser &&
        inspectingGamification &&
        (typeof document !== 'undefined' ? (
          createPortal(
            <PublicPlayerModal
              user={inspectingUser}
              gamification={inspectingGamification}
              onClose={() => setInspectingUserId(null)}
            />,
            document.body
          )
        ) : (
          <PublicPlayerModal
            user={inspectingUser}
            gamification={inspectingGamification}
            onClose={() => setInspectingUserId(null)}
          />
        ))}
    </div>
  );
};
