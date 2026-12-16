import React, { useState, useEffect } from 'react';
import { User, Team } from '../types';
import * as storage from '../services/storage';
import { UserPlus, Trophy, Trash2, Loader2, Search, LogOut, Sparkles, X, Camera, Settings2 } from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';
import { ThemeToggle } from './ThemeToggle';

interface LoginScreenProps {
  onLogin: (user: User) => void;
  currentTeam?: Team | null;
  onLogoutTeam?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLogin, currentTeam, onLogoutTeam }) => {
  const [users, setUsers] = useState<User[]>([]);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [isManagingUsers, setIsManagingUsers] = useState(false);

  const [userToDelete, setUserToDelete] = useState<User | null>(null);

  const loadUsers = async () => {
    setIsLoading(true);
    try {
      const data = await storage.getUsers();
      setUsers(data);
    } catch (_e) {
      setError('Nepodařilo se načíst uživatele.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, [currentTeam?.id]);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        setError('Obrázek je příliš velký. Maximum je 2MB.');
        return;
      }

      const reader = new FileReader();
      reader.onloadend = () => {
        setPhotoPreview(reader.result as string);
        setError(null);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!newName.trim()) return;

    setIsLoading(true);
    try {
      const newUser = await storage.createUser(newName, photoPreview || undefined);
      setUsers(prev => [...prev, newUser]);
      setNewName('');
      setPhotoPreview(null);
      onLogin(newUser);
    } catch (err: any) {
      setError(err.message || 'Chyba při vytváření uživatele.');
    } finally {
      setIsLoading(false);
    }
  };

  const confirmDeleteUser = async () => {
    if (userToDelete) {
      setIsLoading(true);
      try {
        await storage.deleteUser(userToDelete.id);
        setUsers(prev => prev.filter(u => u.id !== userToDelete.id));
        setUserToDelete(null);
      } catch (_e) {
        setError('Chyba při mazání uživatele.');
      } finally {
        setIsLoading(false);
      }
    }
  };

  const normalizeString = (str: string): string => {
    return str
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  };

  const filteredUsers = users.filter(user => {
    if (!searchQuery.trim()) return true;
    const normalizedName = normalizeString(user.name);
    const normalizedQuery = normalizeString(searchQuery);
    return normalizedName.includes(normalizedQuery);
  });

  return (
    <div className="min-h-[100dvh] w-full flex flex-col liquid-mesh-bg md:items-center md:justify-center p-0 sm:p-4 md:p-6 relative overflow-x-hidden">
      {/* Ambient glow orbs */}
      <div className="absolute -top-32 -left-32 w-96 h-96 bg-blue-500/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full flex-1 flex flex-col glass-surface-elevated sm:rounded-3xl md:flex-initial md:max-w-2xl overflow-hidden relative z-10 animate-fade-in">
        {isLoading && (
          <div className="absolute inset-0 bg-white/70 dark:bg-slate-900/70 backdrop-blur-sm z-50 flex items-center justify-center animate-fade-in">
            <Loader2 className="animate-spin text-blue-600 dark:text-blue-400" size={36} />
          </div>
        )}

        {/* Hero Header */}
        <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 px-4 py-4 pt-[calc(env(safe-area-inset-top,0px)+16px)] md:px-6 md:py-6 text-white flex items-center justify-between gap-3 relative shadow-sm shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 md:p-3 bg-white/15 backdrop-blur-sm rounded-xl md:rounded-2xl shrink-0 border border-white/20 flex items-center justify-center">
              <Trophy size={22} className="text-amber-300 md:w-[26px] md:h-[26px] drop-shadow-sm" />
            </div>
            <div className="text-left min-w-0">
              <h1 className="text-lg md:text-2xl font-black tracking-tight leading-tight truncate">
                Vítejte v Sport Plánovači
              </h1>
              {currentTeam ? (
                <div className="flex items-center gap-1.5 text-blue-100 text-xs mt-0.5">
                  <span className="font-semibold bg-white/15 px-2.5 py-0.5 rounded-full border border-white/20 truncate">
                    Tým: {currentTeam.name}
                  </span>
                </div>
              ) : (
                <p className="text-blue-100 text-xs md:text-sm mt-0.5">Kdo dnes přišel?</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onLogoutTeam && (
              <button
                type="button"
                onClick={onLogoutTeam}
                className="min-h-[40px] text-xs bg-white/15 hover:bg-white/25 active:scale-95 text-white font-medium px-3 py-2 rounded-xl border border-white/20 transition-all flex items-center gap-1.5 shrink-0 cursor-pointer"
                title="Změnit nebo odhlásit tým"
              >
                <LogOut size={14} />
                <span className="inline">Změnit tým</span>
              </button>
            )}
          </div>
        </div>

        <div className="p-4 md:p-8 pb-[calc(env(safe-area-inset-bottom,0px)+20px)] flex-1 flex flex-col justify-between overflow-y-auto">
          <div>
            {/* User List Header & Manage Toggle */}
            <div className="mb-4 md:mb-6">
              <div className="flex items-center justify-between gap-2 mb-2.5 md:mb-3 flex-wrap">
                <h2 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2">
                  <span>Vyberte svůj profil</span>
                  {users.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                      {users.length}{' '}
                      {users.length === 1 ? 'hráč' : users.length < 5 ? 'hráči' : 'hráčů'}
                    </span>
                  )}
                </h2>

                <div className="flex items-center gap-2">
                  {users.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setIsManagingUsers(prev => !prev)}
                      data-testid="manage-users-toggle"
                      aria-pressed={isManagingUsers}
                      className={`px-2.5 py-1 min-h-[32px] rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                        isManagingUsers
                          ? 'bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-300 border-red-200 dark:border-red-700/50'
                          : 'glass-pill-control text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Settings2 size={13} />
                      <span>{isManagingUsers ? 'Hotovo' : 'Spravovat hráče'}</span>
                    </button>
                  )}
                  <ThemeToggle variant="compact" />
                </div>
              </div>

              {/* Search Bar */}
              <div className="relative mb-3 md:mb-4">
                <Search
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                  size={17}
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Hledat hráče..."
                  className="w-full pl-10 pr-9 py-2.5 bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm font-medium text-slate-800 dark:text-slate-100 placeholder:text-slate-400 transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 rounded-full cursor-pointer"
                    title="Vymazat hledání"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>

              {/* Player Cards Grid */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 md:gap-3 max-h-[45vh] md:max-h-72 overflow-y-auto custom-scrollbar p-0.5">
                {filteredUsers.map(user => (
                  <div key={user.id} className="relative group">
                    <button
                      type="button"
                      onClick={() => onLogin(user)}
                      className={`w-full flex items-center gap-2.5 md:gap-3 p-2.5 md:p-3 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-slate-800/80 hover:border-blue-500 dark:hover:border-blue-400 hover:bg-blue-50/70 dark:hover:bg-blue-950/50 hover:shadow-sm active:scale-95 transition-all text-left shadow-xs cursor-pointer ${
                        isManagingUsers ? 'pr-10' : ''
                      }`}
                    >
                      {user.photoUrl ? (
                        <img
                          src={user.photoUrl}
                          alt={user.name}
                          className="w-9 h-9 md:w-10 md:h-10 rounded-full object-cover shrink-0 ring-2 ring-blue-500/20"
                        />
                      ) : (
                        <div className="w-9 h-9 md:w-10 md:h-10 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-sm shadow-sm shrink-0">
                          {user.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <span className="font-semibold text-slate-800 dark:text-slate-100 group-hover:text-blue-900 dark:group-hover:text-blue-200 truncate text-xs sm:text-sm">
                        {user.name}
                      </span>
                    </button>

                    {isManagingUsers && (
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          setUserToDelete(user);
                        }}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[34px] min-h-[34px] flex items-center justify-center text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60 rounded-xl transition-all cursor-pointer"
                        title="Smazat uživatele"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                ))}

                {!isLoading && filteredUsers.length === 0 && users.length > 0 && (
                  <div className="col-span-2 md:col-span-3 text-center text-slate-400 dark:text-slate-500 text-sm py-6 italic bg-white/50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-white/10">
                    Žádný hráč nenalezen.
                  </div>
                )}

                {!isLoading && users.length === 0 && (
                  <div className="col-span-2 md:col-span-3 text-center text-slate-400 dark:text-slate-500 text-sm py-8 italic bg-white/50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-white/10">
                    Zatím žádní uživatelé. Vytvořte prvního.
                  </div>
                )}
              </div>
            </div>

            {/* Subtle Divider */}
            <div className="relative my-3 md:my-4">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200/80 dark:border-white/10" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="px-3 bg-white/80 dark:bg-slate-900/80 rounded-full text-slate-400 dark:text-slate-500 font-bold tracking-wider">
                  Nebo
                </span>
              </div>
            </div>

            {/* Create User Section */}
            <form
              onSubmit={handleCreateUser}
              className="bg-white/75 dark:bg-slate-800/60 border border-slate-200/80 dark:border-white/10 rounded-2xl p-3.5 md:p-4 transition-all focus-within:border-blue-400"
            >
              <h2 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2.5 md:mb-3 flex items-center gap-1.5">
                <Sparkles size={14} className="text-blue-600 dark:text-blue-400" />
                Nový hráč
              </h2>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                {/* Photo Upload */}
                <div className="flex items-center gap-3 shrink-0">
                  <label className="cursor-pointer group relative">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoChange}
                      className="hidden"
                    />
                    {photoPreview ? (
                      <div className="relative">
                        <img
                          src={photoPreview}
                          alt="Preview"
                          className="w-14 h-14 rounded-full object-cover border-2 border-blue-500 shadow-md group-hover:scale-105 transition-transform"
                        />
                        <div className="absolute inset-0 bg-black/30 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-white">
                          <Camera size={16} />
                        </div>
                      </div>
                    ) : (
                      <div className="w-14 h-14 rounded-full bg-white dark:bg-slate-900 border-2 border-dashed border-slate-300 dark:border-slate-600 group-hover:border-blue-500 group-hover:bg-blue-50/50 dark:group-hover:bg-blue-950/50 flex flex-col items-center justify-center text-slate-400 group-hover:text-blue-600 text-xs text-center transition-all shadow-sm">
                        <span className="leading-tight text-[11px] font-semibold">
                          Přidat
                          <br />
                          foto
                        </span>
                      </div>
                    )}
                  </label>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    <p className="font-medium text-slate-700 dark:text-slate-200">Volitelné</p>
                    <p className="text-slate-400 dark:text-slate-500 text-[11px]">Max 2MB</p>
                  </div>
                </div>

                {/* Name Input & Create Button */}
                <div className="flex-1 flex gap-2">
                  <input
                    type="text"
                    value={newName}
                    onChange={e => setNewName(e.target.value)}
                    placeholder="Vaše jméno..."
                    className="flex-1 px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm font-medium text-slate-800 dark:text-slate-100 placeholder:text-slate-400 transition-all shadow-sm"
                  />
                  <button
                    type="submit"
                    disabled={!newName.trim() || isLoading}
                    className="glass-btn-primary min-h-[44px] font-semibold px-4 py-2.5 rounded-xl disabled:opacity-40 transition-all flex items-center gap-1.5 shrink-0 cursor-pointer text-sm"
                  >
                    <UserPlus size={16} />
                    <span className="inline">Vytvořit</span>
                  </button>
                </div>
              </div>

              {error && (
                <div className="mt-3 p-2.5 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-700/50 rounded-xl text-red-600 dark:text-red-300 text-xs flex items-center gap-2 animate-shake">
                  <span className="inline-block w-1.5 h-1.5 bg-red-500 rounded-full shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </form>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={!!userToDelete}
        title="Smazat uživatele?"
        message={`Opravdu chcete smazat uživatele "${userToDelete?.name}"? Tímto krokem smažete i jeho historii účasti na všech akcích.`}
        onConfirm={confirmDeleteUser}
        onCancel={() => setUserToDelete(null)}
      />
    </div>
  );
};
