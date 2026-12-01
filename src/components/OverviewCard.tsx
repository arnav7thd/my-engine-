import React, { useState } from 'react';
import { BookOpen, Check, ChevronDown, ChevronUp, Copy, MessageSquare } from 'lucide-react';
import type { SearchResult } from '../types/search';

interface OverviewCardProps {
  overview: string;
  results: SearchResult[];
  onCitationClick: (sourceIndex: number) => void;
  onAskFollowUp?: () => void;
}

function renderInlineMarkdown(
  text: string,
  results: SearchResult[],
  onCitationClick: (sourceIndex: number) => void
): React.ReactNode[] {
  // Tokenize **bold**, `code`, and [1] citations safely via React elements
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\[\d+(?:,\s*\d+)*\])/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-stone-900 dark:text-zinc-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 text-[13px] font-mono bg-stone-100 dark:bg-zinc-800 text-stone-800 dark:text-zinc-200 rounded"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    const citationMatch = part.match(/^\[(\d+(?:,\s*\d+)*)\]$/);
    if (citationMatch) {
      const nums = citationMatch[1]
        .split(',')
        .map((n) => parseInt(n.trim(), 10))
        .filter((n) => !Number.isNaN(n));

      return (
        <span key={idx} className="inline-flex items-baseline gap-0.5 mx-0.5">
          {nums.map((num) => {
            const linked = results.find((r) => r.sourceIndex === num);
            return (
              <button
                key={num}
                type="button"
                onClick={() => onCitationClick(num)}
                title={linked ? `${linked.title} (${linked.domain})` : `Source ${num}`}
                className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[11px] font-mono font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 border border-stone-200 dark:border-zinc-700 rounded transition-colors cursor-pointer align-super tabular-nums"
              >
                {num}
              </button>
            );
          })}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function OverviewCard({ overview, results, onCitationClick, onAskFollowUp }: OverviewCardProps) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(true);

  if (!overview.trim()) return null;

  const lines = overview
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const isLong = overview.length > 480;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(overview);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  }

  return (
    <section
      aria-label="Search Overview"
      className="bg-white dark:bg-[#14161B] border border-stone-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6 mb-7"
    >
      <div className="flex items-center justify-between gap-4 pb-3 mb-3.5 border-b border-stone-200/80 dark:border-zinc-800/80">
        <div className="flex items-center gap-2 text-xs font-medium text-stone-600 dark:text-zinc-400">
          <BookOpen className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
          <span>Grounded Overview</span>
          {results.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{results.length} sources verified</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {onAskFollowUp && (
            <button
              type="button"
              onClick={onAskFollowUp}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ask follow-up</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md text-stone-500 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>

          {isLong && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md text-stone-500 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <span>{expanded ? 'Collapse' : 'Expand'}</span>
              {expanded ? (
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      <div
        className={`space-y-3 text-[15px] leading-[1.65] text-stone-700 dark:text-zinc-300 max-w-prose ${
          !expanded ? 'line-clamp-4' : ''
        }`}
      >
        {lines.map((line, i) => {
          const isBullet = /^[-*•]\s+/.test(line);
          if (isBullet) {
            const content = line.replace(/^[-*•]\s+/, '');
            return (
              <div key={i} className="flex items-start gap-2.5 pl-1">
                <span className="mt-2 w-1.5 h-1.5 rounded-full bg-stone-400 dark:bg-zinc-500 shrink-0" />
                <p>{renderInlineMarkdown(content, results, onCitationClick)}</p>
              </div>
            );
          }
          return <p key={i}>{renderInlineMarkdown(line, results, onCitationClick)}</p>;
        })}
      </div>
    </section>
  );
}
