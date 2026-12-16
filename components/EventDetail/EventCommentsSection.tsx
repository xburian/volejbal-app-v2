import React, { useState } from 'react';
import { SportEvent, User, EventComment, EventCommentTag } from '@/types.ts';
import * as storage from '@/services/storage.ts';
import { MessageSquare, Send, Trash2, Loader2 } from 'lucide-react';
import { format } from 'date-fns';
import { cs } from 'date-fns/locale';

interface EventCommentsSectionProps {
  event: SportEvent;
  currentUser: User;
  onUpdate: (updatedEvent: SportEvent) => void;
}

const COMMENT_TAGS: { tag: EventCommentTag; label: string; badgeClass: string }[] = [
  { tag: 'message', label: '💬 Zpráva', badgeClass: 'bg-slate-100 text-slate-700' },
  { tag: 'carpool', label: '🚗 Spolujízda', badgeClass: 'bg-blue-50 text-blue-700' },
  { tag: 'equipment', label: '🏐 Vybavení', badgeClass: 'bg-emerald-50 text-emerald-700' },
  { tag: 'late', label: '⏰ Zpoždění', badgeClass: 'bg-amber-50 text-amber-700' },
];

export const EventCommentsSection: React.FC<EventCommentsSectionProps> = ({
  event,
  currentUser,
  onUpdate,
}) => {
  const [text, setText] = useState('');
  const [selectedTag, setSelectedTag] = useState<EventCommentTag>('message');
  const [isSending, setIsSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const comments: EventComment[] = event.comments || [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim().slice(0, 280);
    if (!trimmed || isSending) return;

    const optimisticId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `cmt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    const newComment: EventComment = {
      id: optimisticId,
      userId: currentUser.id,
      userName: currentUser.name,
      text: trimmed,
      tag: selectedTag,
      createdAt: Date.now(),
    };

    const prevEvent = event;
    const optimisticComments = [...comments, newComment].slice(-50);
    onUpdate({ ...event, comments: optimisticComments });
    setText('');
    setIsSending(true);
    setError(null);

    try {
      const savedComments = await storage.addEventComment(event.id, newComment);
      onUpdate({ ...event, comments: savedComments });
    } catch (err: any) {
      onUpdate(prevEvent);
      setText(trimmed);
      setError(err?.message || 'Nepodařilo se odeslat zprávu.');
    } finally {
      setIsSending(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    const prevEvent = event;
    const optimisticComments = comments.filter(c => c.id !== commentId);
    onUpdate({ ...event, comments: optimisticComments });
    setDeletingId(commentId);
    setError(null);

    try {
      const savedComments = await storage.deleteEventComment(event.id, commentId);
      onUpdate({ ...event, comments: savedComments });
    } catch (err: any) {
      onUpdate(prevEvent);
      setError(err?.message || 'Nepodařilo se smazat zprávu.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3" data-testid="event-comments-section">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-bold text-slate-700 flex items-center gap-1.5">
          <MessageSquare size={16} className="text-blue-600" />
          Poznámky & Spolujízda ({comments.length})
        </h4>
      </div>

      {comments.length === 0 ? (
        <p className="text-xs text-slate-400 italic py-2 text-center">
          Zatím žádné zprávy. Napište ostatním ohledně spolujízdy, míčů nebo zpoždění.
        </p>
      ) : (
        <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
          {comments.map(c => {
            const tagInfo = COMMENT_TAGS.find(t => t.tag === (c.tag ?? 'message')) ?? COMMENT_TAGS[0];
            const isMine = c.userId === currentUser.id;
            return (
              <div
                key={c.id}
                data-testid={`comment-item-${c.id}`}
                className="bg-white border border-slate-200/80 rounded-lg p-2.5 text-xs space-y-1 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-bold text-slate-800 truncate">{c.userName}</span>
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${tagInfo.badgeClass}`}>
                      {tagInfo.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] text-slate-400">
                      {format(new Date(c.createdAt), 'd. M. HH:mm', { locale: cs })}
                    </span>
                    {isMine && (
                      <button
                        type="button"
                        onClick={() => handleDelete(c.id)}
                        disabled={deletingId === c.id}
                        data-testid={`delete-comment-${c.id}`}
                        className="text-slate-400 hover:text-red-500 p-0.5 rounded transition-colors cursor-pointer"
                        title="Smazat zprávu"
                      >
                        {deletingId === c.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-slate-700 whitespace-pre-wrap break-words">{c.text}</p>
              </div>
            );
          })}
        </div>
      )}

      {error && (
        <p className="text-xs text-red-600 font-medium">{error}</p>
      )}

      <form onSubmit={handleSubmit} className="space-y-2 pt-1">
        <div className="flex flex-wrap gap-1.5">
          {COMMENT_TAGS.map(t => (
            <button
              key={t.tag}
              type="button"
              onClick={() => setSelectedTag(t.tag)}
              data-testid={`comment-tag-${t.tag}`}
              className={`px-2 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                selectedTag === t.tag
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={text}
            maxLength={280}
            onChange={e => setText(e.target.value)}
            placeholder="Napište zprávu (max 280 znaků)..."
            data-testid="comment-input"
            className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="submit"
            disabled={!text.trim() || isSending}
            data-testid="comment-submit-btn"
            className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer shrink-0"
          >
            {isSending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
            <span>Odeslat</span>
          </button>
        </div>
      </form>
    </div>
  );
};
