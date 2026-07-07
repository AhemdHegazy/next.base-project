import { LaravelApiError } from '@/integrations/laravel/client';

export function extractFieldErrors(err: unknown): Record<string, string> {
  if (err instanceof LaravelApiError && err.status === 422) {
    const details = err.details as Record<string, string[]> | undefined;
    if (details && typeof details === 'object') {
      return Object.fromEntries(
        Object.entries(details).map(([k, msgs]) => [k, Array.isArray(msgs) ? msgs[0] : String(msgs)])
      );
    }
  }
  return {};
}
