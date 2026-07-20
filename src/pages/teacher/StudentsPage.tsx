import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardList, Eye } from 'lucide-react';
import { TeacherLayout } from '@/components/teacher/TeacherLayout';
import { teacherApi } from '@/services/teacherApiService';
import type { PaginatedMeta } from '@/services/adminApiService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { AdminPagination } from '@/components/admin/ui/AdminPagination';
import { PassportBadge, type PassportSummary } from '@/components/shared/PassportBadge';

interface Student {
  id: number;
  name: string;
  email: string;
  school?: { name_ar?: string; name_en?: string };
  area?: { name_ar?: string; name_en?: string };
  completion_percent?: number;
  passport?: (PassportSummary & { future_path?: string | null; role?: string | null }) | null;
}

export default function TeacherStudentsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<Student[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [viewItem, setViewItem] = useState<Student | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await teacherApi.students.list({ page, search, per_page: perPage });
      const payload = res.data as unknown as { data: Student[]; meta?: PaginatedMeta };
      setItems(payload.data ?? []);
      setMeta(payload.meta);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل الطلاب');
    } finally { setLoading(false); }
  }, [page, search, perPage]);

  useEffect(() => { load(); }, [load]);

  return (
    <TeacherLayout title="طلابي">
      <div className="space-y-4">
        <Input placeholder="بحث عن طالب..." value={search}
          onChange={(e) => { setPage(1); setSearch(e.target.value); }}
          className="w-full sm:max-w-sm" />

        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>الاسم</TableHead>
                <TableHead>البريد الإلكتروني</TableHead>
                <TableHead>المدرسة</TableHead>
                <TableHead>المنطقة</TableHead>
                <TableHead>المسار</TableHead>
                <TableHead>الدور</TableHead>
                <TableHead>الإنجازات</TableHead>
                <TableHead className="text-right">الإجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <TableRow key={i}><TableCell colSpan={8}><Skeleton className="h-6 w-full" /></TableCell></TableRow>
                ))
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">لا يوجد طلاب</TableCell></TableRow>
              ) : (
                items.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      <button
                        onClick={() => navigate(`/teacher/students/${s.id}`)}
                        className="font-medium text-primary hover:underline text-right"
                      >
                        {s.name}
                      </button>
                    </TableCell>
                    <TableCell>{s.email}</TableCell>
                    <TableCell>{s.school?.name_ar ?? s.school?.name_en ?? '—'}</TableCell>
                    <TableCell>{s.area?.name_ar ?? s.area?.name_en ?? '—'}</TableCell>
                    <TableCell>{s.passport?.future_path ?? '—'}</TableCell>
                    <TableCell>{s.passport?.role ?? '—'}</TableCell>
                    <TableCell><PassportBadge passport={s.passport} size="sm" /></TableCell>
                    <TableCell className="text-right">
                      <div className="flex gap-1 justify-end">
                        <Button size="icon" variant="ghost" onClick={() => setViewItem(s)}>
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="outline"
                          onClick={() => navigate(`/teacher/journey?student=${s.id}`)}>
                          <ClipboardList className="h-4 w-4 mr-1" /> الرحلة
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
            <DialogHeader><DialogTitle>{viewItem?.name}</DialogTitle></DialogHeader>
            <div className="mt-3 divide-y text-sm">
              {([
                ['الاسم', viewItem?.name],
                ['البريد الإلكتروني', viewItem?.email],
                ['المدرسة', viewItem?.school?.name_ar ?? viewItem?.school?.name_en ?? '—'],
                ['المنطقة', viewItem?.area?.name_ar ?? viewItem?.area?.name_en ?? '—'],
                ...(viewItem?.passport?.future_path ? [['المسار المستقبلي', viewItem.passport.future_path]] : []),
                ...(viewItem?.passport?.role ? [['الدور', viewItem.passport.role]] : []),
              ] as [string, string | undefined][]).map(([label, value]) => (
                <div key={String(label)} dir="rtl" className="flex justify-between items-center py-2">
                  <span className="text-muted-foreground">{label}</span>
                  <span className="font-medium">{value ?? '—'}</span>
                </div>
              ))}
            </div>
            {viewItem?.passport?.has_passport && (
              <div className="mt-3 pt-3 border-t">
                <p className="text-muted-foreground text-sm mb-2">الإنجازات</p>
                <PassportBadge passport={viewItem.passport} size="lg" />
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </TeacherLayout>
  );
}
