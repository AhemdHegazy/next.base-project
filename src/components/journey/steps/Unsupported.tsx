import { HelpCircle } from 'lucide-react';

/**
 * Fallback for any `activity.type` not in the registry. Guarantees the student
 * sees a graceful message instead of a blank screen when the backend introduces
 * a type the client doesn't render yet.
 */
export default function Unsupported({ type }: { type: string }) {
  return (
    <div
      dir="rtl"
      className="space-y-2 rounded-xl border border-dashed bg-muted/30 p-6 text-center text-muted-foreground"
    >
      <HelpCircle className="mx-auto h-8 w-8 opacity-40" />
      <p className="text-sm">
        نوع نشاط غير مدعوم بعد:{' '}
        <span dir="ltr" className="font-mono text-xs">{type}</span>
      </p>
    </div>
  );
}
