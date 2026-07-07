import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ManagerLayout } from '@/components/manager/ManagerLayout';
import { managerApi } from '@/services/managerApiService';
import type { PaginatedMeta } from '@/services/adminApiService';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { Users, Eye } from 'lucide-react';
import { AdminPagination } from '@/components/admin/ui/AdminPagination';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface Department { id: number; name_ar?: string; name_en?: string }
interface School     { id: number; name_ar?: string; name_en?: string; department_id?: number }

interface Teacher {
  id: number;
  name: string;
  email: string;
  is_active: boolean;
  school?: { name_ar?: string; name_en?: string; department?: { name_ar?: string; name_en?: string } };
  students_count?: number;
}

export default function ManagerTeachersPage() {
  const navigate        = useNavigate();
  const [searchParams]  = useSearchParams();

  const [items, setItems]   = useState<Teacher[]>([]);
  const [meta, setMeta]     = useState<PaginatedMeta | undefined>();
  const [loading, setLoading] = useState(true);

  const [search,       setSearch]       = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [schoolId,     setSchoolId]     = useState(() => searchParams.get('school_id') ?? '');
  const [page,         setPage]         = useState(1);
  const [perPage,      setPerPage]      = useState(15);
  const selectedSchoolName = searchParams.get('school_name') ?? undefined;

  const [departments, setDepartments] = useState<Department[]>([]);
  const [schools,     setSchools]     = useState<School[]>([]);
  const [viewItem,    setViewItem]    = useState<Teacher | null>(null);

  // Load filter options once
  useEffect(() => {
    managerApi.departments.list({ no_pagination: true })
      .then((r) => {
        const payload = r.data as { data?: Department[] } | Department[];
        setDepartments(Array.isArray(payload) ? payload : (payload.data ?? []));
      })
      .catch(() => {});

    managerApi.schools.list({ no_pagination: true })
      .then((r) => {
        const payload = r.data as { data?: School[] } | School[];
        setSchools(Array.isArray(payload) ? payload : (payload.data ?? []));
      })
      .catch(() => {});
  }, []);

  const visibleSchools = departmentId
    ? schools.filter((s) => String(s.department_id) === departmentId)
    : schools;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await managerApi.teachers.list({
        page,
        per_page:      perPage,
        search:        search      || undefined,
        department_id: departmentId || undefined,
        school_id:     schoolId    || undefined,
      });
      const payload = res.data as { data: Teacher[]; meta?: PaginatedMeta };
      setItems(payload.data ?? []);
      setMeta(payload.meta);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل الميسرين');
    } finally { setLoading(false); }
  }, [page, perPage, search, departmentId, schoolId]);

  useEffect(() => { load(); }, [load]);

  const resetPage = () => setPage(1);

  const totalTeachers = meta?.total ?? items.length;

  return (
    <ManagerLayout title="الميسرون">
      <div className="space-y-4">

        {/* Stats */}
        <div className="flex items-center gap-2 text-sm text-muted-foreground flex-wrap">
          <Users className="h-4 w-4" />
          <span>إجمالي الميسرين: <strong className="text-foreground">{totalTeachers}</strong></span>
          {schoolId && selectedSchoolName && (
            <Badge variant="outline" className="mr-2">مدرسة: {selectedSchoolName}</Badge>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3 items-center" dir="rtl">
          <Input
            placeholder="بحث بالاسم أو البريد..."
            value={search}
            onChange={(e) => { resetPage(); setSearch(e.target.value); }}
            className="max-w-xs"
          />

          <Select value={departmentId} onValueChange={(v) => { resetPage(); setDepartmentId(v === 'all' ? '' : v); setSchoolId(''); }}>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="كل الإدارات التعليمية" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الإدارات التعليمية</SelectItem>
              {departments.map((d) => (
                <SelectItem key={d.id} value={String(d.id)}>
                  {d.name_ar ?? d.name_en}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={schoolId} onValueChange={(v) => { resetPage(); setSchoolId(v === 'all' ? '' : v); }}>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="كل المدارس" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل المدارس</SelectItem>
              {visibleSchools.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {s.name_ar ?? s.name_en}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {(search || departmentId || schoolId) && (
            <Button variant="ghost" size="sm" onClick={() => { setSearch(''); setDepartmentId(''); setSchoolId(''); resetPage(); }}>
              مسح الفلاتر
            </Button>
          )}
        </div>

        {/* Table */}
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">الاسم</TableHead>
                <TableHead className="text-right">البريد الإلكتروني</TableHead>
                <TableHead className="text-right">الإدارة التعليمية</TableHead>
                <TableHead className="text-right">المدرسة</TableHead>
                <TableHead className="text-right">الطلاب</TableHead>
                <TableHead className="text-right">الحالة</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={7}><Skeleton className="h-6 w-full" /></TableCell>
                  </TableRow>
                ))
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">لا يوجد ميسرون</TableCell>
                </TableRow>
              ) : (
                items.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="text-right font-medium">{t.name}</TableCell>
                    <TableCell className="text-right">{t.email}</TableCell>
                    <TableCell className="text-right">{t.school?.department?.name_ar ?? t.school?.department?.name_en ?? '—'}</TableCell>
                    <TableCell className="text-right">{t.school?.name_ar ?? t.school?.name_en ?? '—'}</TableCell>
                    <TableCell className="text-right">{t.students_count ?? 0}</TableCell>
                    <TableCell className="text-right">
                      <Badge variant={t.is_active ? 'default' : 'secondary'}>
                        {t.is_active ? 'نشط' : 'غير نشط'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-left">
                      <div className="flex gap-1">
                        <Button size="icon" variant="ghost" onClick={() => setViewItem(t)}>
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => navigate(`/manager/students?teacher_id=${t.id}&teacher_name=${encodeURIComponent(t.name)}`)}
                        >
                          عرض الطلاب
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
            <Tabs defaultValue="profile" className="mt-2">
              <TabsList className="w-full">
                <TabsTrigger value="profile" className="flex-1">الملف الشخصي</TabsTrigger>
                <TabsTrigger value="assignment" className="flex-1">التعيين</TabsTrigger>
              </TabsList>
              <TabsContent value="profile">
                <div className="divide-y text-sm mt-2">
                  {[
                    ['الاسم', viewItem?.name],
                    ['البريد الإلكتروني', viewItem?.email],
                    ['الحالة', viewItem?.is_active ? 'نشط' : 'غير نشط'],
                    ['عدد الطلاب', viewItem?.students_count ?? 0],
                  ].map(([label, value]) => (
                    <div key={String(label)} dir="rtl" className="flex justify-between items-center py-2">
                      <span className="text-muted-foreground">{label}</span>
                      <span className="font-medium">{value ?? '—'}</span>
                    </div>
                  ))}
                </div>
              </TabsContent>
              <TabsContent value="assignment">
                <div className="divide-y text-sm mt-2">
                  {[
                    ['الإدارة التعليمية', viewItem?.school?.department?.name_ar ?? viewItem?.school?.department?.name_en],
                    ['المدرسة', viewItem?.school?.name_ar ?? viewItem?.school?.name_en],
                  ].map(([label, value]) => (
                    <div key={String(label)} dir="rtl" className="flex justify-between items-center py-2">
                      <span className="text-muted-foreground">{label}</span>
                      <span className="font-medium">{value ?? '—'}</span>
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
