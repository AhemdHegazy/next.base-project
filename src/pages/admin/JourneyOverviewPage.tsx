import { useCallback, useEffect, useState } from 'react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi } from '@/services/adminApiService';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ArrowRight, Award, CheckCircle, Map, Medal, Users } from 'lucide-react';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  StudentJourneyProgress,
  type StudentJourneyData,
} from '@/components/journey/StudentJourneyProgress';
import { PassportStatsPanel } from '@/components/passport/PassportStatsPanel';
import { PassportDownloads } from '@/components/passport/PassportDownloads';
import type { PassportStatsData } from '@/types/passport';
import { cn } from '@/lib/utils';

/** Every overview row — area, manager or teacher — carries the same counts. */
interface ScopeRow {
  id: number;
  name?: string;
  name_ar?: string;
  students_count: number;
  completed_count: number;
  passports_count: number;
  badges_count: number;
  approved_count: number;
  pending_count: number;
  steps_count: number;
  percentage: number;
}

interface Summary {
  total_students: number;
  completed_journeys: number;
  passports_issued: number;
  badges_issued: number;
  total_approved: number;
  total_pending: number;
  overall_pct: number;
}

interface OverviewData {
  journey?: { id: number; title_ar: string } | null;
  summary: Summary;
  areas: ScopeRow[];
  managers: ScopeRow[];
  teachers: ScopeRow[];
  passport_stats?: PassportStatsData | null;
}

interface StudentRow {
  id: number;
  name: string;
  school?: string | null;
  area?: string | null;
  teacher_name?: string | null;
  approved_count: number;
  steps_count: number;
  earned: number;
  total_possible: number;
  percentage: number;
  completed: boolean;
  has_passport: boolean;
  has_badge: boolean;
  pdf_url?: string | null;
  badge_url?: string | null;
}

interface StudentsPage {
  data: StudentRow[];
  meta?: { current_page?: number; last_page?: number; total?: number };
}

type Scope  = 'all' | 'area' | 'manager' | 'teacher';
type Filter = 'all' | 'completed' | 'passport' | 'badge';
type Tab    = 'areas' | 'managers' | 'teachers';

interface StudentsView {
  mode: 'students';
  scope: Scope;
  scopeId?: number;
  filter: Filter;
  title: string;
}

type View =
  | { mode: 'overview' }
  | StudentsView
  | { mode: 'student'; studentId: number; studentName: string };

const TAB_LABEL: Record<Tab, string> = {
  areas: 'المناطق', managers: 'المنسقون', teachers: 'الميسرون',
};
const TAB_HEAD: Record<Tab, string> = {
  areas: 'المنطقة', managers: 'المنسق', teachers: 'الميسر',
};
const TAB_SCOPE: Record<Tab, Scope> = {
  areas: 'area', managers: 'manager', teachers: 'teacher',
};

/** `{ data }` or `{ data: { data } }` — the client unwraps one envelope, not always both. */
function unwrap<T>(payload: unknown, marker: keyof T): T | null {
  if (!payload) return null;
  const d = payload as T & { data?: T };
  if (marker in d) return d;
  return d.data ?? null;
}

