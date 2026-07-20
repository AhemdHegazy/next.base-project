import { useEffect, useState } from 'react';
import { ManagerLayout } from '@/components/manager/ManagerLayout';
import { JourneyFlow } from '@/components/journey/JourneyFlow';
import { StepDetailSheet } from '@/components/journey/StepDetailSheet';
import { managerApi } from '@/services/managerApiService';
import { toast } from 'sonner';
import type { JourneyPhase, JourneyStep } from '@/types/journey';

interface MapPayload {
  journey: { id: number; title_ar: string; title_en: string } | null;
  phases: JourneyPhase[];
}

/**
 * The manager's read-only preview of the active journey's shape — the same flow
 * view the admin sees, driven by the shared JourneyFlow component in structure mode.
 */
export default function ManagerJourneyPreview() {
  const [data, setData] = useState<MapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [sheetStep, setSheetStep] = useState<JourneyStep | null>(null);

  useEffect(() => {
    managerApi.journey.map()
      .then((r) => {
        const p = r.data as MapPayload | { data: MapPayload };
        setData('phases' in (p as MapPayload) ? (p as MapPayload) : (p as { data: MapPayload }).data);
      })
      .catch((err) => { console.error(err); toast.error('فشل تحميل الرحلة'); })
      .finally(() => setLoading(false));
  }, []);

  return (
    <ManagerLayout title="معاينة الرحلة">
      <div className="space-y-4" dir="rtl">
        <p className="text-sm text-muted-foreground">معاينة للقراءة فقط — اضغط أي نشاط لعرض تفاصيله.</p>

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-32 animate-pulse rounded-xl border bg-card" />
            ))}
          </div>
        ) : (
          <JourneyFlow
            phases={data?.phases ?? []}
            mode="structure"
            onStepClick={(step) => setSheetStep(step)}
          />
        )}

        <StepDetailSheet
          step={sheetStep}
          mode="admin"
          open={!!sheetStep}
          onOpenChange={(o) => !o && setSheetStep(null)}
        />
      </div>
    </ManagerLayout>
  );
}
