import { ArrowUpRight, Search } from 'lucide-react';
import type { KnowledgeFactPanel } from '../types/search';

interface KnowledgePanelProps {
  facts: KnowledgeFactPanel | null;
  relatedQueries: string[];
  onSelectRelated: (query: string) => void;
}

export function KnowledgePanel({
  facts,
  relatedQueries,
  onSelectRelated,
}: KnowledgePanelProps) {
  if (!facts && relatedQueries.length === 0) return null;

  return (
    <aside className="space-y-6" aria-label="Reference Panel">
      {facts && (
        <div className="bg-white dark:bg-[#14161B] border border-stone-200 dark:border-zinc-800 rounded-xl p-5">
          <div className="pb-3.5 border-b border-stone-200 dark:border-zinc-800">
            {facts.subtitle && (
              <p className="text-xs font-medium text-stone-500 dark:text-zinc-400 mb-1">
                {facts.subtitle}
              </p>
            )}
            <h2 className="font-display text-xl font-semibold text-stone-900 dark:text-zinc-100">
              {facts.title}
            </h2>
          </div>

          {facts.summary && (
            <p className="mt-3.5 text-sm leading-relaxed text-stone-600 dark:text-zinc-300">
              {facts.summary}
            </p>
          )}

          {facts.attributes.length > 0 && (
            <dl className="mt-4 divide-y divide-stone-200/80 dark:divide-zinc-800/80 border-t border-stone-200/80 dark:border-zinc-800/80">
              {facts.attributes.map((attr, idx) => (
                <div key={idx} className="py-2.5 flex items-baseline justify-between gap-4 text-xs">
                  <dt className="text-stone-500 dark:text-zinc-400 shrink-0">{attr.label}</dt>
                  <dd className="text-right font-medium text-stone-900 dark:text-zinc-100 tabular-nums">
                    {attr.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}

      {relatedQueries.length > 0 && (
        <div className="bg-white dark:bg-[#14161B] border border-stone-200 dark:border-zinc-800 rounded-xl p-5">
          <h3 className="text-xs font-semibold text-stone-500 dark:text-zinc-400 uppercase tracking-wider mb-3">
            Related Searches
          </h3>
          <ul className="divide-y divide-stone-100 dark:divide-zinc-800/70">
            {relatedQueries.map((q) => (
              <li key={q}>
                <button
                  type="button"
                  onClick={() => onSelectRelated(q)}
                  className="w-full py-2.5 flex items-center justify-between gap-3 text-left text-sm text-stone-700 dark:text-zinc-200 hover:text-blue-700 dark:hover:text-blue-400 transition-colors group cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Search
                      className="w-3.5 h-3.5 text-stone-400 dark:text-zinc-500 group-hover:text-blue-600 dark:group-hover:text-blue-400 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">{q}</span>
                  </span>
                  <ArrowUpRight
                    className="w-3.5 h-3.5 text-stone-400 dark:text-zinc-500 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
                    aria-hidden="true"
                  />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}
