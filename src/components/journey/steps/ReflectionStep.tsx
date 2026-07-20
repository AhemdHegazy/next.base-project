import { useCallback, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useAutosaveDraft } from '@/hooks/useAutosaveDraft';
import type { ActivityComponentProps } from '@/components/journey/activityRegistry';
import { ReflectionAutosaveStatus } from './ReflectionAutosaveStatus';
import {
  REFLECTION_MIN_LENGTH,
  asReflectionValue,
  type ReflectionValue,
} from './reflectionTypes';

export default function ReflectionStep({
  config,
  value,
  readOnly,
  onSave,
}: ActivityComponentProps<ReflectionValue>) {
  const initial = useRef(asReflectionValue(value));
  const [text, setText] = useState<string>(initial.current.text);
  const [submitting, setSubmitting] = useState(false);
  const [submittedLocally, setSubmittedLocally] = useState(false);

  const currentValue = useMemo<ReflectionValue>(() => ({ ...initial.current, text }), [text]);
  const prompt = typeof config.prompt_ar === 'string' ? config.prompt_ar : '';
  const locked = readOnly || submittedLocally;

  const draftSave = useCallback(
    async (draft: ReflectionValue) => {
      await onSave(draft, { mode: 'draft' });
    },
    [onSave],
  );

  const autosave = useAutosaveDraft(currentValue, draftSave, {
    enabled: !locked && !submitting,
  });

  const submit = async () => {
    if (text.trim().length < REFLECTION_MIN_LENGTH) {
      toast.error('يجب كتابة ما لا يقل عن 10 أحرف');
      return;
    }

    autosave.cancel();
    setSubmitting(true);
    try {
      await onSave(currentValue, { mode: 'submit' });
      setSubmittedLocally(true);
    } catch {
      toast.error('فشل إرسال التأمل');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {prompt && (
        <div className="rounded-lg border bg-muted/40 p-4 text-sm text-muted-foreground">
          {prompt}
        </div>
      )}
      <Textarea
        rows={8}
        placeholder="اكتب تأملاتك هنا…"
        value={text}
        onChange={e => setText(e.target.value)}
        disabled={locked}
        className="resize-none"
      />
      {!locked && (
        <div className="space-y-2">
          <ReflectionAutosaveStatus autosave={autosave} />
          <Button onClick={submit} disabled={submitting} className="w-full">
            {submitting ? 'جارٍ الإرسال…' : 'إرسال للمراجعة'}
          </Button>
        </div>
      )}
    </div>
  );
}
