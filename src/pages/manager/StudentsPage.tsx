import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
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
import { GraduationCap, Eye } from 'lucide-react';
import { AdminPagination } from '@/components/admin/ui/AdminPagination';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PassportBadge, type PassportSummary } from '@/components/shared/PassportBadge';
import { PassportDownloads } from '@/components/passport/PassportDownloads';

interface Department { id: number; name_ar?: string; name_en?: string }
interface School     { id: number; name_ar?: string; name_en?: string; department_id?: number }
interface Teacher    { id: number; name: string }

interface Student {
  id: number;
  name: string;
  email: string;
  is_active: boolean;
  school?: { name_ar?: string; name_en?: string };
  // The API emits this snake_cased via UserResource; the camelCase variant is kept
  // for any caller still returning a raw model.
  teacher_assignment?: { teacher?: { name: string } } | null;
  teacherAssignment?: { teacher?: { name: string } };
  teacher?: { name: string };
  passport?: PassportSummary | null;
}

const teacherName = (s?: Student | null) =>
  s?.teacher_assignment?.teacher?.name ?? s?.teacherAssignment?.teacher?.name ?? s?.teacher?.name;

export default function ManagerStudentsPage() {
  const [searchParams]    = useSearchParams();

  const [items, setItems]     = useState<Student[]>([]);
  const [meta, setMeta]       = useState<PaginatedMeta | undefined>();
  const [loading, setLoading] = useState(true);

  const [search,       setSearch]       = useState('');
  const [teacherId,    setTeacherId]    = useState(() => searchParams.get('teacher_id') ?? '');
  const [schoolId,     setSchoolId]     = useState(() => searchParams.get('school_id') ?? '');
  const [departmentId, setDepartmentId] = useState('');
  const [page,         setPage]         = useState(1);
  const [perPage,      setPerPage]      = useState(15);

  const [departments, setDepartments] = useState<Department[]>([]);
  const [schools,     setSchools]     = useState<School[]>([]);
  const [teachers,    setTeachers]    = useState<Teacher[]>([]);
  const [viewItem,    setViewItem]    = useState<Student | null>(null);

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

    managerApi.teachers.list({ no_pagination: true })
      .then((r) => {
        const payload = r.data as { data?: Teacher[] } | Teacher[];
        setTeachers(Array.isArray(payload) ? payload : (payload.data ?? []));
      })
      .catch(() => {});
  }, []);

  const visibleSchools = departmentId
    ? schools.filter((s) => String(s.department_id) === departmentId)
    : schools;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await managerApi.students.list({
        page,
        per_page:      perPage,
        search:        search       || undefined,
        teacher_id:    teacherId    || undefined,
        school_id:     schoolId     || undefined,
        department_id: departmentId || undefined,
      });
      const payload = res.data as { data: Student[]; meta?: PaginatedMeta };
      setItems(payload.data ?? []);
      setMeta(payload.meta);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل الطلاب');
    } finally { setLoading(false); }
  }, [page, perPage, search, teacherId, schoolId, departmentId]);

  useEffect(() => { load(); }, [load]);

  const resetPage = () => setPage(1);

  const hasFilters = !!(search || teacherId || schoolId || departmentId);
  const totalStudents = meta?.total ?? items.length;

  const selectedTeacherName = searchParams.get('teacher_name') ?? undefined;
  const selectedSchoolName  = searchParams.get('school_name')  ?? undefined;

  return (
    <ManagerLayout title="الطلاب">
      <div className="space-y-4">

        {/* Stats */}
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <GraduationCap className="h-4 w-4" />
          <span>إجمالي الطلاب: <strong className="text-foreground">{totalStudents}</strong></span>
          {teacherId && selectedTeacherName && (
            <Badge variant="outline" className="mr-2">ميسر: {selectedTeacherName}</Badge>
          )}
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

          <Select value={teacherId} onValueChange={(v) => { resetPage(); setTeacherId(v === 'all' ? '' : v); }}>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="كل الميسرين" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الميسرين</SelectItem>
              {teachers.map((t) => (
                <SelectItem key={t.id} value={String(t.id)}>{t.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={departmentId} onValueChange={(v) => { resetPage(); setDepartmentId(v === 'all' ? '' : v); setSchoolId(''); }}>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="كل الإدارات التعليمية" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الإدارات التعليمية</SelectItem>
              {departments.map((d) => (
                <SelectItem key={d.id} value={String(d.id)}>{d.name_ar ?? d.name_en}</SelectItem>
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
                <SelectItem key={s.id} value={String(s.id)}>{s.name_ar ?? s.name_en}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={() => { setSearch(''); setTeacherId(''); setSchoolId(''); setDepartmentId(''); resetPage(); }}>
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
                <TableHead className="text-right">المدرسة</TableHead>
                <TableHead className="text-right">الميسر</TableHead>
                <TableHead className="text-right">الحالة</TableHead>
                <TableHead className="text-right">الإنجازات</TableHead>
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
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">لا يوجد طلاب</TableCell>
                </TableRow>
              ) : (
                items.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="text-right font-medium">{s.name}</TableCell>
                    <TableCell className="text-right">{s.email}</TableCell>
                    <TableCell className="text-right">{s.school?.name_ar ?? s.school?.name_en ?? '—'}</TableCell>
                    <TableCell className="text-right">
                      {teacherName(s) ?? '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge variant={s.is_active ? 'default' : 'secondary'}>
                        {s.is_active ? 'نشط' : 'غير نشط'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <PassportBadge passport={s.passport} size="sm" studentName={s.name} />
                    </TableCell>
                    <TableCell>
                      <Button size="icon" variant="ghost" onClick={() => setViewItem(s)}>
                        <Eye className="h-4 w-4" />
                      </Button>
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
                  ].map(([label, value]) => (
                    <div key={String(label)} dir="rtl" className="flex justify-between items-center py-2">
                      <span className="text-muted-foreground">{label}</span>
                      <span className="font-medium">{value ?? '—'}</span>
                    </div>
                  ))}
                </div>
                {viewItem?.passport?.has_passport && (
                  <div className="mt-3 pt-3 border-t space-y-2">
                    <p className="text-muted-foreground text-sm mb-2">الإنجازات</p>
                    <PassportBadge passport={viewItem.passport} size="lg" studentName={viewItem.name} />
                    <PassportDownloads
                      pdf_url={viewItem.passport.pdf_url}
                      badge_url={viewItem.passport.badge_url}
                      name={viewItem.name}
                    />
                  </div>
                )}
              </TabsContent>
              <TabsContent value="assignment">
                <div className="divide-y text-sm mt-2">
                  {[
                    ['المدرسة', viewItem?.school?.name_ar ?? viewItem?.school?.name_en],
                    ['الميسر', teacherName(viewItem)],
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
