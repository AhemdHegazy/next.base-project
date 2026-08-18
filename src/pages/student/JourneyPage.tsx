import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, CheckCircle, Clock, ChevronDown, ChevronRight, AlertCircle, BarChart3, MessageSquare, Map, Route, ListTree } from 'lucide-react';
import { StudentLayout } from '@/components/student/StudentLayout';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { JourneyAssessmentResultsDialog } from '@/components/journey/JourneyAssessmentResultsDialog';
import { JourneyWorldMap } from '@/components/journey/JourneyWorldMap';
import { JourneyFlow } from '@/components/journey/JourneyFlow';
import { JourneyPointsBar } from '@/components/journey/JourneyPointsBar';
import { studentApi } from '@/services/studentApiService';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import type { JourneyData, JourneyPhase, JourneyStation, JourneyStep } from '@/types/journey';
import { STATUS_LABEL, STATUS_COLOR } from '@/types/journey';
import {
  findCurrentStep,
  isPhaseComplete,
  isStationComplete,
  stepPath as buildStepPath,
  type CurrentStepRef,
} from '@/lib/journey-progress';
import { motivationalMessage } from '@/lib/journey-thresholds';
import { useActivityCelebration } from '@/hooks/use-activity-celebration';

const ASSESSMENT_TYPES = new Set(['assessment', 'assessment_pre', 'assessment_post']);

// The progress helpers live in @/lib/journey-progress so this list and the
// map/roadmap views cannot drift on what is "done" or which step is "current".

function StepStatusIcon({ status, isLocked, isCurrent }: { status?: string; isLocked: boolean; isCurrent?: boolean }) {
  if (isLocked) return <Lock className="h-4 w-4 text-muted-foreground" />;
  if (isCurrent) {
    return (
      <span className="relative flex h-4 w-4 shrink-0 items-center justify-center">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/50" />
        <span className="relative inline-flex h-3 w-3 rounded-full bg-primary ring-2 ring-primary/25" />
      </span>
    );
  }
  if (status === 'approved') return <CheckCircle className="h-4 w-4 text-green-600" />;
  if (status === 'submitted') return <Clock className="h-4 w-4 text-amber-500" />;
  if (status === 'in_progress') return <AlertCircle className="h-4 w-4 text-blue-500" />;
  return <div className="h-4 w-4 rounded-full border-2 border-gray-300" />;
}

function CurrentStepMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-[10px] font-semibold text-primary bg-primary/10 border border-primary/30 rounded-full px-2 py-0.5 shrink-0',
        className,
      )}
    >
      <span className="relative flex h-1.5 w-1.5">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-70" />
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-primary" />
      </span>
      النشاط الحالي
    </span>
  );
}

