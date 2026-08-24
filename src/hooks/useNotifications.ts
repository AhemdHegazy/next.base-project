import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/services/tasksGateway';

const NOTIF_KEY = ['notifications'] as const;

/** How often the bell asks the API for new notifications. */
export const NOTIFICATIONS_POLL_MS = 15 * 1000;

/**
 * THE single polling query behind the bell.
 *
 * This used to be two separate `useQuery`s — one for the dropdown list, one
 * for the unread badge — both hitting `GET /notifications` on the same timer,
 * so every poll cost two requests. At a 15s interval that would have been 480
 * requests/hour/user. Everything now derives from this one query.
 */
export function useNotificationFeed() {
  return useQuery({
    queryKey: [...NOTIF_KEY, 'feed'],
    queryFn: () => getNotifications({ page: 1, per_page: 20 }),
    // Must stay below the poll interval, or the refetch is served from cache
    // and the bell silently stops updating.
    staleTime: 10 * 1000,
    refetchInterval: NOTIFICATIONS_POLL_MS,
    // Polling a hidden tab is wasted load, and a chime firing into a tab
    // nobody is looking at is worse than no chime at all.
    refetchIntervalInBackground: false,
  });
}

/** Derived from the feed — deliberately not a second request. */
export function useUnreadNotificationCount(): number {
  const { data } = useNotificationFeed();
  return data?.data.filter((n) => !n.read_at).length ?? 0;
}

/**
 * Non-polling, paged access for a future full notifications page. The bell
 * uses `useNotificationFeed` instead; keeping this on its own query key means
 * paging back through history can't disturb the live feed.
 */
export function useNotifications(page = 1) {
  return useQuery({
    queryKey: [...NOTIF_KEY, 'page', page],
    queryFn: () => getNotifications({ page, per_page: 20 }),
    staleTime: 30 * 1000,
  });
}

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: NOTIF_KEY }),
  });
}

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: NOTIF_KEY }),
  });
}
