import React, { useState, useRef } from 'react';
import {
  BankAccount,
  User,
  SportConfig,
  SportType,
  VALID_SPORT_TYPES,
  SPORT_EMOJI,
  maskAccountNumber,
  Team,
  normalizeSportConfig,
} from '../types';
import * as storage from '../services/storage';
import { compressImageFile } from '../utils/imageCompression';
import { useOverlayKeybindings } from '../hooks/useOverlayKeybindings';
import { ThemeToggle } from './ThemeToggle';
import {
  X,
  Landmark,
  UserCircle,
  Loader2,
  AlertTriangle,
  Sparkles,
  Camera,
  Pencil,
  Check,
  Trash2,
  Settings as Settings2Icon,
  Dumbbell,
  Ticket,
  Zap,
  ShieldCheck,
  Layers,
  SunMoon,
} from 'lucide-react';

export type SettingsTab = 'all' | 'profile' | 'accounts' | 'sports' | 'team';

export interface SettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  bankAccounts: BankAccount[];
  currentTeam?: Team | null;
  onBankAccountsChange: (accounts: BankAccount[]) => void;
  onUserUpdate: (user: User) => void;
  onShowChangelog?: () => void;
  onShowIssues?: () => void;
  sportConfigs?: SportConfig[];
  onSportConfigsChange?: (configs: SportConfig[]) => void;
  initialTab?: SettingsTab;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  isOpen,
  onClose,
  currentUser,
  bankAccounts,
  currentTeam,
  onBankAccountsChange,
  onUserUpdate,
  onShowChangelog,
  onShowIssues,
  sportConfigs = [],
  onSportConfigsChange,
  initialTab = 'all',
}) => {
  useOverlayKeybindings(isOpen, onClose);

  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Profile editing
  const [isEditingName, setIsEditingName] = useState(false);
  const [tempName, setTempName] = useState(currentUser.name);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  // My account form
  const [myOwnerName, setMyOwnerName] = useState(currentUser.name);
  const [myAccountNumber, setMyAccountNumber] = useState('');

  // Sport config editing
  const [editingSport, setEditingSport] = useState<string | null>(null);
  const [tempMinPlayers, setTempMinPlayers] = useState('0');
  const [tempMaxPlayers, setTempMaxPlayers] = useState('0');
  const [tempDefaultCost, setTempDefaultCost] = useState('0');

  // Team password change
  const [isChangingTeamPassword, setIsChangingTeamPassword] = useState(false);
  const [currentTeamPassword, setCurrentTeamPassword] = useState('');
  const [newTeamPassword, setNewTeamPassword] = useState('');
  const [confirmTeamPassword, setConfirmTeamPassword] = useState('');
  const [teamPasswordError, setTeamPasswordError] = useState<string | null>(null);
  const [teamPasswordSuccess, setTeamPasswordSuccess] = useState<string | null>(null);
  const [isSavingTeamPassword, setIsSavingTeamPassword] = useState(false);

  const handleChangeTeamPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setTeamPasswordError(null);
    setTeamPasswordSuccess(null);

    if (!currentTeamPassword) {
      setTeamPasswordError('Zadejte stávající heslo týmu.');
      return;
    }
    if (newTeamPassword.length < 3) {
      setTeamPasswordError('Nové heslo musí mít alespoň 3 znaky.');
      return;
    }
    if (newTeamPassword !== confirmTeamPassword) {
      setTeamPasswordError('Nová hesla se neshodují.');
      return;
    }

    setIsSavingTeamPassword(true);
    try {
      await storage.changeTeamPassword(currentTeamPassword, newTeamPassword);
      setTeamPasswordSuccess('Heslo týmu bylo úspěšně změněno.');
      setCurrentTeamPassword('');
      setNewTeamPassword('');
      setConfirmTeamPassword('');
      setIsChangingTeamPassword(false);
    } catch (err: any) {
      setTeamPasswordError(err.message || 'Chyba při změně hesla.');
    } finally {
      setIsSavingTeamPassword(false);
    }
  };

  if (!isOpen) return null;

  const myAccount = bankAccounts.find(a => a.userId === currentUser.id);

  const refreshAccounts = async () => {
    const updated = await storage.getBankAccounts();
    onBankAccountsChange(updated);
  };

  // ── Profile handlers ──

  const handleSaveName = async () => {
    const trimmed = tempName.trim();
    if (!trimmed || trimmed === currentUser.name) {
      setIsEditingName(false);
      setTempName(currentUser.name);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const updated = await storage.updateUser(currentUser.id, { name: trimmed });
      onUserUpdate(updated);
      setIsEditingName(false);
      setSuccessMessage('Jméno bylo změněno.');
      setTimeout(() => setSuccessMessage(null), 2500);
    } catch (err: any) {
      setError(err.message || 'Chyba při změně jména.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleProfilePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError('Obrázek je příliš velký. Maximum je 10MB.');
      return;
    }
    setIsUploadingPhoto(true);
    setError(null);
    try {
      const base64 = await compressImageFile(file, {
        maxWidth: 160,
        maxHeight: 160,
        quality: 0.82,
      });
      const photoUrl = await storage.uploadUserPhoto(currentUser.id, base64);
      onUserUpdate({ ...currentUser, photoUrl });
      setSuccessMessage('Fotka byla změněna.');
      setTimeout(() => setSuccessMessage(null), 2500);
    } catch {
      setError('Chyba při nahrávání nebo optimalizaci fotky.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleRemoveProfilePhoto = async () => {
    setIsUploadingPhoto(true);
    setError(null);
    try {
      await storage.deleteUserPhoto(currentUser.id);
      onUserUpdate({ ...currentUser, photoUrl: undefined });
      setIsUploadingPhoto(false);
      setSuccessMessage('Fotka byla odebrána.');
      setTimeout(() => setSuccessMessage(null), 2500);
    } catch {
      setError('Chyba při mazání fotky.');
      setIsUploadingPhoto(false);
    }
  };

  const handleMultisportToggle = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const updated = await storage.updateUser(currentUser.id, {
        hasMultisportCard: !currentUser.hasMultisportCard,
      });
      onUserUpdate(updated);
      setSuccessMessage(
        currentUser.hasMultisportCard ? 'Multisport karta odebrána.' : 'Multisport karta nastavena.'
      );
      setTimeout(() => setSuccessMessage(null), 2500);
    } catch (err: any) {
      setError(err.message || 'Chyba při aktualizaci nastavení.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAutoAttendToggle = async (sportType: SportType) => {
    setIsLoading(true);
    setError(null);
    try {
      const current = currentUser.autoAttendSportTypes ?? [];
      const newList = current.includes(sportType)
        ? current.filter(s => s !== sportType)
        : [...current, sportType];
      const updated = await storage.updateUser(currentUser.id, { autoAttendSportTypes: newList });
      onUserUpdate(updated);
      setSuccessMessage('Nastavení automatické účasti uloženo.');
      setTimeout(() => setSuccessMessage(null), 2500);
    } catch (err: any) {
      setError(err.message || 'Chyba při aktualizaci nastavení.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateMyAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myOwnerName.trim() || !myAccountNumber.trim()) return;

    setIsLoading(true);
    setError(null);
    try {
      await storage.createBankAccount(myOwnerName, myAccountNumber, currentUser.id);
      await refreshAccounts();
      setMyAccountNumber('');
    } catch (err: any) {
      setError(err.message || 'Chyba při vytváření účtu.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveSportConfig = async (type: string) => {
    const maxPlayersNum = Math.max(2, Number(tempMaxPlayers) || 2);
    const minPlayersNum = Number(tempMinPlayers) || 0;
    if (minPlayersNum < 1 || minPlayersNum > maxPlayersNum) {
      setError(`Minimální počet hráčů musí být mezi 1 a ${maxPlayersNum}.`);
      return;
    }
    const defaultCostNum = Math.max(0, Number(tempDefaultCost) || 0);
    const updated = sportConfigs.map(c =>
      c.type === type
        ? { ...c, minPlayers: minPlayersNum, maxPlayers: maxPlayersNum, defaultCost: defaultCostNum }
        : c
    );
    setIsLoading(true);
    setError(null);
    try {
      const saved = await storage.updateSportConfigs(updated);
      onSportConfigsChange?.(saved);
      setEditingSport(null);
      setSuccessMessage('Nastavení sportu uloženo.');
      setTimeout(() => setSuccessMessage(null), 2500);
    } catch (err: any) {
      setError(err.message || 'Chyba při ukládání nastavení sportu.');
    } finally {
      setIsLoading(false);
    }
  };

  const showProfile = activeTab === 'all' || activeTab === 'profile';
  const showAccounts = activeTab === 'all' || activeTab === 'accounts';
  const showSports = activeTab === 'all' || activeTab === 'sports';
  const showTeam = activeTab === 'all' || activeTab === 'team';

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[60] animate-backdrop-in"
        onClick={onClose}
        data-testid="settings-drawer-backdrop"
      />

      {/* Slide-over Drawer Panel */}
      <div
        className="fixed inset-y-0 right-0 z-[70] w-full sm:w-[500px] lg:w-[540px] glass-surface-elevated flex flex-col animate-drawer-in"
        data-testid="settings-drawer"
      >
        {/* Drawer Header */}
        <div className="px-6 py-4 pt-[calc(env(safe-area-inset-top,0px)+16px)] border-b border-slate-200/70 dark:border-white/10 flex justify-between items-center bg-slate-50/70 dark:bg-slate-800/50 flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-100 dark:bg-blue-950/80 text-blue-600 dark:text-blue-300 rounded-xl">
              <Settings2Icon size={20} />
            </div>
            <div>
              <h3 className="font-bold text-lg text-slate-800 dark:text-slate-100 leading-tight">
                Nastavení a profil
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Správa osobního účtu, plateb a týmu
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 rounded-xl transition-colors cursor-pointer"
            title="Zavřít"
            data-testid="settings-drawer-close"
          >
            <X size={20} />
          </button>
        </div>

        {/* Tab Navigation Pill Bar */}
        <div className="px-6 py-2.5 border-b border-slate-200/70 dark:border-white/10 flex items-center gap-1.5 overflow-x-auto scrollbar-none flex-shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors flex items-center gap-1 shrink-0 cursor-pointer ${
              activeTab === 'all'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/5'
            }`}
            data-testid="tab-all"
          >
            <Layers size={13} />
            Vše
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors flex items-center gap-1 shrink-0 cursor-pointer ${
              activeTab === 'profile'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/5'
            }`}
            data-testid="tab-profile"
          >
            <UserCircle size={13} />
            Můj profil
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('accounts')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors flex items-center gap-1 shrink-0 cursor-pointer ${
              activeTab === 'accounts'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/5'
            }`}
            data-testid="tab-accounts"
          >
            <Landmark size={13} />
            Účty
          </button>
          {sportConfigs.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab('sports')}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors flex items-center gap-1 shrink-0 cursor-pointer ${
                activeTab === 'sports'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/5'
              }`}
              data-testid="tab-sports"
            >
              <Dumbbell size={13} />
              Sporty
            </button>
          )}
          {currentTeam && (
            <button
              type="button"
              onClick={() => setActiveTab('team')}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors flex items-center gap-1 shrink-0 cursor-pointer ${
                activeTab === 'team'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/5'
              }`}
              data-testid="tab-team"
            >
              <ShieldCheck size={13} />
              Tým
            </button>
          )}
        </div>

        {/* Scrollable Content Body */}
        <div className="overflow-y-auto flex-1 p-6 space-y-6 custom-scrollbar">
          {/* Notifications */}
          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-700/50 rounded-xl text-red-600 dark:text-red-300 text-sm flex items-center gap-2">
              <AlertTriangle size={16} />
              {error}
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-green-50 dark:bg-green-950/60 border border-green-200 dark:border-green-700/50 rounded-xl text-green-600 dark:text-green-300 text-sm flex items-center gap-2">
              <Check size={16} />
              {successMessage}
            </div>
          )}

          {isLoading && (
            <div className="flex justify-center py-2">
              <Loader2 className="animate-spin text-blue-600 dark:text-blue-400" size={24} />
            </div>
          )}

          {/* ────── THEME APPEARANCE ────── */}
          {activeTab === 'all' && (
            <div>
              <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-200 uppercase tracking-wide mb-3 flex items-center gap-2">
                <SunMoon size={16} className="text-blue-500 dark:text-blue-400" />
                Vzhled
              </h4>
              <ThemeToggle variant="full" />
            </div>
          )}

          {/* ────── SECTION: PROFILE ────── */}
          {showProfile && (
            <div className="space-y-6">
              <div>
                <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-200 uppercase tracking-wide mb-3 flex items-center gap-2">
                  <UserCircle size={16} className="text-blue-500 dark:text-blue-400" />
                  Profil
                </h4>

                <div className="bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200 dark:border-white/10 rounded-2xl p-4">
                  <div className="flex items-center gap-4">
                    {/* Profile Photo */}
                    <div className="relative group shrink-0">
                      <input
                        ref={photoInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleProfilePhotoChange}
                        className="hidden"
                        data-testid="profile-photo-input"
                      />
                      {currentUser.photoUrl ? (
                        <img
                          src={currentUser.photoUrl}
                          alt={currentUser.name}
                          className="w-16 h-16 rounded-full object-cover border-2 border-slate-300 dark:border-slate-600"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-full bg-blue-100 dark:bg-blue-900/70 text-blue-600 dark:text-blue-200 flex items-center justify-center font-bold text-xl border-2 border-slate-300 dark:border-slate-600">
                          {currentUser.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      {isUploadingPhoto && (
                        <div className="absolute inset-0 bg-white/80 dark:bg-slate-900/80 rounded-full flex items-center justify-center">
                          <Loader2 size={20} className="animate-spin text-blue-600" />
                        </div>
                      )}
                      <div className="absolute -bottom-1 -right-1 flex gap-0.5">
                        <button
                          type="button"
                          onClick={() => photoInputRef.current?.click()}
                          disabled={isUploadingPhoto}
                          className="bg-blue-600 text-white rounded-full p-1.5 shadow-sm hover:bg-blue-700 transition-colors cursor-pointer"
                          title="Změnit fotku"
                          data-testid="change-photo-btn"
                        >
                          <Camera size={12} />
                        </button>
                        {currentUser.photoUrl && (
                          <button
                            type="button"
                            onClick={handleRemoveProfilePhoto}
                            disabled={isUploadingPhoto}
                            className="bg-red-500 text-white rounded-full p-1.5 shadow-sm hover:bg-red-600 transition-colors cursor-pointer"
                            title="Odebrat fotku"
                            data-testid="remove-photo-btn"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Name */}
                    <div className="flex-1 min-w-0">
                      {isEditingName ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={tempName}
                            onChange={e => setTempName(e.target.value)}
                            className="flex-1 px-3 py-1.5 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-blue-300 dark:border-blue-500/60 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                            autoFocus
                            data-testid="edit-name-input"
                            onKeyDown={e => {
                              if (e.key === 'Enter') handleSaveName();
                              if (e.key === 'Escape') {
                                setIsEditingName(false);
                                setTempName(currentUser.name);
                              }
                            }}
                          />
                          <button
                            type="button"
                            onClick={handleSaveName}
                            disabled={isLoading}
                            className="text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-950/60 p-1.5 rounded-lg transition-colors cursor-pointer"
                            data-testid="save-name-btn"
                          >
                            <Check size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIsEditingName(false);
                              setTempName(currentUser.name);
                            }}
                            className="text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60 p-1.5 rounded-lg transition-colors cursor-pointer"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <p
                            className="font-semibold text-slate-800 dark:text-slate-100 truncate"
                            data-testid="profile-name"
                          >
                            {currentUser.name}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setIsEditingName(true);
                              setTempName(currentUser.name);
                            }}
                            className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 p-1.5 rounded-lg transition-colors shrink-0 cursor-pointer"
                            title="Upravit jméno"
                            data-testid="edit-name-btn"
                          >
                            <Pencil size={14} />
                          </button>
                        </div>
                      )}
                      <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                        ID: {currentUser.id.slice(0, 8)}…
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Multisport */}
              <div>
                <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-200 uppercase tracking-wide mb-3 flex items-center gap-2">
                  <Ticket size={16} className="text-purple-500" />
                  Multisport karta
                </h4>

                <label className="flex items-center gap-3 bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200 dark:border-white/10 rounded-2xl p-4 cursor-pointer hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors">
                  <input
                    type="checkbox"
                    checked={currentUser.hasMultisportCard ?? false}
                    onChange={handleMultisportToggle}
                    disabled={isLoading}
                    className="w-4 h-4 text-purple-600 border-slate-300 rounded focus:ring-purple-500"
                    data-testid="multisport-toggle"
                  />
                  <div>
                    <p className="font-medium text-slate-800 dark:text-slate-100 text-sm">
                      Mám Multisport kartu
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      U události se zobrazí počet hráčů s Multisport kartou
                    </p>
                  </div>
                </label>
              </div>

              {/* Auto-attend */}
              <div>
                <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-200 uppercase tracking-wide mb-3 flex items-center gap-2">
                  <Zap size={16} className="text-emerald-500" />
                  Automatická účast
                </h4>

                <div className="space-y-2">
                  {VALID_SPORT_TYPES.map(type => (
                    <label
                      key={type}
                      className="flex items-center gap-3 bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200 dark:border-white/10 rounded-2xl p-4 cursor-pointer hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors"
                      data-testid={`auto-attend-label-${type}`}
                    >
                      <input
                        type="checkbox"
                        checked={(currentUser.autoAttendSportTypes ?? []).includes(type)}
                        onChange={() => handleAutoAttendToggle(type)}
                        disabled={isLoading}
                        className="w-4 h-4 text-emerald-600 border-slate-300 rounded focus:ring-emerald-500"
                        data-testid={`auto-attend-checkbox-${type}`}
                      />
                      <div>
                        <p className="font-medium text-slate-800 dark:text-slate-100 text-sm">
                          {SPORT_EMOJI[type]}{' '}
                          {sportConfigs.find(c => c.type === type)?.label ??
                            type.charAt(0).toUpperCase() + type.slice(1)}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Při vytvoření nové události tohoto sportu vás automaticky přihlásí
                        </p>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ────── SECTION: BANK ACCOUNTS ────── */}
          {showAccounts && (
            <div>
              <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-200 uppercase tracking-wide mb-3 flex items-center gap-2">
                <Landmark size={16} className="text-blue-500 dark:text-blue-400" />
                Bankovní účet
              </h4>

              {myAccount ? (
                <div className="bg-blue-50/90 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-700/50 rounded-2xl p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-slate-500 dark:text-slate-400">Vlastník</p>
                      <p className="font-medium text-slate-800 dark:text-slate-100">
                        {myAccount.ownerName}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-slate-500 dark:text-slate-400">Číslo účtu</p>
                      <p className="font-mono font-medium text-slate-800 dark:text-slate-100">
                        {maskAccountNumber(myAccount.accountNumber)}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-2 italic">
                    Osobní účet nelze upravit ani smazat.
                  </p>
                </div>
              ) : (
                <form
                  onSubmit={handleCreateMyAccount}
                  className="bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200 dark:border-white/10 rounded-2xl p-4 space-y-3"
                >
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Nastavte svůj bankovní účet pro příjem plateb. Účet lze nastavit pouze jednou.
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Jméno vlastníka
                    </label>
                    <input
                      type="text"
                      value={myOwnerName}
                      onChange={e => setMyOwnerName(e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm"
                      placeholder="Jan Novák"
                      required
                      disabled={isLoading}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Číslo účtu
                    </label>
                    <input
                      type="text"
                      value={myAccountNumber}
                      onChange={e => setMyAccountNumber(e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none font-mono text-sm"
                      placeholder="123456789/0100"
                      required
                      disabled={isLoading}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full bg-blue-600 text-white py-2.5 rounded-xl font-medium hover:bg-blue-700 transition-colors text-sm disabled:opacity-50 cursor-pointer"
                  >
                    Uložit můj účet
                  </button>
                </form>
              )}
            </div>
          )}

          {/* ────── SECTION: SPORT CONFIGS ────── */}
          {showSports && sportConfigs.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-200 uppercase tracking-wide mb-3 flex items-center gap-2">
                <Dumbbell size={16} className="text-blue-500 dark:text-blue-400" />
                Typy sportů
              </h4>

              <div className="space-y-2">
                {sportConfigs.map(rawConfig => {
                  const config = normalizeSportConfig(rawConfig);
                  return (
                    <div
                      key={config.type}
                      className="bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5"
                      data-testid={`sport-config-${config.type}`}
                    >
                      {editingSport === config.type ? (
                        <div className="space-y-2">
                          <p className="font-medium text-slate-800 dark:text-slate-100 text-sm">
                            {config.label}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <div>
                              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-0.5">
                                Min hráčů
                              </label>
                              <input
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                placeholder="1"
                                value={tempMinPlayers}
                                onChange={e =>
                                  setTempMinPlayers(e.target.value.replace(/\D/g, ''))
                                }
                                className="w-full px-2 py-1 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-blue-300 dark:border-blue-500/60 rounded-lg text-sm focus:ring-1 focus:ring-blue-200 outline-none placeholder:text-slate-300"
                                data-testid={`sport-min-players-input-${config.type}`}
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-0.5">
                                Max hráčů
                              </label>
                              <input
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                placeholder="2"
                                value={tempMaxPlayers}
                                onChange={e =>
                                  setTempMaxPlayers(e.target.value.replace(/\D/g, ''))
                                }
                                className="w-full px-2 py-1 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-blue-300 dark:border-blue-500/60 rounded-lg text-sm focus:ring-1 focus:ring-blue-200 outline-none placeholder:text-slate-300"
                                data-testid={`sport-max-players-input-${config.type}`}
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-0.5">
                                Výchozí cena (Kč)
                              </label>
                              <input
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                placeholder="0"
                                value={tempDefaultCost}
                                onChange={e =>
                                  setTempDefaultCost(e.target.value.replace(/\D/g, ''))
                                }
                                className="w-full px-2 py-1 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-blue-300 dark:border-blue-500/60 rounded-lg text-sm focus:ring-1 focus:ring-blue-200 outline-none placeholder:text-slate-300"
                                data-testid={`sport-default-cost-input-${config.type}`}
                              />
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleSaveSportConfig(config.type)}
                              disabled={isLoading}
                              className="text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-950/60 p-1.5 rounded-lg transition-colors cursor-pointer"
                              data-testid={`sport-save-btn-${config.type}`}
                            >
                              <Check size={16} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingSport(null)}
                              className="text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60 p-1.5 rounded-lg transition-colors cursor-pointer"
                            >
                              <X size={16} />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="font-medium text-slate-800 dark:text-slate-100 text-sm">
                              {config.label}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Min: {config.minPlayers} • Max: {config.maxPlayers} hráčů •{' '}
                              {config.defaultCost} Kč
                              {config.teamSize && ` • Tým: ${config.teamSize}`}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSport(config.type);
                              setTempMinPlayers(String(config.minPlayers));
                              setTempMaxPlayers(String(config.maxPlayers));
                              setTempDefaultCost(String(config.defaultCost));
                            }}
                            className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 p-1.5 rounded-lg transition-colors cursor-pointer"
                            data-testid={`sport-edit-btn-${config.type}`}
                          >
                            <Pencil size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ────── SECTION: TEAM SECURITY ────── */}
          {showTeam && currentTeam && (
            <div className="border-t border-slate-200/70 dark:border-white/10 pt-4">
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200 uppercase tracking-wider mb-3 flex items-center gap-2">
                <ShieldCheck size={18} className="text-blue-600 dark:text-blue-400" />
                Zabezpečení týmu
              </h3>

              <div className="bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200 dark:border-white/10 rounded-2xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                      Aktivní tým:
                    </span>
                    <p className="font-bold text-slate-800 dark:text-slate-100 text-sm">
                      🏐 {currentTeam.name}
                    </p>
                  </div>
                  {!isChangingTeamPassword && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsChangingTeamPassword(true);
                        setTeamPasswordError(null);
                        setTeamPasswordSuccess(null);
                      }}
                      className="text-xs text-blue-600 dark:text-blue-300 hover:text-blue-700 font-semibold px-3 py-1.5 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-xl border border-blue-200 dark:border-blue-700/50 transition-colors cursor-pointer"
                    >
                      Změnit heslo týmu
                    </button>
                  )}
                </div>

                {teamPasswordSuccess && (
                  <div className="mb-3 p-2.5 bg-green-50 dark:bg-green-950/60 border border-green-200 dark:border-green-700/50 rounded-xl text-green-700 dark:text-green-300 text-xs flex items-center gap-2">
                    <Check size={14} className="text-green-600 shrink-0" />
                    <span>{teamPasswordSuccess}</span>
                  </div>
                )}

                {teamPasswordError && (
                  <div className="mb-3 p-2.5 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-700/50 rounded-xl text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
                    <AlertTriangle size={14} className="text-red-500 shrink-0" />
                    <span>{teamPasswordError}</span>
                  </div>
                )}

                {isChangingTeamPassword && (
                  <form
                    onSubmit={handleChangeTeamPassword}
                    className="space-y-3 pt-2 border-t border-slate-200 dark:border-white/10"
                  >
                    <div>
                      <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                        Stávající heslo týmu
                      </label>
                      <input
                        type="password"
                        value={currentTeamPassword}
                        onChange={e => setCurrentTeamPassword(e.target.value)}
                        placeholder="Zadejte stávající heslo..."
                        className="w-full text-sm px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        autoFocus
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                        Nové heslo týmu (min. 3 znaky)
                      </label>
                      <input
                        type="password"
                        value={newTeamPassword}
                        onChange={e => setNewTeamPassword(e.target.value)}
                        placeholder="Nové heslo..."
                        className="w-full text-sm px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                        Potvrzení nového hesla
                      </label>
                      <input
                        type="password"
                        value={confirmTeamPassword}
                        onChange={e => setConfirmTeamPassword(e.target.value)}
                        placeholder="Znovu nové heslo..."
                        className="w-full text-sm px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={isSavingTeamPassword}
                        className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        {isSavingTeamPassword ? (
                          <>
                            <Loader2 size={14} className="animate-spin" />
                            Ukládám...
                          </>
                        ) : (
                          'Uložit nové heslo'
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsChangingTeamPassword(false);
                          setTeamPasswordError(null);
                        }}
                        className="px-3 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-medium rounded-xl transition-colors cursor-pointer"
                      >
                        Zrušit
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Drawer Footer with Links */}
        <div className="px-6 py-4 pb-[calc(env(safe-area-inset-bottom,0px)+16px)] border-t border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-slate-900/60 flex-shrink-0 space-y-2">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] px-4 py-2.5 bg-slate-200/90 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-semibold rounded-2xl transition-colors text-sm cursor-pointer"
          >
            Zavřít
          </button>
          <div className="flex gap-2">
            {onShowChangelog && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onShowChangelog();
                }}
                className="flex-1 py-2 text-slate-600 dark:text-slate-300 hover:text-amber-700 dark:hover:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors border border-slate-200 dark:border-white/10 cursor-pointer"
              >
                <Sparkles size={13} className="text-amber-500" />
                Seznam změn
              </button>
            )}
            {onShowIssues && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onShowIssues();
                }}
                className="flex-1 py-2 text-slate-600 dark:text-slate-300 hover:text-purple-700 dark:hover:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-950/50 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors border border-slate-200 dark:border-white/10 cursor-pointer"
              >
                <Sparkles size={13} className="text-purple-500" />
                Náměty a chyby
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

// Backward-compatibility export
export const BankAccountSettingsModal = SettingsDrawer;
