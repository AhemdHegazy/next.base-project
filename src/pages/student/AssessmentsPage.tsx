import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { StudentLayout } from '@/components/student/StudentLayout';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { ClipboardList, Clock, CheckCircle2, Loader2, PlayCircle } from 'lucide-react';

interface AttemptInfo {
  id: number;
  status: 'in_progress' | 'completed' | 'abandoned';
  total_score_percentage: number | null;
  passed: boolean | null;
  level: { id: number; name_ar: string; name_en: string; color: string } | null;
}

interface AssessmentCard {
  assign_id: number;
  id: number;
  title_ar: string;
  title_en: string;
  description_ar: string | null;
  description_en: string | null;
  duration_minutes: number | null;
  pass_score: number;
  latest_attempt: AttemptInfo | null;
}

export default function AssessmentsPage() {
  const navigate = useNavigate();
  const [assessments, setAssessments] = useState<AssessmentCard[]>([]);
  const [loading, setLoading]         = useState(true);
  const [starting, setStarting]       = useState<number | null>(null);
  const [confirmItem, setConfirmItem] = useState<AssessmentCard | null>(null);

  useEffect(() => {
    studentApi.assessments.list()
      .then((r) => {
        const payload = r.data as { data?: AssessmentCard[] } | AssessmentCard[];
        setAssessments(Array.isArray(payload) ? payload : (payload as any).data ?? []);
      })
      .catch(() => toast.error('فشل تحميل الاختبارات'))
      .finally(() => setLoading(false));
  }, []);

  const handleStart = async (assessment: AssessmentCard) => {
    setStarting(assessment.id);
    try {
      const r    = await studentApi.attempts.start(assessment.id);
      const raw  = r.data as { data?: Record<string, unknown> } & Record<string, unknown>;
      const data = raw.data ?? raw;
      const attemptId = (data as { attempt_id?: number }).attempt_id;
      if (attemptId) {
        navigate(`/assessment/${attemptId}/take`, { state: { assessmentData: data } });
      }
    } catch {
      toast.error('فشل بدء الاختبار');
    } finally {
      setStarting(null);
      setConfirmItem(null);
    }
  };

  const handleResume = (attempt: AttemptInfo) => {
    navigate(`/assessment/${attempt.id}/take`);
  };

  const handleViewResults = (attempt: AttemptInfo) => {
    navigate(`/assessment/${attempt.id}/results`);
  };

  return (
    <StudentLayout title="الاختبارات">
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : assessments.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
          <ClipboardList className="h-16 w-16 text-muted-foreground/40" />
          <p className="text-lg text-muted-foreground">لا توجد اختبارات متاحة لك حالياً</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {assessments.map((a) => (
            <AssessmentCard
              key={a.id}
              assessment={a}
              starting={starting === a.id}
              onStart={() => setConfirmItem(a)}
              onResume={() => a.latest_attempt && handleResume(a.latest_attempt)}
              onViewResults={() => a.latest_attempt && handleViewResults(a.latest_attempt)}
            />
          ))}
        </div>
      )}

      {/* Confirm start dialog */}
      <AlertDialog open={!!confirmItem} onOpenChange={(o) => !o && setConfirmItem(null)}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>بدء الاختبار</AlertDialogTitle>
            <AlertDialogDescription className="text-right space-y-1">
              <span className="block font-medium text-foreground">{confirmItem?.title_ar}</span>
              {confirmItem?.duration_minutes ? (
                <span className="block">المدة: {confirmItem.duration_minutes} دقيقة</span>
              ) : (
                <span className="block">بدون حد زمني</span>
              )}
              <span className="block">درجة النجاح: {confirmItem?.pass_score}%</span>
              <span className="block text-amber-600 dark:text-amber-400 text-sm mt-2">
                بمجرد البدء لا يمكن إلغاء الاختبار.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row-reverse gap-2">
            <AlertDialogAction
              onClick={() => confirmItem && handleStart(confirmItem)}
              disabled={starting !== null}
            >
              {starting !== null ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : null}
              ابدأ الآن
            </AlertDialogAction>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </StudentLayout>
  );
}

function AssessmentCard({
  assessment,
  starting,
  onStart,
  onResume,
  onViewResults,
}: {
  assessment: AssessmentCard;
  starting: boolean;
  onStart: () => void;
  onResume: () => void;
  onViewResults: () => void;
}) {
  const attempt = assessment.latest_attempt;
  const status  = attempt?.status ?? null;

  return (
    <Card className="flex flex-col h-full hover:shadow-md transition-shadow border-border/60">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base text-right leading-snug line-clamp-2 flex-1">
            {assessment.title_ar}
          </CardTitle>
          <StatusBadge status={status} score={attempt?.total_score_percentage} level={attempt?.level} />
        </div>
        {assessment.description_ar && (
          <CardDescription className="text-right line-clamp-2 mt-1">
            {assessment.description_ar}
          </CardDescription>
        )}
      </CardHeader>

      <CardContent className="flex flex-col gap-3 flex-1">
        {/* Meta badges */}
        <div className="flex flex-wrap gap-2 justify-end">
          <Badge variant="outline" className="text-xs gap-1">
            <Clock className="h-3 w-3" />
            {assessment.duration_minutes ? `${assessment.duration_minutes} دقيقة` : 'غير محدود'}
          </Badge>
          <Badge variant="outline" className="text-xs">
            {assessment.pass_score}% للنجاح
          </Badge>
        </div>

        {/* CTA */}
        <div className="mt-auto pt-2">
          {status === 'in_progress' && (
            <Button className="w-full" variant="default" onClick={onResume}>
              <PlayCircle className="h-4 w-4 ml-2" />
              استمر في الاختبار
            </Button>
          )}
          {status === 'completed' && (
            <Button className="w-full" variant="outline" onClick={onViewResults}>
              <CheckCircle2 className="h-4 w-4 ml-2 text-green-500" />
              عرض النتائج
            </Button>
          )}
          {(status === null || status === 'abandoned') && (
            <Button className="w-full" onClick={onStart} disabled={starting}>
              {starting ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : null}
              ابدأ الاختبار
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function StatusBadge({
  status,
  score,
  level,
}: {
  status: string | null;
  score: number | null | undefined;
  level: { name_ar: string; color: string } | null | undefined;
}) {
  if (status === 'in_progress') {
    return <Badge className="bg-amber-500 text-white shrink-0 text-xs">قيد التقدم</Badge>;
  }
  if (status === 'completed') {
    return (
      <div className="flex flex-col items-end gap-1 shrink-0">
        <Badge className="text-white text-xs" style={{ backgroundColor: level?.color ?? '#22c55e' }}>
          {level?.name_ar ?? 'مكتمل'}
        </Badge>
        {score !== null && score !== undefined && (
          <span className="text-xs text-muted-foreground">{score}%</span>
        )}
      </div>
    );
  }
  return <Badge variant="secondary" className="text-xs shrink-0">جديد</Badge>;
}
