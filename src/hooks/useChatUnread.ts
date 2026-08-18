import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { studentApi } from '@/services/studentApiService';
import { teacherApi } from '@/services/teacherApiService';
import { playChatTone } from '@/lib/app-sound';
import { CHAT_UNREAD_REFRESH_EVENT } from '@/lib/chat-events';

/** How often the badge asks the server for a fresh count. */
const POLL_MS = 10_000;

/**
 * The single source of the unread badge and the "ding". Polls the cheap count
 * endpoint every 10s while the tab is visible, and plays the incoming sound only
 * when the count rises — so opening a thread (which lowers it) stays silent.
 */
export function useChatUnread() {
  const { user } = useAuth();
  const api = user?.role === 'teacher' ? teacherApi.chat
    : user?.role === 'student' ? studentApi.chat
      : undefined;

  const [count, setCount] = useState(0);
  // Seeded lazily on the first response so a page load never chirps at you.
  const previous = useRef<number | null>(null);

  const refresh = useCallback(async () => {
    if (!api) return;
    try {
      const res = await api.unreadCount();
      const next = (res.data as unknown as { count: number })?.count ?? 0;

      if (previous.current !== null && next > previous.current) playChatTone();
      previous.current = next;
      setCount(next);
    } catch (err) {
      console.error(err);
    }
  }, [api]);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    if (!api) return;

    const tick = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const id = window.setInterval(tick, POLL_MS);

    // Coming back to the tab should update the badge now, not up to 10s later.
    document.addEventListener('visibilitychange', tick);
    window.addEventListener(CHAT_UNREAD_REFRESH_EVENT, refresh);

    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener(CHAT_UNREAD_REFRESH_EVENT, refresh);
    };
  }, [api, refresh]);

  return { count, refresh, enabled: Boolean(api) };
}
