import type { HistoryEntry, SavedItem, SearchMode } from '../types/search';

const HISTORY_KEY = 'meridian-search-history';
const SAVED_KEY = 'meridian-saved-results';
const THEME_KEY = 'meridian-theme';

export const STARTER_QUERIES: { query: string; mode: SearchMode; category: string }[] = [
  { query: 'JWST deep field discoveries 2026', mode: 'all', category: 'Science' },
  { query: 'Independent coffee shops in San Francisco', mode: 'places', category: 'Places & Maps' },
  { query: 'TypeScript 7 native compiler performance', mode: 'developer', category: 'Engineering' },
  { query: 'solid state battery energy density breakthroughs', mode: 'academic', category: 'Research' },
];

export const SUGGESTION_CORPUS: string[] = [
  'quantum error correction milestones',
  'how do transformers work in machine learning',
  'webassembly component model specification',
  'european rail network high speed expansions',
  'rust async traits stabilization',
  'ocean thermal energy conversion efficiency',
  '100 km in miles',
  '72 f to c',
  '#1D4ED8',
  'unix timestamp',
  'sqrt(144) * 18',
];

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistoryEntry(query: string, mode: SearchMode): HistoryEntry[] {
  const trimmed = query.trim();
  if (!trimmed) return loadHistory();
  const current = loadHistory().filter(
    (item) => item.query.toLowerCase() !== trimmed.toLowerCase()
  );
  const next: HistoryEntry[] = [{ query: trimmed, mode, timestamp: Date.now() }, ...current].slice(
    0,
    24
  );
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function removeHistoryEntry(query: string): HistoryEntry[] {
  const next = loadHistory().filter((item) => item.query !== query);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function clearHistory(): HistoryEntry[] {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // ignore
  }
  return [];
}

export function loadSavedItems(): SavedItem[] {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function toggleSavedItem(item: Omit<SavedItem, 'savedAt'>): {
  items: SavedItem[];
  saved: boolean;
} {
  const current = loadSavedItems();
  const exists = current.some((s) => s.url === item.url);
  const next = exists
    ? current.filter((s) => s.url !== item.url)
    : [{ ...item, savedAt: new Date().toISOString() }, ...current].slice(0, 60);
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return { items: next, saved: !exists };
}

export function clearSavedItems(): SavedItem[] {
  try {
    localStorage.removeItem(SAVED_KEY);
  } catch {
    // ignore
  }
  return [];
}

export function getInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
  } catch {
    // ignore
  }
  return 'light';
}

export function persistTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
  if (theme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}
