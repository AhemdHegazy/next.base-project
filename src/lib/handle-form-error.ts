import { toast } from 'sonner';
import { extractFieldErrors } from '@/lib/field-errors';

export function handleFormError(
  err: unknown,
  setFieldErrors: (fe: Record<string, string>) => void,
  fallbackMessage = 'حدث خطأ، يرجى المحاولة مرة أخرى'
): void {
  const fe = extractFieldErrors(err);
  if (Object.keys(fe).length > 0) {
    setFieldErrors(fe);
    toast.error('يوجد أخطاء في البيانات');
    return;
  }
  toast.error(err instanceof Error ? err.message : fallbackMessage);
}
