import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  ClipboardList, Eye, MoreVertical, Trash2, FileDown, Search,
  Filter, Map, User, Calendar, Award,
} from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { ViewToggle } from '@/components/admin/ViewToggle';
import { adminApi } from '@/services/adminApiService';
import { exportToExcel } from '@/utils/exportExcel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { cn } from '@/lib/utils';
import { AdminTableShell } from '@/components/admin/ui/AdminTableShell';
import { AdminShimmer } from '@/components/admin/ui/AdminShimmer';
import {
  SkillPlanAssessmentSummary,
  SkillPlanSectionGroups,
  SkillPlanWorksTable,
} from '@/components/journey/steps/SkillPlanStep';
import {
  PLAN_ITEM_TYPE_LABELS,
  type AssessmentSummary,
  type Plan,
  type PlanItemType,
  type PlanOptions,
  type PlanSection,
  type PlanWork,
} from '@/types/plan';
import { formatDateShort, formatDateTime } from '@/lib/format-ar';

interface PlanListItem {
  id: number;
  student: { id: number; name: string; email?: string | null } | null;
  journey: { id: number; title_ar?: string } | null;
  step: { id: number; title_ar?: string; type?: string } | null;
  seeding_assessment: { id: number; score_percent?: number | null; passed?: boolean | null; status?: string } | null;
  status: string;
  grade_awarded?: number | null;
  teacher_note_ar?: string | null;
  approved_at?: string | null;
  updated_at?: string | null;
}

interface PlanDetailResponse {
  plan: Plan;
  assessment_summary: AssessmentSummary | null;
  plan_options: PlanOptions;
  student: { id: number; name: string; email?: string | null } | null;
  journey: { id: number; title_ar?: string; title_en?: string } | null;
  step: { id: number; title_ar?: string; type?: string; config_json?: Record<string, unknown> | null } | null;
  submission: {
    id: number;
    status: string;
    grade_awarded?: number | null;
    teacher_note_ar?: string | null;
    approved_at?: string | null;
  } | null;
}

const STATUS_LABELS: Record<string, string> = {
  not_started: 'لم تبدأ',
  in_progress: 'جارٍ',
  submitted: 'قيد المراجعة',
  approved: 'معتمدة',
};

const STATUS_COLORS: Record<string, string> = {
  not_started: 'bg-gray-100 text-gray-700',
  in_progress: 'bg-blue-100 text-blue-700',
  submitted: 'bg-amber-100 text-amber-700',
  approved: 'bg-green-100 text-green-700',
};

