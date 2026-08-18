import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Search, Trash2 } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { ColumnToggle } from '@/components/admin/TableControls';
import { useColumnVisibility, type ColumnConfig } from '@/hooks/useAdminTable';
import { cn } from '@/lib/utils';
import { adminApi, type PaginatedMeta } from '@/services/adminApiService';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { DateField } from '@/components/ui/date-field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { AdminShimmer } from '@/components/admin/ui/AdminShimmer';
import { AdminTableShell } from '@/components/admin/ui/AdminTableShell';
import { AdminPagination } from '@/components/admin/ui/AdminPagination';

interface LogEntry {
  id: number;
  event: string;
  description: string;
  subject_type: string | null;
  subject_id: number | null;
  subject: { id: number; display: string } | null;
  causer: { id: number; name: string; role: string } | null;
  properties: { attributes?: Record<string, unknown>; old?: Record<string, unknown> } | null;
  created_at: string;
}

interface LogsFilters {
  event: string;
  subject: string;
  dateFrom: string;
  dateTo: string;
}

const EMPTY_FILTERS: LogsFilters = { event: '', subject: '', dateFrom: '', dateTo: '' };

const fmtDate = (d?: string) => {
  if (!d) return '—';
  const dt = new Date(d);
  return `${String(dt.getDate()).padStart(2, '0')}-${String(dt.getMonth() + 1).padStart(2, '0')}-${dt.getFullYear()}`;
};

type LogsCol = 'expand' | 'time' | 'event' | 'subject' | 'actor';
const LOGS_COLS: ColumnConfig<LogsCol>[] = [
  { key: 'expand',  label: 'توسيع',    fixed: true,  defaultVisible: true },
  { key: 'time',    label: 'الوقت',    fixed: false, defaultVisible: true },
  { key: 'event',   label: 'الحدث',    fixed: true,  defaultVisible: true },
  { key: 'subject', label: 'الموضوع',  fixed: false, defaultVisible: true },
  { key: 'actor',   label: 'بواسطة',   fixed: false, defaultVisible: true },
];

const eventBadge: Record<string, string> = {
  created: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  updated: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
  deleted: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200',
};

