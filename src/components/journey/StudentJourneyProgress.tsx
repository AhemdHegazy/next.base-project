import { useState } from 'react';
import { Award, CheckCircle, ChevronDown, ChevronRight, Circle, Clock, Medal } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface JourneyStepRow {
  id: number;
  title_ar: string;
  type: string;
  order: number;
  is_primary?: boolean;
  grade_upper?: number | null;
  grade_lower?: number | null;
  submission?: {
    id: number;
    status: string;
    grade_awarded?: number | null;
    teacher_note_ar?: string | null;
  } | null;
}

export interface JourneyStationRow {
  id: number;
  title_ar: string;
  order: number;
  duration_hours?: number | null;
  steps: JourneyStepRow[];
}

export interface JourneyPhaseRow {
  id: number;
  title_ar: string;
  order: number;
  duration_hours?: number | null;
  stations: JourneyStationRow[];
  activities: JourneyStepRow[];
}

export interface PassportInfo {
  has_passport: boolean;
  has_badge: boolean;
  total_score?: number | null;
  pdf_url?: string | null;
  badge_url?: string | null;
}

export interface StudentJourneyData {
  student: { id: number; name: string };
  journey?: { id: number; title_ar: string } | null;
  phases: JourneyPhaseRow[];
  earned: number;
  total_points: number;
  passport?: PassportInfo | null;
}

const STATUS_ICON = {
  approved:    <CheckCircle className="h-4 w-4 text-green-600" />,
  submitted:   <Clock className="h-4 w-4 text-amber-500" />,
  in_progress: <Circle className="h-4 w-4 text-blue-500" />,
  not_started: <Circle className="h-4 w-4 text-muted-foreground" />,
};
const STATUS_LABEL: Record<string, string> = {
  approved: 'معتمدة', submitted: 'قيد المراجعة', in_progress: 'جارٍ', not_started: 'لم تبدأ',
};
const STATUS_BG: Record<string, string> = {
  approved: 'bg-green-50 border-green-200 dark:bg-green-950/30',
  submitted: 'bg-amber-50 border-amber-200 dark:bg-amber-950/30',
  in_progress: 'bg-blue-50 border-blue-200 dark:bg-blue-950/30',
  not_started: '',
};

const TYPE_LABEL: Record<string, string> = {
  attendance: 'حضور', attendance_workshop: 'حضور ورشة', reflection: 'تأمل', reflection_ambassador: 'تأمل — مجالس السفراء',
  reflection_space: 'تأمل — مساحات التأمل', guided_reading: 'قراءة موجهة',
  skill_plan: 'خطة مهارية', community_forum: 'مجتمع التطبيق', knowledge_map: 'خريطة المعرفة',
  compass: 'البوصلة', assessment: 'قياس', assessment_pre: 'قياس قبلي', assessment_post: 'قياس بعدي',
  passport: 'جواز', badge: 'شارة', progress_report: 'تقرير التقدم',
  nominations_view: 'الاحتفاءات', final_report: 'التقرير النهائي', step: 'نشاط',
};

function StepCard({ step }: { step: JourneyStepRow }) {
  const status = step.submission?.status ?? 'not_started';

  return (
    <div className={cn('rounded-lg border bg-card p-3 flex items-center gap-3', STATUS_BG[status])}>
      {STATUS_ICON[status as keyof typeof STATUS_ICON] ?? STATUS_ICON.not_started}
      <div className="flex-1 min-w-0">
        <p className="font-medium text-sm">{step.title_ar}</p>
        <p className="text-xs text-muted-foreground pt-2">
          {TYPE_LABEL[step.type] ?? step.type}
          {step.grade_upper != null && ` · حتى ${step.grade_upper} نقطة`}
        </p>
      </div>
      <div className="text-left shrink-0 space-y-0.5">
        <p className={cn('text-xs font-medium',
          status === 'approved' ? 'text-green-600' :
          status === 'submitted' ? 'text-amber-600' : 'text-muted-foreground'
        )}>
          {STATUS_LABEL[status]}
        </p>
        {step.submission?.grade_awarded != null && (
          <p className="text-xs text-green-600 font-semibold">{step.submission.grade_awarded} نقطة</p>
        )}
      </div>
    </div>
  );
}

/**
 * Read-only rendering of one student's journey: a points/passport banner over
 * collapsible phases → stations → steps. Mirrors the facilitator's grading view
 * without any of its grading controls.
 */
