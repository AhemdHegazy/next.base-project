import { useState } from 'react';
import { toast } from 'sonner';
import { studentApi } from '@/services/studentApiService';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { StepData } from '@/pages/student/StepViewPage';
import type { StepSubmissionSummary } from '@/types/journey';

interface Props {
  step: StepData;
  submission: StepSubmissionSummary | null;
  readOnly: boolean;
  onRefresh: () => void;
}

export default function ReflectionStep({ step, submission, readOnly, onRefresh }: Props) {
  const [text, setText] = useState<string>(
    (submission?.content_json?.text as string) ?? ''
  );
  const [saving, setSaving] = useState(false);

  const prompt = step.config_json?.prompt_ar as string | undefined;

  const submit = async () => {
    if (text.trim().length < 10) {
      toast.error('يجب كتابة ما لا يقل عن 10 أحرف');
      return;
    }
    setSaving(true);
    try {
      await studentApi.steps.submit(step.id, { text });
      toast.success('تم إرسال تأملك بنجاح');
      onRefresh();
    } catch {
      toast.error('فشل إرسال التأمل');
    } finally {
      setSaving(false);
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
        disabled={readOnly}
        className="resize-none"
      />
      {!readOnly && (
        <Button onClick={submit} disabled={saving} className="w-full">
          {saving ? 'جارٍ الإرسال…' : 'إرسال للمراجعة'}
        </Button>
      )}
    </div>
  );
}
