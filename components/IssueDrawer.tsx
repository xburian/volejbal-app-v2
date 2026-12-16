import React, { useState, useEffect, useCallback } from 'react';
import { Issue, IssueTag, IssueStatus, User } from '../types';
import * as storage from '../services/storage';
import { X, Bug, Sparkles, Plus, Loader2, ChevronUp, Trash2 } from 'lucide-react';
import { useOverlayKeybindings } from '../hooks/useOverlayKeybindings';

interface IssueDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
}

const TAG_CONFIG: Record<IssueTag, { label: string; icon: React.ReactNode; className: string }> = {
  bug: {
    label: 'Bug',
    icon: <Bug size={12} />,
    className:
      'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-700/50',
  },
  feature: {
    label: 'Vylepšení',
    icon: <Sparkles size={12} />,
    className:
      'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700/50',
  },
};

const STATUS_CONFIG: Record<IssueStatus, { label: string; className: string }> = {
  todo: {
    label: 'K vyřešení',
    className: 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200',
  },
  in_progress: {
    label: 'Rozpracováno',
    className: 'bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300',
  },
  done: {
    label: 'Hotovo',
    className: 'bg-green-100 dark:bg-green-950/70 text-green-700 dark:text-green-300',
  },
};

const STATUS_ORDER: IssueStatus[] = ['todo', 'in_progress', 'done'];

export const IssueDrawer: React.FC<IssueDrawerProps> = ({ isOpen, onClose, currentUser }) => {
  useOverlayKeybindings(isOpen, onClose);

  const [issues, setIssues] = useState<Issue[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [filterStatus, setFilterStatus] = useState<IssueStatus | 'all'>('all');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tag, setTag] = useState<IssueTag>('feature');

  const loadIssues = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await storage.getIssues();
      setIssues(data);
    } catch (e) {
      console.error('Failed to load issues:', e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadIssues();
    }
  }, [isOpen, loadIssues]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setIsSubmitting(true);
    try {
      const newIssue = await storage.createIssue({
        id: crypto.randomUUID
          ? crypto.randomUUID()
          : Date.now().toString(36) + Math.random().toString(36).substring(2),
        title: title.trim(),
        description: description.trim(),
        tag,
        authorId: currentUser.id,
        authorName: currentUser.name,
      });
      setIssues(prev => [newIssue, ...prev]);
      setTitle('');
      setDescription('');
      setTag('feature');
      setShowForm(false);
    } catch (e) {
      console.error('Failed to create issue:', e);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStatusChange = async (issue: Issue, newStatus: IssueStatus) => {
    setIssues(prev =>
      prev.map(i =>
        i.id === issue.id ? { ...i, status: newStatus, updatedAt: new Date().toISOString() } : i
      )
    );
    try {
      await storage.updateIssue(issue.id, { status: newStatus });
    } catch (e) {
      console.error('Failed to update issue:', e);
      setIssues(prev => prev.map(i => (i.id === issue.id ? issue : i)));
    }
  };

  const handleDelete = async (issue: Issue) => {
    setIssues(prev => prev.filter(i => i.id !== issue.id));
    try {
      await storage.deleteIssue(issue.id);
    } catch (e) {
      console.error('Failed to delete issue:', e);
      setIssues(prev => [...prev, issue]);
    }
  };

  const filteredIssues =
    filterStatus === 'all' ? issues : issues.filter(i => i.status === filterStatus);

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'short' });
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[60] animate-backdrop-in"
        onClick={onClose}
      />

      {/* Drawer */}
      <div className="fixed inset-y-0 right-0 z-[70] w-full sm:w-[540px] lg:w-[600px] glass-surface-elevated flex flex-col animate-drawer-in">
        {/* Header */}
        <div className="flex items-center justify-between p-4 pt-[calc(env(safe-area-inset-top,0px)+16px)] border-b border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-slate-800/50">
          <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Bug size={20} className="text-blue-600 dark:text-blue-400" />
            Náměty a chyby
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 rounded-xl transition-all cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* New issue toggle */}
        <div className="px-4 pt-3">
          <button
            type="button"
            onClick={() => setShowForm(f => !f)}
            className="w-full glass-btn-primary min-h-[42px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl font-medium text-sm cursor-pointer"
          >
            {showForm ? <ChevronUp size={16} /> : <Plus size={16} />}
            {showForm ? 'Skrýt formulář' : 'Nový námět'}
          </button>
        </div>

        {/* Form */}
        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="px-4 pt-3 pb-3 space-y-3 border-b border-slate-200/70 dark:border-white/10 animate-fade-in-up"
          >
            <div>
              <input
                type="text"
                placeholder="Název..."
                value={title}
                onChange={e => setTitle(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                required
              />
            </div>
            <div>
              <textarea
                placeholder="Popis (volitelné)..."
                value={description}
                onChange={e => setDescription(e.target.value)}
                rows={3}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTag('feature')}
                className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
                  tag === 'feature'
                    ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-600 ring-2 ring-emerald-200 dark:ring-emerald-700/40'
                    : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-200'
                }`}
              >
                <Sparkles size={12} />
                Vylepšení
              </button>
              <button
                type="button"
                onClick={() => setTag('bug')}
                className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
                  tag === 'bug'
                    ? 'bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300 border-red-300 dark:border-red-600 ring-2 ring-red-200 dark:ring-red-700/40'
                    : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-red-200'
                }`}
              >
                <Bug size={12} />
                Bug
              </button>
            </div>
            <button
              type="submit"
              disabled={isSubmitting || !title.trim()}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl font-medium text-sm transition-colors cursor-pointer"
            >
              {isSubmitting ? <Loader2 size={14} className="animate-spin" /> : null}
              Odeslat
            </button>
          </form>
        )}

        {/* Filters */}
        <div className="flex gap-1.5 px-4 py-3 border-b border-slate-200/70 dark:border-white/10 overflow-x-auto scrollbar-none">
          <FilterButton
            active={filterStatus === 'all'}
            onClick={() => setFilterStatus('all')}
            label={`Vše (${issues.length})`}
          />
          {STATUS_ORDER.map(s => {
            const count = issues.filter(i => i.status === s).length;
            return (
              <FilterButton
                key={s}
                active={filterStatus === s}
                onClick={() => setFilterStatus(s)}
                label={`${STATUS_CONFIG[s].label} (${count})`}
              />
            );
          })}
        </div>

        {/* Issue list */}
        <div className="flex-1 overflow-y-auto px-4 py-3 pb-[calc(env(safe-area-inset-bottom,0px)+16px)] space-y-2 custom-scrollbar">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 size={24} className="animate-spin text-blue-500" />
            </div>
          ) : filteredIssues.length === 0 ? (
            <div className="text-center py-12 text-slate-400 dark:text-slate-500">
              <Bug size={32} className="mx-auto mb-2 opacity-40" />
              <p className="text-sm">Žádné náměty k zobrazení</p>
            </div>
          ) : (
            filteredIssues.map((issue, index) => (
              <IssueCard
                key={issue.id}
                issue={issue}
                index={index}
                onStatusChange={handleStatusChange}
                onDelete={handleDelete}
                formatDate={formatDate}
              />
            ))
          )}
        </div>
      </div>
    </>
  );
};