function ProgressBar({ pct }: { pct: number }) {
  return (
    <div className="flex items-center gap-2 min-w-[120px]">
      <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${Math.min(pct, 100)}%` }}
        />
      </div>
      <span className="text-xs text-muted-foreground pt-2w-10 text-left">{pct}%</span>
    </div>
  );
}

export default function AdminJourneyOverviewPage() {
  const [data, setData]       = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab]         = useState<Tab>('areas');
  const [view, setView]       = useState<View>({ mode: 'overview' });
  // Remembered so the student view's back button restores the list it came from.
  const [lastList, setLastList] = useState<StudentsView | null>(null);

  useEffect(() => {
    adminApi.journeyOverview.get()
      .then(r => setData(unwrap<OverviewData>(r.data, 'summary')))
      .catch(() => toast.error('فشل تحميل بيانات الرحلة'))
      .finally(() => setLoading(false));
  }, []);

  const openStudents = (v: Omit<StudentsView, 'mode'>) => {
    const next: StudentsView = { mode: 'students', ...v };
    setLastList(next);
    setView(next);
  };

  const summaryCards = data ? [
    {
      label: 'عدد الطلاب', value: data.summary.total_students, icon: Users,
      color: 'text-foreground', filter: 'all' as Filter, title: 'جميع الطلاب',
    },
    {
      label: 'الرحلات المكتملة', value: data.summary.completed_journeys, icon: CheckCircle,
      color: 'text-green-600', filter: 'completed' as Filter, title: 'الطلاب المكملون للرحلة',
    },
    {
      label: 'حاصلون على جواز المعرفة المهاري', value: data.summary.passports_issued, icon: Award,
      color: 'text-primary', filter: 'passport' as Filter, title: 'الحاصلون على جواز المعرفة المهاري',
    },
    {
      label: 'حاصلون على شارة المعرفة بمهارات المستقبل', value: data.summary.badges_issued, icon: Medal,
      color: 'text-amber-600', filter: 'badge' as Filter, title: 'الحاصلون على شارة المعرفة بمهارات المستقبل',
    },
  ] : [];

  const rows = data ? data[tab] : [];

  const heading =
    view.mode === 'overview' ? 'متابعة رحلة المعرفة بمهارات المستقبل'
      : view.mode === 'students' ? view.title
        : view.studentName;

  const goBack = () => {
    if (view.mode === 'student' && lastList) setView(lastList);
    else setView({ mode: 'overview' });
  };

  return (
    <AdminLayout title="متابعة الرحلة">
      <div className="space-y-6" dir="rtl">
        <div className="flex items-center gap-3">
          {view.mode !== 'overview' && (
            <Button variant="ghost" size="sm" onClick={goBack}>
              <ArrowRight className="h-4 w-4 ml-1" />
              رجوع
            </Button>
          )}
          <Map className="h-6 w-6 shrink-0" />
          <div>
            <h1 className="text-2xl font-bold">{heading}</h1>
            {view.mode === 'overview' && data?.journey && (
              <p className="text-sm text-muted-foreground mt-0.5">{data.journey.title_ar}</p>
            )}
          </div>
        </div>

        {loading && <div className="text-center py-20 text-muted-foreground">جارٍ التحميل…</div>}

        {!loading && !data && (
          <div className="text-center py-20 text-muted-foreground">لا توجد رحلة نشطة</div>
        )}

        {!loading && data && view.mode === 'overview' && (
          <>
            {/* Overall progress bar */}
            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">التقدم الإجمالي</span>
                <span className="text-sm font-bold text-primary">{data.summary.overall_pct}%</span>
              </div>
              <div className="h-3 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-l from-primary to-primary/70 transition-all"
                  style={{ width: `${Math.min(data.summary.overall_pct, 100)}%` }}
                />
              </div>
            </div>

            {/* Counters — each opens the matching student list */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {summaryCards.map(card => (
                <button
                  key={card.label}
                  type="button"
                  onClick={() => openStudents({ scope: 'all', filter: card.filter, title: card.title })}
                  className="rounded-xl border bg-card p-4 text-center hover:bg-muted/40 hover:border-primary/40 transition-colors"
                >
                  <card.icon className={cn('h-6 w-6 mx-auto mb-1', card.color)} />
                  <p className={cn('text-2xl font-bold', card.color)}>{card.value}</p>
                  <p className="text-xs text-muted-foreground pt-2mt-1">{card.label}</p>
                </button>
              ))}
            </div>

            {/* Passport / badge counts per skill-domain */}
            <PassportStatsPanel stats={data.passport_stats} />

            {/* Tab switcher */}
            <div className="flex gap-2 border-b">
              {(['areas', 'managers', 'teachers'] as Tab[]).map(t => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={cn(
                    'pb-2 px-4 text-sm font-medium border-b-2 -mb-px transition-colors',
                    tab === t
                      ? 'border-primary text-primary'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  )}
                >
                  {TAB_LABEL[t]}
                </button>
              ))}
            </div>

            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-right">{TAB_HEAD[tab]}</TableHead>
                    <TableHead className="text-right">الطلاب</TableHead>
                    <TableHead className="text-right">مكتمل</TableHead>
                    <TableHead className="text-right">جواز</TableHead>
                    <TableHead className="text-right">شارة</TableHead>
                    <TableHead className="text-right">معتمدة</TableHead>
                    <TableHead className="text-right">انتظار</TableHead>
                    <TableHead className="text-right">التقدم</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-10 text-muted-foreground">
                        لا توجد بيانات
                      </TableCell>
                    </TableRow>
                  )}
                  {rows.map(row => {
                    const label = row.name_ar ?? row.name ?? '';
                    return (
                      <TableRow
                        key={row.id}
                        className="cursor-pointer hover:bg-muted/40"
                        onClick={() => openStudents({
                          scope: TAB_SCOPE[tab],
                          scopeId: row.id,
                          filter: 'all',
                          title: tab === 'areas' ? `طلاب منطقة ${label}`
                            : tab === 'managers' ? `طلاب المنسق ${label}`
                              : `طلاب الميسر ${label}`,
                        })}
                      >
                        <TableCell className="font-medium">{label}</TableCell>
                        <TableCell>
                          <span className="flex items-center gap-1">
                            <Users className="h-3.5 w-3.5 text-muted-foreground" />
                            {row.students_count}
                          </span>
                        </TableCell>
                        <TableCell className="text-green-600 font-medium">{row.completed_count}</TableCell>
                        <TableCell className="text-primary font-medium">{row.passports_count}</TableCell>
                        <TableCell className="text-amber-600 font-medium">{row.badges_count}</TableCell>
                        <TableCell className="text-green-600 font-medium">{row.approved_count}</TableCell>
                        <TableCell>
                          {row.pending_count > 0
                            ? <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">{row.pending_count}</Badge>
                            : <span className="text-muted-foreground text-sm">—</span>}
                        </TableCell>
                        <TableCell><ProgressBar pct={row.percentage} /></TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </>
        )}

        {view.mode === 'students' && (
          <StudentsList view={view} onOpenStudent={(id, name) =>
            setView({ mode: 'student', studentId: id, studentName: name })} />
        )}

        {view.mode === 'student' && <StudentDetail studentId={view.studentId} />}
      </div>
    </AdminLayout>
  );
}

function StudentsList({ view, onOpenStudent }: {
  view: StudentsView;
  onOpenStudent: (id: number, name: string) => void;
}) {
  const [page, setPage]       = useState(1);
  const [search, setSearch]   = useState('');
  const [result, setResult]   = useState<StudentsPage | null>(null);
  const [loading, setLoading] = useState(true);

  const { scope, scopeId, filter } = view;

  useEffect(() => { setPage(1); }, [scope, scopeId, filter, search]);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const r = await adminApi.journeyOverview.students({
        scope, scope_id: scopeId, filter, search: search || undefined, page, per_page: 20,
      });
      setResult(unwrap<StudentsPage>(r.data, 'data'));
    } catch {
      toast.error('فشل تحميل قائمة الطلاب');
    } finally {
      setLoading(false);
    }
  }, [scope, scopeId, filter, search, page]);

  useEffect(() => {
    const t = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  const students = result?.data ?? [];
  const lastPage = result?.meta?.last_page ?? 1;

  return (
    <>
      <div className="flex items-center gap-3">
        <Input
          className="max-w-xs"
          placeholder="بحث بالاسم أو البريد…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        {result?.meta?.total != null && (
          <span className="text-sm text-muted-foreground">{result.meta.total} طالب</span>
        )}
      </div>

      {loading && <div className="text-center py-20 text-muted-foreground">جارٍ التحميل…</div>}

      {!loading && (
        <>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">الطالب</TableHead>
                  <TableHead className="text-right">المدرسة</TableHead>
                  <TableHead className="text-right">الميسر</TableHead>
                  <TableHead className="text-right">النقاط</TableHead>
                  <TableHead className="text-right">الحالة</TableHead>
                  <TableHead className="text-right">التقدم</TableHead>
                  <TableHead className="text-right">تنزيل</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {students.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                      لا توجد بيانات
                    </TableCell>
                  </TableRow>
                )}
                {students.map(s => (
                  <TableRow
                    key={s.id}
                    className="cursor-pointer hover:bg-muted/40"
                    onClick={() => onOpenStudent(s.id, s.name)}
                  >
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell className="text-muted-foreground text-sm">{s.school ?? '—'}</TableCell>
                    <TableCell className="text-muted-foreground text-sm">{s.teacher_name ?? '—'}</TableCell>
                    <TableCell className="font-medium">{s.earned} / {s.total_possible}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {s.completed && (
                          <Badge className="bg-green-100 text-green-700 hover:bg-green-100">مكتمل</Badge>
                        )}
                        {s.has_passport && (
                          <Badge className="bg-primary/10 text-primary hover:bg-primary/10">جواز</Badge>
                        )}
                        {s.has_badge && (
                          <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">شارة</Badge>
                        )}
                        {!s.completed && !s.has_passport && !s.has_badge && (
                          <span className="text-muted-foreground text-sm">—</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell><ProgressBar pct={s.percentage} /></TableCell>
                    <TableCell onClick={e => e.stopPropagation()}>
                      <PassportDownloads pdf_url={s.pdf_url} badge_url={s.badge_url} name={s.name} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {lastPage > 1 && (
            <div className="flex items-center justify-center gap-3">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
                السابق
              </Button>
              <span className="text-sm text-muted-foreground">صفحة {page} من {lastPage}</span>
              <Button variant="outline" size="sm" disabled={page >= lastPage} onClick={() => setPage(p => p + 1)}>
                التالي
              </Button>
            </div>
          )}
        </>
      )}
    </>
  );
}

function StudentDetail({ studentId }: { studentId: number }) {
  const [data, setData]       = useState<StudentJourneyData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    adminApi.journeyOverview.studentDetail(studentId)
      .then(r => setData(unwrap<StudentJourneyData>(r.data, 'student')))
      .catch(() => toast.error('فشل تحميل بيانات الطالب'))
      .finally(() => setLoading(false));
  }, [studentId]);

  if (loading) return <div className="text-center py-20 text-muted-foreground">جارٍ التحميل…</div>;
  if (!data) return <div className="text-center py-20 text-muted-foreground">لا توجد بيانات</div>;

  return <StudentJourneyProgress data={data} />;
}
