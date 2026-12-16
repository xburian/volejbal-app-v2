import React, { useState, useMemo } from 'react';
import { Participant, User, SportConfig, EventGuest, SportEvent } from '@/types.ts';
import { Hand, AlertTriangle, Loader2, X, CheckCheck, UserPlus, Copy, Check, ArrowUpCircle } from 'lucide-react';
import type { ParticipantsState } from './hooks/useParticipants';
import type { PhotoUploadState } from './hooks/usePhotoUpload';
import { formatPaymentReminder } from '@/utils/shareSummary';

interface ParticipantListProps {
  sortedParticipants: Participant[];
  currentUser: User;
  sportConfig: SportConfig;
  countJoined: number;
  costPerPerson: number;
  isAtCapacity: boolean;
  isPastEvent: boolean;
  participants: ParticipantsState;
  photoUpload: PhotoUploadState;
  onSelectUser?: (userId: string) => void;
  allUsers?: User[];
  event?: SportEvent;
  accountNumber?: string;
}

export const ParticipantList: React.FC<ParticipantListProps> = ({
  sortedParticipants,
  currentUser,
  sportConfig,
  countJoined,
  costPerPerson,
  isAtCapacity,
  isPastEvent,
  participants,
  photoUpload,
  onSelectUser,
  allUsers = [],
  event,
  accountNumber = '',
}) => {
  const [showPlayerPicker, setShowPlayerPicker] = useState(false);
  const [playerQuery, setPlayerQuery] = useState('');
  const [showGuestForm, setShowGuestForm] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [reminderCopied, setReminderCopied] = useState(false);

  const guests: EventGuest[] = event?.guests || [];
  const joinedParticipants = sortedParticipants.filter(p => p.status === 'joined');
  const joinedGuests = guests.filter(g => g.status === 'joined');
  const paidCount =
    joinedParticipants.filter(p => p.hasPaid).length +
    joinedGuests.filter(g => g.hasPaid).length;
  const unpaidCount = countJoined - paidCount;

  const availableUsersToAdd = useMemo(() => {
    const joinedIds = new Set(joinedParticipants.map(p => p.userId));
    const q = playerQuery.trim().toLowerCase();
    return allUsers
      .filter(u => !joinedIds.has(u.id))
      .filter(u => !q || u.name.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, 'cs'));
  }, [allUsers, joinedParticipants, playerQuery]);

  const handleCopyReminder = async () => {
    if (!event) return;
    const text = formatPaymentReminder(event, costPerPerson, accountNumber || event.accountNumber);
    try {
      await navigator.clipboard.writeText(text);
      setReminderCopied(true);
      setTimeout(() => setReminderCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSubmitGuest = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = guestName.trim();
    if (!trimmed) return;
    participants.handleAddGuest?.(trimmed);
    setGuestName('');
    setShowGuestForm(false);
  };

  return (
  <div>
    <h3 className="text-lg font-semibold text-slate-700 mb-3 flex items-center justify-between gap-2 flex-wrap">
      <span className="flex items-center gap-2">
        Účastníci ({countJoined}/{sportConfig.maxPlayers})
        {isAtCapacity && (
          <span className="text-xs font-normal text-red-500 bg-red-50 px-2 py-0.5 rounded-full">Plná kapacita</span>
        )}
      </span>
      <span className="text-sm font-normal text-blue-600 bg-blue-50 px-2 py-1 rounded-full">
        {costPerPerson} Kč / os.
      </span>
    </h3>

    {/* Organizer quick actions: + Přidat hráče & + Host */}
    <div className="mb-3 flex flex-wrap items-center gap-2">
      {allUsers.length > 0 && (
        <button
          type="button"
          onClick={() => {
            setShowPlayerPicker(prev => !prev);
            setShowGuestForm(false);
          }}
          data-testid="add-proxy-player-btn"
          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
        >
          <UserPlus size={13} />
          + Přidat hráče
        </button>
      )}
      <button
        type="button"
        onClick={() => {
          setShowGuestForm(prev => !prev);
          setShowPlayerPicker(false);
        }}
        data-testid="add-guest-btn"
        className="inline-flex items-center gap-1 text-xs font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
      >
        <UserPlus size={13} />
        + Host
      </button>
    </div>

    {showPlayerPicker && (
      <div className="mb-3 p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2" data-testid="proxy-player-picker">
        <div className="flex items-center justify-between gap-2">
          <input
            type="text"
            value={playerQuery}
            onChange={e => setPlayerQuery(e.target.value)}
            placeholder="Hledat hráče ze seznamu..."
            className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
            data-testid="proxy-player-search"
            autoFocus
          />
          <button
            type="button"
            onClick={() => setShowPlayerPicker(false)}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
            title="Zavřít"
          >
            <X size={16} />
          </button>
        </div>
        <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 bg-white rounded-lg border border-slate-200">
          {availableUsersToAdd.length === 0 ? (
            <p className="text-xs text-slate-400 p-2.5 text-center italic">Žádní další hráči k přidání.</p>
          ) : (
            availableUsersToAdd.map(u => (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  participants.handleStatusChange(u.id, 'joined');
                  setShowPlayerPicker(false);
                  setPlayerQuery('');
                }}
                data-testid={`proxy-pick-user-${u.id}`}
                className="w-full flex items-center justify-between px-3 py-2 text-sm text-slate-700 hover:bg-blue-50 text-left transition-colors cursor-pointer"
              >
                <span className="font-medium truncate">{u.name}</span>
                <span className="text-xs font-semibold text-blue-600 shrink-0">
                  {isAtCapacity ? 'Na čekačku' : 'Přidat'}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    )}

    {showGuestForm && (
      <form
        onSubmit={handleSubmitGuest}
        className="mb-3 p-3 bg-purple-50/70 border border-purple-200 rounded-xl flex items-center gap-2"
        data-testid="guest-add-form"
      >
        <input
          type="text"
          value={guestName}
          onChange={e => setGuestName(e.target.value)}
          placeholder="Jméno hosta (+1)..."
          className="flex-1 px-2.5 py-1.5 bg-white border border-purple-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-purple-500"
          data-testid="guest-name-input"
          autoFocus
        />
        <button
          type="submit"
          data-testid="guest-submit-btn"
          className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
        >
          Přidat
        </button>
        <button
          type="button"
          onClick={() => setShowGuestForm(false)}
          className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
          title="Zrušit"
        >
          <X size={16} />
        </button>
      </form>
    )}

    {countJoined > 0 && (
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 border border-slate-200/80 rounded-lg">
        <span className="text-xs font-medium text-slate-600">
          Platby: <strong className="text-slate-800">{paidCount}/{countJoined}</strong>
        </span>
        <div className="flex items-center gap-1.5 flex-wrap">
          {unpaidCount > 0 && event && (
            <button
              type="button"
              onClick={handleCopyReminder}
              data-testid="copy-payment-reminder-btn"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md transition-colors cursor-pointer"
            >
              {reminderCopied ? <Check size={13} className="text-green-600" /> : <Copy size={13} />}
              {reminderCopied ? 'Zkopírováno!' : 'Kopírovat upomínku'}
            </button>
          )}
          {unpaidCount > 0 ? (
            <button
              type="button"
              onClick={participants.handleMarkAllPaid}
              disabled={participants.isMarkingAllPaid}
              data-testid="mark-all-paid-btn"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {participants.isMarkingAllPaid ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <CheckCheck size={14} />
              )}
              Označit vše zaplaceno
            </button>
          ) : (
            <span
              data-testid="all-paid-badge"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200"
            >
              <CheckCheck size={14} />
              Všichni zaplatili
            </span>
          )}
        </div>
      </div>
    )}

    {photoUpload.photoError && (
      <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm flex items-center gap-2">
        <AlertTriangle size={16} />
        {photoUpload.photoError}
      </div>
    )}

    {participants.capacityError && (
      <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm flex items-center gap-2">
        <AlertTriangle size={16} />
        {participants.capacityError}
      </div>
    )}

    {!participants.isCurrentUserJoined && participants.currentUserParticipant?.status !== 'waitlist' && !isPastEvent && (
      <div className="hidden md:flex gap-2 mb-4">
        <button
          onClick={() => participants.handleStatusChange(currentUser.id, 'joined')}
          disabled={participants.savingUsers.has(currentUser.id)}
          data-testid="participant-list-join-btn"
          className={`hidden md:flex flex-1 py-3 text-white rounded-xl font-bold shadow-md transition-all items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer ${
            isAtCapacity
              ? 'bg-amber-500 hover:bg-amber-600 shadow-amber-200'
              : 'bg-blue-600 hover:bg-blue-700 shadow-blue-200'
          }`}
        >
          {participants.savingUsers.has(currentUser.id) ? (
            <Loader2 size={20} className="animate-spin" />
          ) : (
            <Hand size={20} />
          )}
          {isAtCapacity ? 'Na čekací listinu' : 'Jdu hrát'}
        </button>
        <button
          type="button"
          onClick={() => participants.handleStatusChange(currentUser.id, 'maybe')}
          disabled={participants.savingUsers.has(currentUser.id)}
          data-testid="participant-list-maybe-btn"
          className={`px-4 py-3 rounded-xl font-bold border transition-all cursor-pointer disabled:opacity-70 ${
            participants.currentUserParticipant?.status === 'maybe'
              ? 'bg-amber-100 text-amber-800 border-amber-300'
              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-amber-50'
          }`}
        >
          Možná
        </button>
      </div>
    )}

    <div className="space-y-2">
      {sortedParticipants
        .filter(p => p.status !== 'declined' || p.userId === currentUser.id)
        .map(p => {
          const isMe = p.userId === currentUser.id;
          const isSaving = participants.savingUsers.has(p.userId);

          return (
            <div key={p.userId} className={`flex items-center justify-between p-2 border rounded-lg shadow-sm hover:shadow-md transition-shadow group ${isMe ? 'bg-blue-50 border-blue-200 ring-1 ring-blue-100' : 'bg-white border-slate-100'}`}>
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-1.5 h-8 rounded-full shrink-0 ${
                  p.status === 'joined' ? 'bg-green-500' :
                  p.status === 'declined' ? 'bg-red-500' :
                  p.status === 'waitlist' ? 'bg-amber-500' : 'bg-yellow-400'
                }`}></div>

                {isMe ? (
                  <div className="relative group/photo shrink-0">
                    <label className="cursor-pointer block">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={photoUpload.handlePhotoChange}
                        disabled={photoUpload.isUploadingPhoto}
                        className="hidden"
                      />
                      {p.photoUrl ? (
                        <img src={p.photoUrl} alt={p.name} className="w-8 h-8 rounded-full object-cover border-2 border-blue-400 hover:border-blue-500 transition-colors" />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-blue-200 text-blue-700 flex items-center justify-center font-bold text-sm border-2 border-blue-400 hover:border-blue-500 transition-colors">
                          {p.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      {photoUpload.isUploadingPhoto && (
                        <div className="absolute inset-0 bg-white/80 rounded-full flex items-center justify-center">
                          <Loader2 size={16} className="animate-spin text-blue-600" />
                        </div>
                      )}
                    </label>
                    {p.photoUrl && !photoUpload.isUploadingPhoto && (
                      <button
                        onClick={photoUpload.handleRemovePhoto}
                        className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full p-0.5 opacity-0 group-hover/photo:opacity-100 transition-opacity"
                        title="Odebrat fotku"
                      >
                        <X size={10} />
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectUser?.(p.userId)}
                    className="focus:outline-none cursor-pointer hover:opacity-80 transition-opacity shrink-0"
                    title={`Zobrazit profil hráče ${p.name}`}
                    data-testid={`participant-avatar-${p.userId}`}
                  >
                    {p.photoUrl ? (
                      <img src={p.photoUrl} alt={p.name} className="w-8 h-8 rounded-full object-cover border-2 border-slate-200" />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-sm border-2 border-slate-200">
                        {p.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                  </button>
                )}

                <div className="min-w-0">
                  <p
                    onClick={() => !isMe && onSelectUser?.(p.userId)}
                    className={`font-medium text-sm truncate ${
                      isMe ? 'text-blue-800' : 'text-slate-800 hover:text-blue-600 cursor-pointer'
                    }`}
                    title={!isMe ? `Zobrazit profil hráče ${p.name}` : undefined}
                    data-testid={`participant-name-${p.userId}`}
                  >
                    {p.name} {isMe && '(Já)'}
                  </p>
                  {isMe ? (
                    <>
                      <div className="hidden md:flex gap-2 text-xs mt-0.5">
                        <button
                          disabled={isSaving || isPastEvent}
                          onClick={() => participants.handleStatusChange(p.userId, 'joined')}
                          className={`hover:underline disabled:opacity-50 disabled:cursor-not-allowed ${p.status === 'joined' ? 'font-bold text-green-600' : 'text-slate-400'}`}
                        >Jdu</button>
                        <span className="text-slate-300">|</span>
                        <button
                          disabled={isSaving || isPastEvent}
                          onClick={() => participants.handleStatusChange(p.userId, 'maybe')}
                          data-testid="participant-status-maybe-btn"
                          className={`hover:underline disabled:opacity-50 disabled:cursor-not-allowed ${p.status === 'maybe' ? 'font-bold text-amber-600' : 'text-slate-400'}`}
                        >Možná</button>
                        <span className="text-slate-300">|</span>
                        <button
                          disabled={isSaving || isPastEvent}
                          onClick={() => participants.handleStatusChange(p.userId, 'declined')}
                          className={`hover:underline disabled:opacity-50 disabled:cursor-not-allowed ${p.status === 'declined' ? 'font-bold text-red-600' : 'text-slate-400'}`}
                        >Nejdu</button>
                      </div>
                      <div className="md:hidden text-xs mt-0.5 font-medium text-blue-700">
                        {p.status === 'joined' ? 'Jde hrát' : p.status === 'declined' ? 'Nejde' : p.status === 'waitlist' ? 'Čeká na místo' : 'Možná'}
                      </div>
                    </>
                  ) : (
                    <div className="text-xs mt-0.5 font-medium text-slate-500 flex items-center gap-1">
                      {p.status === 'joined' ? 'Jde hrát' : p.status === 'declined' ? 'Nejde' : p.status === 'waitlist' ? 'Čeká na místo' : 'Možná'}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {p.status === 'joined' && (
                  <label className="flex items-center gap-2 cursor-pointer select-none group/checkbox p-1 rounded hover:bg-slate-50 transition-colors">
                    <span className="w-4 h-4 flex items-center justify-center shrink-0">
                      {isSaving ? (
                        <Loader2 size={16} className="animate-spin text-blue-500" />
                      ) : (
                        <input
                          type="checkbox"
                          checked={p.hasPaid}
                          onChange={() => participants.handlePaymentToggle(p.userId, p.hasPaid)}
                          className="w-4 h-4 rounded border-slate-300 text-green-600 focus:ring-green-500 cursor-pointer"
                        />
                      )}
                    </span>
                    <span className={`text-xs w-[4.5rem] ${p.hasPaid ? 'text-green-600 font-medium' : 'text-slate-500'}`}>
                      {p.hasPaid ? 'Zaplaceno' : 'Nezaplaceno'}
                    </span>
                  </label>
                )}

                {!isMe && p.status === 'waitlist' && !isAtCapacity && (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => participants.handleStatusChange(p.userId, 'joined')}
                    title="Zařadit na volné místo"
                    data-testid={`proxy-promote-${p.userId}`}
                    className="p-1 text-emerald-600 hover:bg-emerald-50 rounded transition-colors cursor-pointer"
                  >
                    <ArrowUpCircle size={15} />
                  </button>
                )}

                {!isMe && (p.status === 'joined' || p.status === 'waitlist' || p.status === 'maybe') && (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => participants.handleStatusChange(p.userId, 'declined')}
                    title="Odhlásit hráče"
                    data-testid={`proxy-decline-${p.userId}`}
                    className="p-1 text-slate-300 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer opacity-70 group-hover:opacity-100"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>
          );
        })}

      {/* Guest ("+1" / Host) rows */}
      {guests.map(g => (
        <div
          key={g.id}
          data-testid={`guest-row-${g.id}`}
          className="flex items-center justify-between p-2 border border-purple-100 bg-purple-50/40 rounded-lg shadow-2xs group"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-1.5 h-8 rounded-full shrink-0 ${g.status === 'joined' ? 'bg-purple-500' : 'bg-amber-500'}`} />
            <div className="w-8 h-8 rounded-full bg-purple-200 text-purple-700 flex items-center justify-center font-bold text-xs shrink-0">
              +1
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="font-medium text-sm text-slate-800 truncate">{g.name}</p>
                <span className="text-[10px] font-bold bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded-full shrink-0">
                  Host
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate">
                Pozval(a): {g.invitedByName} • {g.status === 'joined' ? 'Jde hrát' : 'Čeká na místo'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {g.status === 'joined' && (
              <label className="flex items-center gap-2 cursor-pointer select-none p-1 rounded hover:bg-white/70 transition-colors">
                <input
                  type="checkbox"
                  checked={g.hasPaid}
                  onChange={() => participants.handleToggleGuestPaid(g.id)}
                  className="w-4 h-4 rounded border-slate-300 text-green-600 focus:ring-green-500 cursor-pointer"
                />
                <span className={`text-xs w-[4.5rem] ${g.hasPaid ? 'text-green-600 font-medium' : 'text-slate-500'}`}>
                  {g.hasPaid ? 'Zaplaceno' : 'Nezaplaceno'}
                </span>
              </label>
            )}
            <button
              type="button"
              onClick={() => participants.handleRemoveGuest(g.id)}
              title="Odebrat hosta"
              data-testid={`remove-guest-${g.id}`}
              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      ))}

      {sortedParticipants.length === 0 && guests.length === 0 && (
        <p className="text-center text-slate-400 py-4 italic">Zatím žádní účastníci.</p>
      )}
    </div>
  </div>
  );
};
