import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { laravelGet, laravelPut } from '@/integrations/laravel/client';
import { useAuth } from '@/contexts/AuthContext';
import {
  playChatTone,
  playNotificationTone,
  setMutedFlag,
  unlockAudio,
} from '@/lib/app-sound';

/**
 * The single mute for the whole app.
 *
 * Notifications and chat share one account-level flag (`users.sound_muted`), so
 * silencing from the bell also silences messages and the choice follows the user
 * to their next device instead of living in one browser's localStorage.
 */
interface SoundContextValue {
  muted: boolean;
  /** False until the account preference has been fetched (or has failed). */
  loaded: boolean;
  setMuted: (muted: boolean) => void;
  toggle: () => void;
  playNotification: () => void;
  playChat: () => void;
}

const SoundContext = createContext<SoundContextValue | undefined>(undefined);

export function SoundProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id;

  const [muted, setMutedState] = useState(false);
  const [loaded, setLoaded] = useState(false);

  /** One write point, so the module-level gate can never drift from what's rendered. */
  const apply = useCallback((next: boolean) => {
    setMutedState(next);
    setMutedFlag(next);
  }, []);

  useEffect(() => {
    if (!userId) {
      apply(false);
      setLoaded(false);
      return;
    }

    let cancelled = false;

    laravelGet<{ muted: boolean }>('/me/sound')
      .then((data) => { if (!cancelled) apply(Boolean(data?.muted)); })
      .catch((err) => { console.error(err); }) // unreachable preference → stay audible
      .finally(() => { if (!cancelled) setLoaded(true); });

    return () => { cancelled = true; };
  }, [userId, apply]);

  // Browsers only let audio start from a user gesture, so arm it on the first one
  // anywhere in the app. The listeners stay attached on purpose: `unlockAudio` is
  // idempotent, and a later gesture is what resumes a bfcache-suspended context.
  useEffect(() => {
    const arm = () => unlockAudio();
    window.addEventListener('pointerdown', arm);
    window.addEventListener('keydown', arm);
    return () => {
      window.removeEventListener('pointerdown', arm);
      window.removeEventListener('keydown', arm);
    };
  }, []);

  const setMuted = useCallback((next: boolean) => {
    apply(next); // gate the tones now; the request only makes it stick
    laravelPut('/me/sound', { muted: next }).catch((err) => {
      console.error(err);
      apply(!next); // the server is the record — snap back rather than lie
      toast.error('تعذّر حفظ إعداد الصوت');
    });
  }, [apply]);

  const toggle = useCallback(() => setMuted(!muted), [muted, setMuted]);

  const value = useMemo<SoundContextValue>(() => ({
    muted,
    loaded,
    setMuted,
    toggle,
    playNotification: playNotificationTone,
    playChat: playChatTone,
  }), [muted, loaded, setMuted, toggle]);

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
}

export function useSound(): SoundContextValue {
  const ctx = useContext(SoundContext);
  if (!ctx) throw new Error('useSound must be used within SoundProvider');
  return ctx;
}
