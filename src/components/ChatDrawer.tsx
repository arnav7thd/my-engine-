import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  ExternalLink,
  Globe,
  Loader2,
  MessageSquare,
  Trash2,
  X,
} from 'lucide-react';
import type { ChatMessage, ChatModelId, ChatRoleId } from '../types/search';
import { MicTranscribeButton } from './MicTranscribeButton';

interface ChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialPrompt?: string | null;
  onClearInitialPrompt?: () => void;
}

const ROLES: { id: ChatRoleId; label: string }[] = [
  { id: 'analyst', label: 'Research Analyst' },
  { id: 'developer', label: 'Technical Guide' },
  { id: 'factchecker', label: 'Fact-Checker' },
  { id: 'travel', label: 'Travel Planner' },
];

const MODELS: { id: ChatModelId; label: string }[] = [
  { id: 'gemini-4-hydrogen', label: 'Balanced (Hydrogen)' },
  { id: 'gemini-3.1-flash-lite', label: 'Fast (Flash Lite)' },
];

function renderChatText(text: string): React.ReactNode {
  const paragraphs = text.split(/\n{2,}/);
  return paragraphs.map((p, idx) => {
    const parts = p.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return (
      <p key={idx} className="whitespace-pre-wrap leading-relaxed">
        {parts.map((part, i) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return (
              <strong key={i} className="font-semibold">
                {part.slice(2, -2)}
              </strong>
            );
          }
          if (part.startsWith('`') && part.endsWith('`')) {
            return (
              <code
                key={i}
                className="px-1 py-0.5 text-[12px] font-mono bg-stone-200/70 dark:bg-zinc-800 rounded"
              >
                {part.slice(1, -1)}
              </code>
            );
          }
          return <React.Fragment key={i}>{part}</React.Fragment>;
        })}
      </p>
    );
  });
}