function StepCard({
  step,
  stationId,
  isCurrent,
  onViewResults,
}: {
  step: JourneyStep;
  stationId?: number;
  isCurrent?: boolean;
  onViewResults: (step: JourneyStep) => void;
}) {
  const navigate = useNavigate();
  const status = step.submission?.status;
  const stepPath = stationId != null
    ? `/journey/stations/${stationId}/steps/${step.id}`
    : `/journey/steps/${step.id}`;
  const isAssessment = ASSESSMENT_TYPES.has(step.type);
  const isAttendance = step.type === 'attendance' || step.type === 'attendance_workshop';
  const facilitatorNote = step.submission?.teacher_note_ar?.trim();
  const canViewResults = isAssessment && !!step.completed_attempt_id
    && (status === 'approved' || status === 'submitted');

  const cardInner = (
    <>
      <StepStatusIcon status={status} isLocked={step.is_locked} isCurrent={isCurrent} />
      <div className="flex-1 min-w-0">
        <div className="font-medium text-sm flex items-center gap-1.5 flex-wrap">
          {isCurrent && <CurrentStepMark />}
          <span className="truncate">{step.title_ar}</span>
          {isAttendance && facilitatorNote && (
            <MessageSquare className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden />
          )}
        </div>
        <div className="text-xs text-muted-foreground pt-2mt-0.5">
          {step.is_primary && ' نشاط رئيسي '}
          {step.submission?.grade_awarded != null && (
            <span className={step.is_primary ? ' · ' : ''}>
              درجتك: {step.submission.grade_awarded}
            </span>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {canViewResults && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-xs gap-1 border-primary/30 text-primary hover:bg-primary/5"
            onClick={(e) => {
              e.stopPropagation();
              onViewResults(step);
            }}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            عرض النتائج
          </Button>
        )}
        {status && (
          <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', STATUS_COLOR[status])}>
            {STATUS_LABEL[status]}
          </span>
        )}
      </div>
    </>
  );

  const card = (
    <button
      id={`journey-step-${step.id}`}
      disabled={step.is_locked}
      onClick={() => navigate(stepPath)}
      className={cn(
        'w-full text-right flex items-center gap-3 rounded-lg border px-4 py-3 transition-colors scroll-mt-28',
        step.is_locked
          ? 'opacity-50 cursor-not-allowed bg-muted/30'
          : 'hover:bg-accent cursor-pointer bg-card',
        status === 'approved' && !isCurrent && 'border-green-200 bg-green-50/50 dark:bg-green-950/20',
        isCurrent && 'journey-step-current ring-1 ring-primary/40 relative overflow-hidden before:absolute before:right-0 before:top-0 before:bottom-0 before:w-1 before:rounded-r-lg before:bg-primary',
        isAttendance && facilitatorNote && !step.is_locked && 'hover:border-primary/30',
      )}
    >
      {cardInner}
    </button>
  );

  if (isAttendance && facilitatorNote) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{card}</TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs text-right p-3" dir="rtl">
          <p className="text-xs font-semibold text-primary mb-1">ملاحظة الميسر</p>
          <p className="text-sm leading-relaxed">{facilitatorNote}</p>
        </TooltipContent>
      </Tooltip>
    );
  }

  return card;
}

