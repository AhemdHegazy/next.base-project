import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowRight, User, School, MapPin, ClipboardList, MessageCircle } from 'lucide-react';
import { TeacherLayout } from '@/components/teacher/TeacherLayout';
import { teacherApi } from '@/services/teacherApiService';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { PassportBadge, type PassportSummary } from '@/components/shared/PassportBadge';

interface Activity {
  id: number;
  title_ar: string;
  station: number;
  type: string;
}

interface Grade {
  id: number;
  score: number;
  notes: string | null;
  activity: Activity;
}

interface StudentDetail {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  completion_percent?: number;
  school?: { name_ar?: string; name_en?: string };
  area?: { name_ar?: string };
  department?: { name_ar?: string };
  grades?: Grade[];
  passport?: PassportSummary | null;
}

function scoreColor(score: number) {
  if (score >= 10) return 'bg-emerald-500/10 text-emerald-600 border-emerald-200';
  if (score >= 9)  return 'bg-amber-500/10 text-amber-600 border-amber-200';
  return 'bg-orange-500/10 text-orange-600 border-orange-200';
}

export default function TeacherStudentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [student, setStudent] = useState<StudentDetail | null>(null);
  const [grades, setGrades]   = useState<Grade[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    const studentId = Number(id);

    Promise.all([
      teacherApi.students.show(studentId),
      teacherApi.students.grades(studentId),
    ])
      .then(([sRes, gRes]) => {
        const sRaw = sRes.data as { data?: StudentDetail } | StudentDetail;
        setStudent(('data' in sRaw && sRaw.data) ? sRaw.data : sRaw as StudentDetail);

        const gRaw = gRes.data as { data?: Grade[] } | Grade[];
        setGrades(('data' in gRaw && gRaw.data) ? gRaw.data : gRaw as Grade[]);
      })
      .catch((err: { status?: number }) => {
        if (err?.status === 403) {
          toast.error('هذا الطالب غير مخصص لك');
          navigate('/teacher/students');
        } else {
          toast.error('تعذّر تحميل بيانات الطالب');
        }
      })
      .finally(() => setLoading(false));
  }, [id, navigate]);

  const gradesByStation = [1, 2, 3].map((st) => ({
    station: st,
    grades: grades.filter((g) => g.activity?.station === st),
  }));

  const completion = student?.completion_percent
    ?? (grades.length > 0 ? Math.round((grades.length / Math.max(grades.length, 1)) * 100) : 0);

  return (
    <TeacherLayout title="بيانات الطالب">
      <div dir="rtl" className="space-y-6">

        {/* Back button */}
        <Button variant="ghost" size="sm" onClick={() => navigate('/teacher/students')} className="gap-2">
          <ArrowRight className="h-4 w-4" />
          العودة إلى قائمة الطلاب
        </Button>

        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-32 w-full rounded-xl" />
            <Skeleton className="h-48 w-full rounded-xl" />
          </div>
        ) : student ? (
          <>
            {/* Student info card */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-start gap-4">
                  <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                    <User className="h-7 w-7 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <CardTitle className="text-xl">{student.name}</CardTitle>
                    <p className="text-sm text-muted-foreground mt-0.5">{student.email}</p>
                    {student.phone && (
                      <p className="text-sm text-muted-foreground" dir="ltr">{student.phone}</p>
                    )}
                    {student.passport?.has_passport && (
                      <div className="mt-2">
                        <PassportBadge passport={student.passport} size="lg" studentName={student.name} />
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => navigate(`/teacher/messages?student=${student.id}`)}
                      className="gap-1.5"
                    >
                      <MessageCircle className="h-4 w-4" />
                      مراسلة
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => navigate(`/teacher/journey?student=${student.id}`)}
                      className="gap-1.5"
                    >
                      <ClipboardList className="h-4 w-4" />
                      تقييم
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-3">
                {student.school && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <School className="h-4 w-4 shrink-0" />
                    <span>{student.school.name_ar ?? student.school.name_en ?? '—'}</span>
                  </div>
                )}
                {(student.area || student.department) && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <MapPin className="h-4 w-4 shrink-0" />
                    <span>
                      {[student.area?.name_ar, student.department?.name_ar].filter(Boolean).join(' — ')}
                    </span>
                  </div>
                )}

                {/* Progress bar */}
                <div className="pt-2">
                  <div className="flex items-center justify-between text-xs text-muted-foreground pt-2mb-1.5">
                    <span>نسبة إكمال الرحلة</span>
                    <span>{completion}%</span>
                  </div>
                  <div className="h-2 bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full transition-all"
                      style={{ width: `${completion}%` }}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Grades by station */}
            <div className="space-y-4">
              {gradesByStation.map(({ station, grades: stGrades }) => (
                <Card key={station}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base flex items-center gap-2">
                      <span className="w-7 h-7 rounded-full bg-primary/10 text-primary flex items-center justify-center text-sm font-bold shrink-0">
                        {station}
                      </span>
                      المحطة {station}
                      <Badge variant="outline" className="mr-auto text-xs font-normal">
                        {stGrades.length} تقييم
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {stGrades.length === 0 ? (
                      <p className="text-sm text-muted-foreground py-2">لا توجد تقييمات بعد</p>
                    ) : (
                      <div className="space-y-2">
                        {stGrades.map((g) => (
                          <div
                            key={g.id}
                            className="flex items-center justify-between py-2 border-b border-border last:border-0"
                          >
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium truncate">{g.activity.title_ar}</p>
                              {g.notes && (
                                <p className="text-xs text-muted-foreground pt-2mt-0.5 truncate">{g.notes}</p>
                              )}
                            </div>
                            <Badge
                              variant="outline"
                              className={`mr-3 shrink-0 font-bold ${scoreColor(g.score)}`}
                            >
                              {g.score}/10
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </>
        ) : (
          <p className="text-center text-muted-foreground py-16">لم يتم العثور على الطالب</p>
        )}
      </div>
    </TeacherLayout>
  );
}