export function ChatDrawer({
  isOpen,
  onClose,
  initialPrompt,
  onClearInitialPrompt,
}: ChatDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [role, setRole] = useState<ChatRoleId>('analyst');
  const [model, setModel] = useState<ChatModelId>('gemini-4-hydrogen');
  const [useSearch, setUseSearch] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages, isSending]);

  async function sendMessage(textToSend: string) {
    const trimmed = textToSend.trim();
    if (!trimmed || isSending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: Date.now(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setError(null);
    setIsSending(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          model,
          role,
          useSearch,
          history: messages.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.error || 'Chat request failed.');
      }

      const modelMsg: ChatMessage = {
        id: `m-${Date.now()}`,
        role: 'model',
        text: payload.reply || '',
        timestamp: Date.now(),
        model: payload.model,
        sources: Array.isArray(payload.sources) ? payload.sources : [],
      };
      setMessages((prev) => [...prev, modelMsg]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setIsSending(false);
    }
  }

  useEffect(() => {
    if (isOpen && initialPrompt && initialPrompt.trim()) {
      const p = initialPrompt.trim();
      onClearInitialPrompt?.();
      void sendMessage(p);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialPrompt]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Gemini Assistant Chat"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg h-full bg-white dark:bg-[#14161B] border-l border-stone-200 dark:border-zinc-800 flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-stone-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <MessageSquare
              className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0"
              aria-hidden="true"
            />
            <h2 className="font-display text-base font-semibold text-stone-900 dark:text-zinc-100 truncate">
              Research Assistant
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setError(null);
                }}
                aria-label="Clear chat history"
                title="Clear conversation"
                className="p-1.5 rounded-lg text-stone-500 hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400 hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close chat drawer"
              className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Role, Model, and Search Grounding Controls */}
        <div className="px-5 py-2.5 border-b border-stone-200/80 dark:border-zinc-800/80 bg-stone-50/70 dark:bg-zinc-900/40 flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="chat-role-select">
            Assistant Role
          </label>
          <select
            id="chat-role-select"
            value={role}
            onChange={(e) => setRole(e.target.value as ChatRoleId)}
            className="text-xs font-medium bg-white dark:bg-[#14161B] border border-stone-200 dark:border-zinc-700 rounded-md px-2 py-1 text-stone-700 dark:text-zinc-200 focus:outline-none focus:border-blue-600 cursor-pointer"
          >
            {ROLES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="chat-model-select">
            Model Speed
          </label>
          <select
            id="chat-model-select"
            value={model}
            onChange={(e) => setModel(e.target.value as ChatModelId)}
            className="text-xs font-medium bg-white dark:bg-[#14161B] border border-stone-200 dark:border-zinc-700 rounded-md px-2 py-1 text-stone-700 dark:text-zinc-200 focus:outline-none focus:border-blue-600 cursor-pointer"
          >
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setUseSearch((v) => !v)}
            aria-pressed={useSearch}
            className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
              useSearch
                ? 'border-blue-600/40 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400'
                : 'border-stone-200 dark:border-zinc-700 bg-white dark:bg-[#14161B] text-stone-600 dark:text-zinc-400'
            }`}
          >
            <Globe className="w-3 h-3" aria-hidden="true" />
            <span>Web Grounding</span>
          </button>
        </div>

        {/* Scrollable Message Thread */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {messages.length === 0 && (
            <div className="py-12 text-center">
              <MessageSquare
                className="w-8 h-8 mx-auto text-stone-300 dark:text-zinc-700 mb-3"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-stone-800 dark:text-zinc-200">
                Multi-turn Research Chat
              </p>
              <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400 max-w-xs mx-auto leading-relaxed">
                Ask follow-up questions, compare sources, or switch roles above for targeted analysis.
              </p>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[88%] rounded-xl px-4 py-3 text-sm space-y-2 ${
                  msg.role === 'user'
                    ? 'bg-stone-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'bg-stone-100 dark:bg-zinc-900 text-stone-800 dark:text-zinc-200 border border-stone-200/80 dark:border-zinc-800'
                }`}
              >
                {renderChatText(msg.text)}

                {msg.sources && msg.sources.length > 0 && (
                  <div className="pt-2.5 mt-2 border-t border-stone-200 dark:border-zinc-800 space-y-1">
                    <div className="text-[11px] font-medium text-stone-500 dark:text-zinc-400">
                      Grounded Sources
                    </div>
                    <div className="flex flex-col gap-1">
                      {msg.sources.map((src) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-blue-700 dark:text-blue-400 hover:underline truncate"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{src.title}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}

          {isSending && (
            <div className="flex items-start">
              <div className="px-4 py-3 rounded-xl bg-stone-100 dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800 text-xs text-stone-500 dark:text-zinc-400 inline-flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Thinking…</span>
              </div>
            </div>
          )}

          {error && (
            <div className="px-3.5 py-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/20 text-xs text-red-800 dark:text-red-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div ref={threadEndRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="p-4 border-t border-stone-200 dark:border-zinc-800 bg-white dark:bg-[#14161B]"
        >
          <div className="flex items-end gap-2 border border-stone-300 dark:border-zinc-700 rounded-xl px-3 py-2 focus-within:border-blue-600 dark:focus-within:border-blue-400">
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage(input);
                }
              }}
              placeholder="Ask a follow-up question…"
              className="flex-1 bg-transparent text-sm text-stone-900 dark:text-zinc-100 placeholder:text-stone-400 dark:placeholder:text-zinc-500 focus:outline-none resize-none max-h-32 py-1"
            />
            <MicTranscribeButton
              onTranscribed={(text) =>
                setInput((prev) => (prev ? `${prev} ${text}` : text))
              }
              onError={(msg) => setError(msg)}
              title="Dictate message"
            />
            <button
              type="submit"
              disabled={!input.trim() || isSending}
              aria-label="Send message"
              className="p-2 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
            >
              <ArrowUp className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
