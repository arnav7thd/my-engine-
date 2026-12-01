import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Mic, MicOff, PhoneOff, Radio, Volume2, X } from 'lucide-react';

interface VoiceLiveModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface TranscriptLine {
  id: string;
  speaker: 'You' | 'Meridian';
  text: string;
}

const VOICES = ['Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir'] as const;

function float32ToPcm16Base64(float32: Float32Array): string {
  const pcm16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    pcm16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const pcm16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(pcm16.length);
  for (let i = 0; i < pcm16.length; i++) {
    float32[i] = pcm16[i] / 0x8000;
  }
  return float32;
}

export function VoiceLiveModal({ isOpen, onClose }: VoiceLiveModalProps) {
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [voice, setVoice] = useState<(typeof VOICES)[number]>('Zephyr');
  const [isMuted, setIsMuted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const isMutedRef = useRef<boolean>(false);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  function stopPlaybackQueue() {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore already stopped
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }

  function disconnectSession() {
    stopPlaybackQueue();

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }

    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    setStatus('idle');
  }

  useEffect(() => {
    if (!isOpen) {
      disconnectSession();
    }
    return () => {
      disconnectSession();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  function appendTranscript(speaker: 'You' | 'Meridian', chunk: string) {
    if (!chunk.trim()) return;
    setTranscript((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.speaker === speaker) {
        return [
          ...prev.slice(0, -1),
          { ...last, text: `${last.text}${last.text.endsWith(' ') ? '' : ' '}${chunk.trim()}` },
        ];
      }
      return [...prev.slice(-16), { id: `${Date.now()}-${Math.random()}`, speaker, text: chunk.trim() }];
    });
  }

  async function startSession() {
    disconnectSession();
    setErrorMsg(null);
    setTranscript([]);
    setStatus('connecting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/live?voice=${voice}`);
      wsRef.current = ws;

      ws.onopen = () => {
        const source = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        processor.onaudioprocess = (e) => {
          if (isMutedRef.current) return;
          if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
          const base64 = float32ToPcm16Base64(e.inputBuffer.getChannelData(0));
          wsRef.current.send(JSON.stringify({ audio: base64 }));
        };

        source.connect(processor);
        processor.connect(inputCtx.destination);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            ready?: boolean;
            audio?: string;
            interrupted?: boolean;
            inputTranscript?: string;
            outputTranscript?: string;
            error?: string;
          };

          if (msg.error) {
            setErrorMsg(msg.error);
            setStatus('error');
            return;
          }

          if (msg.ready) {
            setStatus('live');
          }

          if (msg.interrupted) {
            stopPlaybackQueue();
          }

          if (msg.inputTranscript) {
            appendTranscript('You', msg.inputTranscript);
          }

          if (msg.outputTranscript) {
            appendTranscript('Meridian', msg.outputTranscript);
          }

          if (msg.audio && outputCtxRef.current) {
            const ctx = outputCtxRef.current;
            const samples = base64ToFloat32(msg.audio);
            const buffer = ctx.createBuffer(1, samples.length, 24000);
            buffer.copyToChannel(new Float32Array(samples), 0);

            const src = ctx.createBufferSource();
            src.buffer = buffer;
            src.connect(ctx.destination);

            const startAt = Math.max(ctx.currentTime, nextStartTimeRef.current);
            src.start(startAt);
            nextStartTimeRef.current = startAt + buffer.duration;

            activeSourcesRef.current.push(src);
            src.onended = () => {
              activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== src);
            };
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onerror = () => {
        setErrorMsg('WebSocket connection to Live Voice failed.');
        setStatus('error');
      };

      ws.onclose = () => {
        setStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
      };
    } catch {
      setErrorMsg('Microphone permission is required for real-time voice conversations.');
      setStatus('error');
    }
  }

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Live Voice Conversation"
      onClick={() => {
        disconnectSession();
        onClose();
      }}
    >
      <div
        className="w-full max-w-lg bg-white dark:bg-[#14161B] border border-stone-200 dark:border-zinc-800 rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-stone-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-stone-900 dark:text-zinc-100">
              Live Voice Conversation
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              disconnectSession();
              onClose();
            }}
            aria-label="Close voice dialog"
            className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Voice & Connection Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="live-voice-select" className="text-xs text-stone-500 dark:text-zinc-400">
                Voice:
              </label>
              <select
                id="live-voice-select"
                value={voice}
                disabled={status === 'live' || status === 'connecting'}
                onChange={(e) => setVoice(e.target.value as (typeof VOICES)[number])}
                className="text-xs font-medium bg-white dark:bg-[#14161B] border border-stone-200 dark:border-zinc-700 rounded-md px-2.5 py-1.5 text-stone-800 dark:text-zinc-200 disabled:opacity-50"
              >
                {VOICES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              {status === 'live' && (
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    isMuted
                      ? 'border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                      : 'border-stone-200 dark:border-zinc-700 text-stone-700 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800'
                  }`}
                >
                  {isMuted ? (
                    <>
                      <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Muted</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Mic On</span>
                    </>
                  )}
                </button>
              )}

              {status === 'live' || status === 'connecting' ? (
                <button
                  type="button"
                  onClick={disconnectSession}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-red-600 hover:bg-red-700 text-white transition-colors cursor-pointer"
                >
                  <PhoneOff className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>End Call</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startSession()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors cursor-pointer"
                >
                  <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Start Voice Session</span>
                </button>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/20 text-xs text-red-800 dark:text-red-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Live Transcript Box */}
          <div className="h-64 overflow-y-auto rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-900/50 p-4 space-y-3">
            {transcript.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-xs text-stone-500 dark:text-zinc-400">
                <p className="font-medium text-stone-700 dark:text-zinc-300">
                  {status === 'connecting'
                    ? 'Connecting to real-time voice…'
                    : status === 'live'
                      ? 'Listening — speak naturally anytime.'
                      : 'Press Start Voice Session to talk in real time.'}
                </p>
                <p className="mt-1 max-w-xs">
                  Audio streams bidirectionally over WebSocket with instant barge-in support.
                </p>
              </div>
            ) : (
              transcript.map((line) => (
                <div key={line.id} className="text-sm">
                  <span className="text-xs font-semibold text-stone-500 dark:text-zinc-400 mr-2">
                    {line.speaker}:
                  </span>
                  <span className="text-stone-800 dark:text-zinc-200">{line.text}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
