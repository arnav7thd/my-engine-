import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Code2,
  Compass,
  GraduationCap,
  LayoutList,
  MapPin,
  MessageSquare,
  Newspaper,
  Radio,
  RefreshCw,
} from 'lucide-react';
import { ChatDrawer } from './components/ChatDrawer';
import { InstantToolCard } from './components/InstantToolCard';
import { KnowledgePanel } from './components/KnowledgePanel';
import { MapsPlacesView } from './components/MapsPlacesView';
import { OverviewCard } from './components/OverviewCard';
import { ResultCard } from './components/ResultCard';
import { SavedDrawer } from './components/SavedDrawer';
import { SearchInput } from './components/SearchInput';
import { ShortcutsModal } from './components/ShortcutsModal';
import { TopBar } from './components/TopBar';
import { VoiceLiveModal } from './components/VoiceLiveModal';
import type {
  HistoryEntry,
  InstantToolResult,
  SavedItem,
  SearchMode,
  SearchResponse,
  SearchResult,
  TimeRange,
} from './types/search';
import { evaluateInstantTool } from './utils/instantTools';
import {
  STARTER_QUERIES,
  clearHistory,
  clearSavedItems,
  getInitialTheme,
  loadHistory,
  loadSavedItems,
  persistTheme,
  removeHistoryEntry,
  saveHistoryEntry,
  toggleSavedItem,
} from './utils/storage';

const MODE_OPTIONS: { id: SearchMode; label: string; icon: typeof Compass }[] = [
  { id: 'all', label: 'All Web', icon: Compass },
  { id: 'places', label: 'Places & Maps', icon: MapPin },
  { id: 'news', label: 'News', icon: Newspaper },
  { id: 'academic', label: 'Academic', icon: GraduationCap },
  { id: 'developer', label: 'Developer', icon: Code2 },
];

