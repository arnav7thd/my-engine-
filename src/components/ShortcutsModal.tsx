import { X } from 'lucide-react';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: ['/', '⌘K'], label: 'Focus search bar' },
  { keys: ['↑', '↓'], label: 'Navigate suggestions & history' },
  { keys: ['Enter'], label: 'Execute search' },
  { keys: ['Esc'], label: 'Close dropdowns or dialogs' },
  { keys: ['Alt', '1–5'], label: 'Switch search filter tab' },
];

export function ShortcutsModal({ isOpen, onClose }: ShortcutsModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-[#14161B] border border-stone-200 dark:border-zinc-800 rounded-xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-stone-200 dark:border-zinc-800 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-stone-900 dark:text-zinc-100">
            Keyboard Shortcuts
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts dialog"
            className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ul className="divide-y divide-stone-200/80 dark:divide-zinc-800/80 px-5 py-2">
          {SHORTCUTS.map((item) => (
            <li key={item.label} className="py-3 flex items-center justify-between gap-4 text-sm">
              <span className="text-stone-700 dark:text-zinc-300">{item.label}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                {item.keys.map((k) => (
                  <kbd
                    key={k}
                    className="px-2 py-0.5 text-xs font-mono bg-stone-100 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded text-stone-700 dark:text-zinc-200"
                  >
                    {k}
                  </kbd>
                ))}
              </div>
            </li>
          ))}
        </ul>

        <div className="px-5 py-3 bg-stone-50 dark:bg-zinc-900/60 border-t border-stone-200 dark:border-zinc-800 text-xs text-stone-500 dark:text-zinc-400">
          Tip: Type math expressions like <code className="font-mono">sqrt(144)*18</code>, unit
          conversions like <code className="font-mono">100 km in miles</code>, or hex colors like{' '}
          <code className="font-mono">#1D4ED8</code> for instant tools.
        </div>
      </div>
    </div>
  );
}
