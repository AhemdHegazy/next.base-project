import { useCallback, useEffect, useRef, useState, type ElementType } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import { studentApi } from '@/services/studentApiService';
import { StudentLayout } from '@/components/student/StudentLayout';
import { fireRealistic } from '@/lib/confetti';
import { CheckCircle2, ChevronRight, ChevronLeft, Clock, Loader2, Send, ClipboardCheck, AlertTriangle, RotateCcw, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

interface TakeOption   { id: number; text_ar: string; text_en: string }
interface TakeQuestion { id: number; text_ar: string; type: string; points: number; options: TakeOption[] }
interface TakeCategory { id: number; name_ar: string; questions: TakeQuestion[] }
interface AssessmentData {
  attempt_id: number;
  expires_at: string | null;
  saved_answers?: Record<string, number>;
  assessment: { id: number; title_ar: string; categories: TakeCategory[] };
}

function parseSavedAnswers(raw: unknown): Record<number, number> {
  if (!raw || typeof raw !== 'object') return {};
  const map: Record<number, number> = {};
  for (const [qid, oid] of Object.entries(raw as Record<string, number>)) {
    const questionId = Number(qid);
    const optionId = Number(oid);
    if (questionId && optionId) map[questionId] = optionId;
  }
  return map;
}

function mergeAttemptAnswers(
  fromPayload: Record<number, number>,
  fromApi: Record<number, number>,
): Record<number, number> {
  return { ...fromPayload, ...fromApi };
}

export default function AssessmentTakePage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate      = useNavigate();
  const location      = useLocation();

  const [assessmentData, setAssessmentData]   = useState<AssessmentData | null>(null);
  const [loading, setLoading]                 = useState(true);
  const [answers, setAnswers]                 = useState<Record<number, number>>({});
  const [savingQuestion, setSavingQuestion]   = useState<number | null>(null);
  const [errorQuestions, setErrorQuestions]   = useState<Set<number>>(new Set());
  const [catIndex, setCatIndex]               = useState(0);
  const [timeRemaining, setTimeRemaining]     = useState<number | null>(null);
  const [submitDialog, setSubmitDialog]       = useState(false);
  const [submitting, setSubmitting]           = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const idNum    = Number(attemptId);

  const applySavedAnswers = useCallback((saved: Record<number, number>) => {
    if (Object.keys(saved).length) {
      setAnswers((prev) => ({ ...prev, ...saved }));
    }
  }, []);

  const fetchSavedAnswers = useCallback(async () => {
    const r = await studentApi.attempts.get(idNum);
    const d = r.data as {
      saved_answers?: Record<string, number>;
      data?: { saved_answers?: Record<string, number> };
    };
    return parseSavedAnswers(d?.data?.saved_answers ?? d?.saved_answers);
  }, [idNum]);

  // ─── Load attempt data ────────────────────────────────────────────────────
  useEffect(() => {
    const stateData = (location.state as { assessmentData?: AssessmentData } | null)?.assessmentData;

    const initTimer = (data: AssessmentData) => {
      if (data.expires_at) {
        const key      = `assessment_expiry_${data.attempt_id}`;
        const stored   = localStorage.getItem(key);
        if (!stored) localStorage.setItem(key, data.expires_at);
        const expiry    = new Date(stored ?? data.expires_at).getTime();
        const remaining = Math.floor((expiry - Date.now()) / 1000);
        setTimeRemaining(remaining > 0 ? remaining : 0);
      }
    };

    const load = async () => {
      try {
        if (stateData) {
          setAssessmentData(stateData);
          initTimer(stateData);
          applySavedAnswers(parseSavedAnswers(stateData.saved_answers));
          const fromApi = await fetchSavedAnswers();
          applySavedAnswers(fromApi);
        } else {
          const r = await studentApi.attempts.take(idNum);
          const payload = r.data as AssessmentData | { data: AssessmentData };
          const data = 'attempt_id' in (payload as AssessmentData)
            ? payload as AssessmentData
            : (payload as { data: AssessmentData }).data;
          setAssessmentData(data);
          initTimer(data);
          const fromPayload = parseSavedAnswers(data.saved_answers);
          const fromApi = await fetchSavedAnswers();
          applySavedAnswers(mergeAttemptAnswers(fromPayload, fromApi));
        }
      } catch {
        toast.error('فشل تحميل القياس');
        navigate('/journey', { replace: true });
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [idNum, location.state, navigate, applySavedAnswers, fetchSavedAnswers]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setErrorQuestions(new Set());
  }, [catIndex]);

  // Answering the final question scrolls back to the top and offers submission.
  // null = answers not hydrated yet; an attempt resumed already-complete is treated
  // as prompted, so the dialog only ever fires on the student's own last answer,
  // and never re-fires after they dismiss it.
  const autoPromptedRef = useRef<boolean | null>(null);
  useEffect(() => {
    if (loading || !assessmentData) return;

    const cats = assessmentData.assessment.categories;
    const total = cats.reduce((s, c) => s + c.questions.length, 0);
    const answered = cats.reduce(
      (s, c) => s + c.questions.filter((q) => answers[q.id] > 0).length,
      0,
    );
    const complete = total > 0 && answered >= total;

    if (autoPromptedRef.current === null) {
      autoPromptedRef.current = complete;
      return;
    }

    // Answers are set optimistically, so wait for the last one to finish saving —
    // otherwise the student could submit before it reaches the server.
    if (complete && !autoPromptedRef.current && savingQuestion === null) {
      autoPromptedRef.current = true;
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setSubmitDialog(true);
    }
  }, [answers, assessmentData, loading, savingQuestion]);

  // ─── Timer ───────────────────────────────────────────────────────────────
  useEffect(() => {
    if (timeRemaining === null) return;
    if (timeRemaining <= 0) {
      handleAutoSubmit();
      return;
    }
    timerRef.current = setInterval(() => {
      setTimeRemaining((t) => {
        if (t === null || t <= 1) return 0;
        return t - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [timeRemaining === null ? 'null' : 'set']); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (timeRemaining === 0) handleAutoSubmit();
  }, [timeRemaining]); // eslint-disable-line react-hooks/exhaustive-deps

  const navigateAfterSubmit = useCallback(async () => {
    const journeyStepId = (location.state as { stepId?: number } | null)?.stepId;
    const payload = (await studentApi.attempts.submit(idNum)).data as {
      journey_step?: { step_id: number };
    };

    // The small tier for an auto step: fire at the completion moment. The confetti
    // canvas lives on document.body, so it outlives this navigation and lands on the
    // destination screen. Any passport/badge this assessment issued fires separately
    // from the destination's CelebrationHost, gated once by the server.
    void fireRealistic();

    const fromJourney = journeyStepId || !!payload?.journey_step;
    if (fromJourney) {
      toast.success('تم تسليم القياس بنجاح');
      navigate('/journey', { replace: true });
    } else {
      navigate(`/assessment/${idNum}/results`, { replace: true });
    }
  }, [idNum, navigate, location.state]);

  const handleAutoSubmit = useCallback(async () => {
    if (timerRef.current) clearInterval(timerRef.current);
    try {
      await navigateAfterSubmit();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'فشل تسليم القياس');
      navigate('/journey', { replace: true });
    }
  }, [navigateAfterSubmit, navigate]);

  // ─── Answer saving ────────────────────────────────────────────────────────
  const selectOption = async (questionId: number, optionId: number) => {
    setAnswers((prev) => ({ ...prev, [questionId]: optionId }));
    setErrorQuestions((prev) => {
      if (!prev.has(questionId)) return prev;
      const next = new Set(prev);
      next.delete(questionId);
      return next;
    });
    setSavingQuestion(questionId);
    try {
      await studentApi.attempts.answer(idNum, { question_id: questionId, option_id: optionId });
    } catch {
      toast.error('فشل حفظ الإجابة — حاول مرة أخرى');
    } finally {
      setSavingQuestion(null);
    }
  };

  // ─── Submit ───────────────────────────────────────────────────────────────
  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      await navigateAfterSubmit();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'فشل تسليم القياس');
    } finally {
      setSubmitting(false);
      setSubmitDialog(false);
    }
  };

  if (loading || !assessmentData) {
    return (
      <StudentLayout title="القياس" flush>
        <div className="flex items-center justify-center py-32">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
        </div>
      </StudentLayout>
    );
  }

  const { assessment } = assessmentData;
  const categories      = assessment.categories;
  const currentCat      = categories[catIndex];

  const totalQ    = categories.reduce((s, c) => s + c.questions.length, 0);
  const answeredQ = categories.reduce(
    (s, c) => s + c.questions.filter((q) => answers[q.id] > 0).length,
    0,
  );
  const canSubmit = categories.every((c) =>
    c.questions.every((q) => answers[q.id] > 0),
  );

  const catAnsweredCount = currentCat
    ? currentCat.questions.filter((q) => answers[q.id] > 0).length
    : 0;

  const goCategory = (ci: number) => setCatIndex(ci);

  const scrollToQuestion = (questionId: number) => {
    document.getElementById(`question-${questionId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const goNext = () => {
    const unanswered = currentCat
      ? currentCat.questions.filter((q) => !(answers[q.id] > 0))
      : [];
    if (unanswered.length > 0) {
      const firstId = unanswered[0].id;
      setErrorQuestions(new Set(unanswered.map((q) => q.id)));
      // Wait for the error hints to lay out before scrolling, otherwise
      // scrollIntoView measures the stale position and the smooth scroll janks.
      requestAnimationFrame(() => requestAnimationFrame(() => scrollToQuestion(firstId)));
      toast.error('يرجى الإجابة على جميع الأسئلة في هذا القسم قبل المتابعة');
      return;
    }
    if (catIndex < categories.length - 1) setCatIndex(catIndex + 1);
  };

  const goPrev = () => {
    if (catIndex > 0) setCatIndex(catIndex - 1);
  };

  return (
    <StudentLayout title={assessment.title_ar} hideTitle flush>
      <div className="flex flex-col min-h-[calc(100vh-4rem)]">
        {/* Assessment toolbar */}
        <div className="sticky top-16 z-20 bg-background/95 backdrop-blur-sm border-b border-border px-4 lg:px-6">
          <div className="mmax-w-5xl mx-auto py-3 flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-foreground truncate">{assessment.title_ar}</h2>
            <div className="flex items-center gap-3 shrink-0">
              <span className="text-xs text-muted-foreground pt-2">
                {answeredQ} / {totalQ} إجابة
              </span>
              {timeRemaining !== null && <TimerBadge seconds={timeRemaining} />}
              <Button
                size="sm"
                disabled={!canSubmit || submitting}
                onClick={() => setSubmitDialog(true)}
                className="gap-1"
              >
                <Send className="h-3.5 w-3.5" />
                تسليم
              </Button>
            </div>
          </div>
          <Progress value={(answeredQ / (totalQ || 1)) * 100} className="h-1 rounded-none" />
        </div>

        <div className="flex-1 px-4 lg:px-6 py-4">
          <div className="mmax-w-5xl mx-auto space-y-4">
            {/* Category tabs at top */}
            <Tabs
              value={String(catIndex)}
              onValueChange={(v) => goCategory(Number(v))}
              dir="rtl"
            >
              <TabsList className="w-full h-auto flex flex-wrap justify-start gap-1 bg-muted/50 p-1">
                {categories.map((cat, ci) => {
                  const catAnswered = cat.questions.filter((q) => answers[q.id] > 0).length;
                  const complete = catAnswered === cat.questions.length;
                  return (
                    <TabsTrigger
                      key={cat.id}
                      value={String(ci)}
                      className={cn(
                        'text-xs sm:text-sm px-3 py-2 gap-1.5 data-[state=active]:bg-background',
                        complete && 'text-green-700 dark:text-green-400',
                      )}
                    >
                      {complete && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                      <span className="truncate max-w-[8rem] sm:max-w-none">{cat.name_ar}</span>
                      <span className="text-[10px] opacity-70">({catAnswered}/{cat.questions.length})</span>
                    </TabsTrigger>
                  );
                })}
              </TabsList>
            </Tabs>

            {/* Question jump chips for active category */}
            <div className="flex flex-wrap gap-1.5 justify-center sm:justify-start">
              {currentCat?.questions.map((q, qi) => {
                const answered = answers[q.id] > 0;
                const hasError = errorQuestions.has(q.id);
                return (
                  <button
                    key={q.id}
                    onClick={() => scrollToQuestion(q.id)}
                    className={cn(
                      'h-8 min-w-8 px-2 rounded-lg text-xs font-medium transition-colors',
                      answered
                        ? 'bg-green-500/15 text-green-700 dark:text-green-400 border border-green-500/30'
                        : hasError
                        ? 'bg-destructive/10 text-destructive border border-destructive/40'
                        : 'bg-muted text-muted-foreground hover:bg-muted/80 border border-transparent',
                    )}
                  >
                    {answered ? '✓' : qi + 1}
                  </button>
                );
              })}
            </div>

            {/* All questions in category */}
            {currentCat && (
              <div className="space-y-8 pt-2">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Badge variant="outline" className="text-xs">{currentCat.name_ar}</Badge>
                  <span>
                    {catAnsweredCount} / {currentCat.questions.length} إجابة
                    {' · '}
                    قسم {catIndex + 1} من {categories.length}
                  </span>
                  {savingQuestion !== null && (
                    <span className="flex items-center gap-1 mr-auto text-xs">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      جارٍ الحفظ…
                    </span>
                  )}
                </div>

                {currentCat.questions.map((question, qi) => {
                  const hasError = errorQuestions.has(question.id);
                  return (
                  <section
                    key={question.id}
                    id={`question-${question.id}`}
                    className="scroll-mt-36 space-y-4"
                  >
                    <div
                      className={cn(
                        'bg-card rounded-xl border p-5 shadow-sm transition-colors',
                        hasError
                          ? 'border-destructive ring-1 ring-destructive/40'
                          : 'border-border',
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <span className={cn(
                          'text-xs font-semibold shrink-0 mt-0.5',
                          hasError ? 'text-destructive' : 'text-muted-foreground',
                        )}>
                          {qi + 1}.
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-base font-medium text-foreground leading-relaxed text-right">
                            {question.text_ar}
                          </p>
                          {hasError && (
                            <p className="mt-1.5 text-xs text-destructive text-right">
                              هذا السؤال مطلوب — يرجى اختيار إجابة
                            </p>
                          )}
                        </div>
                        {answers[question.id] > 0 && savingQuestion !== question.id && (
                          <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400 shrink-0" />
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-5 gap-2 sm:gap-3">
                      {question.options.map((opt) => {
                        const selected = answers[question.id] === opt.id;
                        return (
                          <button
                            key={opt.id}
                            onClick={() => selectOption(question.id, opt.id)}
                            disabled={savingQuestion === question.id}
                            className={cn(
                              'flex items-center justify-center gap-1.5 px-2 py-2.5 rounded-xl border-2 transition-all duration-150',
                              selected
                                ? 'border-primary bg-primary/5 shadow-sm'
                                : 'border-border bg-card hover:border-primary/50 hover:bg-muted/30',
                            )}
                          >
                            <span className={cn(
                              'h-4 w-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center transition-all',
                              selected ? 'border-primary bg-primary' : 'border-muted-foreground/30',
                            )}>
                              {selected && <CheckCircle2 className="h-2.5 w-2.5 text-primary-foreground" />}
                            </span>
                            <span className="text-xs sm:text-sm leading-snug">{opt.text_ar}</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                  );
                })}

                <div className="grid grid-cols-3 items-center gap-2 pt-2 sticky bottom-4 bg-background/90 backdrop-blur-sm rounded-xl p-3 border border-border shadow-sm">
                  <div className="justify-self-start">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={goPrev}
                      disabled={catIndex === 0}
                      className="gap-1"
                    >
                      <ChevronRight className="h-4 w-4" />
                      القسم السابق
                    </Button>
                  </div>
                  {/* Always centered between prev/next so submit stays reachable
                      while reviewing mid-assessment, not only on the last section. */}
                  <div className="justify-self-center">
                    <Button
                      size="sm"
                      disabled={!canSubmit || submitting}
                      onClick={() => setSubmitDialog(true)}
                      className="gap-1"
                    >
                      <Send className="h-4 w-4" />
                      تسليم القياس
                    </Button>
                  </div>
                  <div className="justify-self-end">
                    {catIndex < categories.length - 1 ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={goNext}
                        className="gap-1"
                      >
                        القسم التالي
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <SubmitAssessmentDialog
        open={submitDialog}
        onOpenChange={setSubmitDialog}
        title={assessment.title_ar}
        answeredQ={answeredQ}
        totalQ={totalQ}
        sectionsComplete={categories.filter((c) => c.questions.every((q) => answers[q.id] > 0)).length}
        sectionsTotal={categories.length}
        submitting={submitting}
        onSubmit={handleSubmit}
      />
    </StudentLayout>
  );
}

function SubmitAssessmentDialog({
  open,
  onOpenChange,
  title,
  answeredQ,
  totalQ,
  sectionsComplete,
  sectionsTotal,
  submitting,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  answeredQ: number;
  totalQ: number;
  sectionsComplete: number;
  sectionsTotal: number;
  submitting: boolean;
  onSubmit: () => void;
}) {
  const isComplete = answeredQ >= totalQ;
  const progressPct = totalQ > 0 ? Math.round((answeredQ / totalQ) * 100) : 0;
  const remaining = totalQ - answeredQ;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        dir="rtl"
        className="max-w-md p-0 gap-0 overflow-hidden rounded-2xl border-border/60 shadow-2xl"
      >
        {/* Hero band — finish-line moment */}
        <div className="relative overflow-hidden bg-gradient-to-bl from-primary/15 via-primary/5 to-background px-6 pt-8 pb-6 text-center">
          <div
            aria-hidden
            className="pointer-events-none absolute -left-8 -top-8 h-32 w-32 rounded-full bg-primary/10 blur-2xl"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -bottom-6 -right-6 h-24 w-24 rounded-full bg-primary/15 blur-xl"
          />

          <div className="relative mx-auto mb-4 flex h-[4.5rem] w-[4.5rem] items-center justify-center">
            <span className="absolute inset-0 rounded-full border-2 border-primary/20 animate-pulse" />
            <span className="absolute inset-2 rounded-full border border-primary/30" />
            <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/25">
              {isComplete ? (
                <Sparkles className="h-6 w-6" aria-hidden />
              ) : (
                <ClipboardCheck className="h-6 w-6" aria-hidden />
              )}
            </span>
          </div>

          <AlertDialogHeader className="space-y-1.5 text-center sm:text-center">
            <AlertDialogTitle className="text-xl font-bold tracking-tight">
              {isComplete ? 'جاهز للتسليم؟' : 'تسليم القياس'}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm leading-relaxed text-muted-foreground">
              {isComplete
                ? 'أكملت جميع الأسئلة. بعد التسليم ستظهر نتائجك ولا يمكن تعديل الإجابات.'
                : 'لا يمكن التراجع عن التسليم. راجع إجاباتك قبل المتابعة.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
        </div>

        {/* Stats + context */}
        <div className="space-y-4 px-6 py-5">
          <p className="text-center text-xs font-medium text-muted-foreground truncate">{title}</p>

          <div className="grid grid-cols-3 gap-2">
            <StatPill
              icon={CheckCircle2}
              label="الإجابات"
              value={`${answeredQ}/${totalQ}`}
              highlight={isComplete}
            />
            <StatPill
              icon={ClipboardCheck}
              label="الأقسام"
              value={`${sectionsComplete}/${sectionsTotal}`}
              highlight={sectionsComplete === sectionsTotal}
            />
            <StatPill
              icon={Clock}
              label="الإكمال"
              value={`${progressPct}%`}
              highlight={isComplete}
            />
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>تقدم الإجابات</span>
              <span className="font-medium tabular-nums">{progressPct}%</span>
            </div>
            <Progress value={progressPct} className="h-2" />
          </div>

          {!isComplete && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/8 px-3.5 py-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/15">
                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden />
              </span>
              <div className="text-right text-sm leading-relaxed">
                <p className="font-medium text-amber-800 dark:text-amber-300">
                  {remaining} {remaining === 1 ? 'سؤال' : 'أسئلة'} بدون إجابة
                </p>
                <p className="mt-0.5 text-xs text-amber-700/80 dark:text-amber-400/80">
                  يمكنك التسليم الآن، لكن يُفضّل إكمال جميع الأسئلة للحصول على نتيجة دقيقة.
                </p>
              </div>
            </div>
          )}

          {isComplete && (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2.5 text-sm text-primary">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
              <span className="font-medium">جميع الأسئلة مُجابة — أحسنت!</span>
            </div>
          )}
        </div>

        {/* Actions */}
        <AlertDialogFooter className="flex-col gap-2 border-t border-border/60 bg-muted/30 px-6 py-4 sm:flex-col">
          <AlertDialogAction
            onClick={onSubmit}
            disabled={submitting}
            className={cn(
              'w-full h-11 gap-2 text-sm font-semibold shadow-md transition-all',
              isComplete
                ? 'bg-primary hover:bg-primary/90 text-primary-foreground shadow-primary/20'
                : 'bg-amber-600 hover:bg-amber-600/90 text-white shadow-amber-600/20',
            )}
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Send className="h-4 w-4" aria-hidden />
            )}
            تسليم نهائي
          </AlertDialogAction>
          <AlertDialogCancel className="w-full h-11 gap-2 mt-0 border-border/80 bg-background hover:bg-muted text-sm font-medium">
            <RotateCcw className="h-4 w-4" aria-hidden />
            مراجعة الإجابات
          </AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function StatPill({
  icon: Icon,
  label,
  value,
  highlight,
}: {
  icon: ElementType<{ className?: string }>;
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-center transition-colors',
        highlight
          ? 'border-primary/25 bg-primary/5'
          : 'border-border/60 bg-card',
      )}
    >
      <Icon
        className={cn('h-4 w-4', highlight ? 'text-primary' : 'text-muted-foreground')}
        aria-hidden
      />
      <span className={cn('text-sm font-bold tabular-nums', highlight && 'text-primary')}>
        {value}
      </span>
      <span className="text-[10px] text-muted-foreground leading-none">{label}</span>
    </div>
  );
}

function TimerBadge({ seconds }: { seconds: number }) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const display = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const isWarning  = seconds <= 300 && seconds > 60;
  const isCritical = seconds <= 60;

  return (
    <Badge
      className={cn(
        'gap-1 font-mono text-xs',
        isCritical
          ? 'bg-destructive text-destructive-foreground animate-pulse'
          : isWarning
          ? 'bg-amber-500 text-white'
          : 'bg-muted text-muted-foreground',
      )}
    >
      <Clock className="h-3 w-3" />
      {display}
    </Badge>
  );
}
