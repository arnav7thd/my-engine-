import React, { useState } from 'react';
import { Bookmark, Check, Copy, ExternalLink, Globe } from 'lucide-react';
import type { SearchResult } from '../types/search';

interface ResultCardProps {
  result: SearchResult;
  query: string;
  isSaved: boolean;
  isHighlighted: boolean;
  compact: boolean;
  onToggleSave: (result: SearchResult) => void;
}

function highlightQueryTerms(text: string, query: string): React.ReactNode {
  const words = query
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 6)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

  if (words.length === 0) return text;

  const regex = new RegExp(`(${words.join('|')})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    regex.test(part) ? (
      <mark
        key={idx}
        className="bg-transparent font-semibold text-stone-900 dark:text-zinc-100"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export function ResultCard({
  result,
  query,
  isSaved,
  isHighlighted,
  compact,
  onToggleSave,
}: ResultCardProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopyUrl() {
    try {
      await navigator.clipboard.writeText(result.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  }

  return (
    <article
      id={`search-result-${result.sourceIndex}`}
      className={`group rounded-xl transition-colors ${
        compact ? 'py-3.5 px-3 -mx-3' : 'py-4 px-3.5 -mx-3.5'
      } ${
        isHighlighted
          ? 'bg-blue-50/70 dark:bg-blue-950/30 animate-result-highlight'
          : 'hover:bg-stone-100/70 dark:hover:bg-zinc-900/60'
      }`}
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 min-w-0 text-xs text-stone-500 dark:text-zinc-400">
          <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-stone-200/70 dark:bg-zinc-800 text-stone-600 dark:text-zinc-300 shrink-0">
            <Globe className="w-3 h-3" aria-hidden="true" />
          </span>
          <span className="truncate font-mono text-[12px] text-stone-600 dark:text-zinc-400">
            {result.displayUrl}
          </span>
          {result.publishedDate && (
            <>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap shrink-0">{result.publishedDate}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
            [{result.sourceIndex}]
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={handleCopyUrl}
            aria-label={`Copy link for ${result.title}`}
            title="Copy URL"
            className="p-1.5 rounded-md text-stone-500 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-stone-200/60 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onToggleSave(result)}
            aria-label={isSaved ? `Remove ${result.title} from saved` : `Save ${result.title}`}
            title={isSaved ? 'Saved' : 'Save result'}
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              isSaved
                ? 'text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50'
                : 'text-stone-500 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-stone-200/60 dark:hover:bg-zinc-800'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </div>

      <h3 className="mt-1.5">
        <a
          href={result.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-baseline gap-1.5 text-[18px] leading-snug font-medium text-blue-700 dark:text-blue-400 hover:underline underline-offset-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          <span>{result.title}</span>
          <ExternalLink
            className="w-3.5 h-3.5 shrink-0 opacity-0 group-hover:opacity-60 transition-opacity translate-y-[1px]"
            aria-hidden="true"
          />
        </a>
      </h3>

      {!compact && (
        <p className="mt-1.5 text-[14px] leading-relaxed text-stone-600 dark:text-zinc-400 max-w-prose">
          {highlightQueryTerms(result.snippet, query)}
        </p>
      )}
    </article>
  );
}