function StationCard({
  station,
  currentStepId,
  onViewResults,
}: {
  station: JourneyStation;
  currentStepId?: number;
  onViewResults: (step: JourneyStep) => void;
}) {
  const containsCurrent = station.steps.some((s) => s.id === currentStepId);
  const [expanded, setExpanded] = useState(containsCurrent || !station.is_locked);
  const approvedCount = station.steps.filter((s) => s.submission?.status === 'approved').length;
  const total = station.steps.length;
  const isComplete = isStationComplete(station);

  useEffect(() => {
    if (containsCurrent) setExpanded(true);
  }, [containsCurrent]);

  return (
    <div
      className={cn(
        'rounded-xl border',
        station.is_locked && 'opacity-60',
        isComplete && 'border-green-200 bg-green-50/30 dark:bg-green-950/10',
        containsCurrent && !isComplete && 'border-primary/40 ring-1 ring-primary/20',
      )}
    >
      <button
        className="w-full text-right flex items-center gap-3 p-4 hover:bg-accent/50 rounded-xl transition-colors"
        onClick={() => !station.is_locked && setExpanded((p) => !p)}
      >
        {station.is_locked
          ? <Lock className="h-5 w-5 text-muted-foreground shrink-0" />
          : expanded
            ? <ChevronDown className="h-5 w-5 text-muted-foreground shrink-0" />
            : <ChevronRight className="h-5 w-5 text-muted-foreground shrink-0" />
        }
        <div className="flex-1">
          <div className="font-semibold flex items-center gap-2 flex-wrap">
            {isComplete && <CheckCircle className="h-4 w-4 text-green-600 shrink-0" />}
            <span>{station.title_ar}</span>
            {containsCurrent && !isComplete && <CurrentStepMark />}
            {isComplete && (
              <span className="text-[10px] font-medium text-green-700 bg-green-100 dark:bg-green-950/40 dark:text-green-400 px-2 py-0.5 rounded-full">
                مكتملة
              </span>
            )}
          </div>
          {station.duration_hours && (
            <div className="text-xs text-muted-foreground pt-2">{station.duration_hours} ساعة</div>
          )}
        </div>
        <div className="text-sm text-muted-foreground shrink-0">
          {approvedCount} / {total}
        </div>
      </button>

      {expanded && !station.is_locked && (
        <div className="px-4 pb-4 space-y-2 border-t pt-3">
          {station.steps.map((step) => (
            <StepCard
              key={step.id}
              step={step}
              stationId={station.id}
              isCurrent={step.id === currentStepId}
              onViewResults={onViewResults}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function PhaseCard({
  phase,
  currentStep,
  onViewResults,
}: {
  phase: JourneyPhase;
  currentStep: CurrentStepRef | null;
  onViewResults: (step: JourneyStep) => void;
}) {
  const isCurrentPhase = currentStep?.phaseId === phase.id;
  const [expanded, setExpanded] = useState(isCurrentPhase || phase.order === 2);

  useEffect(() => {
    if (isCurrentPhase) setExpanded(true);
  }, [isCurrentPhase]);

  if (phase.is_external) {
    return (
      <div className="rounded-xl border bg-muted/30 p-4">
        <div className="flex items-center gap-3">
          <CheckCircle className="h-5 w-5 text-green-600 shrink-0" />
          <div>
            <div className="font-semibold">{phase.title_ar}</div>
            <div className="text-xs text-muted-foreground pt-2">مرحلة خارجية — تمت قبل الانضمام للمنصة</div>
          </div>
        </div>
      </div>
    );
  }

  const activities = phase.activities ?? [];
  const stationSteps = phase.stations.flatMap((s) => s.steps);
  const allSteps = [...stationSteps, ...activities];
  const totalSteps = allSteps.length;
  const approvedSteps = allSteps.filter((st) => st.submission?.status === 'approved').length;
  const isComplete = isPhaseComplete(phase);

  return (
    <div className={cn(
      'rounded-xl border bg-card',
      isCurrentPhase && !isComplete && 'border-primary/40 ring-1 ring-primary/20',
      isComplete && 'border-green-200 bg-green-50/30 dark:bg-green-950/10',
    )}>
      <button
        className="w-full text-right flex items-center gap-3 p-4 hover:bg-accent/50 rounded-xl transition-colors"
        onClick={() => setExpanded((p) => !p)}
      >
        {expanded ? <ChevronDown className="h-5 w-5 shrink-0" /> : <ChevronRight className="h-5 w-5 shrink-0" />}
        <div className="flex-1">
          <div className="font-bold text-lg flex items-center gap-2 flex-wrap">
            {isComplete && <CheckCircle className="h-5 w-5 text-green-600 shrink-0" />}
            <span>{phase.title_ar}</span>
            {isCurrentPhase && !isComplete && <CurrentStepMark />}
            {isComplete && (
              <span className="text-[10px] font-medium text-green-700 bg-green-100 dark:bg-green-950/40 dark:text-green-400 px-2 py-0.5 rounded-full">
                مكتملة
              </span>
            )}
          </div>
          {phase.duration_hours && (
            <div className="text-xs text-muted-foreground pt-2">{phase.duration_hours} ساعة إجمالية</div>
          )}
        </div>
        <div className="text-sm font-medium shrink-0">{approvedSteps} / {totalSteps} نشاط</div>
      </button>

      {expanded && (
        <div className="px-4 pb-4 space-y-3 border-t pt-3">
          {phase.stations.map((station) => (
            <StationCard
              key={station.id}
              station={station}
              currentStepId={currentStep?.stepId}
              onViewResults={onViewResults}
            />
          ))}
          {activities.length > 0 && phase.stations.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground px-1">أنشطة المرحلة</p>
              {activities.map((step) => (
                <StepCard
                  key={step.id}
                  step={step}
                  isCurrent={step.id === currentStep?.stepId}
                  onViewResults={onViewResults}
                />
              ))}
            </div>
          )}
          {phase.stations.length === 0 && activities.length > 0 && (
            activities.map((step) => (
              <StepCard
                key={step.id}
                step={step}
                isCurrent={step.id === currentStep?.stepId}
                onViewResults={onViewResults}
              />
            ))
          )}
          {phase.stations.length === 0 && activities.length === 0 && (
            <p className="text-sm text-muted-foreground py-4 text-center">لا توجد محطات أو أنشطة في هذه المرحلة</p>
          )}
        </div>
      )}
    </div>
  );
}

type JourneyView = 'map' | 'roadmap' | 'list';

const VIEW_KEY = 'student_journey_view';

export default function StudentJourneyPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<JourneyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [resultsDialog, setResultsDialog] = useState<{ attemptId: number; title: string } | null>(null);
  // The map is the journey's front door; the list stays one tap away.
  const [view, setView] = useState<JourneyView>(() => (localStorage.getItem(VIEW_KEY) as JourneyView) ?? 'map');

  const changeView = (v: JourneyView) => {
    setView(v);
    localStorage.setItem(VIEW_KEY, v);
  };

  const handleViewResults = (step: JourneyStep) => {
    if (!step.completed_attempt_id) return;
    setResultsDialog({ attemptId: step.completed_attempt_id, title: step.title_ar });
  };

  // Always re-fetch on mount and when the tab regains focus: facilitator
  // approvals (e.g. اللقاء التعريفي) land while the student may still have
  // this page open, and a single mount-only load left them on stale status.
  useEffect(() => {
    let active = true;

    const load = (showSpinner: boolean) => {
      if (showSpinner) setLoading(true);
      studentApi.journey()
        .then((r) => {
          if (!active) return;
          const payload = r.data as JourneyData | { data: JourneyData };
          setData('journey' in (payload as JourneyData) ? (payload as JourneyData) : (payload as { data: JourneyData }).data);
        })
        .catch(() => {
          if (active) toast.error('فشل تحميل الرحلة');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    load(true);

    const onFocus = () => load(false);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') onFocus();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const phases = data?.phases.filter((p) => !p.is_external) ?? [];
  const currentStep = useMemo(() => (data ? findCurrentStep(data.phases) : null), [data]);

  // The guided walkthrough (OnboardingProvider) drives the journey-page tour now —
  // it spotlights `journey-progress` and `journey-views` on this page as part of the
  // continuous, cross-page onboarding.

  // Only the list renders `journey-step-*` anchors, so scrolling to the current
  // step is meaningless (and jumps the page) in the map/roadmap views.
  useEffect(() => {
    if (!currentStep || loading || view !== 'list') return;
    const timer = window.setTimeout(() => {
      document.getElementById(`journey-step-${currentStep.stepId}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [currentStep?.stepId, loading, view]);

  const progress = data?.progress;

  const message = progress && data?.journey
    ? motivationalMessage(
        progress.earned_points,
        progress.total_points,
        data.journey.passport_threshold,
        data.journey.badge_threshold,
      )
    : null;

  // Passport/badge celebrations are no longer gated here by localStorage — the
  // server `celebration_level` gate drives them via useAchievement()/pending (C1),
  // fired from CelebrationHost in StudentLayout (C2). The points bar + motivational
  // line below still read the thresholds directly.
  //
  // The small tier lives here: a facilitator approval only surfaces as a jump in
  // this payload on mount, so this is where newly-approved activities get their burst.
  useActivityCelebration(data, data?.journey?.id ?? undefined);

  return (
    <TooltipProvider delayDuration={200}>
      <StudentLayout title="رحلتي">
        {/* Only the map wants the full width — its artwork is the hero. The roadmap
            is a ~520px track and the list is a column; both read better narrow than
            stranded in a wide, mostly-empty card. */}
        <div
          className={cn(
            'space-y-6 mx-auto',
            view === 'map' ? 'max-w-5xl' : view === 'roadmap' ? 'max-w-6xl' : 'mmax-w-2xl',
          )}
          dir="rtl"
        >
        {data?.journey && data?.has_teacher && (
          <div data-tour="journey-progress" className="rounded-xl border bg-card p-5">
            {/* justify-between puts the title at the start and the nudge at the end —
                under RTL that's the title right, the message left. */}
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h1 className="text-2xl font-bold">{data.journey.title_ar}</h1>
              {message && (
                <p className="shrink-0 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                  {message}
                </p>
              )}
            </div>
            {progress && (
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">التقدم الإجمالي</span>
                  <span className="font-semibold">{progress.earned_points} / {progress.total_points} نقطة</span>
                </div>
                <JourneyPointsBar
                  earned={progress.earned_points}
                  total={progress.total_points}
                  passportThreshold={data.journey.passport_threshold}
                  badgeThreshold={data.journey.badge_threshold}
                />
                <div className="flex items-center justify-between text-xs text-muted-foreground pt-2">
                  <span>{progress.approved_count} نشاط معتمد من {progress.total_steps}</span>
                  <span className="font-medium">{progress.score_percentage}%</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* The title artwork covers the load — the journey opens on its own world. */}
        {loading && (
          <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl border">
            <img
              src="/journey/map/worldmap-title.png"
              alt=""
              aria-hidden
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 grid place-items-center bg-slate-900/45 backdrop-blur-[1px]">
              <p className="rounded-full bg-slate-900/70 px-4 py-1.5 text-sm font-medium text-white">
                جارٍ تحميل رحلتك…
              </p>
            </div>
          </div>
        )}

        {/* Gate: the journey stays locked until a facilitator (ميسّر) is assigned.
            Takes precedence over the journey/no-journey states below. */}
        {!loading && data && !data.has_teacher && (
          <div className="text-center py-20 text-muted-foreground">
            <p>لم يتم تعيين ميسّر لك بعد. انتظر حتى يتم إسناد ميسّر لك، وسنرسل إليك بريداً عند التعيين.</p>
          </div>
        )}

        {!loading && data?.has_teacher && !data?.journey && (
          <div className="text-center py-20 text-muted-foreground">
            <p>لا توجد رحلة نشطة حالياً.</p>
            <p className="text-sm mt-1">تواصل مع الميسر للمزيد من المعلومات.</p>
          </div>
        )}

        {!loading && data?.has_teacher && data?.journey && (
          <>
            <Tabs value={view} onValueChange={(v) => changeView(v as JourneyView)} data-tour="journey-views">
              <TabsList>
                <TabsTrigger value="map" className="gap-1.5">
                  <Map className="h-4 w-4" /> الخريطة
                </TabsTrigger>
                <TabsTrigger value="roadmap" className="gap-1.5">
                  <Route className="h-4 w-4" /> المسار
                </TabsTrigger>
                <TabsTrigger value="list" className="gap-1.5">
                  <ListTree className="h-4 w-4" /> قائمة
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {view === 'map' && (
              <JourneyWorldMap
                phases={data.phases}
                // Only a station with work the student can act on is clickable;
                // opening it drops them onto that station's own next step, which
                // is not always the journey-wide one the list scrolls to.
                onStationClick={(station, stepId) => {
                  // Aliased on import: StepCard below has its own local `stepPath`.
                  if (stepId) navigate(buildStepPath(stepId, station.id));
                  else if (currentStep) navigate(buildStepPath(currentStep.stepId, currentStep.stationId));
                  else changeView('roadmap');
                }}
                onShowList={() => changeView('list')}
              />
            )}

            {view === 'roadmap' && (
              <JourneyFlow
                phases={data.phases}
                // Straight to the activity — same destination as the list cards.
                // JourneyFlow only calls this for steps the student can open.
                onStepClick={(step, ctx) => navigate(buildStepPath(step.id, ctx.station?.id))}
              />
            )}

            {view === 'list' && phases.map((phase) => (
              <PhaseCard key={phase.id} phase={phase} currentStep={currentStep} onViewResults={handleViewResults} />
            ))}
          </>
        )}
        </div>

        <JourneyAssessmentResultsDialog
          open={!!resultsDialog}
          onOpenChange={(open) => !open && setResultsDialog(null)}
          attemptId={resultsDialog?.attemptId ?? null}
          stepTitle={resultsDialog?.title ?? ''}
        />
      </StudentLayout>
    </TooltipProvider>
  );
}
