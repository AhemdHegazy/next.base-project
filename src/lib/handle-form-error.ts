import { toast } from 'sonner';
import { extractFieldErrors } from '@/lib/field-errors';

/**
 * Brings the first invalid field into view.
 *
 * Deferred across two frames on purpose: `setFieldErrors` schedules a React
 * update, so the `<FieldError>` nodes do not exist yet when this returns. One
 * frame gets us past the commit, the second past paint — querying earlier finds
 * nothing and the user is left with a toast pointing at a field they cannot see.
 */
function scrollToFirstFieldError(): void {
  if (typeof document === 'undefined' || typeof requestAnimationFrame === 'undefined') return;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      document
        .querySelector('[data-field-error]')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });
}

export function handleFormError(
  err: unknown,
  setFieldErrors: (fe: Record<string, string>) => void,
  fallbackMessage = 'حدث خطأ، يرجى المحاولة مرة أخرى'
): void {
  const fe = extractFieldErrors(err);
  if (Object.keys(fe).length > 0) {
    setFieldErrors(fe);
    toast.error('يوجد أخطاء في البيانات');
    scrollToFirstFieldError();
    return;
  }
  toast.error(err instanceof Error ? err.message : fallbackMessage);
}
