import React from 'react';
import { Calendar, BarChart3, User, Plus } from 'lucide-react';

export type MobileView = 'calendar' | 'detail' | 'stats' | 'changelog' | 'profile';

interface MobileBottomNavProps {
  activeView: MobileView;
  onNavigate: (view: MobileView) => void;
  onOpenSettings: () => void;
  onCreateEvent: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeView,
  onNavigate,
  onCreateEvent,
}) => {
  return (
    <nav
      data-testid="mobile-bottom-nav"
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 px-3 pt-1 pb-[env(safe-area-inset-bottom,0px)] pointer-events-none"
    >
      <div className="max-w-md mx-auto flex items-center justify-between gap-2.5 pb-2.5">
        {/* Floating Liquid Glass Capsule Bar */}
        <div className="glass-chrome border rounded-full p-1.5 flex-1 grid grid-cols-3 gap-1 pointer-events-auto">
          <button
            type="button"
            data-testid="nav-calendar"
            onClick={() => onNavigate('calendar')}
            className={`min-w-[44px] min-h-[44px] rounded-full flex flex-col items-center justify-center gap-0.5 py-1.5 transition-all duration-200 cursor-pointer ${
              activeView === 'calendar'
                ? 'glass-pill-active text-blue-600 dark:text-blue-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 active:scale-95'
            }`}
          >
            <Calendar size={19} className={activeView === 'calendar' ? 'stroke-[2.5]' : ''} />
            <span className="text-[10px] font-semibold leading-none">Kalendář</span>
          </button>

          <button
            type="button"
            data-testid="nav-stats"
            onClick={() => onNavigate('stats')}
            className={`min-w-[44px] min-h-[44px] rounded-full flex flex-col items-center justify-center gap-0.5 py-1.5 transition-all duration-200 cursor-pointer ${
              activeView === 'stats'
                ? 'glass-pill-active text-blue-600 dark:text-blue-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 active:scale-95'
            }`}
          >
            <BarChart3 size={19} className={activeView === 'stats' ? 'stroke-[2.5]' : ''} />
            <span className="text-[10px] font-semibold leading-none">Statistiky</span>
          </button>

          <button
            type="button"
            data-testid="nav-profile"
            onClick={() => onNavigate('profile')}
            className={`min-w-[44px] min-h-[44px] rounded-full flex flex-col items-center justify-center gap-0.5 py-1.5 transition-all duration-200 cursor-pointer ${
              activeView === 'profile'
                ? 'glass-pill-active text-blue-600 dark:text-blue-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 active:scale-95'
            }`}
          >
            <User size={19} className={activeView === 'profile' ? 'stroke-[2.5]' : ''} />
            <span className="text-[10px] font-semibold leading-none">Můj profil</span>
          </button>
        </div>

        {/* Detached Circular Glass + Action Orb */}
        <button
          type="button"
          data-testid="nav-create"
          onClick={onCreateEvent}
          className="pointer-events-auto min-w-[44px] min-h-[44px] w-14 h-14 rounded-full glass-btn-primary flex items-center justify-center shrink-0 cursor-pointer"
          title="Nová událost"
          aria-label="Nová událost"
        >
          <Plus size={24} className="stroke-[2.5]" />
        </button>
      </div>
    </nav>
  );
};
