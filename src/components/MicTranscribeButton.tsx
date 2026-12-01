import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Square } from 'lucide-react';

interface MicTranscribeButtonProps {
  onTranscribed: (text: string) => void;
  onError?: (msg: string) => void;
  className?: string;
  title?: string;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

export function MicTranscribeButton({
  onTranscribed,
  onError,
  className = '',
  title = 'Dictate with microphone',
}: MicTranscribeButtonProps) {
  const [status, setStatus] = useState<'idle' | 'recording' | 'transcribing'>('idle');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : 'audio/mp4';

      const recorder = new MediaRecorder(stream, { mimeType });
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;

        const blob = new Blob(chunksRef.current, { type: mimeType.split(';')[0] });
        chunksRef.current = [];

        if (blob.size < 400) {
          setStatus('idle');
          return;
        }

        setStatus('transcribing');
        try {
          const base64 = await blobToBase64(blob);
          const res = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mimeType: blob.type || 'audio/webm',
              data: base64,
            }),
          });
          const payload = await res.json();
          if (!res.ok) {
            throw new Error(payload?.error || 'Audio transcription failed.');
          }
          if (payload?.transcript) {
            onTranscribed(payload.transcript);
          } else {
            onError?.('No speech detected in audio.');
          }
        } catch (err: unknown) {
          onError?.(err instanceof Error ? err.message : 'Unable to transcribe audio.');
        } finally {
          setStatus('idle');
        }
      };

      recorder.start();
      setStatus('recording');
    } catch {
      onError?.('Microphone access denied or unavailable.');
      setStatus('idle');
    }
  }

  function stopRecording() {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  }

  function handleClick() {
    if (status === 'idle') {
      void startRecording();
    } else if (status === 'recording') {
      stopRecording();
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={status === 'transcribing'}
      title={
        status === 'recording'
          ? 'Stop recording and transcribe'
          : status === 'transcribing'
            ? 'Transcribing audio…'
            : title
      }
      aria-label={
        status === 'recording'
          ? 'Stop voice recording'
          : status === 'transcribing'
            ? 'Transcribing audio'
            : title
      }
      className={`inline-flex items-center justify-center rounded-md transition-colors cursor-pointer disabled:opacity-50 ${
        status === 'recording'
          ? 'bg-red-600 text-white hover:bg-red-700 px-2 py-1.5 gap-1.5 text-xs font-medium'
          : 'p-1.5 text-stone-500 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-stone-100 dark:hover:bg-zinc-800'
      } ${className}`}
    >
      {status === 'transcribing' ? (
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
      ) : status === 'recording' ? (
        <>
          <Square className="w-3 h-3 fill-current" aria-hidden="true" />
          <span>Stop</span>
        </>
      ) : (
        <Mic className="w-4 h-4" aria-hidden="true" />
      )}
    </button>
  );
}
