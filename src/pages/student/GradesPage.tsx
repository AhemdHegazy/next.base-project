import { useEffect, useState } from 'react';
import { StudentLayout } from '@/components/student/StudentLayout';
import { studentApi } from '@/services/studentApiService';
import { Badge } from '@/components/ui/badge';
import { formatDateShort } from '@/lib/format-ar';

interface Grade {
  id: number;
  activity_title: string;
  station: number;
  score: number;
  notes?: string;
  graded_at: string;
}

const SCORE_COLORS: Record<number, string> = {
  10: 'text-green-600 border-green-300 bg-green-50',
  9: 'text-yellow-600 border-yellow-300 bg-yellow-50',
  8: 'text-orange-600 border-orange-300 bg-orange-50',
};

const SCORE_LABELS: Record<number, string> = { 10: 'ممتاز', 9: 'جيد جداً', 8: 'جيد' };

export default function StudentGradesPage() {
  const [grades, setGrades] = useState<Grade[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    studentApi.grades()
      .then((r) => {
        const payload = r.data as { data?: Grade[] } | Grade[];
        setGrades(Array.isArray(payload) ? payload : (payload?.data ?? []));
      })
      .catch((e) => console.error(e))
      .finally(() => setLoading(false));
  }, []);

  const avg = grades.length > 0
    ? (grades.reduce((sum, g) => sum + g.score, 0) / grades.length).toFixed(1)
    : null;

  return (
    <StudentLayout title="درجاتي">
      <div className="space-y-4">
        {avg && (
          <div className="text-sm text-muted-foreground" dir="rtl">
            متوسط الدرجات: <span className="font-semibold text-foreground">{avg}</span>
          </div>
        )}

        {loading ? (
          <p className="py-12 text-center text-muted-foreground">جارٍ التحميل...</p>
        ) : grades.length === 0 ? (
          <p className="py-12 text-center text-muted-foreground">لا توجد درجات بعد</p>
        ) : (
          <div className="rounded-lg border overflow-hidden">
            <table className="w-full text-sm" dir="rtl">
              <thead className="bg-muted/50">
                <tr>
                  <th className="px-4 py-3 text-right font-medium text-muted-foreground">النشاط</th>
                  <th className="px-4 py-3 text-right font-medium text-muted-foreground">المحطة</th>
                  <th className="px-4 py-3 text-right font-medium text-muted-foreground">الدرجة</th>
                  <th className="px-4 py-3 text-right font-medium text-muted-foreground">ملاحظات</th>
                  <th className="px-4 py-3 text-right font-medium text-muted-foreground">تاريخ التقييم</th>
                </tr>
              </thead>
              <tbody>
                {grades.map((g) => (
                  <tr key={g.id} className="border-t hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 font-medium">{g.activity_title}</td>
                    <td className="px-4 py-3">{g.station}</td>
                    <td className="px-4 py-3">
                      <Badge variant="outline" className={SCORE_COLORS[g.score] ?? ''}>
                        {g.score} — {SCORE_LABELS[g.score] ?? ''}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{g.notes ?? '—'}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {formatDateShort(g.graded_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </StudentLayout>
  );
}
