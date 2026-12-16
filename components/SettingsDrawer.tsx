import React, { useState, useRef } from 'react';
import { BankAccount, User, SportConfig, SportType, VALID_SPORT_TYPES, SPORT_EMOJI, maskAccountNumber, Team, normalizeSportConfig, VenuePreset } from '../types';
import * as storage from '../services/storage';
import { compressImageFile } from '../utils/imageCompression';
import { 
  X, Landmark, UserCircle, Loader2, AlertTriangle, Sparkles, 
  Camera, Pencil, Check, Trash2, Settings as Settings2Icon, 
  Dumbbell, Ticket, Zap, ShieldCheck, Layers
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
  const [tempMultisportDiscount, setTempMultisportDiscount] = useState('0');
  const [tempMultisportMode, setTempMultisportMode] = useState<'pool' | 'holder'>('pool');
  const [tempVenuePresets, setTempVenuePresets] = useState<VenuePreset[]>([]);
  const [newVenueName, setNewVenueName] = useState('');
  const [newVenueCost, setNewVenueCost] = useState('');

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
      const updated = await storage.updateUser(currentUser.id, { hasMultisportCard: !currentUser.hasMultisportCard });
      onUserUpdate(updated);
      setSuccessMessage(currentUser.hasMultisportCard ? 'Multisport karta odebrána.' : 'Multisport karta nastavena.');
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
    const discountNum = Math.max(0, Number(tempMultisportDiscount) || 0);
    const updated = sportConfigs.map(c =>
      c.type === type
        ? {
            ...c,
            minPlayers: minPlayersNum,
            maxPlayers: maxPlayersNum,
            defaultCost: defaultCostNum,
            multisportDiscount: discountNum,
            multisportMode: tempMultisportMode,
            venuePresets: tempVenuePresets,
          }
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
        className="fixed inset-y-0 right-0 z-[70] w-full sm:w-[500px] lg:w-[540px] bg-white shadow-2xl flex flex-col animate-drawer-in"
        data-testid="settings-drawer"
      >
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50 flex-shrink-0">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-100 text-blue-600 rounded-lg">
              <Settings2Icon size={20} />
            </div>
            <div>
              <h3 className="font-bold text-lg text-slate-800 leading-tight">Nastavení a profil</h3>
              <p className="text-xs text-slate-500">Správa osobního účtu, plateb a týmu</p>
            </div>
          </div>
          <button 
            onClick={onClose} 
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            title="Zavřít"
            data-testid="settings-drawer-close"
          >
            <X size={20} />
          </button>
        </div>

        {/* Tab Navigation Pill Bar */}
        <div className="px-6 py-2.5 bg-white border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto scrollbar-none flex-shrink-0">
          <button
            onClick={() => setActiveTab('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1 shrink-0 ${
              activeTab === 'all'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
            data-testid="tab-all"
          >
            <Layers size={13} />
            Vše
          </button>
          <button
            onClick={() => setActiveTab('profile')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1 shrink-0 ${
              activeTab === 'profile'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
            data-testid="tab-profile"
          >
            <UserCircle size={13} />
            Můj profil
          </button>
          <button
            onClick={() => setActiveTab('accounts')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1 shrink-0 ${
              activeTab === 'accounts'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
            data-testid="tab-accounts"
          >
            <Landmark size={13} />
            Účty
          </button>
          {sportConfigs.length > 0 && (
            <button
              onClick={() => setActiveTab('sports')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1 shrink-0 ${
                activeTab === 'sports'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
              data-testid="tab-sports"
            >
              <Dumbbell size={13} />
              Sporty
            </button>
          )}
          {currentTeam && (
            <button
              onClick={() => setActiveTab('team')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1 shrink-0 ${
                activeTab === 'team'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
              data-testid="tab-team"
            >
              <ShieldCheck size={13} />
              Tým
            </button>
          )}
        </div>

        {/* Scrollable Content Body */}
        <div className="overflow-y-auto flex-1 p-6 space-y-6">
          {/* Notifications */}
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm flex items-center gap-2">
              <AlertTriangle size={16} />
              {error}
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-green-600 text-sm flex items-center gap-2">
              <Check size={16} />
              {successMessage}
            </div>
          )}

          {isLoading && (
            <div className="flex justify-center py-2">
              <Loader2 className="animate-spin text-blue-600" size={24} />
            </div>
          )}

          {/* ────── SECTION: PROFILE ────── */}
          {showProfile && (
            <div className="space-y-6">
              <div>
                <h4 className="text-sm font-semibold text-slate-700 uppercase tracking-wide mb-3 flex items-center gap-2">
                  <UserCircle size={16} className="text-blue-500" />
                  Profil
                </h4>

                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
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
                          className="w-16 h-16 rounded-full object-cover border-2 border-slate-300"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold text-xl border-2 border-slate-300">
                          {currentUser.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      {isUploadingPhoto && (
                        <div className="absolute inset-0 bg-white/80 rounded-full flex items-center justify-center">
                          <Loader2 size={20} className="animate-spin text-blue-600" />
                        </div>
                      )}
                      <div className="absolute -bottom-1 -right-1 flex gap-0.5">
                        <button
                          onClick={() => photoInputRef.current?.click()}
                          disabled={isUploadingPhoto}
                          className="bg-blue-600 text-white rounded-full p-1 shadow-sm hover:bg-blue-700 transition-colors"
                          title="Změnit fotku"
                          data-testid="change-photo-btn"
                        >
                          <Camera size={12} />
                        </button>
                        {currentUser.photoUrl && (
                          <button
                            onClick={handleRemoveProfilePhoto}
                            disabled={isUploadingPhoto}
                            className="bg-red-500 text-white rounded-full p-1 shadow-sm hover:bg-red-600 transition-colors"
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
                            onChange={(e) => setTempName(e.target.value)}
                            className="flex-1 px-3 py-1.5 border border-blue-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                            autoFocus
                            data-testid="edit-name-input"
                            onKeyDown={(e) => { if (e.key === 'Enter') handleSaveName(); if (e.key === 'Escape') { setIsEditingName(false); setTempName(currentUser.name); } }}
                          />
                          <button
                            onClick={handleSaveName}
                            disabled={isLoading}
                            className="text-green-600 hover:bg-green-50 p-1.5 rounded-lg transition-colors"
                            data-testid="save-name-btn"
                          >
                            <Check size={16} />
                          </button>
                          <button
                            onClick={() => { setIsEditingName(false); setTempName(currentUser.name); }}
                            className="text-red-500 hover:bg-red-50 p-1.5 rounded-lg transition-colors"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-slate-800 truncate" data-testid="profile-name">{currentUser.name}</p>
                          <button
                            onClick={() => { setIsEditingName(true); setTempName(currentUser.name); }}
                            className="text-slate-400 hover:text-blue-600 p-1 rounded transition-colors shrink-0"
                            title="Upravit jméno"
                            data-testid="edit-name-btn"
                          >
                            <Pencil size={14} />
                          </button>
                        </div>
                      )}
                      <p className="text-xs text-slate-400 mt-0.5">ID: {currentUser.id.slice(0, 8)}…</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Multisport */}
              <div>
                <h4 className="text-sm font-semibold text-slate-700 uppercase tracking-wide mb-3 flex items-center gap-2">
                  <Ticket size={16} className="text-purple-500" />
                  Multisport karta
                </h4>

                <label className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-lg p-4 cursor-pointer hover:bg-slate-100 transition-colors">
                  <input
                    type="checkbox"
                    checked={currentUser.hasMultisportCard ?? false}
                    onChange={handleMultisportToggle}
                    disabled={isLoading}
                    className="w-4 h-4 text-purple-600 border-slate-300 rounded focus:ring-purple-500"
                    data-testid="multisport-toggle"
                  />
                  <div>
                    <p className="font-medium text-slate-800 text-sm">Mám Multisport kartu</p>
                    <p className="text-xs text-slate-500">U události se zobrazí počet hráčů s Multisport kartou</p>
                  </div>
                </label>
              </div>

              {/* Auto-attend */}
              <div>
                <h4 className="text-sm font-semibold text-slate-700 uppercase tracking-wide mb-3 flex items-center gap-2">
                  <Zap size={16} className="text-emerald-500" />
                  Automatická účast
                </h4>

                <div className="space-y-2">
                  {VALID_SPORT_TYPES.map(type => (
                    <label
                      key={type}
                      className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-lg p-4 cursor-pointer hover:bg-slate-100 transition-colors"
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
                        <p className="font-medium text-slate-800 text-sm">
                          {SPORT_EMOJI[type]} {sportConfigs.find(c => c.type === type)?.label ?? type.charAt(0).toUpperCase() + type.slice(1)}
                        </p>
                        <p className="text-xs text-slate-500">Při vytvoření nové události tohoto sportu vás automaticky přihlásí</p>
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
              <h4 className="text-sm font-semibold text-slate-700 uppercase tracking-wide mb-3 flex items-center gap-2">
                <Landmark size={16} className="text-blue-500" />
                Bankovní účet
              </h4>

              {myAccount ? (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-slate-500">Vlastník</p>
                      <p className="font-medium text-slate-800">{myAccount.ownerName}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-slate-500">Číslo účtu</p>
                      <p className="font-mono font-medium text-slate-800">{maskAccountNumber(myAccount.accountNumber)}</p>
                    </div>
                  </div>
                  <p className="text-xs text-slate-400 mt-2 italic">
                    Osobní účet nelze upravit ani smazat.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleCreateMyAccount} className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
                  <p className="text-sm text-slate-500">
                    Nastavte svůj bankovní účet pro příjem plateb. Účet lze nastavit pouze jednou.
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Jméno vlastníka</label>
                    <input
                      type="text"
                      value={myOwnerName}
                      onChange={(e) => setMyOwnerName(e.target.value)}
                      className="w-full px-3 py-2 bg-white text-slate-900 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm"
                      placeholder="Jan Novák"
                      required
                      disabled={isLoading}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Číslo účtu</label>
                    <input
                      type="text"
                      value={myAccountNumber}
                      onChange={(e) => setMyAccountNumber(e.target.value)}
                      className="w-full px-3 py-2 bg-white text-slate-900 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none font-mono text-sm"
                      placeholder="123456789/0100"
                      required
                      disabled={isLoading}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full bg-blue-600 text-white py-2 rounded-lg font-medium hover:bg-blue-700 transition-colors text-sm disabled:opacity-50"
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
              <h4 className="text-sm font-semibold text-slate-700 uppercase tracking-wide mb-3 flex items-center gap-2">
                <Dumbbell size={16} className="text-blue-500" />
                Typy sportů
              </h4>

              <div className="space-y-2">
                {sportConfigs.map(rawConfig => {
                  const config = normalizeSportConfig(rawConfig);
                  return (
                  <div key={config.type} className="bg-slate-50 border border-slate-200 rounded-lg p-3" data-testid={`sport-config-${config.type}`}>
                    {editingSport === config.type ? (
                      <div className="space-y-2">
                        <p className="font-medium text-slate-800 text-sm">{config.label}</p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div>
                            <label className="block text-xs text-slate-500 mb-0.5">Min hráčů</label>
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              placeholder="1"
                              value={tempMinPlayers}
                              onChange={e => setTempMinPlayers(e.target.value.replace(/\D/g, ''))}
                              className="w-full px-2 py-1 border border-blue-300 rounded text-sm focus:ring-1 focus:ring-blue-200 outline-none placeholder:text-slate-300"
                              data-testid={`sport-min-players-input-${config.type}`}
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-slate-500 mb-0.5">Max hráčů</label>
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              placeholder="2"
                              value={tempMaxPlayers}
                              onChange={e => setTempMaxPlayers(e.target.value.replace(/\D/g, ''))}
                              className="w-full px-2 py-1 border border-blue-300 rounded text-sm focus:ring-1 focus:ring-blue-200 outline-none placeholder:text-slate-300"
                              data-testid={`sport-max-players-input-${config.type}`}
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-slate-500 mb-0.5">Výchozí cena (Kč)</label>
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              placeholder="0"
                              value={tempDefaultCost}
                              onChange={e => setTempDefaultCost(e.target.value.replace(/\D/g, ''))}
                              className="w-full px-2 py-1 border border-blue-300 rounded text-sm focus:ring-1 focus:ring-blue-200 outline-none placeholder:text-slate-300"
                              data-testid={`sport-default-cost-input-${config.type}`}
                            />
                          </div>
                        </div>

                        {/* MultiSport discount settings */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          <div>
                            <label className="block text-xs text-slate-500 mb-0.5">MultiSport sleva (Kč/karta)</label>
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              placeholder="0"
                              value={tempMultisportDiscount}
                              onChange={e => setTempMultisportDiscount(e.target.value.replace(/\D/g, ''))}
                              className="w-full px-2 py-1 border border-blue-300 rounded text-sm focus:ring-1 focus:ring-blue-200 outline-none bg-white"
                              data-testid={`sport-multisport-discount-input-${config.type}`}
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-slate-500 mb-0.5">Režim slevy MultiSport</label>
                            <select
                              value={tempMultisportMode}
                              onChange={e => setTempMultisportMode(e.target.value === 'holder' ? 'holder' : 'pool')}
                              className="w-full px-2 py-1 border border-blue-300 rounded text-sm focus:ring-1 focus:ring-blue-200 outline-none bg-white"
                              data-testid={`sport-multisport-mode-select-${config.type}`}
                            >
                              <option value="pool">Rozpočítat všem (pool)</option>
                              <option value="holder">Jen pro držitele karty</option>
                            </select>
                          </div>
                        </div>

                        {/* Venue presets */}
                        <div className="pt-1 space-y-1.5">
                          <label className="block text-xs text-slate-500">Oblíbená místa / haly</label>
                          {tempVenuePresets.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {tempVenuePresets.map((vp, idx) => (
                                <span
                                  key={`${vp.name}-${idx}`}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-slate-200 text-xs text-slate-700"
                                >
                                  <span>
                                    {vp.name}
                                    {vp.defaultCost !== undefined ? ` (${vp.defaultCost} Kč)` : ''}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setTempVenuePresets(prev => prev.filter((_, i) => i !== idx))}
                                    className="text-slate-400 hover:text-red-500"
                                    title="Odebrat místo"
                                  >
                                    <X size={11} />
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={newVenueName}
                              onChange={e => setNewVenueName(e.target.value)}
                              placeholder="Název haly / kurtu"
                              className="flex-1 px-2 py-1 border border-slate-300 rounded text-xs bg-white outline-none"
                              data-testid={`sport-venue-name-input-${config.type}`}
                            />
                            <input
                              type="text"
                              inputMode="numeric"
                              value={newVenueCost}
                              onChange={e => setNewVenueCost(e.target.value.replace(/\D/g, ''))}
                              placeholder="Cena Kč"
                              className="w-20 px-2 py-1 border border-slate-300 rounded text-xs bg-white outline-none"
                              data-testid={`sport-venue-cost-input-${config.type}`}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const trimmed = newVenueName.trim();
                                if (!trimmed) return;
                                setTempVenuePresets(prev => [
                                  ...prev,
                                  {
                                    name: trimmed,
                                    ...(newVenueCost ? { defaultCost: Number(newVenueCost) } : {}),
                                  },
                                ]);
                                setNewVenueName('');
                                setNewVenueCost('');
                              }}
                              data-testid={`sport-venue-add-btn-${config.type}`}
                              className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded text-xs font-semibold cursor-pointer"
                            >
                              + Místo
                            </button>
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <button
                            onClick={() => handleSaveSportConfig(config.type)}
                            disabled={isLoading}
                            className="text-green-600 hover:bg-green-50 p-1 rounded transition-colors"
                            data-testid={`sport-save-btn-${config.type}`}
                          >
                            <Check size={16} />
                          </button>
                          <button
                            onClick={() => setEditingSport(null)}
                            className="text-red-500 hover:bg-red-50 p-1 rounded transition-colors"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-slate-800 text-sm">{config.label}</p>
                          <p className="text-xs text-slate-500">
                            Min: {config.minPlayers} • Max: {config.maxPlayers} hráčů • {config.defaultCost} Kč
                            {config.teamSize && ` • Tým: ${config.teamSize}`}
                            {(config.multisportDiscount ?? 0) > 0 && ` • MS -${config.multisportDiscount} Kč`}
                          </p>
                        </div>
                        <button
                          onClick={() => {
                            setEditingSport(config.type);
                            setTempMinPlayers(String(config.minPlayers));
                            setTempMaxPlayers(String(config.maxPlayers));
                            setTempDefaultCost(String(config.defaultCost));
                            setTempMultisportDiscount(String(config.multisportDiscount ?? 0));
                            setTempMultisportMode(config.multisportMode === 'holder' ? 'holder' : 'pool');
                            setTempVenuePresets(config.venuePresets ?? []);
                            setNewVenueName('');
                            setNewVenueCost('');
                          }}
                          className="text-slate-400 hover:text-blue-600 p-1 rounded transition-colors"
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
            <div className="border-t border-slate-100 pt-4">
              <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider mb-3 flex items-center gap-2">
                <ShieldCheck size={18} className="text-blue-600" />
                Zabezpečení týmu
              </h3>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <span className="text-xs text-slate-500 font-medium">Aktivní tým:</span>
                    <p className="font-bold text-slate-800 text-sm">🏐 {currentTeam.name}</p>
                  </div>
                  {!isChangingTeamPassword && (
                    <button
                      type="button"
                      onClick={() => { setIsChangingTeamPassword(true); setTeamPasswordError(null); setTeamPasswordSuccess(null); }}
                      className="text-xs text-blue-600 hover:text-blue-700 font-semibold px-3 py-1.5 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-200 transition-colors"
                    >
                      Změnit heslo týmu
                    </button>
                  )}
                </div>

                {teamPasswordSuccess && (
                  <div className="mb-3 p-2.5 bg-green-50 border border-green-200 rounded-lg text-green-700 text-xs flex items-center gap-2">
                    <Check size={14} className="text-green-600 shrink-0" />
                    <span>{teamPasswordSuccess}</span>
                  </div>
                )}

                {teamPasswordError && (
                  <div className="mb-3 p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs flex items-center gap-2">
                    <AlertTriangle size={14} className="text-red-500 shrink-0" />
                    <span>{teamPasswordError}</span>
                  </div>
                )}

                {isChangingTeamPassword && (
                  <form onSubmit={handleChangeTeamPassword} className="space-y-3 pt-2 border-t border-slate-200">
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">Stávající heslo týmu</label>
                      <input
                        type="password"
                        value={currentTeamPassword}
                        onChange={e => setCurrentTeamPassword(e.target.value)}
                        placeholder="Zadejte stávající heslo..."
                        className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        autoFocus
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">Nové heslo týmu (min. 3 znaky)</label>
                      <input
                        type="password"
                        value={newTeamPassword}
                        onChange={e => setNewTeamPassword(e.target.value)}
                        placeholder="Nové heslo..."
                        className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">Potvrzení nového hesla</label>
                      <input
                        type="password"
                        value={confirmTeamPassword}
                        onChange={e => setConfirmTeamPassword(e.target.value)}
                        placeholder="Znovu nové heslo..."
                        className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={isSavingTeamPassword}
                        className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-lg transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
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
                        onClick={() => { setIsChangingTeamPassword(false); setTeamPasswordError(null); }}
                        className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-medium rounded-lg transition-colors"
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
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex-shrink-0 space-y-2">
          <button
            onClick={onClose}
            className="w-full px-4 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold rounded-xl transition-colors text-sm"
          >
            Zavřít
          </button>
          <div className="flex gap-2">
            {onShowChangelog && (
              <button
                onClick={() => { onClose(); onShowChangelog(); }}
                className="flex-1 py-2 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors border border-slate-200"
              >
                <Sparkles size={13} className="text-amber-500" />
                Seznam změn
              </button>
            )}
            {onShowIssues && (
              <button
                onClick={() => { onClose(); onShowIssues(); }}
                className="flex-1 py-2 text-slate-500 hover:text-purple-700 hover:bg-purple-50 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors border border-slate-200"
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
