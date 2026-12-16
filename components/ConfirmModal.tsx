import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useOverlayKeybindings } from '../hooks/useOverlayKeybindings';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  onConfirm,
  onCancel,
}) => {
  useOverlayKeybindings(isOpen, onCancel);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[80] flex items-center justify-center p-4 animate-backdrop-in"
      onClick={e => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="glass-surface-elevated rounded-3xl w-full max-w-sm overflow-hidden p-6 animate-scale-up">
        <div className="flex flex-col items-center text-center">
          <div className="w-12 h-12 bg-red-100 dark:bg-red-950/70 text-red-600 dark:text-red-400 rounded-full flex items-center justify-center mb-4">
            <AlertTriangle size={24} />
          </div>

          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-2">{title}</h3>
          <p className="text-slate-500 dark:text-slate-400 mb-6 text-sm">{message}</p>

          <div className="flex gap-3 w-full">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 min-h-[44px] px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold rounded-2xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Zrušit
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className="flex-1 min-h-[44px] px-4 py-2 bg-red-600 text-white font-semibold rounded-2xl hover:bg-red-700 transition-colors shadow-sm cursor-pointer"
            >
              Smazat
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
