import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/services/tasksGateway';

const NOTIF_KEY = ['notifications'] as const;

export function useNotifications(page = 1) {
  return useQuery({
    queryKey: [...NOTIF_KEY, page],
    queryFn: () => getNotifications({ page, per_page: 20 }),
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });
}

export function useUnreadNotificationCount() {
  return useQuery({
    queryKey: [...NOTIF_KEY, 'unread-count'],
    queryFn: () => getNotifications({ page: 1, per_page: 50 }),
    select: (data) => data.data.filter((n) => !n.read_at).length,
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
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
