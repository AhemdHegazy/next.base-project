import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play, Pause, RotateCcw, RotateCw, Volume2, VolumeX, Loader2, Gauge,
} from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface AudioPlayerProps {
  src: string;
  /** Shown above the controls; omit when the surrounding dialog already names the episode. */
  title?: string;
  className?: string;
}

const SPEEDS = [1, 1.25, 1.5, 2] as const;
const SKIP_SECONDS = 15;

/** mm:ss, or h:mm:ss past an hour. Falsy/NaN durations render as a placeholder. */
function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);

  return `${h > 0 ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}

/**
 * Podcast player for the student pages.
 *
 * Replaces a bare `<audio controls>`, whose chrome is browser-specific, laid out
 * left-to-right, and missing a speed control in some browsers — none of which fits an
 * Arabic, RTL page. The progress bar is authored LTR on purpose: audio time runs forward
 * regardless of script direction, so a mirrored bar would read as counting down.
 */
export function AudioPlayer({ src, title, className }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState<number>(1);

  // A new episode in the same dialog reuses this element, so reset what the old one left.
  useEffect(() => {
    setPlaying(false);
    setFailed(false);
    setCurrent(0);
    setDuration(0);
  }, [src]);

  const toggle = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().catch(() => setFailed(true));
    } else {
      el.pause();
    }
  }, []);

  const seekBy = (delta: number) => {
    const el = audioRef.current;
    if (!el || !Number.isFinite(el.duration)) return;
    el.currentTime = Math.min(Math.max(el.currentTime + delta, 0), el.duration);
  };

  const seekTo = (value: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = value;
    setCurrent(value);
  };

  const cycleSpeed = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed as typeof SPEEDS[number]) + 1) % SPEEDS.length];
    setSpeed(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  const applyVolume = (value: number) => {
    setVolume(value);
    setMuted(value === 0);
    if (audioRef.current) {
      audioRef.current.volume = value;
      audioRef.current.muted = value === 0;
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (audioRef.current) audioRef.current.muted = next;
  };

  if (failed) {
    return (
      <div className={cn('rounded-xl border bg-muted/30 p-6 text-center space-y-3', className)}>
        <p className="text-sm text-muted-foreground">تعذّر تشغيل الملف الصوتي.</p>
        <Button variant="outline" size="sm" asChild>
          <a href={src} target="_blank" rel="noopener noreferrer">فتح الملف مباشرة</a>
        </Button>
      </div>
    );
  }

  return (
    <div className={cn('rounded-xl border bg-card p-4 space-y-3', className)} dir="rtl">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadStart={() => setLoading(true)}
        onLoadedMetadata={e => { setDuration(e.currentTarget.duration); setLoading(false); }}
        onCanPlay={() => setLoading(false)}
        onWaiting={() => setLoading(true)}
        onPlaying={() => setLoading(false)}
        onTimeUpdate={e => setCurrent(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={() => { setLoading(false); setFailed(true); }}
      />

      {title && <p className="text-sm font-medium truncate">{title}</p>}

      <div dir="ltr" className="space-y-1">
        <Slider
          value={[current]}
          max={duration || 100}
          step={1}
          onValueChange={([v]) => seekTo(v)}
          aria-label="موضع التشغيل"
          disabled={!duration}
        />
        <div className="flex items-center justify-between text-xs tabular-nums text-muted-foreground">
          <span>{formatTime(current)}</span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>

      <div className="flex items-center gap-1 sm:gap-2">
        <Button
          type="button"
          size="icon"
          onClick={toggle}
          aria-label={playing ? 'إيقاف مؤقت' : 'تشغيل'}
          className="h-11 w-11 rounded-full shrink-0"
        >
          {loading ? <Loader2 className="h-5 w-5 animate-spin" />
            : playing ? <Pause className="h-5 w-5" />
            : <Play className="h-5 w-5" />}
        </Button>

        <Button
          type="button" variant="ghost" size="icon"
          onClick={() => seekBy(-SKIP_SECONDS)}
          aria-label={`رجوع ${SKIP_SECONDS} ثانية`}
          title={`رجوع ${SKIP_SECONDS} ثانية`}
        >
          <RotateCcw className="h-4 w-4" />
        </Button>
        <Button
          type="button" variant="ghost" size="icon"
          onClick={() => seekBy(SKIP_SECONDS)}
          aria-label={`تقديم ${SKIP_SECONDS} ثانية`}
          title={`تقديم ${SKIP_SECONDS} ثانية`}
        >
          <RotateCw className="h-4 w-4" />
        </Button>

        <Button
          type="button" variant="ghost" size="sm"
          onClick={cycleSpeed}
          aria-label="سرعة التشغيل"
          className="gap-1 tabular-nums shrink-0"
        >
          <Gauge className="h-4 w-4" />
          {speed}×
        </Button>

        <div className="flex items-center gap-2 flex-1 min-w-0 justify-end">
          <Button
            type="button" variant="ghost" size="icon"
            onClick={toggleMute}
            aria-label={muted ? 'إلغاء الكتم' : 'كتم الصوت'}
          >
            {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </Button>
          <Slider
            value={[muted ? 0 : volume]}
            max={1}
            step={0.05}
            onValueChange={([v]) => applyVolume(v)}
            aria-label="مستوى الصوت"
            className="w-20 hidden sm:flex"
            dir="ltr"
          />
        </div>
      </div>
    </div>
  );
}