export default function SkillPlansPage() {
  const [items, setItems] = useState<PlanListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [journeyFilter, setJourneyFilter] = useState<string>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [view, setView] = useState<'table' | 'grid'>(() =>
    (localStorage.getItem('admin_skill_plans_view') as 'table' | 'grid') ?? 'table');
  const [detail, setDetail] = useState<PlanDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [journeys, setJourneys] = useState<{ id: number; title_ar: string }[]>([]);
  const [comment, setComment] = useState('');
  const [commentErrors, setCommentErrors] = useState<Record<string, string>>({});
  const [savingComment, setSavingComment] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, unknown> = {};
      if (search) params.student = search;
      if (statusFilter) params.status = statusFilter;
      if (journeyFilter) params.journey_id = journeyFilter;
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      const res = await adminApi.skillPlans.list(params);
      const payload = res.data as unknown as
        | PlanListItem[]
        | { data: PlanListItem[] };
      setItems(Array.isArray(payload) ? payload : (payload as { data: PlanListItem[] }).data ?? []);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل خطط المهارات');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, journeyFilter, dateFrom, dateTo]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    adminApi.journeys.list().then(res => {
      const payload = res.data as unknown as
        | { id: number; title_ar: string }[]
        | { data: { id: number; title_ar: string }[] };
      const list = Array.isArray(payload) ? payload : (payload as { data: { id: number; title_ar: string }[] }).data ?? [];
      setJourneys(list);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    localStorage.setItem('admin_skill_plans_view', view);
  }, [view]);

  const openDetail = async (planId: number) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetail(null);
    setCommentErrors({});
    try {
      const res = await adminApi.skillPlans.get(planId);
      const payload = res.data as unknown as PlanDetailResponse;
      setDetail(payload);
      setComment(payload.plan?.comment ?? '');
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل تفاصيل الخطة');
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetail = () => { setDetailOpen(false); setDetail(null); };

  const submitDelete = async () => {
    if (deleteId === null) return;
    setDeleting(true);
    try {
      await adminApi.skillPlans.remove(deleteId);
      toast.success('تم حذف الخطة');
      setDeleteId(null);
      await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل حذف الخطة');
    } finally { setDeleting(false); }
  };

  const saveComment = async () => {
    if (!detail) return;
    setSavingComment(true);
    try {
      await adminApi.skillPlans.updateNote(detail.plan.id, comment || null);
      toast.success('تم حفظ ملاحظة الخطة');
      await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setCommentErrors, 'فشل حفظ الملاحظة');
    } finally { setSavingComment(false); }
  };

  const handleExport = () => {
    exportToExcel(
      items.map(p => ({
        id: p.id,
        student_name: p.student?.name ?? '',
        student_email: p.student?.email ?? '',
        journey: p.journey?.title_ar ?? '',
        step_title: p.step?.title_ar ?? '',
        seeding_assessment_score: p.seeding_assessment?.score_percent ?? '',
        seeding_passed: p.seeding_assessment?.passed === true ? 'ناجح' : (p.seeding_assessment?.passed === false ? 'لم يجتز' : ''),
        status: STATUS_LABELS[p.status] ?? p.status,
        grade_awarded: p.grade_awarded ?? '',
        updated_at: p.updated_at ?? '',
      })),
      [
        { key: 'id', header: 'المعرف' },
        { key: 'student_name', header: 'اسم الطالب' },
        { key: 'student_email', header: 'البريد الإلكتروني' },
        { key: 'journey', header: 'الرحلة' },
        { key: 'step_title', header: 'عنوان النشاط' },
        { key: 'seeding_assessment_score', header: 'نسبة التقييم (%)' },
        { key: 'seeding_passed', header: 'النتيجة' },
        { key: 'status', header: 'حالة الخطة' },
        { key: 'grade_awarded', header: 'الدرجة' },
        { key: 'updated_at', header: 'آخر تحديث' },
      ],
      'skill_plans',
    );
  };

  return (
    <AdminLayout>
      <div className="space-y-4" dir="rtl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <ClipboardList className="h-6 w-6" />
              خطط المهارات
            </h1>
            <p className="text-sm text-muted-foreground">جميع خطط الطلاب عبر الرحلات.</p>
          </div>
          <div className="flex items-center gap-2">
            <ViewToggle view={view} onChange={setView} />
            <Button variant="outline" onClick={handleExport} disabled={items.length === 0}>
              <FileDown className="ml-1 h-4 w-4" /> تصدير Excel
            </Button>
          </div>
        </div>

        <div className="rounded-lg border bg-card p-3 flex flex-wrap items-end gap-2">
          <div className="flex-1 min-w-[180px]">
            <Label className="text-xs mb-1 block">بحث بالطالب</Label>
            <div className="relative">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="اسم أو بريد"
                className="pr-9"
              />
            </div>
          </div>
          <div className="min-w-[150px]">
            <Label className="text-xs mb-1 block">الحالة</Label>
            <Select value={statusFilter || 'all'} onValueChange={v => setStatusFilter(v === 'all' ? '' : v)}>
              <SelectTrigger><SelectValue placeholder="جميع الحالات" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">جميع الحالات</SelectItem>
                <SelectItem value="not_started">لم تبدأ</SelectItem>
                <SelectItem value="in_progress">جارٍ</SelectItem>
                <SelectItem value="submitted">قيد المراجعة</SelectItem>
                <SelectItem value="approved">معتمدة</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-[170px]">
            <Label className="text-xs mb-1 block">الرحلة</Label>
            <Select value={journeyFilter || 'all'} onValueChange={v => setJourneyFilter(v === 'all' ? '' : v)}>
              <SelectTrigger><SelectValue placeholder="جميع الرحلات" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">جميع الرحلات</SelectItem>
                {journeys.map(j => (
                  <SelectItem key={j.id} value={String(j.id)}>{j.title_ar}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs mb-1 block">من تاريخ</Label>
            <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
          </div>
          <div>
            <Label className="text-xs mb-1 block">إلى تاريخ</Label>
            <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} />
          </div>
          <Button variant="outline" onClick={load} className="self-end">
            <Filter className="ml-1 h-4 w-4" /> تطبيق
          </Button>
        </div>

        {loading ? (
          <AdminShimmer cols={7} rows={5} />
        ) : items.length === 0 ? (
          <div className="rounded-lg border bg-muted/30 p-12 text-center text-sm text-muted-foreground">
            لا توجد خطط مهارات بعد.
          </div>
        ) : view === 'table' ? (
          <AdminTableShell>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">الطالب</TableHead>
                  <TableHead className="text-right">الرحلة</TableHead>
                  <TableHead className="text-right">التقييم المرتبط</TableHead>
                  <TableHead className="text-right">الحالة</TableHead>
                  <TableHead className="text-right">الدرجة</TableHead>
                  <TableHead className="text-right">آخر تحديث</TableHead>
                  <TableHead className="w-12"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map(p => (
                  <TableRow key={p.id} className="admin-table-row admin-row-in">
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4 text-muted-foreground" />
                        <div>
                          <p className="font-medium">{p.student?.name ?? '—'}</p>
                          {p.student?.email && <p className="text-xs text-muted-foreground pt-2">{p.student.email}</p>}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1 text-sm">
                        <Map className="h-3.5 w-3.5 text-muted-foreground" />
                        {p.journey?.title_ar ?? '—'}
                      </div>
                    </TableCell>
                    <TableCell>
                      {p.seeding_assessment ? (
                        <div className="text-xs">
                          <p>نتيجة: {p.seeding_assessment.score_percent ?? '—'}%</p>
                          <p className="text-muted-foreground">
                            {p.seeding_assessment.passed === true ? 'ناجح' :
                             p.seeding_assessment.passed === false ? 'لم يجتز' : '—'}
                          </p>
                        </div>
                      ) : '—'}
                    </TableCell>
                    <TableCell>
                      <Badge className={STATUS_COLORS[p.status] ?? 'bg-gray-100 text-gray-700'}>
                        {STATUS_LABELS[p.status] ?? p.status}
                      </Badge>
                    </TableCell>
                    <TableCell>{p.grade_awarded ?? '—'}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1 text-xs text-muted-foreground pt-2">
                        <Calendar className="h-3 w-3" />
                        {formatDateShort(p.updated_at)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" style={{ direction: 'rtl' }}>
                          <DropdownMenuItem onClick={() => openDetail(p.id)}>
                            <Eye className="ml-2 h-4 w-4" /> عرض الخطة
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setDeleteId(p.id)} className="text-destructive">
                            <Trash2 className="ml-2 h-4 w-4" /> حذف
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </AdminTableShell>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {items.map(p => (
              <div key={p.id} className="rounded-xl border bg-card p-4 space-y-2 admin-table-row admin-row-in">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-medium">{p.student?.name ?? '—'}</p>
                    <p className="text-xs text-muted-foreground pt-2">{p.journey?.title_ar ?? '—'}</p>
                  </div>
                  <Badge className={STATUS_COLORS[p.status] ?? ''}>{STATUS_LABELS[p.status] ?? p.status}</Badge>
                </div>
                {p.seeding_assessment && (
                  <p className="text-xs text-muted-foreground pt-2">
                    تقييم قبلي: {p.seeding_assessment.score_percent ?? '—'}%
                  </p>
                )}
                <div className="flex items-center justify-between pt-2 border-t">
                  <span className="text-xs text-muted-foreground pt-2">
                    {formatDateShort(p.updated_at, '')}
                  </span>
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => openDetail(p.id)}>
                      <Eye className="ml-1 h-3 w-3" /> عرض
                    </Button>
                    <Button size="icon" variant="ghost" onClick={() => setDeleteId(p.id)} className="text-destructive">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <Dialog open={detailOpen} onOpenChange={o => !o && closeDetail()}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto" dir="rtl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Award className="h-5 w-5" />
                تفاصيل الخطة
              </DialogTitle>
            </DialogHeader>
            {detailLoading ? (
              <AdminShimmer cols={2} rows={4} />
            ) : detail ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-3 text-sm">
                  <div>
                    <p className="text-xs text-muted-foreground pt-2">الطالب</p>
                    <p className="font-medium">{detail.student?.name ?? '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground pt-2">الرحلة</p>
                    <p className="font-medium">{detail.journey?.title_ar ?? '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground pt-2">النشاط</p>
                    <p className="font-medium">{detail.step?.title_ar ?? '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground pt-2">الحالة</p>
                    <Badge className={STATUS_COLORS[detail.submission?.status ?? 'not_started'] ?? ''}>
                      {STATUS_LABELS[detail.submission?.status ?? 'not_started'] ?? detail.submission?.status}
                    </Badge>
                  </div>
                  {detail.submission?.grade_awarded != null && (
                    <div>
                      <p className="text-xs text-muted-foreground pt-2">الدرجة</p>
                      <p className="font-medium">{detail.submission.grade_awarded}</p>
                    </div>
                  )}
                  {detail.submission?.approved_at && (
                    <div>
                      <p className="text-xs text-muted-foreground pt-2">تاريخ الاعتماد</p>
                      <p className="font-medium">{formatDateTime(detail.submission.approved_at)}</p>
                    </div>
                  )}
                </div>

                {detail.submission?.teacher_note_ar && (
                  <div className="rounded-lg border border-blue-200 bg-blue-50 dark:bg-blue-950/30 p-3 text-sm">
                    <p className="text-xs font-medium text-blue-700 mb-1">ملاحظة الميسر</p>
                    <p className="whitespace-pre-wrap">{detail.submission.teacher_note_ar}</p>
                  </div>
                )}

                <SkillPlanAssessmentSummary summary={detail.assessment_summary} />

                <SkillPlanSectionGroups
                  plan={detail.plan}
                  categories={detail.plan_options?.categories ?? []}
                  editable={false}
                  onAdd={() => {}}
                  onEdit={() => {}}
                  onDelete={() => {}}
                  worksSlot={(
                    <SkillPlanWorksTable
                      plan={detail.plan}
                      categories={detail.plan_options?.categories ?? []}
                      skills={detail.plan_options?.skills ?? []}
                      editable={false}
                      onAdd={() => {}}
                      onEdit={() => {}}
                      onDelete={() => {}}
                    />
                  )}
                />

                <div className="rounded-lg border bg-muted/20 p-3 space-y-2">
                  <Label className="text-sm font-medium">ملاحظة إدارية على الخطة</Label>
                  <Textarea
                    rows={3}
                    value={comment}
                    onChange={e => {
                      setComment(e.target.value);
                      setCommentErrors(p => { const n = { ...p }; delete n.comment; return n; });
                    }}
                    className={cn(commentErrors.comment && 'border-destructive')}
                    placeholder="ملاحظة الإدارة (تظهر داخل الملف فقط)…"
                  />
                  <FieldError msg={commentErrors.comment} />
                  <div className="flex justify-end">
                    <Button size="sm" onClick={saveComment} disabled={savingComment}>
                      {savingComment ? 'جارٍ الحفظ…' : 'حفظ الملاحظة'}
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">تعذر تحميل الخطة.</p>
            )}
          </DialogContent>
        </Dialog>

        <AlertDialog open={deleteId !== null} onOpenChange={o => !o && setDeleteId(null)}>
          <AlertDialogContent dir="rtl">
            <AlertDialogHeader>
              <AlertDialogTitle>حذف الخطة؟</AlertDialogTitle>
              <AlertDialogDescription>
                سيتم حذف الخطة وأقسامها وصفوف عملها نهائياً. لا يمكن التراجع.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>إلغاء</AlertDialogCancel>
              <AlertDialogAction onClick={submitDelete} disabled={deleting} className="bg-destructive text-destructive-foreground">
                {deleting ? 'جارٍ الحذف…' : 'حذف'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AdminLayout>
  );
}