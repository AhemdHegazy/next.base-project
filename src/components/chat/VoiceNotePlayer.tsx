import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDuration } from './chat-format';

interface VoiceNotePlayerProps {
  url: string;
  /** Server-recorded length; used until the audio element reports its own. */
  durationSeconds: number | null;
  /** Renders on the primary tint (my own bubble) rather than on the card. */
  onPrimary?: boolean;
}

/** Compact voice-note player: one toggle, a scrubbable bar, and the running time. */
export function VoiceNotePlayer({ url, durationSeconds, onPrimary }: VoiceNotePlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(durationSeconds ?? 0);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTime = () => setElapsed(audio.currentTime);
    const onMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) setDuration(audio.duration);
    };
    const onEnd = () => { setPlaying(false); setElapsed(0); };

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('ended', onEnd);
    audio.addEventListener('pause', () => setPlaying(false));

    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('ended', onEnd);
    };
  }, []);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    } else {
      audio.pause();
      setPlaying(false);
    }
  };

  const scrub = (event: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const next = (Number(event.target.value) / 100) * duration;
    audio.currentTime = next;
    setElapsed(next);
  };

  const progress = duration > 0 ? Math.min(100, (elapsed / duration) * 100) : 0;

  return (
    <div className="flex items-center gap-2.5 min-w-[190px]">
      <audio ref={audioRef} src={url} preload="metadata" className="hidden" />

      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'إيقاف مؤقت' : 'تشغيل'}
        className={cn(
          'h-9 w-9 shrink-0 rounded-full flex items-center justify-center transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1',
          onPrimary
            ? 'bg-primary-foreground/20 text-primary-foreground hover:bg-primary-foreground/30 focus-visible:ring-primary-foreground/60'
            : 'bg-primary/10 text-primary hover:bg-primary/20 focus-visible:ring-ring'
        )}
      >
        {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-[1px]" />}
      </button>

      <div className="flex-1 min-w-0">
        <input
          type="range"
          min={0}
          max={100}
          value={progress}
          onChange={scrub}
          aria-label="موضع التشغيل"
          className={cn(
            'w-full h-1 appearance-none rounded-full cursor-pointer',
            '[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:w-3',
            '[&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-0',
            onPrimary
              ? 'bg-primary-foreground/25 [&::-webkit-slider-thumb]:bg-primary-foreground'
              : 'bg-primary/20 [&::-webkit-slider-thumb]:bg-primary'
          )}
          style={{
            backgroundImage: `linear-gradient(to left, currentColor ${progress}%, transparent ${progress}%)`,
          }}
        />
        <p className={cn(
          'text-[10px] tabular-nums mt-1',
          onPrimary ? 'text-primary-foreground/70' : 'text-muted-foreground'
        )}>
          {formatDuration(playing || elapsed > 0 ? elapsed : duration)}
        </p>
      </div>
    </div>
  );
}
