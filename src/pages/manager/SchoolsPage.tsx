import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, School as SchoolIcon } from 'lucide-react';
import { ManagerLayout } from '@/components/manager/ManagerLayout';
import { managerApi } from '@/services/managerApiService';
import type { PaginatedMeta } from '@/services/adminApiService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { useEnglishFields } from '@/hooks/useEnglishFields';
import { cn } from '@/lib/utils';
import { AdminPagination } from '@/components/admin/ui/AdminPagination';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface Department { id: number; name_ar: string; name_en?: string }
interface School {
  id: number;
  name_ar: string;
  name_en: string;
  department?: Department;
  teachers_count?: number;
  students_count?: number;
}

export default function ManagerSchoolsPage() {
  const { enabled: enFields, arLabel } = useEnglishFields();
  const navigate = useNavigate();
  const [items, setItems] = useState<School[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [viewItem, setViewItem] = useState<School | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await managerApi.schools.list({ page, search, per_page: perPage });
      const payload = res.data as { data: School[]; meta?: PaginatedMeta };
      setItems(payload.data ?? []);
      setMeta(payload.meta);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل المدارس');
    } finally { setLoading(false); }
  }, [page, search, perPage]);

  useEffect(() => { load(); }, [load]);

  return (
    <ManagerLayout title="المدارس">
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <Input
            placeholder="بحث عن مدرسة..."
            value={search}
            onChange={(e) => { setPage(1); setSearch(e.target.value); }}
            className="w-full sm:max-w-sm"
          />
          <div className="flex items-center gap-1 text-sm text-muted-foreground shrink-0">
            <SchoolIcon className="h-4 w-4" />
            <span>{meta?.total ?? items.length} مدرسة</span>
          </div>
        </div>

        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{arLabel('الاسم')}</TableHead>
                <TableHead className={cn(!enFields && 'hidden')}>الاسم (إنجليزي)</TableHead>
                <TableHead>الإدارة التعليمية</TableHead>
                <TableHead>الميسرون</TableHead>
                <TableHead>الطلاب</TableHead>
                <TableHead className="text-right">الإجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <TableRow key={i}><TableCell colSpan={6}><Skeleton className="h-6 w-full" /></TableCell></TableRow>
                ))
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">لا توجد مدارس</TableCell></TableRow>
              ) : (
                items.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>{s.name_ar}</TableCell>
                    <TableCell className={cn(!enFields && 'hidden')}>{s.name_en}</TableCell>
                    <TableCell>{s.department?.name_ar ?? s.department?.name_en ?? '—'}</TableCell>
                    <TableCell>{s.teachers_count ?? 0}</TableCell>
                    <TableCell>{s.students_count ?? 0}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" onClick={() => setViewItem(s)}>
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => navigate(`/manager/teachers?school_id=${s.id}&school_name=${encodeURIComponent(s.name_ar)}`)}
                        >
                          الميسرون
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => navigate(`/manager/students?school_id=${s.id}&school_name=${encodeURIComponent(s.name_ar)}`)}
                        >
                          الطلاب
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <AdminPagination meta={meta} page={page} onPage={setPage} perPage={perPage} onPerPage={(n) => { setPerPage(n); setPage(1); }} />

        <Dialog open={!!viewItem} onOpenChange={(o) => !o && setViewItem(null)}>
          <DialogContent dir="rtl">
            <DialogHeader><DialogTitle>{viewItem?.name_ar}</DialogTitle></DialogHeader>
            <Tabs defaultValue="info" className="mt-2">
              <TabsList className="w-full">
                <TabsTrigger value="info" className="flex-1">معلومات عامة</TabsTrigger>
                <TabsTrigger value="stats" className="flex-1">إحصائيات</TabsTrigger>
              </TabsList>
              <TabsContent value="info">
                <div className="divide-y text-sm mt-2">
                  {([
                    [arLabel('الاسم'), viewItem?.name_ar],
                    ...(enFields ? [['الاسم (إنجليزي)', viewItem?.name_en]] : []),
                    ['الإدارة التعليمية', viewItem?.department?.name_ar ?? viewItem?.department?.name_en ?? '—'],
                  ] as [string, string | number | undefined][]).map(([label, value]) => (
                    <div key={String(label)} className="flex justify-between items-center py-2">
                      <span className="text-muted-foreground">{label}</span>
                      <span className="font-medium">{value ?? '—'}</span>
                    </div>
                  ))}
                </div>
              </TabsContent>
              <TabsContent value="stats">
                <div className="divide-y text-sm mt-2">
                  {[
                    ['عدد الميسرين', viewItem?.teachers_count ?? 0],
                    ['عدد الطلاب',   viewItem?.students_count ?? 0],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="flex justify-between items-center py-2">
                      <span className="text-muted-foreground">{label}</span>
                      <span className="font-bold text-lg">{String(value)}</span>
                    </div>
                  ))}
                </div>
              </TabsContent>
            </Tabs>
          </DialogContent>
        </Dialog>
      </div>
    </ManagerLayout>
  );
}
