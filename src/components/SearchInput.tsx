import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Clock, Search, Sparkles, X } from 'lucide-react';
import type { HistoryEntry, SearchMode } from '../types/search';
import { evaluateInstantTool } from '../utils/instantTools';
import { SUGGESTION_CORPUS } from '../utils/storage';
import { MicTranscribeButton } from './MicTranscribeButton';

interface SearchInputProps {
  value: string;
  onChange: (val: string) => void;
  onSubmit: (query: string, modeOverride?: SearchMode) => void;
  history: HistoryEntry[];
  onRemoveHistory: (query: string) => void;
  variant?: 'hero' | 'header';
  isLoading?: boolean;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export function SearchInput({
  value,
  onChange,
  onSubmit,
  history,
  onRemoveHistory,
  variant = 'hero',
  isLoading = false,
  inputRef: externalRef,
}: SearchInputProps) {
  const internalRef = useRef<HTMLInputElement | null>(null);
  const inputRef = externalRef || internalRef;
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [micError, setMicError] = useState<string | null>(null);

  const trimmed = value.trim().toLowerCase();
  const instantPreview = evaluateInstantTool(value);

  const matchingHistory = history
    .filter((h) => !trimmed || h.query.toLowerCase().includes(trimmed))
    .slice(0, 4);

  const historySet = new Set(matchingHistory.map((h) => h.query.toLowerCase()));

  const matchingSuggestions = SUGGESTION_CORPUS.filter((s) => {
    const lower = s.toLowerCase();
    if (historySet.has(lower)) return false;
    return trimmed ? lower.includes(trimmed) && lower !== trimmed : false;
  }).slice(0, 4);

  const dropdownItems: { text: string; kind: 'history' | 'suggestion'; mode?: SearchMode }[] = [
    ...matchingHistory.map((h) => ({ text: h.query, kind: 'history' as const, mode: h.mode })),
    ...matchingSuggestions.map((s) => ({ text: s, kind: 'suggestion' as const })),
  ];

  const showDropdown =
    isOpen && (dropdownItems.length > 0 || instantPreview !== null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      if (!showDropdown || dropdownItems.length === 0) return;
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % dropdownItems.length);
    } else if (e.key === 'ArrowUp') {
      if (!showDropdown || dropdownItems.length === 0) return;
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? dropdownItems.length - 1 : prev - 1));
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
      inputRef.current?.blur();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (showDropdown && activeIndex >= 0 && dropdownItems[activeIndex]) {
        const chosen = dropdownItems[activeIndex];
        onChange(chosen.text);
        setIsOpen(false);
        setActiveIndex(-1);
        onSubmit(chosen.text, chosen.mode);
      } else if (value.trim()) {
        setIsOpen(false);
        setActiveIndex(-1);
        onSubmit(value.trim());
      }
    }
  }

  const isHero = variant === 'hero';

  return (
    <div ref={containerRef} className="relative w-full">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) {
            setIsOpen(false);
            onSubmit(value.trim());
          }
        }}
        className={`group flex items-center w-full bg-white dark:bg-[#14161B] border transition-colors duration-150 ${
          isOpen
            ? 'border-blue-600 dark:border-blue-400 shadow-sm'
            : 'border-stone-300 dark:border-zinc-700/90 hover:border-stone-400 dark:hover:border-zinc-600'
        } ${
          isHero
            ? 'rounded-xl px-4 py-3 shadow-[0_2px_12px_rgba(0,0,0,0.03)] dark:shadow-none'
            : 'rounded-lg px-3.5 py-2'
        }`}
      >
        <Search
          className={`shrink-0 text-stone-400 dark:text-zinc-500 ${
            isHero ? 'w-5 h-5 mr-3' : 'w-4 h-4 mr-2.5'
          }`}
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={showDropdown}
          aria-autocomplete="list"
          aria-label="Search the web"
          value={value}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setIsOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            isHero
              ? 'Search the web, calculate math, or convert units…'
              : 'Search Meridian…'
          }
          className={`w-full bg-transparent text-stone-900 dark:text-zinc-100 placeholder:text-stone-400 dark:placeholder:text-zinc-500 focus:outline-none ${
            isHero ? 'text-base sm:text-[17px]' : 'text-sm sm:text-[15px]'
          }`}
        />

        <div className="flex items-center gap-1.5 ml-2 shrink-0">
          {value.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                onChange('');
                setActiveIndex(-1);
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
              className="p-1.5 rounded-md text-stone-400 hover:text-stone-700 dark:text-zinc-500 dark:hover:text-zinc-200 hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <kbd
              className="hidden sm:inline-flex items-center justify-center px-1.5 py-0.5 text-[11px] font-mono text-stone-400 dark:text-zinc-500 border border-stone-200 dark:border-zinc-700 rounded select-none"
              title="Press / to focus search"
            >
              /
            </kbd>
          )}

          <MicTranscribeButton
            onTranscribed={(transcript) => {
              setMicError(null);
              onChange(transcript);
              setIsOpen(false);
              onSubmit(transcript);
            }}
            onError={(msg) => setMicError(msg)}
            title="Voice search (transcribe speech)"
          />

          <button
            type="submit"
            disabled={!value.trim() || isLoading}
            aria-label="Run search"
            className={`inline-flex items-center justify-center gap-1.5 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              isHero
                ? 'px-4 py-2 text-sm rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white'
                : 'px-3 py-1.5 text-xs rounded-md bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white'
            }`}
          >
            <span>{isLoading ? 'Searching' : 'Search'}</span>
            {isHero && !isLoading && <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />}
          </button>
        </div>
      </form>

      {micError && (
        <div className="mt-1.5 text-xs text-red-600 dark:text-red-400 px-1">
          {micError}
        </div>
      )}

      {showDropdown && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white dark:bg-[#14161B] border border-stone-200 dark:border-zinc-800 rounded-xl shadow-lg overflow-hidden"
        >
          {instantPreview && (
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onSubmit(value.trim());
              }}
              className="w-full flex items-center justify-between gap-4 px-4 py-3 text-left bg-stone-50/90 dark:bg-zinc-900/80 border-b border-stone-200 dark:border-zinc-800 hover:bg-stone-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Sparkles className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
                <span className="text-xs font-medium text-stone-500 dark:text-zinc-400 whitespace-nowrap">
                  {instantPreview.label}
                </span>
                <span className="text-sm font-mono font-medium text-stone-900 dark:text-zinc-100 truncate tabular-nums">
                  {instantPreview.primaryValue}
                </span>
              </div>
              <span className="text-xs text-blue-700 dark:text-blue-400 whitespace-nowrap shrink-0">
                Open utility
              </span>
            </button>
          )}

          {dropdownItems.length > 0 && (
            <ul className="py-1.5">
              {dropdownItems.map((item, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <li key={`${item.kind}-${item.text}`} role="option" aria-selected={isActive}>
                    <div
                      className={`flex items-center justify-between px-4 py-2 text-sm transition-colors ${
                        isActive
                          ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100'
                          : 'text-stone-700 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onChange(item.text);
                          setIsOpen(false);
                          setActiveIndex(-1);
                          onSubmit(item.text, item.mode);
                        }}
                        className="flex items-center gap-3 flex-1 min-w-0 text-left py-0.5 cursor-pointer"
                      >
                        {item.kind === 'history' ? (
                          <Clock className="w-3.5 h-3.5 text-stone-400 dark:text-zinc-500 shrink-0" aria-hidden="true" />
                        ) : (
                          <Search className="w-3.5 h-3.5 text-stone-400 dark:text-zinc-500 shrink-0" aria-hidden="true" />
                        )}
                        <span className="truncate">{item.text}</span>
                      </button>

                      {item.kind === 'history' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveHistory(item.text);
                          }}
                          aria-label={`Remove ${item.text} from history`}
                          className="p-1 ml-2 text-stone-400 hover:text-stone-700 dark:text-zinc-500 dark:hover:text-zinc-200 rounded cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
