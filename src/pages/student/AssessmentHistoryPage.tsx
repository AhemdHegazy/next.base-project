import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { StudentLayout } from '@/components/student/StudentLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { studentApi } from '@/services/studentApiService';
import { toast } from 'sonner';
import { BarChart2, ChevronRight, ChevronLeft, Eye, Loader2 } from 'lucide-react';

interface Attempt {
  id: number;
  completed_at: string | null;
  total_score_percentage: number | null;
  passed: boolean | null;
  assessment: { id: number; title_ar: string; title_en: string } | null;
  level: { id: number; name_ar: string; name_en: string; color: string } | null;
}

interface PaginatedData {
  data: Attempt[];
  meta: { current_page: number; last_page: number; total: number; per_page: number };
}

export default function AssessmentHistoryPage() {
  const navigate = useNavigate();
  const [page, setPage]             = useState(1);
  const [loading, setLoading]       = useState(true);
  const [paginated, setPaginated]   = useState<PaginatedData | null>(null);

  const load = (p: number) => {
    setLoading(true);
    studentApi.assessments.history(p)
      .then((r) => {
        const d = r.data as any;
        setPaginated(d?.data ?? d);
        setPage(p);
      })
      .catch(() => toast.error('فشل تحميل السجل'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(1); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const attempts = paginated?.data ?? [];
  const meta     = paginated?.meta;

  const formatDate = (iso: string | null) => {
    if (! iso) return '—';
    return new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium' }).format(new Date(iso));
  };

  return (
    <StudentLayout title="نتائجي السابقة">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <BarChart2 className="h-4 w-4 text-primary" />
            سجل الاختبارات
          </CardTitle>
          {meta && (
            <span className="text-xs text-muted-foreground">
              إجمالي {meta.total} اختبار
            </span>
          )}
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
            </div>
          ) : attempts.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              لا توجد اختبارات مكتملة بعد
            </div>
          ) : (
            <>
              <div className="rounded-lg border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-right">الاختبار</TableHead>
                      <TableHead className="text-right hidden sm:table-cell">التاريخ</TableHead>
                      <TableHead className="text-center">النتيجة</TableHead>
                      <TableHead className="text-center hidden md:table-cell">المستوى</TableHead>
                      <TableHead className="text-center">الحالة</TableHead>
                      <TableHead className="text-center w-20"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {attempts.map((a) => (
                      <TableRow key={a.id} className="hover:bg-muted/30">
                        <TableCell className="text-right font-medium max-w-[180px] truncate">
                          {a.assessment?.title_ar ?? '—'}
                        </TableCell>
                        <TableCell className="text-right text-sm text-muted-foreground hidden sm:table-cell">
                          {formatDate(a.completed_at)}
                        </TableCell>
                        <TableCell className="text-center font-semibold">
                          {a.total_score_percentage !== null ? `${a.total_score_percentage}%` : '—'}
                        </TableCell>
                        <TableCell className="text-center hidden md:table-cell">
                          {a.level ? (
                            <Badge
                              style={{ backgroundColor: a.level.color, color: '#fff' }}
                              className="text-xs"
                            >
                              {a.level.name_ar}
                            </Badge>
                          ) : '—'}
                        </TableCell>
                        <TableCell className="text-center">
                          {a.passed === null ? (
                            <Badge variant="secondary" className="text-xs">—</Badge>
                          ) : a.passed ? (
                            <Badge className="bg-green-500 text-white text-xs">ناجح</Badge>
                          ) : (
                            <Badge variant="destructive" className="text-xs">راسب</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0"
                            onClick={() => navigate(`/assessment/${a.id}/results`)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination */}
              {meta && meta.last_page > 1 && (
                <div className="flex items-center justify-between mt-4">
                  <span className="text-xs text-muted-foreground">
                    صفحة {meta.current_page} من {meta.last_page}
                  </span>
                  <div className="flex gap-1">
                    <Button
                      variant="outline" size="sm"
                      onClick={() => load(meta.current_page - 1)}
                      disabled={meta.current_page <= 1 || loading}
                      className="h-7 w-7 p-0"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="outline" size="sm"
                      onClick={() => load(meta.current_page + 1)}
                      disabled={meta.current_page >= meta.last_page || loading}
                      className="h-7 w-7 p-0"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </StudentLayout>
  );
}
