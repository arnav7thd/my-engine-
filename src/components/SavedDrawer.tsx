import { useState } from 'react';
import { Bookmark, Clock, ExternalLink, Search, Trash2, X } from 'lucide-react';
import type { HistoryEntry, SavedItem, SearchMode } from '../types/search';

interface SavedDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  savedItems: SavedItem[];
  history: HistoryEntry[];
  onRemoveSaved: (item: SavedItem) => void;
  onClearSaved: () => void;
  onRunHistoryQuery: (query: string, mode: SearchMode) => void;
  onClearHistory: () => void;
}

export function SavedDrawer({
  isOpen,
  onClose,
  savedItems,
  history,
  onRemoveSaved,
  onClearSaved,
  onRunHistoryQuery,
  onClearHistory,
}: SavedDrawerProps) {
  const [tab, setTab] = useState<'saved' | 'history'>('saved');

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Saved results and search history"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md h-full bg-white dark:bg-[#14161B] border-l border-stone-200 dark:border-zinc-800 flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-stone-200 dark:border-zinc-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-zinc-900 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('saved')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'saved'
                  ? 'bg-white dark:bg-zinc-800 text-stone-900 dark:text-zinc-100 shadow-xs'
                  : 'text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-zinc-200'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="tabular-nums">Saved ({savedItems.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'history'
                  ? 'bg-white dark:bg-zinc-800 text-stone-900 dark:text-zinc-100 shadow-xs'
                  : 'text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-zinc-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="tabular-nums">History ({history.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {tab === 'saved' ? (
            savedItems.length === 0 ? (
              <div className="py-16 text-center">
                <Bookmark className="w-8 h-8 mx-auto text-stone-300 dark:text-zinc-700 mb-3" aria-hidden="true" />
                <p className="text-sm font-medium text-stone-800 dark:text-zinc-200">
                  No saved results yet
                </p>
                <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400 max-w-xs mx-auto">
                  Bookmark any web result to keep a personal reference list across sessions.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={onClearSaved}
                    className="inline-flex items-center gap-1.5 text-xs text-stone-500 hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Clear all saved</span>
                  </button>
                </div>

                <ul className="divide-y divide-stone-200 dark:divide-zinc-800">
                  {savedItems.map((item) => (
                    <li key={item.url} className="py-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-mono text-stone-500 dark:text-zinc-400 truncate">
                            {item.domain}
                          </div>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-0.5 inline-flex items-center gap-1 text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline"
                          >
                            <span className="line-clamp-2">{item.title}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                          </a>
                          <p className="mt-1 text-xs text-stone-600 dark:text-zinc-400 line-clamp-2">
                            {item.snippet}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRemoveSaved(item)}
                          aria-label={`Remove ${item.title}`}
                          className="p-1.5 rounded text-stone-400 hover:text-red-600 dark:text-zinc-500 dark:hover:text-red-400 hover:bg-stone-100 dark:hover:bg-zinc-800 shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )
          ) : history.length === 0 ? (
            <div className="py-16 text-center">
              <Clock className="w-8 h-8 mx-auto text-stone-300 dark:text-zinc-700 mb-3" aria-hidden="true" />
              <p className="text-sm font-medium text-stone-800 dark:text-zinc-200">
                Your search history is empty
              </p>
              <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400 max-w-xs mx-auto">
                Queries you run in Meridian are stored locally in your browser for quick recall.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="inline-flex items-center gap-1.5 text-xs text-stone-500 hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear history</span>
                </button>
              </div>

              <ul className="divide-y divide-stone-200 dark:divide-zinc-800">
                {history.map((entry) => (
                  <li key={`${entry.query}-${entry.timestamp}`} className="py-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onRunHistoryQuery(entry.query, entry.mode);
                        onClose();
                      }}
                      className="w-full flex items-center justify-between gap-3 text-left group cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Search
                          className="w-3.5 h-3.5 text-stone-400 dark:text-zinc-500 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="text-sm text-stone-800 dark:text-zinc-200 group-hover:text-blue-700 dark:group-hover:text-blue-400 truncate">
                          {entry.query}
                        </span>
                      </span>
                      <span className="text-xs text-stone-400 dark:text-zinc-500 capitalize shrink-0">
                        {entry.mode}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
