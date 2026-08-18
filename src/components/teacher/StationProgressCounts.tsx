import { CheckCircle2, Clock, Circle } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface Counts {
  total: number;
  finished: number;
  awaiting: number;
  remaining: number;
}

interface StepRow {
  id: number;
  title_ar: string;
  submission?: { status?: string } | null;
}

interface Station {
  id: number;
  title_ar: string;
  counts?: Counts;
  steps: StepRow[];
}

interface Phase {
  id: number;
  title_ar: string;
  counts?: Counts;
  stations: Station[];
  activities?: StepRow[];
}

const chip = (n: number, label: string, tone: string) => (
  <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', tone)}>
    <span dir="ltr">{n}</span> {label}
  </span>
);

function CountRow({ counts }: { counts?: Counts }) {
  if (!counts) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {chip(counts.finished, 'مكتمل', 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400')}
      {counts.awaiting > 0 &&
        chip(counts.awaiting, 'بانتظار الاعتماد', 'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400')}
      {chip(counts.remaining, 'متبقٍ', 'bg-muted text-muted-foreground')}
    </div>
  );
}

const stepIcon = (status?: string) =>
  status === 'approved' ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
    : status === 'submitted' ? <Clock className="h-3.5 w-3.5 shrink-0 text-amber-600" />
      : <Circle className="h-3.5 w-3.5 shrink-0 text-muted-foreground/40" />;

function StepChips({ steps }: { steps: StepRow[] }) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1">
      {steps.map(step => (
        <li key={step.id} className="inline-flex items-center gap-1 text-xs">
          {stepIcon(step.submission?.status)}
          <span className="text-muted-foreground">{step.title_ar}</span>
        </li>
      ))}
    </ul>
  );
}

export function StationProgressCounts({
  phases,
  totalCounts,
}: {
  phases: Phase[];
  totalCounts?: Counts;
}) {
  return (
    <Card dir="rtl" className="p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-sm">تقدّم المحطات والأنشطة</h3>
        <CountRow counts={totalCounts} />
      </div>

      <div className="space-y-3">
        {phases.map(phase => (
          <div key={phase.id} className="rounded-lg border p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">{phase.title_ar}</span>
              <CountRow counts={phase.counts} />
            </div>

            {phase.stations.map(station => (
              <div key={station.id} className="pr-3 border-r-2 border-muted space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground pt-2">{station.title_ar}</span>
                  <CountRow counts={station.counts} />
                </div>
                <StepChips steps={station.steps} />
              </div>
            ))}

            {/* Station-less phase activities — counted in the phase totals above,
                so they must be rendered here for the numbers to reconcile. */}
            {phase.activities && phase.activities.length > 0 && (
              <div className="pr-3 border-r-2 border-muted space-y-1.5">
                <span className="text-xs text-muted-foreground pt-2">أنشطة المرحلة</span>
                <StepChips steps={phase.activities} />
              </div>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