export function StudentJourneyProgress({ data }: { data: StudentJourneyData }) {
  const [expandedPhases, setExpandedPhases] = useState<Set<number>>(
    () => new Set(data.phases[0] ? [data.phases[0].id] : []),
  );
  const [expandedStations, setExpandedStations] = useState<Set<number>>(
    () => new Set(data.phases[0]?.stations.map(s => s.id) ?? []),
  );

  const toggle = (setter: React.Dispatch<React.SetStateAction<Set<number>>>) => (id: number) =>
    setter(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  const togglePhase   = toggle(setExpandedPhases);
  const toggleStation = toggle(setExpandedStations);

  const pct = data.total_points > 0 ? Math.round((data.earned / data.total_points) * 100) : 0;
  const passport = data.passport;

  return (
    <div className="space-y-4" dir="rtl">
      <div className="rounded-xl border bg-card p-5 space-y-3">
        <div>
          <h2 className="text-xl font-bold">{data.student.name}</h2>
          {data.journey && (
            <p className="text-xs text-muted-foreground pt-2mt-0.5">{data.journey.title_ar}</p>
          )}
          <p className="text-sm text-muted-foreground mt-1">
            {data.earned} / {data.total_points} نقطة
          </p>
        </div>

        <div className="space-y-1">
          <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.min(pct, 100)}%` }} />
          </div>
          <p className="text-xs text-muted-foreground pt-2text-left">{pct}%</p>
        </div>

        {passport && (passport.has_passport || passport.has_badge) && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {passport.has_passport && (
              <Chip
                icon={<Award className="h-3.5 w-3.5" />}
                label="جواز المعرفة المهاري"
                href={passport.pdf_url}
                className="bg-primary/10 text-primary"
              />
            )}
            {passport.has_badge && (
              <Chip
                icon={<Medal className="h-3.5 w-3.5" />}
                label="شارة المعرفة بمهارات المستقبل"
                href={passport.badge_url}
                className="bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-500"
              />
            )}
          </div>
        )}
      </div>

      <div className="space-y-3">
        {data.phases.length === 0 && (
          <div className="rounded-xl border bg-card py-10 text-center text-muted-foreground">
            لا توجد بيانات
          </div>
        )}

        {data.phases.map(phase => {
          const phaseExpanded = expandedPhases.has(phase.id);
          const allItems = [...phase.stations.flatMap(s => s.steps), ...phase.activities];
          const approvedCount = allItems.filter(s => s.submission?.status === 'approved').length;

          return (
            <div key={phase.id} className="rounded-xl border bg-card overflow-hidden">
              <button
                type="button"
                className="w-full flex items-center gap-3 p-4 text-right hover:bg-muted/30 transition-colors"
                onClick={() => togglePhase(phase.id)}
              >
                {phaseExpanded
                  ? <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground" />
                  : <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />}
                <div className="flex-1">
                  <p className="font-bold">{phase.title_ar}</p>
                  {phase.duration_hours != null && (
                    <p className="text-xs text-muted-foreground pt-2">{phase.duration_hours} ساعة</p>
                  )}
                </div>
                <span className="text-sm text-muted-foreground shrink-0">
                  {approvedCount} / {allItems.length}
                </span>
              </button>

              {phaseExpanded && (
                <div className="border-t px-4 pb-4 pt-3 space-y-3">
                  {phase.stations.map(station => {
                    const stationExpanded = expandedStations.has(station.id);
                    const stApproved = station.steps.filter(s => s.submission?.status === 'approved').length;

                    return (
                      <div key={station.id} className="rounded-lg border bg-muted/20 overflow-hidden">
                        <button
                          type="button"
                          className="w-full flex items-center gap-3 p-3 text-right hover:bg-muted/40 transition-colors"
                          onClick={() => toggleStation(station.id)}
                        >
                          {stationExpanded
                            ? <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                            : <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
                          <div className="flex-1">
                            <p className="font-semibold text-sm">{station.title_ar}</p>
                            {station.duration_hours != null && (
                              <p className="text-xs text-muted-foreground pt-2">{station.duration_hours} ساعة</p>
                            )}
                          </div>
                          <span className="text-xs text-muted-foreground pt-2shrink-0">
                            {stApproved} / {station.steps.length}
                          </span>
                        </button>

                        {stationExpanded && (
                          <div className="border-t px-3 pb-3 pt-2 space-y-2">
                            {station.steps.length === 0 ? (
                              <p className="text-sm text-muted-foreground text-center py-2">لا توجد أنشطة</p>
                            ) : (
                              station.steps.map(step => <StepCard key={step.id} step={step} />)
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {phase.activities.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-muted-foreground px-1">أنشطة المرحلة</p>
                      {phase.activities.map(step => <StepCard key={step.id} step={step} />)}
                    </div>
                  )}

                  {phase.stations.length === 0 && phase.activities.length === 0 && (
                    <p className="text-sm text-muted-foreground text-center py-4">لا توجد محطات أو أنشطة في هذه المرحلة</p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Chip({ icon, label, href, className }: {
  icon: React.ReactNode;
  label: string;
  href?: string | null;
  className: string;
}) {
  const content = (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium', className)}>
      {icon}
      {label}
    </span>
  );

  if (!href) return content;

  return (
    <a href={href} target="_blank" rel="noreferrer" className="hover:opacity-80 transition-opacity">
      {content}
    </a>
  );
}
