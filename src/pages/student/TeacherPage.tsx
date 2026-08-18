import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mail, MapPin, MessageCircle, School } from 'lucide-react';
import { StudentLayout } from '@/components/student/StudentLayout';
import { studentApi } from '@/services/studentApiService';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface Teacher {
  id: number;
  name: string;
  email: string;
  area?: { name_ar?: string; name_en?: string };
  school?: { name_ar?: string; name_en?: string };
}

export default function StudentTeacherPage() {
  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    studentApi.teacher()
      .then((r) => {
        const payload = r.data as { data?: Teacher | null } | Teacher | null;
        if (payload && typeof payload === 'object' && 'data' in payload) {
          setTeacher((payload.data ?? null) as Teacher | null);
        } else {
          setTeacher(payload as Teacher | null);
        }
      })
      .catch((e) => console.error(e))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <StudentLayout title="ميسري">
        <p className="py-12 text-center text-muted-foreground">جارٍ التحميل...</p>
      </StudentLayout>
    );
  }

  if (!teacher) {
    return (
      <StudentLayout title="ميسري">
        <p className="py-12 text-center text-muted-foreground">لم يتم تعيين ميسر بعد</p>
      </StudentLayout>
    );
  }

  return (
    <StudentLayout title="ميسري">
      <Card className="max-w-md" dir="rtl">
        <CardHeader>
          <CardTitle>{teacher.name}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-3 text-sm">
            <Mail className="h-4 w-4 text-muted-foreground shrink-0" />
            <span>{teacher.email}</span>
          </div>
          {teacher.area && (
            <div className="flex items-center gap-3 text-sm">
              <MapPin className="h-4 w-4 text-muted-foreground shrink-0" />
              <span>{teacher.area.name_ar ?? teacher.area.name_en}</span>
            </div>
          )}
          {teacher.school && (
            <div className="flex items-center gap-3 text-sm">
              <School className="h-4 w-4 text-muted-foreground shrink-0" />
              <span>{teacher.school.name_ar ?? teacher.school.name_en}</span>
            </div>
          )}

          <Button onClick={() => navigate('/messages')} className="w-full gap-2 mt-1">
            <MessageCircle className="h-4 w-4" />
            مراسلة الميسر
          </Button>
        </CardContent>
      </Card>
    </StudentLayout>
  );
}
