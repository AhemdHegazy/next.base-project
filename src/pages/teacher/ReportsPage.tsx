import { useEffect, useState } from 'react';
import { TeacherLayout } from '@/components/teacher/TeacherLayout';
import { teacherApi } from '@/services/teacherApiService';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface StudentReport {
  id: number;
  name: string;
  completion_percent: number;
  grades: { activity_id: number; activity_title: string; score: number }[];
}

interface ReportPayload {
  students?: StudentReport[];
  avg_grade?: number | null;
}

export default function TeacherReportsPage() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<ReportPayload>({});

  useEffect(() => {
    teacherApi.reports.list()
      .then((r) => {
        const payload = r.data as { data?: ReportPayload } | ReportPayload;
        setData(
          payload && typeof payload === 'object' && 'data' in payload && payload.data
            ? payload.data
            : (payload as ReportPayload),
        );
      })
      .catch((e) => console.error(e))
      .finally(() => setLoading(false));
  }, []);

  const students = data.students ?? [];
  const avgGrade = data.avg_grade;

  return (
    <TeacherLayout title="التقارير">
      <div className="space-y-6">
        {avgGrade != null && (
          <div className="text-sm text-muted-foreground" dir="rtl">
            متوسط الدرجات: <span className="font-semibold text-foreground">{Number(avgGrade).toFixed(1)}</span>
          </div>
        )}

        {loading ? (
          <p className="py-12 text-center text-muted-foreground">جارٍ التحميل...</p>
        ) : students.length === 0 ? (
          <p className="py-12 text-center text-muted-foreground">لا توجد بيانات</p>
        ) : (
          <div className="space-y-4">
            {students.map((student) => (
              <Card key={student.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between" dir="rtl">
                    <CardTitle className="text-base">{student.name}</CardTitle>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <div className="w-24 h-2 bg-muted rounded-full overflow-hidden">
                        <div className="h-full bg-primary rounded-full"
                          style={{ width: `${student.completion_percent}%` }} />
                      </div>
                      {student.completion_percent}%
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {student.grades.map((g) => (
                      <div key={g.activity_id} className="flex items-center gap-1 text-xs bg-muted rounded px-2 py-1">
                        <span className="text-muted-foreground">{g.activity_title}</span>
                        <Badge variant="outline" className="text-xs">{g.score}</Badge>
                      </div>
                    ))}
                    {student.grades.length === 0 && (
                      <span className="text-xs text-muted-foreground">لم يتم التقييم بعد</span>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </TeacherLayout>
  );
}