const TIME_OPTIONS: { id: TimeRange; label: string }[] = [
  { id: 'any', label: 'Any time' },
  { id: 'day', label: 'Past 24 hours' },
  { id: 'week', label: 'Past week' },
  { id: 'month', label: 'Past month' },
  { id: 'year', label: 'Past year' },
];

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => getInitialTheme());
  const [queryInput, setQueryInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [mode, setMode] = useState<SearchMode>('all');
  const [timeRange, setTimeRange] = useState<TimeRange>('any');
  const [compactView, setCompactView] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchData, setSearchData] = useState<SearchResponse | null>(null);
  const [instantTool, setInstantTool] = useState<InstantToolResult | null>(null);

  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [savedItems, setSavedItems] = useState<SavedItem[]>(() => loadSavedItems());
  const [highlightedSource, setHighlightedSource] = useState<number | null>(null);

  const [isSavedOpen, setIsSavedOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInitialPrompt, setChatInitialPrompt] = useState<string | null>(null);
  const [isVoiceOpen, setIsVoiceOpen] = useState(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const hasSearched = activeQuery.length > 0;

  useEffect(() => {
    function handleMapsQuota() {
      setMapsQuotaExceeded(true);
    }
    window.addEventListener('gmp-quota-exceeded', handleMapsQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleMapsQuota);
  }, []);

  const runSearch = useCallback(
    async (
      rawQuery: string,
      nextMode: SearchMode = mode,
      nextTime: TimeRange = timeRange,
      pushUrl = true
    ) => {
      const cleaned = rawQuery.trim();
      if (!cleaned) return;

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setQueryInput(cleaned);
      setActiveQuery(cleaned);
      setMode(nextMode);
      setTimeRange(nextTime);
      setError(null);
      setHighlightedSource(null);
      setInstantTool(evaluateInstantTool(cleaned));
      setHistory(saveHistoryEntry(cleaned, nextMode));

      if (pushUrl) {
        const params = new URLSearchParams();
        params.set('q', cleaned);
        if (nextMode !== 'all') params.set('mode', nextMode);
        if (nextTime !== 'any') params.set('t', nextTime);
        window.history.pushState(
          { q: cleaned, mode: nextMode, t: nextTime },
          '',
          `?${params.toString()}`
        );
      }

      // Places & Maps tab drives MapsPlacesView directly
      if (nextMode === 'places') {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const res = await fetch('/api/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: cleaned,
            mode: nextMode,
            timeRange: nextTime,
          }),
          signal: controller.signal,
        });

        const payload = await res.json();
        if (!res.ok) {
          throw new Error(payload?.error || 'Search failed. Please try again.');
        }

        setSearchData(payload as SearchResponse);
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setError(
          err instanceof Error ? err.message : 'Unable to reach the search service.'
        );
      } finally {
        if (abortControllerRef.current === controller) {
          setIsLoading(false);
        }
      }
    },
    [mode, timeRange]
  );

  // Sync URL query params on mount & browser back/forward
  useEffect(() => {
    function syncFromUrl() {
      const params = new URLSearchParams(window.location.search);
      const q = params.get('q')?.trim() || '';
      const urlMode = (params.get('mode') as SearchMode) || 'all';
      const urlTime = (params.get('t') as TimeRange) || 'any';

      if (q) {
        const validMode: SearchMode = ['all', 'places', 'news', 'academic', 'developer'].includes(
          urlMode
        )
          ? urlMode
          : 'all';
        const validTime: TimeRange = ['any', 'day', 'week', 'month', 'year'].includes(urlTime)
          ? urlTime
          : 'any';
        void runSearch(q, validMode, validTime, false);
      } else {
        setActiveQuery('');
        setQueryInput('');
        setSearchData(null);
        setInstantTool(null);
        setError(null);
      }
    }

    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (e.key === '/' && !isTyping) {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (e.key === 'Escape') {
        setIsSavedOpen(false);
        setIsShortcutsOpen(false);
        setIsChatOpen(false);
        return;
      }

      if (e.altKey && ['1', '2', '3', '4', '5'].includes(e.key)) {
        e.preventDefault();
        const idx = Number(e.key) - 1;
        const chosenMode = MODE_OPTIONS[idx]?.id;
        if (chosenMode) {
          setMode(chosenMode);
          if (activeQuery) {
            void runSearch(activeQuery, chosenMode, timeRange);
          }
        }
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeQuery, runSearch, timeRange]);

  function handleResetHome() {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setActiveQuery('');
    setQueryInput('');
    setSearchData(null);
    setInstantTool(null);
    setError(null);
    setIsLoading(false);
    window.history.pushState({}, '', window.location.pathname);
    setTimeout(() => searchInputRef.current?.focus(), 50);
  }

  function handleToggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    persistTheme(next);
  }

  function handleCitationClick(sourceIndex: number) {
    setHighlightedSource(sourceIndex);
    const el = document.getElementById(`search-result-${sourceIndex}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    setTimeout(() => {
      setHighlightedSource((prev) => (prev === sourceIndex ? null : prev));
    }, 1800);
  }

  function handleToggleSaveResult(result: SearchResult) {
    const { items } = toggleSavedItem({
      id: result.id,
      title: result.title,
      url: result.url,
      domain: result.domain,
      snippet: result.snippet,
      query: activeQuery,
    });
    setSavedItems(items);
  }

  function handleRemoveSavedItem(item: SavedItem) {
    const { items } = toggleSavedItem(item);
    setSavedItems(items);
  }

  const savedUrlSet = new Set(savedItems.map((s) => s.url));

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] dark:bg-[#0C0D10] text-stone-900 dark:text-zinc-100">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <TopBar
        hasSearched={hasSearched}
        queryInput={queryInput}
        onQueryChange={setQueryInput}
        onSubmitSearch={(q, modeOverride) =>
          void runSearch(q, modeOverride ?? mode, timeRange)
        }
        onResetHome={handleResetHome}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        savedCount={savedItems.length}
        onOpenSaved={() => setIsSavedOpen(true)}
        onOpenShortcuts={() => setIsShortcutsOpen(true)}
        onOpenChat={() => setIsChatOpen(true)}
        onOpenVoiceLive={() => setIsVoiceOpen(true)}
        history={history}
        onRemoveHistory={(q) => setHistory(removeHistoryEntry(q))}
        isLoading={isLoading}
        inputRef={searchInputRef}
      />

      {!hasSearched ? (
        <main className="flex-1 flex flex-col items-center justify-center px-6 pb-20 pt-10">
          <div className="w-full max-w-[680px]">
            <div className="text-center mb-8">
              <h1 className="font-display text-[clamp(2.5rem,5vw,3.75rem)] font-medium tracking-tight text-stone-900 dark:text-zinc-100 leading-none">
                Meridian
              </h1>
              <p className="mt-3 text-[15px] text-stone-600 dark:text-zinc-400">
                Web search, interactive maps, voice conversation, and research chat in one place.
              </p>
            </div>

            <SearchInput
              value={queryInput}
              onChange={setQueryInput}
              onSubmit={(q, modeOverride) =>
                void runSearch(q, modeOverride ?? mode, timeRange)
              }
              history={history}
              onRemoveHistory={(q) => setHistory(removeHistoryEntry(q))}
              variant="hero"
              isLoading={isLoading}
              inputRef={searchInputRef}
            />

            {/* Mode quick selector */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-1.5">
              {MODE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMode(opt.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-stone-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'text-stone-600 dark:text-zinc-400 hover:bg-stone-200/70 dark:hover:bg-zinc-800/70 hover:text-stone-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Quick Voice & Assistant Launchers */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setIsChatOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-zinc-800 bg-white dark:bg-[#14161B] text-stone-700 dark:text-zinc-200 hover:border-stone-300 dark:hover:border-zinc-700 transition-colors cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                <span>Open Research Assistant</span>
              </button>
              <button
                type="button"
                onClick={() => setIsVoiceOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-zinc-800 bg-white dark:bg-[#14161B] text-stone-700 dark:text-zinc-200 hover:border-stone-300 dark:hover:border-zinc-700 transition-colors cursor-pointer"
              >
                <Radio className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                <span>Start Live Voice Session</span>
              </button>
            </div>

            {/* Curated example queries */}
            <div className="mt-10 pt-7 border-t border-stone-200/80 dark:border-zinc-800/80">
              <h2 className="text-xs font-medium text-stone-500 dark:text-zinc-400 mb-3">
                Explore queries
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {STARTER_QUERIES.map((item) => (
                  <button
                    key={item.query}
                    type="button"
                    onClick={() => void runSearch(item.query, item.mode, 'any')}
                    className="group flex items-center justify-between gap-3 px-4 py-3 text-left bg-white dark:bg-[#14161B] border border-stone-200 dark:border-zinc-800 rounded-xl hover:border-stone-300 dark:hover:border-zinc-700 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] text-stone-400 dark:text-zinc-500 mb-0.5">
                        {item.category}
                      </div>
                      <div className="text-sm font-medium text-stone-800 dark:text-zinc-200 truncate group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
                        {item.query}
                      </div>
                    </div>
                    <ArrowRight
                      className="w-3.5 h-3.5 text-stone-400 dark:text-zinc-500 shrink-0 group-hover:translate-x-0.5 transition-transform"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </main>
      ) : (
        <div className="flex-1 flex flex-col">
          {/* Search mode & filter toolbar */}
          <div className="border-b border-stone-200 dark:border-zinc-800 bg-[#FAF9F6] dark:bg-[#0C0D10]">
            <div className="max-w-[1200px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 py-2">
              <div className="flex items-center gap-1 overflow-x-auto">
                {MODE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setMode(opt.id);
                        void runSearch(activeQuery, opt.id, timeRange);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-stone-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                          : 'text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-zinc-100 hover:bg-stone-200/60 dark:hover:bg-zinc-800/60'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {mode !== 'places' && (
                <div className="flex items-center gap-3 shrink-0">
                  <label className="sr-only" htmlFor="time-range-select">
                    Filter by time
                  </label>
                  <select
                    id="time-range-select"
                    value={timeRange}
                    onChange={(e) => {
                      const nextT = e.target.value as TimeRange;
                      setTimeRange(nextT);
                      void runSearch(activeQuery, mode, nextT);
                    }}
                    className="text-xs font-medium bg-white dark:bg-[#14161B] border border-stone-200 dark:border-zinc-800 rounded-lg px-2.5 py-1.5 text-stone-700 dark:text-zinc-300 focus:outline-none focus:border-blue-600 cursor-pointer"
                  >
                    {TIME_OPTIONS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => setCompactView((v) => !v)}
                    aria-pressed={compactView}
                    title="Toggle compact result density"
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      compactView
                        ? 'border-blue-600/40 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400'
                        : 'border-stone-200 dark:border-zinc-800 bg-white dark:bg-[#14161B] text-stone-600 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <LayoutList className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Compact</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
            {mode === 'places' ? (
              <MapsPlacesView query={activeQuery} />
            ) : (
              <>
                {!isLoading && searchData && !error && (
                  <div className="mb-5 text-xs text-stone-500 dark:text-zinc-400 flex flex-wrap items-center gap-2 tabular-nums">
                    <span>
                      {searchData.results.length}{' '}
                      {searchData.results.length === 1 ? 'source' : 'sources'} grounded
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{(searchData.durationMs / 1000).toFixed(2)}s</span>
                    {searchData.searchQueriesExecuted.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-md">
                          Query: {searchData.searchQueriesExecuted[0]}
                        </span>
                      </>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
                  <div className="lg:col-span-8 min-w-0">
                    {instantTool && <InstantToolCard tool={instantTool} />}

                    {isLoading && (
                      <div className="space-y-6" aria-busy="true" aria-label="Loading search results">
                        <div className="bg-white dark:bg-[#14161B] border border-stone-200 dark:border-zinc-800 rounded-xl p-6 space-y-3 animate-pulse">
                          <div className="h-3 w-36 bg-stone-200 dark:bg-zinc-800 rounded" />
                          <div className="h-4 w-full bg-stone-200 dark:bg-zinc-800 rounded" />
                          <div className="h-4 w-5/6 bg-stone-200 dark:bg-zinc-800 rounded" />
                          <div className="h-4 w-2/3 bg-stone-200 dark:bg-zinc-800 rounded" />
                        </div>

                        {[1, 2, 3, 4].map((skeleton) => (
                          <div key={skeleton} className="py-3 space-y-2 animate-pulse">
                            <div className="h-3 w-48 bg-stone-200 dark:bg-zinc-800 rounded" />
                            <div className="h-5 w-3/4 bg-stone-200 dark:bg-zinc-800 rounded" />
                            <div className="h-3.5 w-full bg-stone-200 dark:bg-zinc-800 rounded" />
                            <div className="h-3.5 w-4/5 bg-stone-200 dark:bg-zinc-800 rounded" />
                          </div>
                        ))}
                      </div>
                    )}

                    {!isLoading && error && (
                      <div
                        role="alert"
                        className="bg-white dark:bg-[#14161B] border border-red-200 dark:border-red-900/60 rounded-xl p-6"
                      >
                        <div className="flex items-start gap-3">
                          <AlertCircle
                            className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <div>
                            <h2 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                              Search could not be completed
                            </h2>
                            <p className="mt-1 text-sm text-stone-600 dark:text-zinc-400">{error}</p>
                            <button
                              type="button"
                              onClick={() => void runSearch(activeQuery, mode, timeRange)}
                              className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 transition-opacity cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Retry search</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {!isLoading && !error && searchData && (
                      <>
                        {searchData.notice && (
                          <div className="mb-5 px-4 py-2.5 rounded-lg border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{searchData.notice}</span>
                          </div>
                        )}

                        <OverviewCard
                          overview={searchData.overview}
                          results={searchData.results}
                          onCitationClick={handleCitationClick}
                          onAskFollowUp={() => {
                            setChatInitialPrompt(`Give me deeper context and follow-up analysis on: ${searchData.query}`);
                            setIsChatOpen(true);
                          }}
                        />

                        {searchData.results.length > 0 ? (
                          <section aria-label="Web Results" className="divide-y divide-stone-200/70 dark:divide-zinc-800/70">
                            {searchData.results.map((result) => (
                              <ResultCard
                                key={result.id}
                                result={result}
                                query={searchData.query}
                                isSaved={savedUrlSet.has(result.url)}
                                isHighlighted={highlightedSource === result.sourceIndex}
                                compact={compactView}
                                onToggleSave={handleToggleSaveResult}
                              />
                            ))}
                          </section>
                        ) : (
                          <div className="bg-white dark:bg-[#14161B] border border-stone-200 dark:border-zinc-800 rounded-xl p-8 text-center">
                            <p className="text-sm font-medium text-stone-800 dark:text-zinc-200">
                              No indexed web documents matched this filter directly.
                            </p>
                            <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
                              Try switching to All Web or broadening the time range.
                            </p>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {!isLoading && !error && searchData && (
                    <div className="lg:col-span-4">
                      <KnowledgePanel
                        facts={searchData.facts}
                        relatedQueries={searchData.relatedQueries}
                        onSelectRelated={(q) => void runSearch(q, mode, timeRange)}
                      />
                    </div>
                  )}
                </div>
              </>
            )}
          </main>
        </div>
      )}

      <footer className="border-t border-stone-200/80 dark:border-zinc-800/80 py-4 px-6">
        <div className="max-w-[1200px] mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-stone-500 dark:text-zinc-500">
          <span>Meridian Search</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setIsChatOpen(true)}
              className="hover:text-stone-800 dark:hover:text-zinc-300 transition-colors cursor-pointer"
            >
              Research Assistant
            </button>
            <button
              type="button"
              onClick={() => setIsVoiceOpen(true)}
              className="hover:text-stone-800 dark:hover:text-zinc-300 transition-colors cursor-pointer"
            >
              Live Voice
            </button>
            <button
              type="button"
              onClick={() => setIsSavedOpen(true)}
              className="hover:text-stone-800 dark:hover:text-zinc-300 transition-colors cursor-pointer"
            >
              Saved &amp; History
            </button>
            <button
              type="button"
              onClick={() => setIsShortcutsOpen(true)}
              className="hover:text-stone-800 dark:hover:text-zinc-300 transition-colors cursor-pointer"
            >
              Keyboard Shortcuts
            </button>
          </div>
        </div>
      </footer>

      <SavedDrawer
        isOpen={isSavedOpen}
        onClose={() => setIsSavedOpen(false)}
        savedItems={savedItems}
        history={history}
        onRemoveSaved={handleRemoveSavedItem}
        onClearSaved={() => setSavedItems(clearSavedItems())}
        onRunHistoryQuery={(q, m) => void runSearch(q, m, 'any')}
        onClearHistory={() => setHistory(clearHistory())}
      />

      <ShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
      />

      <ChatDrawer
        isOpen={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        initialPrompt={chatInitialPrompt}
        onClearInitialPrompt={() => setChatInitialPrompt(null)}
      />

      <VoiceLiveModal
        isOpen={isVoiceOpen}
        onClose={() => setIsVoiceOpen(false)}
      />
    </div>
  );
}
