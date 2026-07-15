import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { JourneyRoadmap } from '@/components/journey/JourneyRoadmap';
import { StepDetailSheet } from '@/components/journey/StepDetailSheet';
import { adminApi } from '@/services/adminApiService';
import { toast } from 'sonner';
import type { JourneyPhase, JourneyStep } from '@/types/journey';

interface MapPayload {
  journey: { id: number; title_ar: string; title_en: string } | null;
  phases: JourneyPhase[];
}

/**
 * A read-only preview of the whole journey shape — every phase, station and step,
 * including the phase-direct activities the editor's tree doesn't surface.
 */
export default function AdminJourneyMapPage() {
  const { journeyId } = useParams<{ journeyId: string }>();
  const [data, setData] = useState<MapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [sheetStep, setSheetStep] = useState<JourneyStep | null>(null);

  const load = useCallback(async () => {
    if (!journeyId) return;
    setLoading(true);
    try {
      const res = await adminApi.journeys.map(Number(journeyId));
      const payload = res.data as MapPayload | { data: MapPayload };
      setData('phases' in (payload as MapPayload) ? (payload as MapPayload) : (payload as { data: MapPayload }).data);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل الرحلة');
    } finally { setLoading(false); }
  }, [journeyId]);

  useEffect(() => { load(); }, [load]);

  return (
    <AdminLayout title="معاينة الرحلة">
      <div className="space-y-4" dir="rtl">
        <nav className="flex flex-row-reverse items-center gap-1 text-sm text-muted-foreground">
          <Link to="/admin/journeys" className="hover:text-foreground">الرحلات</Link>
          <ChevronRight className="h-4 w-4" />
          <span className="font-medium text-foreground">{data?.journey?.title_ar ?? '...'}</span>
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" size="sm" asChild>
            <Link to={`/admin/journeys/${journeyId}`}>
              <ArrowRight className="ml-1 h-4 w-4" /> رجوع للمحرر
            </Link>
          </Button>
          <p className="text-sm text-muted-foreground">معاينة للقراءة فقط — اضغط أي خطوة لعرض تفاصيلها.</p>
        </div>

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-32 animate-pulse rounded-xl border bg-card" />
            ))}
          </div>
        ) : (
          <JourneyRoadmap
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
    </AdminLayout>
  );
}