// ── Sub-components ──

const FilterButton: React.FC<{ active: boolean; onClick: () => void; label: string }> = ({
  active,
  onClick,
  label,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
      active
        ? 'bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 ring-1 ring-blue-200 dark:ring-blue-600/50'
        : 'bg-slate-100/80 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700'
    }`}
  >
    {label}
  </button>
);

const IssueCard: React.FC<{
  issue: Issue;
  index: number;
  onStatusChange: (issue: Issue, status: IssueStatus) => void;
  onDelete: (issue: Issue) => void;
  formatDate: (iso: string) => string;
}> = ({ issue, index, onStatusChange, onDelete, formatDate }) => {
  const tagCfg = TAG_CONFIG[issue.tag];
  const statusCfg = STATUS_CONFIG[issue.status];

  return (
    <div
      className={`p-3 rounded-2xl border transition-all animate-issue-card ${
        issue.status === 'done'
          ? 'bg-slate-50/80 dark:bg-slate-900/50 border-slate-200/60 dark:border-white/5 opacity-60'
          : 'bg-white/90 dark:bg-slate-800/80 border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 hover:shadow-sm'
      }`}
      style={{ animationDelay: `${Math.min(index * 50, 500)}ms` }}
    >
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <h3
          className={`text-sm font-semibold leading-tight ${
            issue.status === 'done'
              ? 'line-through text-slate-400 dark:text-slate-500'
              : 'text-slate-800 dark:text-slate-100'
          }`}
        >
          {issue.title}
        </h3>
        <span
          className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 ${tagCfg.className}`}
        >
          {tagCfg.icon}
          {tagCfg.label}
        </span>
      </div>

      {issue.description && (
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-2 line-clamp-2 leading-relaxed">
          {issue.description}
        </p>
      )}

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <select
            value={issue.status}
            onChange={e => onStatusChange(issue, e.target.value as IssueStatus)}
            className={`text-[11px] font-medium px-2 py-1 rounded-lg border-0 cursor-pointer focus:ring-2 focus:ring-blue-300 ${statusCfg.className}`}
          >
            {STATUS_ORDER.map(s => (
              <option key={s} value={s}>
                {STATUS_CONFIG[s].label}
              </option>
            ))}
          </select>
          <span className="text-[10px] text-slate-400 dark:text-slate-500">
            {issue.authorName} · {formatDate(issue.createdAt)}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onDelete(issue)}
          className="p-1.5 text-slate-300 dark:text-slate-500 hover:text-red-500 dark:hover:text-red-400 rounded-lg transition-colors cursor-pointer"
          title="Smazat"
        >
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  );
};