export default function AdminLogsPage() {
  const { isVisible, toggleColumn, visibleColumns } = useColumnVisibility(LOGS_COLS, 'admin-logs-cols');
  const [items, setItems] = useState<LogEntry[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  /** Form values — changing these alone does not hit the API. */
  const [draft, setDraft] = useState<LogsFilters>(EMPTY_FILTERS);
  /** Filters last submitted via بحث / مسح — what `load` actually sends. */
  const [applied, setApplied] = useState<LogsFilters>(EMPTY_FILTERS);
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, unknown> = { page, per_page: perPage };
      if (applied.event) params.event = applied.event;
      if (applied.subject) params.subject_type = applied.subject;
      if (applied.dateFrom) params.date_from = applied.dateFrom;
      if (applied.dateTo) params.date_to = applied.dateTo;
      const res = await adminApi.logs.list(params);
      const payload = res.data as unknown as { data: LogEntry[]; meta?: PaginatedMeta };
      setItems(payload.data ?? []);
      setMeta(payload.meta);
      setSelected(new Set());
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل السجلات');
    } finally {
      setLoading(false);
    }
  }, [page, perPage, applied]);

  useEffect(() => { void load(); }, [load]);

  const runSearch = () => {
    setPage(1);
    setApplied({ ...draft });
  };

  const clearFilters = () => {
    setDraft(EMPTY_FILTERS);
    setPage(1);
    setApplied(EMPTY_FILTERS);
  };

  const toggleExpand = (id: number) =>
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

  const toggleSelect = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  const allSelected = items.length > 0 && items.every((l) => selected.has(l.id));
  const someSelected = selected.size > 0 && !allSelected;
  const toggleSelectAll = () =>
    setSelected((prev) => (prev.size === items.length ? new Set() : new Set(items.map((l) => l.id))));

  const headerState = useMemo<boolean | 'indeterminate'>(
    () => (allSelected ? true : someSelected ? 'indeterminate' : false),
    [allSelected, someSelected],
  );

  const handleBulkDelete = async () => {
    if (selected.size === 0) return;
    setDeleting(true);
    try {
      await adminApi.logs.bulkDelete(Array.from(selected));
      toast.success('تم حذف السجلات المحددة');
      await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل حذف السجلات');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AdminLayout title="سجل النشاط">
      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[130px] space-y-1">
            <Label className="text-xs">الحدث</Label>
            <Select
              value={draft.event || 'all'}
              onValueChange={(v) => setDraft((prev) => ({ ...prev, event: v === 'all' ? '' : v }))}
            >
              <SelectTrigger className="w-full"><SelectValue placeholder="كل الأحداث" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الأحداث</SelectItem>
                <SelectItem value="created">إنشاء</SelectItem>
                <SelectItem value="updated">تحديث</SelectItem>
                <SelectItem value="deleted">حذف</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex-1 min-w-[130px] space-y-1">
            <Label className="text-xs">نوع الموضوع</Label>
            <Input
              placeholder="مثال: User, Area"
              value={draft.subject}
              onChange={(e) => setDraft((prev) => ({ ...prev, subject: e.target.value }))}
              onKeyDown={(e) => { if (e.key === 'Enter') runSearch(); }}
              className="w-full"
            />
          </div>
          <div className="flex-1 min-w-[150px] space-y-1">
            <Label className="text-xs">من</Label>
            <DateField
              aria-label="من تاريخ"
              value={draft.dateFrom}
              onChange={(v) => setDraft((prev) => ({ ...prev, dateFrom: v }))}
            />
          </div>
          <div className="flex-1 min-w-[150px] space-y-1">
            <Label className="text-xs">إلى</Label>
            <DateField
              aria-label="إلى تاريخ"
              value={draft.dateTo}
              onChange={(v) => setDraft((prev) => ({ ...prev, dateTo: v }))}
            />
          </div>
          <Button onClick={runSearch} className="gap-1.5">
            <Search className="h-4 w-4" />
            بحث
          </Button>
          <Button variant="outline" onClick={clearFilters}>
            مسح
          </Button>
          <ColumnToggle columns={LOGS_COLS} visibleColumns={visibleColumns} onToggle={toggleColumn} />
          {selected.size > 0 && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" disabled={deleting}>
                  <Trash2 className="h-4 w-4 ml-1" />
                  حذف المحدد ({selected.size})
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle className="text-right">حذف السجلات المحددة</AlertDialogTitle>
                  <AlertDialogDescription className="text-right">
                    سيتم حذف {selected.size} سجل بشكل نهائي. لا يمكن التراجع عن هذا الإجراء.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>إلغاء</AlertDialogCancel>
                  <AlertDialogAction onClick={handleBulkDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                    حذف
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>

        <AdminTableShell>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8 pr-4">
                  <Checkbox
                    checked={headerState}
                    onCheckedChange={toggleSelectAll}
                    aria-label="تحديد الكل"
                  />
                </TableHead>
                <TableHead className="w-8 text-right" />
                <TableHead className={cn('text-right', !isVisible('time') && 'hidden')}>الوقت</TableHead>
                <TableHead className="text-right">الحدث</TableHead>
                <TableHead className={cn('text-right', !isVisible('subject') && 'hidden')}>الموضوع</TableHead>
                <TableHead className={cn('text-right', !isVisible('actor') && 'hidden')}>بواسطة</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <AdminShimmer cols={6} rows={5} />
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">لا توجد سجلات</TableCell></TableRow>
              ) : (
                items.map((log, idx) => (
                  <>
                    <TableRow key={log.id} className="admin-table-row admin-row-in cursor-pointer" style={{ animationDelay: `${idx * 25}ms` }} onClick={() => toggleExpand(log.id)}>
                      <TableCell className="pr-4" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={selected.has(log.id)}
                          onCheckedChange={() => toggleSelect(log.id)}
                          aria-label="تحديد السجل"
                        />
                      </TableCell>
                      <TableCell>
                        {log.properties && Object.keys(log.properties).length > 0
                          ? (expanded[log.id] ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />)
                          : null}
                      </TableCell>
                      <TableCell className={cn('text-xs text-muted-foreground pt-2whitespace-nowrap', !isVisible('time') && 'hidden')}>
                        {fmtDate(log.created_at)}
                      </TableCell>
                      <TableCell>
                        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${eventBadge[log.event] ?? 'bg-gray-100 text-gray-800'}`}>
                          {{ created: 'إنشاء', updated: 'تحديث', deleted: 'حذف' }[log.event] ?? log.event}
                        </span>
                      </TableCell>
                      <TableCell className={cn(!isVisible('subject') && 'hidden')}>
                        <span className="text-xs font-medium">{log.subject_type}</span>
                        {log.subject && <span className="text-xs text-muted-foreground pt-2ml-1">#{log.subject.display}</span>}
                      </TableCell>
                      <TableCell className={cn(!isVisible('actor') && 'hidden')}>
                        {log.causer ? (
                          <div>
                            <div className="text-sm">{log.causer.name}</div>
                            <Badge variant="outline" className="text-xs">{log.causer.role}</Badge>
                          </div>
                        ) : <span className="text-muted-foreground text-xs">النظام</span>}
                      </TableCell>
                    </TableRow>
                    {expanded[log.id] && log.properties && (
                      <TableRow key={`${log.id}-details`}>
                        <TableCell />
                        <TableCell />
                        <TableCell colSpan={4} className="bg-muted/30 text-xs">
                          <div className="grid grid-cols-2 gap-4 py-2">
                            {log.properties.old && (
                              <div>
                                <div className="font-medium mb-1 text-muted-foreground">قبل</div>
                                <pre className="whitespace-pre-wrap break-all">{JSON.stringify(log.properties.old, null, 2)}</pre>
                              </div>
                            )}
                            {log.properties.attributes && (
                              <div>
                                <div className="font-medium mb-1 text-muted-foreground">بعد</div>
                                <pre className="whitespace-pre-wrap break-all">{JSON.stringify(log.properties.attributes, null, 2)}</pre>
                              </div>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </>
                ))
              )}
            </TableBody>
          </Table>
        </AdminTableShell>

        <AdminPagination meta={meta} page={page} onPage={setPage} perPage={perPage} onPerPage={(n) => { setPerPage(n); setPage(1); }} />
      </div>
    </AdminLayout>
  );
}
