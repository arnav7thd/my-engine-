import React from 'react';
import { Bookmark, Keyboard, MessageSquare, Moon, Radio, Sun } from 'lucide-react';
import type { HistoryEntry, SearchMode } from '../types/search';
import { SearchInput } from './SearchInput';

interface TopBarProps {
  hasSearched: boolean;
  queryInput: string;
  onQueryChange: (val: string) => void;
  onSubmitSearch: (query: string, modeOverride?: SearchMode) => void;
  onResetHome: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  savedCount: number;
  onOpenSaved: () => void;
  onOpenShortcuts: () => void;
  onOpenChat: () => void;
  onOpenVoiceLive: () => void;
  history: HistoryEntry[];
  onRemoveHistory: (query: string) => void;
  isLoading: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
}

export function TopBar({
  hasSearched,
  queryInput,
  onQueryChange,
  onSubmitSearch,
  onResetHome,
  theme,
  onToggleTheme,
  savedCount,
  onOpenSaved,
  onOpenShortcuts,
  onOpenChat,
  onOpenVoiceLive,
  history,
  onRemoveHistory,
  isLoading,
  inputRef,
}: TopBarProps) {
  if (!hasSearched) {
    return (
      <header className="w-full max-w-[1200px] mx-auto px-6 py-4 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={onResetHome}
          className="font-display text-xl font-semibold tracking-tight text-stone-900 dark:text-zinc-100 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Meridian
        </button>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-600 dark:text-zinc-400">
          <button
            type="button"
            onClick={onOpenChat}
            className="hover:text-stone-900 dark:hover:text-zinc-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Assistant
          </button>
          <button
            type="button"
            onClick={onOpenVoiceLive}
            className="hover:text-stone-900 dark:hover:text-zinc-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Voice Live
          </button>
          <button
            type="button"
            onClick={onOpenSaved}
            className="hover:text-stone-900 dark:hover:text-zinc-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
          >
            Saved ({savedCount})
          </button>
          <button
            type="button"
            onClick={onOpenShortcuts}
            className="hover:text-stone-900 dark:hover:text-zinc-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Shortcuts
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-zinc-800 bg-white dark:bg-[#14161B] text-stone-700 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {theme === 'light' ? (
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{theme === 'light' ? 'Dark' : 'Light'}</span>
          </button>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 w-full bg-[#FAF9F6]/95 dark:bg-[#0C0D10]/95 backdrop-blur-md border-b border-stone-200 dark:border-zinc-800">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3 sm:gap-6">
        <button
          type="button"
          onClick={onResetHome}
          className="font-display text-xl font-semibold tracking-tight text-stone-900 dark:text-zinc-100 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Meridian
        </button>

        <div className="flex-1 max-w-2xl min-w-0">
          <SearchInput
            value={queryInput}
            onChange={onQueryChange}
            onSubmit={onSubmitSearch}
            history={history}
            onRemoveHistory={onRemoveHistory}
            variant="header"
            isLoading={isLoading}
            inputRef={inputRef}
          />
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenChat}
            aria-label="Open Assistant Chat"
            title="Research Assistant"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-zinc-800 bg-white dark:bg-[#14161B] text-stone-700 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden lg:inline">Assistant</span>
          </button>

          <button
            type="button"
            onClick={onOpenVoiceLive}
            aria-label="Open Live Voice Conversation"
            title="Live Voice Conversation"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-zinc-800 bg-white dark:bg-[#14161B] text-stone-700 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Radio className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden lg:inline">Voice</span>
          </button>

          <button
            type="button"
            onClick={onOpenSaved}
            aria-label={`Open saved items (${savedCount})`}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-zinc-800 bg-white dark:bg-[#14161B] text-stone-700 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
          >
            <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="text-stone-500 dark:text-zinc-400">{savedCount}</span>
          </button>

          <button
            type="button"
            onClick={onOpenShortcuts}
            aria-label="Keyboard shortcuts"
            className="hidden sm:inline-flex items-center justify-center p-2 rounded-lg border border-stone-200 dark:border-zinc-800 bg-white dark:bg-[#14161B] text-stone-600 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <Keyboard className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            className="inline-flex items-center justify-center p-2 rounded-lg border border-stone-200 dark:border-zinc-800 bg-white dark:bg-[#14161B] text-stone-600 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            {theme === 'light' ? (
              <Moon className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Sun className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
