/**
 * Onboarding tour API
 *
 * Role-agnostic — the same endpoints back the guided walkthrough for students,
 * managers and teachers. "Seen" is stored once per account server-side so the
 * walkthrough doesn't re-appear on another device.
 */
import { laravelGet, laravelPost } from '@/integrations/laravel/client';

/** Whether this account has already finished/dismissed the walkthrough. */
export async function getTourSeen(): Promise<boolean> {
  // laravelGet already unwraps the { success, data } envelope, so read the flag
  // straight off the payload. Reaching for `.data` again always yielded undefined
  // → false, which made the tour auto-start on every login despite being marked seen.
  const data = await laravelGet<{ onboarding_tour_seen: boolean }>('/tour/status');
  return data?.onboarding_tour_seen ?? false;
}

/** Stamps the walkthrough as seen (idempotent server-side). */
export async function markTourSeen(): Promise<void> {
  await laravelPost('/tour/seen', {});
}
