import React from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';
import { useTheme, ThemeMode } from '../hooks/useTheme';

interface ThemeToggleProps {
  variant?: 'compact' | 'full';
  className?: string;
}

const OPTIONS: { mode: ThemeMode; label: string; ariaLabel: string; icon: React.ReactNode }[] = [
  { mode: 'light', label: 'Světlý', ariaLabel: 'Světlý motiv', icon: <Sun size={14} /> },
  { mode: 'system', label: 'Systém', ariaLabel: 'Motiv podle systému', icon: <Monitor size={14} /> },
  { mode: 'dark', label: 'Tmavý', ariaLabel: 'Tmavý motiv', icon: <Moon size={14} /> },
];

/**
 * Accessible 3-way segmented theme switcher (Light / System / Dark).
 */
export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  variant = 'compact',
  className = '',
}) => {
  const { theme, setTheme } = useTheme();

  if (variant === 'full') {
    return (
      <div
        role="group"
        aria-label="Vzhled aplikace"
        data-testid="theme-toggle-full"
        className={`glass-pill-control p-1 rounded-2xl grid grid-cols-3 gap-1 ${className}`}
      >
        {OPTIONS.map(option => {
          const isActive = theme === option.mode;
          return (
            <button
              key={option.mode}
              type="button"
              onClick={() => setTheme(option.mode)}
              aria-pressed={isActive}
              aria-label={option.ariaLabel}
              data-testid={`theme-option-${option.mode}`}
              className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                isActive
                  ? 'glass-pill-active text-blue-600 dark:text-blue-400'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {option.icon}
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label="Vzhled aplikace"
      data-testid="theme-toggle-compact"
      className={`glass-pill-control p-0.5 rounded-xl inline-flex items-center gap-0.5 ${className}`}
    >
      {OPTIONS.map(option => {
        const isActive = theme === option.mode;
        return (
          <button
            key={option.mode}
            type="button"
            onClick={() => setTheme(option.mode)}
            aria-pressed={isActive}
            aria-label={option.ariaLabel}
            title={option.ariaLabel}
            data-testid={`theme-option-${option.mode}`}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
              isActive
                ? 'glass-pill-active text-blue-600 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
            }`}
          >
            {option.icon}
          </button>
        );
      })}
    </div>
  );
};
