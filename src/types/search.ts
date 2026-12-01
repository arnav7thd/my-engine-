export type SearchMode = 'all' | 'places' | 'news' | 'academic' | 'developer';

export type TimeRange = 'any' | 'day' | 'week' | 'month' | 'year';

export interface SearchResult {
  id: string;
  sourceIndex: number;
  title: string;
  url: string;
  domain: string;
  displayUrl: string;
  snippet: string;
  publishedDate?: string;
}

export interface KnowledgeAttribute {
  label: string;
  value: string;
}

export interface KnowledgeFactPanel {
  title: string;
  subtitle?: string;
  summary: string;
  attributes: KnowledgeAttribute[];
}

export interface SearchResponse {
  query: string;
  mode: SearchMode;
  timeRange: TimeRange;
  durationMs: number;
  overview: string;
  facts: KnowledgeFactPanel | null;
  results: SearchResult[];
  relatedQueries: string[];
  searchQueriesExecuted: string[];
  notice?: string;
}

export interface MapsGroundingPlace {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets?: string[];
}

export interface MapsSearchResponse {
  query: string;
  durationMs: number;
  answerMarkdown: string;
  places: MapsGroundingPlace[];
  error?: string;
}

export type ChatModelId = 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';

export type ChatRoleId = 'analyst' | 'developer' | 'factchecker' | 'travel';

export interface ChatSource {
  title: string;
  url: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
  model?: ChatModelId;
  sources?: ChatSource[];
}

export interface SavedItem {
  id: string;
  title: string;
  url: string;
  domain: string;
  snippet: string;
  savedAt: string;
  query: string;
}

export interface HistoryEntry {
  query: string;
  mode: SearchMode;
  timestamp: number;
}

export type InstantToolType = 'calculator' | 'converter' | 'color' | 'time';

export interface InstantToolResult {
  type: InstantToolType;
  label: string;
  primaryValue: string;
  secondaryValue?: string;
  expression?: string;
  meta?: Record<string, string>;
}
