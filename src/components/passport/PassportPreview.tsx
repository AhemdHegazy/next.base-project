import { useEffect, useState } from 'react';
import { Award } from 'lucide-react';
import { laravelGet } from '@/integrations/laravel/client';
import type { PassportDesignBlock, PassportValues } from '@/types/passport';
import { StudentPassportViewer } from '@/components/passport/StudentPassportViewer';

/** The subset of `/public/passport/{uuid}` this preview renders. */
interface PublicPassportPayload {
  uuid: string;
  pdf_url?: string | null;
  has_badge?: boolean;
  student_name?: string;
  category?: { name_ar?: string } | null;
  fields?: {
    student_name?: string;
    school?: string;
    city?: string;
    domain?: string;
    future_path?: string;
    role?: string;
  };
  design?: PassportDesignBlock | null;
  values?: PassportValues;
}

/**
 * Peel the passport payload out of whatever envelope depth it arrives in.
 *
 * `laravelGet` already returns the response's `data` key, so its callers get the
 * bare payload; `studentApi.passport.getPublic` re-wraps that in `{ data }` for
 * its axios-shaped callers. Accept the payload at any of those depths and treat
 * a missing `uuid` as "nothing renderable".
 */
export function unwrapPassportPayload(res: unknown): PublicPassportPayload | null {
  let node = res;
  for (let depth = 0; depth < 3; depth++) {
    if (!node || typeof node !== 'object') return null;
    if ('uuid' in node && (node as PublicPassportPayload).uuid) {
      return node as PublicPassportPayload;
    }
    if (!('data' in node)) return null;
    node = (node as { data: unknown }).data;
  }
  return null;
}

/** Flat values, falling back to `fields` + `category` for older payloads. */
function resolveValues(d: PublicPassportPayload): PassportValues {
  if (d.values) return d.values;
  const f = d.fields ?? {};
  return {
    student_name: f.student_name ?? d.student_name ?? '',
    domain: d.category?.name_ar ?? f.domain ?? '',
    school: f.school ?? '',
    city: f.city ?? '',
    role: f.role ?? 'مؤثر مهاري',
    future_path: f.future_path ?? '',
  };
}

/**
 * A student's issued passport, rendered inline from its uuid.
 *
 * Staff views used to show only download buttons, so a teacher opening a
 * student's journey got a file to save rather than the document — they could not
 * see what they had just approved without leaving the page. This wraps the same
 * `StudentPassportViewer` the student and public pages use.
 *
 * It reads `/public/passport/{uuid}`, which needs no auth, so the one component
 * serves the teacher, manager and admin views without a per-role endpoint.
 */
export function PassportPreview({ uuid, className }: { uuid: string; className?: string }) {
  const [data, setData] = useState<PublicPassportPayload | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    setState('loading');

    laravelGet(`/public/passport/${uuid}`)
      .then((res) => {
        if (cancelled) return;
        const payload = unwrapPassportPayload(res);
        if (!payload) { setState('error'); return; }
        setData(payload);
        setState('ready');
      })
      .catch(() => { if (!cancelled) setState('error'); });

    return () => { cancelled = true; };
  }, [uuid]);

  if (state === 'loading') {
    return <p className="py-6 text-center text-sm text-muted-foreground">جارٍ تحميل الجواز…</p>;
  }

  // Non-blocking: the download buttons rendered beside this still work.
  if (state === 'error' || !data) {
    return (
      <div className="flex items-center gap-2 rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
        <Award className="h-4 w-4 shrink-0" />
        <span>تعذّر عرض الجواز</span>
      </div>
    );
  }

  return (
    <StudentPassportViewer
      values={resolveValues(data)}
      design={data.design}
      hasBadge={!!data.has_badge}
      pdfUrl={data.pdf_url}
      uuid={data.uuid}
      className={className}
    />
  );
}
