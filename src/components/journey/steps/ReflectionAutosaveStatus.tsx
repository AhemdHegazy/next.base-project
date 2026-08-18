import { Button } from '@/components/ui/button';
import type { AutosaveResult } from '@/hooks/useAutosaveDraft';

export function ReflectionAutosaveStatus({ autosave }: { autosave: AutosaveResult }) {
  const retry = (
    <Button
      type="button"
      variant="link"
      size="sm"
      className="h-auto p-0 text-xs"
      onClick={() => void autosave.retry()}
    >
      إعادة المحاولة
    </Button>
  );

  if (autosave.status === 'saving') {
    return <p className="text-xs text-muted-foreground pt-2text-center">يُحفظ…</p>;
  }

  if (autosave.status === 'saved') {
    return <p className="text-xs text-emerald-600 text-center">تم الحفظ تلقائياً</p>;
  }

  if (autosave.status === 'dirty') {
    return <p className="text-xs text-muted-foreground pt-2text-center">توجد تغييرات غير محفوظة</p>;
  }

  if (autosave.status === 'error') {
    return (
      <p className="flex items-center justify-center gap-2 text-xs text-destructive">
        تعذّر الحفظ التلقائي
        {retry}
      </p>
    );
  }

  return <p className="text-xs text-muted-foreground pt-2text-center">يُحفظ تلقائياً أثناء الكتابة</p>;
}
