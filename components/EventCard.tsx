import React from 'react';
import { SportEvent, SPORT_EMOJI, SportType, SportConfig, User, Participant, resolveSportConfig } from '../types';
import { calculateEventPricing, getJoinedHeadcount, getParticipantShare } from '../utils/pricing';
import { Trash2, ChevronRight, MessageSquare, Loader2 } from 'lucide-react';
import { format } from 'date-fns';
import { cs } from 'date-fns/locale';

interface EventCardProps {
  event: SportEvent;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  /** When true, shows a chevron instead of delete button (for mobile drill-down) */
  showChevron?: boolean;
  sportConfigs?: SportConfig[];
  maxPlayers?: number;
  currentUser?: User | null;
  allUsers?: User[];
  onQuickRsvp?: (eventId: string, status: 'joined' | 'declined') => void;
  isRsvpSaving?: boolean;
}

const STATUS_BADGE: Record<Participant['status'], { label: string; className: string }> = {
  joined: { label: '✓ Jdu', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  waitlist: { label: '⏳ Čekačka', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  declined: { label: '✗ Nejdu', className: 'bg-rose-50 text-rose-700 border-rose-200' },
  maybe: { label: '? Možná', className: 'bg-yellow-50 text-yellow-700 border-yellow-200' },
};

export const EventCard: React.FC<EventCardProps> = ({
  event,
  isSelected,
  onSelect,
  onDelete,
  showChevron = false,
  sportConfigs,
  maxPlayers,
  currentUser,
  allUsers = [],
  onQuickRsvp,
  isRsvpSaving = false,
}) => {
  const joinedParticipants = (event.participants || []).filter(p => p.status === 'joined');
  const joinedGuests = (event.guests || []).filter(g => g.status === 'joined');
  const joinedCount = getJoinedHeadcount(event);
  const sportType = (event.sportType ?? 'volejbal') as SportType;
  const emoji = SPORT_EMOJI[sportType] ?? '🏅';

  // Capacity calculation
  const resolvedConfig = resolveSportConfig(sportType, sportConfigs);
  const effectiveMax = Math.max(1, maxPlayers ?? resolvedConfig.maxPlayers);
  const spotsRemaining = Math.max(0, effectiveMax - joinedCount);
  const isFull = joinedCount >= effectiveMax;

  let capacityText: string;
  let capacityStyle: string;

  if (isFull) {
    capacityText = 'Plno';
    capacityStyle = 'bg-red-50 text-red-700 border-red-200';
  } else if (spotsRemaining <= 2) {
    capacityText = `${spotsRemaining} ${spotsRemaining === 1 ? 'volné místo' : 'volná místa'}`;
    capacityStyle = 'bg-amber-50 text-amber-700 border-amber-200';
  } else {
    capacityText = `${spotsRemaining} ${spotsRemaining < 5 ? 'volná místa' : 'volných míst'}`;
    capacityStyle = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }

  // Cost calculation via unified pricing engine
  const totalCost = Math.max(0, Number(event.totalCost) || 0);
  const pricing = calculateEventPricing(event, allUsers, resolvedConfig);
  const displayShare = currentUser
    ? getParticipantShare(event, currentUser.id, allUsers, resolvedConfig)
    : pricing.regularCostPerPerson;
  const costText = totalCost <= 0
    ? '0 Kč'
    : joinedCount > 0
      ? `${displayShare} Kč / os.`
      : `${totalCost} Kč`;

  // Current user's RSVP status & quick RSVP eligibility
  const myParticipation = currentUser
    ? (event.participants || []).find(p => p.userId === currentUser.id)
    : undefined;
  const myStatus = myParticipation?.status;
  const isUpcoming = new Date(event.date + 'T23:59:59') >= new Date();
  const isAlreadyRegistered = myStatus === 'joined' || myStatus === 'waitlist';

  // Mini-avatar roster (real joined participants + joined guests)
  const avatarEntries: { id: string; name: string; photoUrl?: string }[] = [
    ...joinedParticipants.map(p => ({ id: p.userId, name: p.name, photoUrl: p.photoUrl })),
    ...joinedGuests.map(g => ({ id: g.id, name: g.name })),
  ].slice(0, 3);

  const commentsCount = event.comments?.length ?? 0;

  return (
    <div
      data-testid={`event-card-${event.id}`}
      onClick={() => onSelect(event.id)}
      className={`
        p-3.5 sm:p-4 rounded-xl border transition-all cursor-pointer group relative
        min-h-[72px] sm:min-h-[80px] flex flex-col justify-between gap-2
        ${isSelected
          ? 'bg-blue-50 border-blue-200 shadow-sm ring-1 ring-blue-200'
          : 'bg-white border-slate-100 hover:border-blue-300 hover:shadow-md'}
      `}
    >
      <div className="flex justify-between items-start gap-2">
        <div className="min-w-0 flex-1">
          <h4 className={`font-bold pr-2 flex items-center gap-1.5 text-sm sm:text-base leading-tight ${isSelected ? 'text-blue-900' : 'text-slate-800'}`}>
            <span data-testid="sport-emoji">{emoji}</span>
            <span className="truncate">{event.title}</span>
          </h4>
          {(myStatus || commentsCount > 0) && (
            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
              {myStatus && (
                <span
                  data-testid={`event-card-rsvp-badge-${event.id}`}
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${STATUS_BADGE[myStatus].className}`}
                >
                  {STATUS_BADGE[myStatus].label}
                </span>
              )}
              {commentsCount > 0 && (
                <span
                  data-testid={`event-card-comments-${event.id}`}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded-full"
                >
                  <MessageSquare size={10} />
                  {commentsCount}
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-col items-end gap-0.5 shrink-0">
          <span className={`text-xs font-bold ${isSelected ? 'text-blue-600' : 'text-slate-500'}`}>
            {format(new Date(event.date), 'd. M.', { locale: cs })}
          </span>
          <span className="text-xs font-mono bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
            {event.time}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs sm:text-sm text-slate-500 mt-1 gap-2 flex-wrap">
        <span className="truncate max-w-[140px] sm:max-w-[180px] text-slate-600 font-medium">{event.location}</span>
        <div className="flex items-center gap-2 shrink-0">
          {currentUser && onQuickRsvp && isUpcoming && (
            <button
              type="button"
              disabled={isRsvpSaving}
              data-testid={`quick-rsvp-btn-${event.id}`}
              onClick={(e) => {
                e.stopPropagation();
                onQuickRsvp(event.id, isAlreadyRegistered ? 'declined' : 'joined');
              }}
              className={`px-2 py-0.5 rounded-full text-xs font-bold border transition-colors cursor-pointer disabled:opacity-60 ${
                isAlreadyRegistered
                  ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                  : isFull
                    ? 'bg-amber-500 text-white border-amber-500 hover:bg-amber-600'
                    : 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
              }`}
              title={isAlreadyRegistered ? 'Odhlásit se z akce' : isFull ? 'Přihlásit na čekací listinu' : 'Rychle se přihlásit'}
            >
              {isRsvpSaving ? (
                <Loader2 size={12} className="animate-spin inline" />
              ) : isAlreadyRegistered ? (
                'Odhlásit'
              ) : isFull ? (
                '⏳ Čekačka'
              ) : (
                '✓ Jdu'
              )}
            </button>
          )}
          <span
            data-testid="capacity-pill"
            className={`text-xs font-medium px-2 py-0.5 rounded-full border ${capacityStyle}`}
          >
            {capacityText}
          </span>
          <span
            data-testid="cost-display"
            className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-full"
          >
            {costText}
          </span>
          <ParticipantCount count={joinedCount} avatars={avatarEntries} />
          {showChevron ? (
            <span className="text-slate-300 group-hover:text-slate-500 transition-colors">
              <ChevronRight size={18} />
            </span>
          ) : (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete(event.id);
              }}
              className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors z-10"
              title="Smazat událost"
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const ParticipantCount: React.FC<{
  count: number;
  avatars: { id: string; name: string; photoUrl?: string }[];
}> = ({ count, avatars }) => (
  <div className="flex items-center gap-1 text-xs font-medium">
    <div className="flex -space-x-2">
      {avatars.map((a) =>
        a.photoUrl ? (
          <img
            key={a.id}
            src={a.photoUrl}
            alt={a.name}
            title={a.name}
            className="w-5 h-5 rounded-full object-cover border-2 border-white"
          />
        ) : (
          <div
            key={a.id}
            title={a.name}
            className="w-5 h-5 rounded-full bg-blue-100 border-2 border-white flex items-center justify-center text-[8px] font-bold text-blue-700"
          >
            {a.name.charAt(0).toUpperCase()}
          </div>
        ),
      )}
    </div>
    <span>{count}</span>
  </div>
);
