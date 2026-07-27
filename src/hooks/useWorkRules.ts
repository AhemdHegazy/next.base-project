/**
 * TanStack Query hooks for the work rules singleton.
 *
 * Reads (`useWorkRules`) are open to every authenticated user so the
 * timesheet grid can highlight weekends and preview OT. Writes
 * (`useUpdateWorkRules`) are admin-only — a non-admin PUT produces a
 * 403 which the gateway surfaces as `LaravelApiError`.
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getWorkRules, updateWorkRules } from '@/services/workRulesGateway';
import type { UpdateWorkRulesPayload, WorkRules } from '@/types/workRules';

const WORK_RULES_KEY = ['work-rules'] as const;

export function useWorkRules() {
  return useQuery<WorkRules>({
    queryKey: WORK_RULES_KEY,
    queryFn: getWorkRules,
    // The backend caches for 60s; no need to hit it more often than that
    // from any single tab. The employee form references this on every
    // render of the helper text so keep it generous.
    staleTime: 60 * 1000,
  });
}

export function useUpdateWorkRules() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateWorkRulesPayload) => updateWorkRules(payload),
    onSuccess: (data) => {
      // Write the fresh value into the cache directly so every consumer
      // re-renders immediately, then invalidate to be safe.
      queryClient.setQueryData<WorkRules>(WORK_RULES_KEY, data);
      queryClient.invalidateQueries({ queryKey: WORK_RULES_KEY });
    },
  });
}
