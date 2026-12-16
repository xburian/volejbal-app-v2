import React, { useState, useEffect } from 'react';
import { Team } from '../types';
import * as storage from '../services/storage';
import {
  Trophy,
  Lock,
  Users,
  PlusCircle,
  ArrowRight,
  Loader2,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';

interface TeamLoginScreenProps {
  onLoginTeam: (team: Team, accessToken: string, refreshToken: string) => void;
}

export const TeamLoginScreen: React.FC<TeamLoginScreenProps> = ({ onLoginTeam }) => {
  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [isFetchingTeams, setIsFetchingTeams] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setIsFetchingTeams(true);
      try {
        const list = await storage.getTeams();
        setTeams(list);
        if (list.length > 0) {
          const defaultTeam = list.find(
            t => t.name.toLowerCase() === 'nahravame-si' || t.id === 'team-nahravame-si'
          );
          setSelectedTeamId(defaultTeam ? defaultTeam.id : list[0].id);
        }
      } catch (_err: any) {
        setError('Nepodařilo se načíst seznam týmů.');
      } finally {
        setIsFetchingTeams(false);
      }
    };
    load();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedTeamId) {
      setError('Vyberte prosím tým.');
      return;
    }

    if (!password) {
      setError('Zadejte heslo týmu.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await storage.loginTeam(selectedTeamId, password);
      onLoginTeam(res.team, res.accessToken, res.refreshToken);
    } catch (err: any) {
      setError(err.message || 'Nesprávné heslo týmu.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!newTeamName.trim()) {
      setError('Zadejte název nového týmu.');
      return;
    }

    if (newPassword.length < 3) {
      setError('Heslo musí mít alespoň 3 znaky.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Zadaná hesla se neshodují.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await storage.createTeam(newTeamName.trim(), newPassword);
      onLoginTeam(res.team, res.accessToken, res.refreshToken);
    } catch (err: any) {
      setError(err.message || 'Chyba při vytváření týmu.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full flex flex-col liquid-mesh-bg md:items-center md:justify-center p-0 sm:p-4 md:p-6 relative overflow-x-hidden">
      {/* Ambient glow orbs */}
      <div className="absolute -top-32 -left-32 w-96 h-96 bg-blue-500/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full flex-1 flex flex-col glass-surface-elevated sm:rounded-3xl md:flex-initial md:max-w-md overflow-hidden relative z-10 animate-fade-in">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 p-6 pt-[calc(env(safe-area-inset-top,0px)+24px)] md:p-8 text-center text-white relative shadow-sm shrink-0">
          <div className="absolute top-[calc(env(safe-area-inset-top,0px)+12px)] right-3">
            <ThemeToggle variant="compact" />
          </div>
          <div className="inline-flex p-2.5 md:p-3 bg-white/15 backdrop-blur-sm rounded-xl md:rounded-2xl mb-2.5 md:mb-3 border border-white/20">
            <Trophy size={32} className="text-amber-300 md:w-9 md:h-9 drop-shadow-sm" />
          </div>
          <h1 className="text-2xl font-black tracking-tight leading-tight">Sport Plánovač</h1>
          <p className="text-blue-100 text-xs md:text-sm mt-1 font-medium">
            Zabezpečený přístup k týmu
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-slate-200/70 dark:border-white/10 bg-slate-50/60 dark:bg-slate-900/40 text-sm font-semibold shrink-0">
          <button
            type="button"
            onClick={() => {
              setIsCreatingNew(false);
              setError(null);
            }}
            className={`flex-1 py-3 min-h-[44px] text-center transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              !isCreatingNew
                ? 'bg-white/90 dark:bg-slate-800/90 text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Users size={16} />
            Vybrat tým
          </button>
          <button
            type="button"
            onClick={() => {
              setIsCreatingNew(true);
              setError(null);
            }}
            className={`flex-1 py-3 min-h-[44px] text-center transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              isCreatingNew
                ? 'bg-white/90 dark:bg-slate-800/90 text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <PlusCircle size={16} />
            Nový tým
          </button>
        </div>

        {/* Body */}
        <div className="p-5 md:p-8 pb-[calc(env(safe-area-inset-bottom,0px)+20px)] flex-1 flex flex-col justify-between overflow-y-auto">
          <div>
            {error && (
              <div className="mb-5 p-3.5 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-700/50 rounded-2xl text-red-700 dark:text-red-300 text-sm flex items-center gap-2.5 animate-shake">
                <AlertCircle size={18} className="shrink-0 text-red-500" />
                <span>{error}</span>
              </div>
            )}

            {!isCreatingNew ? (
              <form onSubmit={handleLogin} className="space-y-4 md:space-y-5">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-2">
                    Vyberte váš tým
                  </label>
                  {isFetchingTeams ? (
                    <div className="flex items-center gap-2 text-slate-400 dark:text-slate-500 p-3 bg-white/70 dark:bg-slate-800/70 rounded-xl border border-slate-200 dark:border-white/10 text-sm">
                      <Loader2 size={16} className="animate-spin text-blue-600" />
                      Načítám týmy...
                    </div>
                  ) : (
                    <div className="relative">
                      <select
                        value={selectedTeamId}
                        onChange={e => setSelectedTeamId(e.target.value)}
                        className="w-full bg-white/85 dark:bg-slate-800/85 border border-slate-200/80 dark:border-white/10 rounded-xl px-4 py-3 text-slate-800 dark:text-slate-100 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none cursor-pointer text-sm"
                      >
                        {teams.map(t => (
                          <option key={t.id} value={t.id}>
                            🏐 {t.name}
                          </option>
                        ))}
                      </select>
                      <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 text-xs">
                        ▼
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-2">
                    Heslo týmu
                  </label>
                  <div className="relative">
                    <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                      <Lock size={18} />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="Zadejte heslo..."
                      className="w-full pl-10 pr-11 py-3 bg-white/85 dark:bg-slate-800/85 border border-slate-200/80 dark:border-white/10 rounded-xl text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-sm font-medium"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1 cursor-pointer"
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  data-testid="team-submit-btn"
                  disabled={isLoading || isFetchingTeams}
                  className="w-full mt-2 min-h-[44px] py-3.5 glass-btn-primary font-bold rounded-2xl flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer text-sm"
                >
                  {isLoading ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      Ověřuji heslo...
                    </>
                  ) : (
                    <>
                      <span>Vstoupit do týmu</span>
                      <ArrowRight size={18} />
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleCreateTeam} className="space-y-3.5 md:space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Název nového týmu
                  </label>
                  <input
                    type="text"
                    value={newTeamName}
                    onChange={e => setNewTeamName(e.target.value)}
                    placeholder="např. Volejbal Brno, Tenisti..."
                    className="w-full px-4 py-3 bg-white/85 dark:bg-slate-800/85 border border-slate-200/80 dark:border-white/10 rounded-xl text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-sm font-medium"
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Heslo pro členy týmu
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={e => setNewPassword(e.target.value)}
                      placeholder="Minimálně 3 znaky..."
                      className="w-full px-4 pr-11 py-3 bg-white/85 dark:bg-slate-800/85 border border-slate-200/80 dark:border-white/10 rounded-xl text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-sm font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1 cursor-pointer"
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Potvrzení hesla
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Zadejte heslo znovu..."
                    className="w-full px-4 py-3 bg-white/85 dark:bg-slate-800/85 border border-slate-200/80 dark:border-white/10 rounded-xl text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-sm font-medium"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full mt-2 min-h-[44px] py-3.5 bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white font-bold rounded-2xl shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer text-sm"
                >
                  {isLoading ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      Vytvářím tým...
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={18} />
                      <span>Vytvořit a vstoupit</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-200/70 dark:border-white/10 text-center text-xs text-slate-400 dark:text-slate-500">
            Aktivní relace zůstává přihlášená. Heslo stačí zadat jednou.
          </div>
        </div>
      </div>
    </div>
  );
};
