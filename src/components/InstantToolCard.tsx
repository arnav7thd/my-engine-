import { useState } from 'react';
import { Calculator, Check, Clock, Copy, Palette, Ruler } from 'lucide-react';
import type { InstantToolResult } from '../types/search';

interface InstantToolCardProps {
  tool: InstantToolResult;
}

export function InstantToolCard({ tool }: InstantToolCardProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(tool.primaryValue);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  }

  const iconMap = {
    calculator: <Calculator className="w-4 h-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />,
    converter: <Ruler className="w-4 h-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />,
    color: <Palette className="w-4 h-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />,
    time: <Clock className="w-4 h-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />,
  };

  return (
    <section
      aria-label={tool.label}
      className="bg-white dark:bg-[#14161B] border border-stone-200 dark:border-zinc-800 rounded-xl p-5 mb-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-2 text-xs font-medium text-stone-500 dark:text-zinc-400">
          {iconMap[tool.type]}
          <span>{tool.label}</span>
          {tool.expression && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-stone-600 dark:text-zinc-300">
                {tool.expression}
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border border-stone-200 dark:border-zinc-700 text-stone-600 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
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
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4">
        {tool.type === 'color' && tool.meta?.hex && (
          <div
            className="w-12 h-12 rounded-lg border border-stone-200 dark:border-zinc-700 shrink-0"
            style={{ backgroundColor: tool.meta.hex }}
            aria-label={`Color swatch for ${tool.meta.hex}`}
          />
        )}

        <div>
          <div className="text-2xl sm:text-3xl font-mono font-medium text-stone-900 dark:text-zinc-100 tabular-nums">
            {tool.primaryValue}
          </div>
          {tool.secondaryValue && (
            <div className="mt-1 text-sm text-stone-600 dark:text-zinc-400">
              {tool.secondaryValue}
            </div>
          )}
        </div>
      </div>

      {tool.meta && (
        <dl className="mt-4 pt-3 border-t border-stone-200 dark:border-zinc-800 flex flex-wrap gap-x-6 gap-y-2 text-xs">
          {Object.entries(tool.meta).map(([k, v]) => (
            <div key={k} className="flex items-center gap-2">
              <dt className="uppercase tracking-wider text-stone-400 dark:text-zinc-500">
                {k}
              </dt>
              <dd className="font-mono text-stone-700 dark:text-zinc-200 tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
