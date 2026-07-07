import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Save, Users } from 'lucide-react';
import { TeacherLayout } from '@/components/teacher/TeacherLayout';
import { teacherApi } from '@/services/teacherApiService';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface AttendanceStudent {
  student_id: number;
  name: string;
  status: string;
  grade_awarded?: number | null;
}

interface AttendanceData {
  step: { id: number; title_ar: string; grade_upper?: number };
  students: AttendanceStudent[];
}

export default function AttendanceRoster() {
  const { stepId } = useParams<{ stepId: string }>();
  const navigate = useNavigate();
  const [data, setData] = useState<AttendanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [attendance, setAttendance] = useState<Record<number, boolean>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    teacherApi.attendance.get(Number(stepId))
      .then(r => {
        const d = r.data as AttendanceData | { data: AttendanceData };
        const payload = 'step' in (d as AttendanceData) ? d as AttendanceData : (d as { data: AttendanceData }).data;
        setData(payload);
        // Pre-fill from current status
        const init: Record<number, boolean> = {};
        payload.students.forEach(s => { init[s.student_id] = s.status === 'approved'; });
        setAttendance(init);
      })
      .catch(() => toast.error('فشل تحميل كشف الحضور'))
      .finally(() => setLoading(false));
  }, [stepId]);

  const toggle = (studentId: number) =>
    setAttendance(prev => ({ ...prev, [studentId]: !prev[studentId] }));

  const markAll = (present: boolean) => {
    const next: Record<number, boolean> = {};
    data?.students.forEach(s => { next[s.student_id] = present; });
    setAttendance(next);
  };

  const save = async () => {
    if (!data) return;
    setSaving(true);
    try {
      const rows = data.students.map(s => ({
        student_id: s.student_id,
        present: attendance[s.student_id] ?? false,
      }));
      await teacherApi.attendance.save(Number(stepId), rows);
      toast.success('تم حفظ كشف الحضور');
    } catch {
      toast.error('فشل حفظ الحضور');
    } finally {
      setSaving(false);
    }
  };

  const presentCount = Object.values(attendance).filter(Boolean).length;
  const totalCount = data?.students.length ?? 0;

  return (
    <TeacherLayout>
      <div className="max-w-xl mx-auto space-y-5" dir="rtl">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
          <ArrowRight className="h-4 w-4 ml-1" />
          رجوع
        </Button>

        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold flex items-center gap-2">
              <Users className="h-5 w-5" />
              كشف الحضور
            </h1>
            {data?.step && <p className="text-sm text-muted-foreground">{data.step.title_ar}</p>}
          </div>
          <Badge variant="outline" className="text-sm">
            {presentCount} / {totalCount} حاضر
          </Badge>
        </div>

        {loading && <div className="text-center py-20 text-muted-foreground">جارٍ التحميل…</div>}

        {!loading && data && (
          <>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => markAll(true)}>تحديد الكل حاضر</Button>
              <Button size="sm" variant="outline" onClick={() => markAll(false)}>تحديد الكل غائب</Button>
            </div>

            <div className="space-y-2">
              {data.students.map(s => {
                const present = attendance[s.student_id] ?? false;
                return (
                  <button
                    key={s.student_id}
                    onClick={() => toggle(s.student_id)}
                    className={cn(
                      'w-full flex items-center gap-4 rounded-xl border px-5 py-3 text-right transition-colors',
                      present
                        ? 'border-green-300 bg-green-50 dark:bg-green-950/30'
                        : 'border-border bg-card hover:bg-muted/40'
                    )}
                  >
                    <div className={cn(
                      'h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors',
                      present ? 'border-green-600 bg-green-600' : 'border-muted-foreground'
                    )}>
                      {present && <div className="h-2 w-2 rounded-full bg-white" />}
                    </div>
                    <span className="flex-1 font-medium">{s.name}</span>
                    <span className={cn(
                      'text-sm font-medium shrink-0',
                      present ? 'text-green-600' : 'text-muted-foreground'
                    )}>
                      {present ? 'حاضر' : 'غائب'}
                    </span>
                  </button>
                );
              })}
            </div>

            <Button onClick={save} disabled={saving} className="w-full gap-2">
              <Save className="h-4 w-4" />
              {saving ? 'جارٍ الحفظ…' : 'حفظ كشف الحضور'}
            </Button>
          </>
        )}
      </div>
    </TeacherLayout>
  );
}
