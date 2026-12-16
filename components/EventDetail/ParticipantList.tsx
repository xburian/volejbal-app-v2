import React from 'react';
import { Participant, User, SportConfig } from '@/types.ts';
import { Hand, AlertTriangle, Loader2, X, CheckCheck, Check } from 'lucide-react';
import type { ParticipantsState } from './hooks/useParticipants';
import type { PhotoUploadState } from './hooks/usePhotoUpload';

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
}) => {
  const joinedParticipants = sortedParticipants.filter(p => p.status === 'joined');
  const paidCount = joinedParticipants.filter(p => p.hasPaid).length;
  const unpaidCount = joinedParticipants.length - paidCount;

  return (
    <div>
      <h3 className="text-lg font-semibold text-slate-800 dark:text-slate-100 mb-4 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          Účastníci ({countJoined}/{sportConfig.maxPlayers})
          {isAtCapacity && (
            <span className="text-xs font-medium text-red-600 dark:text-red-300 bg-red-50 dark:bg-red-950/60 px-2.5 py-0.5 rounded-full border border-red-200 dark:border-red-800/50">
              Plná kapacita
            </span>
          )}
        </span>
        <span className="text-sm font-semibold text-blue-600 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-800/50 px-2.5 py-1 rounded-full">
          {costPerPerson} Kč / os.
        </span>
      </h3>

      {countJoined > 0 && (
        <div className="mb-3 flex items-center justify-between gap-2 px-3 py-2 bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/80 dark:border-white/10 rounded-xl">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Platby: <strong className="text-slate-800 dark:text-slate-100">{paidCount}/{countJoined}</strong>
          </span>
          {unpaidCount > 0 ? (
            <button
              type="button"
              onClick={participants.handleMarkAllPaid}
              disabled={participants.isMarkingAllPaid}
              data-testid="mark-all-paid-btn"
              className="inline-flex items-center gap-1.5 px-3 min-h-[36px] text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-700/60 rounded-lg transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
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
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-700/60"
            >
              <CheckCheck size={14} />
              Všichni zaplatili
            </span>
          )}
        </div>
      )}

      {photoUpload.photoError && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800/60 rounded-xl text-red-600 dark:text-red-300 text-sm flex items-center gap-2">
          <AlertTriangle size={16} />
          {photoUpload.photoError}
        </div>
      )}

      {participants.capacityError && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800/60 rounded-xl text-red-600 dark:text-red-300 text-sm flex items-center gap-2">
          <AlertTriangle size={16} />
          {participants.capacityError}
        </div>
      )}

      {!participants.isCurrentUserJoined &&
        participants.currentUserParticipant?.status !== 'waitlist' &&
        !isPastEvent && (
          <button
            type="button"
            onClick={() => participants.handleStatusChange(currentUser.id, 'joined')}
            disabled={participants.savingUsers.has(currentUser.id)}
            data-testid="participant-list-join-btn"
            className={`hidden md:flex w-full mb-4 py-3 text-white rounded-2xl font-bold shadow-md transition-all items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer ${
              isAtCapacity
                ? 'bg-amber-500 hover:bg-amber-600 shadow-amber-500/20'
                : 'glass-btn-primary'
            }`}
          >
            {participants.savingUsers.has(currentUser.id) ? (
              <Loader2 size={20} className="animate-spin" />
            ) : (
              <Hand size={20} />
            )}
            {isAtCapacity ? 'Na čekací listinu' : 'Jdu hrát'}
          </button>
        )}

      <div className="space-y-2">
        {sortedParticipants
          .filter(p => p.status !== 'declined' || p.userId === currentUser.id)
          .map(p => {
            const isMe = p.userId === currentUser.id;
            const isSaving = participants.savingUsers.has(p.userId);

            return (
              <div
                key={p.userId}
                className={`flex items-center justify-between gap-2 p-2.5 border rounded-xl transition-shadow group ${
                  isMe
                    ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-500/50 ring-1 ring-blue-100 dark:ring-blue-500/20'
                    : 'bg-white/90 dark:bg-slate-800/75 border-slate-200/70 dark:border-white/10 hover:shadow-sm'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div
                    className={`w-1.5 h-8 rounded-full shrink-0 ${
                      p.status === 'joined'
                        ? 'bg-green-500'
                        : p.status === 'declined'
                          ? 'bg-red-500'
                          : p.status === 'waitlist'
                            ? 'bg-amber-500'
                            : 'bg-yellow-400'
                    }`}
                  />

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
                          <img
                            src={p.photoUrl}
                            alt={p.name}
                            className="w-9 h-9 rounded-full object-cover border-2 border-blue-400 hover:border-blue-500 transition-colors"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-blue-200 dark:bg-blue-900 text-blue-700 dark:text-blue-200 flex items-center justify-center font-bold text-sm border-2 border-blue-400 hover:border-blue-500 transition-colors">
                            {p.name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        {photoUpload.isUploadingPhoto && (
                          <div className="absolute inset-0 bg-white/80 dark:bg-slate-900/80 rounded-full flex items-center justify-center">
                            <Loader2 size={16} className="animate-spin text-blue-600" />
                          </div>
                        )}
                      </label>
                      {p.photoUrl && !photoUpload.isUploadingPhoto && (
                        <button
                          type="button"
                          onClick={photoUpload.handleRemovePhoto}
                          className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full p-0.5 opacity-0 group-hover/photo:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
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
                        <img
                          src={p.photoUrl}
                          alt={p.name}
                          className="w-9 h-9 rounded-full object-cover border-2 border-slate-200 dark:border-slate-700"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-200 flex items-center justify-center font-bold text-sm border-2 border-slate-200 dark:border-slate-600">
                          {p.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                    </button>
                  )}

                  <div className="min-w-0 flex-1">
                    <p
                      onClick={() => !isMe && onSelectUser?.(p.userId)}
                      className={`font-semibold text-sm truncate ${
                        isMe
                          ? 'text-blue-900 dark:text-blue-100'
                          : 'text-slate-800 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer'
                      }`}
                      title={!isMe ? `Zobrazit profil hráče ${p.name}` : undefined}
                      data-testid={`participant-name-${p.userId}`}
                    >
                      {p.name} {isMe && '(Já)'}
                    </p>
                    {isMe ? (
                      <>
                        {/* Prominent Desktop RSVP Segmented Control */}
                        <div className="hidden md:inline-flex items-center bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 p-0.5 rounded-lg gap-0.5 mt-1">
                          <button
                            type="button"
                            disabled={isSaving || isPastEvent}
                            onClick={() => participants.handleStatusChange(p.userId, 'joined')}
                            className={`px-2.5 py-0.5 rounded-md text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                              p.status === 'joined'
                                ? 'bg-emerald-600 text-white shadow-2xs'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
                            }`}
                          >
                            Jdu
                          </button>
                          <button
                            type="button"
                            disabled={isSaving || isPastEvent}
                            onClick={() => participants.handleStatusChange(p.userId, 'declined')}
                            className={`px-2.5 py-0.5 rounded-md text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                              p.status === 'declined'
                                ? 'bg-rose-600 text-white shadow-2xs'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
                            }`}
                          >
                            Nejdu
                          </button>
                        </div>
                        <div className="md:hidden text-xs mt-0.5 font-medium text-blue-700 dark:text-blue-300">
                          {p.status === 'joined'
                            ? 'Jde hrát'
                            : p.status === 'declined'
                              ? 'Nejde'
                              : p.status === 'waitlist'
                                ? 'Čeká na místo'
                                : 'Možná'}
                        </div>
                      </>
                    ) : (
                      <div className="text-xs mt-0.5 font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        {p.status === 'joined'
                          ? 'Jde hrát'
                          : p.status === 'declined'
                            ? 'Nejde'
                            : p.status === 'waitlist'
                              ? 'Čeká na místo'
                              : 'Možná'}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {p.status === 'joined' && (
                    <label
                      className={`inline-flex items-center gap-1.5 cursor-pointer select-none min-h-[36px] px-3 py-1 rounded-full border text-xs font-semibold transition-all ${
                        p.hasPaid
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                          : 'bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={p.hasPaid}
                        onChange={() => participants.handlePaymentToggle(p.userId, p.hasPaid)}
                        className="sr-only"
                      />
                      <span
                        className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                          p.hasPaid
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                        }`}
                      >
                        {isSaving ? (
                          <Loader2 size={12} className="animate-spin text-blue-500" />
                        ) : p.hasPaid ? (
                          <Check size={11} strokeWidth={3} />
                        ) : null}
                      </span>
                      <span className="w-[4.5rem] text-center">
                        {p.hasPaid ? 'Zaplaceno' : 'Nezaplaceno'}
                      </span>
                    </label>
                  )}
                </div>
              </div>
            );
          })}

        {sortedParticipants.length === 0 && (
          <p className="text-center text-slate-400 dark:text-slate-500 py-4 italic">
            Zatím žádní účastníci.
          </p>
        )}
      </div>
    </div>
  );
};
