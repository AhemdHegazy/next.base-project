/**
 * Phase 2 Task 02-05 — Timesheet Grid (the flagship)
 *
 * Excel-like weekly grid that replaces the customer's per-engineer
 * Excel files. Path: `/timesheets/:id/edit`.
 *
 * Layout:
 *   Rows  = projects the engineer is assigned to + non-billable categories
 *   Cols  = Sun → Sat (the week the timesheet covers)
 *   Cells = numeric input for hours
 *
 * Behaviour:
 *   - Tab moves right, Enter moves down, Shift+Enter moves up
 *   - Auto-save 2s after the last keystroke (not on every keystroke)
 *   - Per-day column total turns red when >24h
 *   - Submit → confirmation → status changes, grid becomes read-only
 *   - Approved   → fully read-only
 *   - Rejected   → editable with the rejection reason banner at top
 *
 * Wrapped in `UserLayout` — the engineer shell (sidebar + topbar). The
 * inline `GridHeader` below still owns the week title, save/submit
 * actions, and the dirty/saved status line; it sits under the layout's
 * sticky top bar.
 */

import type { ComponentType, ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  Plus,
  Save,
  Send,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { addDays, format, isAfter, parseISO, startOfDay } from 'date-fns';
import { toast } from 'sonner';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { UserLayout } from '@/components/layout/UserLayout';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { cn } from '@/lib/utils';

import {
  useApproveTimesheet,
  useBulkSaveEntries,
  useMyAssignedProjects,
  useRejectTimesheet,
  useSubmitTimesheet,
  useTimesheet,
} from '@/hooks/useTimesheets';
import { useActiveNonBillableCategories } from '@/hooks/useNonBillableCategories';
import type { Project } from '@/types/project';
import type {
  BulkSaveRow,
  NonBillableCategory,
  Timesheet,
  TimesheetEntry,
} from '@/types/timesheet';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * A row in the grid is either a billable project or a non-billable
 * category. Both are unified under this discriminated shape so the
 * render loop can treat them the same way.
 */
type GridRow =
  | { kind: 'project'; key: string; projectId: string; project: Project }
  | { kind: 'non_billable'; key: string; category: NonBillableCategory };

/** State map: rowKey + dateStr → hours value as a string (so empty input = ""). */
type CellMap = Record<string, string>;

/** Per-cell notes: rowKey + dateStr → description text. */
type NotesMap = Record<string, string>;

/** Shared layout shape between UserLayout and AdminLayout. */
type LayoutComponent = ComponentType<{ children: ReactNode; title?: string }>;

/**
 * `user` — engineer editing their own timesheet. Grid is editable
 *          for draft/rejected, read-only for submitted/approved,
 *          and Submit is visible.
 * `admin` — admin/manager reviewing someone else's timesheet. Grid
 *           is always read-only (reviewers don't edit hours); the
 *           header gains Approve/Reject actions for submitted sheets.
 */
type GridVariant = 'user' | 'admin';

const cellKey = (rowKey: string, dateStr: string) => `${rowKey}__${dateStr}`;

/** Engineer route — `/timesheets/:id/edit`. */
export default function TimesheetGridPage() {
  return <TimesheetGridBase Layout={UserLayout} variant="user" />;
}

/** Admin/manager route — `/admin/timesheets/:id/edit`. */
export function AdminTimesheetGridPage() {
  return <TimesheetGridBase Layout={AdminLayout} variant="admin" />;
}

function TimesheetGridBase({
  Layout,
  variant,
}: {
  Layout: LayoutComponent;
  variant: GridVariant;
}) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: timesheet, isLoading, isError, refetch } = useTimesheet(id);
  const { data: assignedProjects = [] } = useMyAssignedProjects();
  const { data: nbCategoriesData } = useActiveNonBillableCategories();
  const nbCategories = nbCategoriesData?.data ?? [];

  /** Look up a non-billable category's display name by its key. */
  const nbLabel = useCallback(
    (key: string) => {
      const found = nbCategories.find(c => c.key === key);
      if (found) return found.name_en;
      // Fallback: format the snake_case key nicely
      return key.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    },
    [nbCategories],
  );

  const saveMutation = useBulkSaveEntries();
  const submitMutation = useSubmitTimesheet();
  const approveMutation = useApproveTimesheet();
  const rejectMutation = useRejectTimesheet();

  // The seven dates of the week, derived from the timesheet header.
  const weekDates = useMemo<string[]>(() => {
    if (!timesheet) return [];
    const start = parseISO(timesheet.week_start_date);
    return Array.from({ length: 7 }, (_, i) => format(addDays(start, i), 'yyyy-MM-dd'));
  }, [timesheet]);

  // The set of project rows that should be visible in the grid:
  // every project that has at least one existing entry, plus every
  // project the engineer is currently assigned to. Engineers can also
  // add additional rows on demand via the dropdown.
  const [visibleProjectIds, setVisibleProjectIds] = useState<Set<string>>(new Set());
  const [visibleNonBillable, setVisibleNonBillable] = useState<Set<NonBillableCategory>>(new Set());

  // The actual cell values — keyed by `${rowKey}__${dateStr}`.
  const [cells, setCells] = useState<CellMap>({});

  // Per-cell notes — keyed the same way as cells.
  const [notesCells, setNotesCells] = useState<NotesMap>({});

  // Hydrate state once the timesheet loads.
  useEffect(() => {
    if (!timesheet) return;

    const projectIds = new Set<string>();
    const nonBillable = new Set<NonBillableCategory>();
    const initialCells: CellMap = {};
    const initialNotes: NotesMap = {};

    for (const entry of timesheet.entries ?? []) {
      let rowKey: string | null = null;
      if (entry.project_id) {
        projectIds.add(entry.project_id);
        rowKey = `p_${entry.project_id}`;
      } else if (entry.non_billable_category) {
        nonBillable.add(entry.non_billable_category);
        rowKey = `nb_${entry.non_billable_category}`;
      }
      if (!rowKey) continue;

      if (entry.hours > 0) {
        initialCells[cellKey(rowKey, entry.work_date)] = entry.hours.toString();
      }
      if (entry.notes) {
        initialNotes[cellKey(rowKey, entry.work_date)] = entry.notes;
      }
    }

    setVisibleProjectIds(projectIds);
    setVisibleNonBillable(nonBillable);
    setCells(initialCells);
    setNotesCells(initialNotes);
  }, [timesheet]);

  // Auto-add assigned projects as rows when the assignment list loads
  // — this is the engineer's "starting set" so they don't have to
  // click "Add project" 5 times before they can log anything.
  useEffect(() => {
    if (assignedProjects.length === 0) return;
    setVisibleProjectIds(prev => {
      if (prev.size > 0) return prev; // already populated from existing entries
      return new Set(assignedProjects.map(p => p.id));
    });
  }, [assignedProjects]);

  // Build the ordered row list for rendering.
  const rows = useMemo<GridRow[]>(() => {
    if (!timesheet) return [];

    const projectMap = new Map(assignedProjects.map(p => [p.id, p]));
    // Pull project info from existing entries too — engineers can have
    // entries on a project they were once assigned to but no longer are.
    for (const entry of timesheet.entries ?? []) {
      if (entry.project && !projectMap.has(entry.project.id)) {
        projectMap.set(entry.project.id, {
          ...entry.project,
          status: 'active',
          created_at: '',
          updated_at: '',
        });
      }
    }

    const projectRows: GridRow[] = Array.from(visibleProjectIds)
      .map(id => projectMap.get(id))
      .filter((p): p is Project => Boolean(p))
      .sort((a, b) => a.code.localeCompare(b.code))
      .map(project => ({
        kind: 'project',
        key: `p_${project.id}`,
        projectId: project.id,
        project,
      }));

    const nbRows: GridRow[] = Array.from(visibleNonBillable)
      .sort((a, b) => nbLabel(a).localeCompare(nbLabel(b)))
      .map(category => ({
        kind: 'non_billable',
        key: `nb_${category}`,
        category,
      }));

    return [...projectRows, ...nbRows];
  }, [timesheet, assignedProjects, visibleProjectIds, visibleNonBillable]);

  // ----------------------------------------------------------------
  // Totals
  // ----------------------------------------------------------------

  const rowTotal = useCallback(
    (rowKey: string) =>
      weekDates.reduce((sum, date) => sum + (parseFloat(cells[cellKey(rowKey, date)] || '0') || 0), 0),
    [cells, weekDates],
  );

  const dayTotal = useCallback(
    (date: string) =>
      rows.reduce((sum, row) => sum + (parseFloat(cells[cellKey(row.key, date)] || '0') || 0), 0),
    [cells, rows],
  );

  const grandTotal = useMemo(
    () => weekDates.reduce((sum, date) => sum + dayTotal(date), 0),
    [weekDates, dayTotal],
  );

  // ----------------------------------------------------------------
  // Auto-save (debounced 2s after last edit, only if there are unsaved changes)
  // ----------------------------------------------------------------

  const [dirty, setDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Admins viewing someone else's sheet never edit — they approve/reject.
  // Engineers editing their own sheet are blocked once it's submitted/approved.
  const isReadOnly =
    !timesheet ||
    variant === 'admin' ||
    timesheet.status === 'submitted' ||
    timesheet.status === 'approved';

  const buildPayload = useCallback((): BulkSaveRow[] => {
    const payload: BulkSaveRow[] = [];
    for (const row of rows) {
      const rowIdentity =
        row.kind === 'project'
          ? { project_id: row.projectId }
          : { non_billable_category: row.category };

      for (const date of weekDates) {
        const key = cellKey(row.key, date);
        const raw = cells[key];
        const hours = parseFloat(raw || '0');
        const note = notesCells[key] || null;

        // Emit entry if it has hours or a note worth preserving.
        if (hours > 0 || note) {
          payload.push({
            ...rowIdentity,
            work_date: date,
            hours: Math.max(0, hours),
            overtime_hours: 0,
            notes: note,
          });
        }
      }
    }
    return payload;
  }, [rows, weekDates, cells, notesCells]);

  const persist = useCallback(
    (showToast: boolean) => {
      if (!id || isReadOnly) return;
      const payload = buildPayload();

      saveMutation.mutate(
        { timesheetId: id, rows: payload },
        {
          onSuccess: () => {
            setDirty(false);
            setLastSavedAt(new Date());
            if (showToast) toast.success('Saved.');
          },
          onError: error => {
            toast.error(error instanceof Error ? error.message : 'Save failed.');
          },
        },
      );
    },
    [id, isReadOnly, buildPayload, saveMutation],
  );

  useEffect(() => {
    if (!dirty || isReadOnly) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => persist(false), 2000);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [cells, notesCells, dirty, isReadOnly, persist]);

  // Warn before leaving if there are unsaved changes
  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  // ----------------------------------------------------------------
  // Cell editing + keyboard navigation
  // ----------------------------------------------------------------

  const inputRefs = useRef<Map<string, HTMLInputElement>>(new Map());

  const setCell = (rowKey: string, date: string, value: string) => {
    // Allow only numbers and a single decimal point.
    if (value !== '' && !/^\d*\.?\d*$/.test(value)) return;
    setCells(prev => ({ ...prev, [cellKey(rowKey, date)]: value }));
    setDirty(true);
  };

  const setNotes = (rowKey: string, date: string, value: string) => {
    setNotesCells(prev => ({ ...prev, [cellKey(rowKey, date)]: value }));
    setDirty(true);
  };

  const focusCell = (rowIndex: number, dayIndex: number) => {
    const row = rows[rowIndex];
    const date = weekDates[dayIndex];
    if (!row || !date) return;
    const input = inputRefs.current.get(cellKey(row.key, date));
    input?.focus();
    input?.select();
  };

  const handleKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>,
    rowIndex: number,
    dayIndex: number,
  ) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      const next = event.shiftKey ? rowIndex - 1 : rowIndex + 1;
      focusCell(Math.max(0, Math.min(rows.length - 1, next)), dayIndex);
    }
    // Tab moves right naturally because the inputs are in DOM order.
  };

  // ----------------------------------------------------------------
  // Add / remove rows
  // ----------------------------------------------------------------

  const addProjectRow = (projectId: string) => {
    setVisibleProjectIds(prev => new Set(prev).add(projectId));
  };

  const removeProjectRow = (projectId: string) => {
    const rowKey = `p_${projectId}`;
    setVisibleProjectIds(prev => {
      const next = new Set(prev);
      next.delete(projectId);
      return next;
    });
    // Also clear any cells and notes in that row.
    setCells(prev => {
      const next = { ...prev };
      for (const date of weekDates) {
        delete next[cellKey(rowKey, date)];
      }
      return next;
    });
    setNotesCells(prev => {
      const next = { ...prev };
      for (const date of weekDates) {
        delete next[cellKey(rowKey, date)];
      }
      return next;
    });
    setDirty(true);
  };

  const addNonBillableRow = (category: NonBillableCategory) => {
    setVisibleNonBillable(prev => new Set(prev).add(category));
  };

  const removeNonBillableRow = (category: NonBillableCategory) => {
    const rowKey = `nb_${category}`;
    setVisibleNonBillable(prev => {
      const next = new Set(prev);
      next.delete(category);
      return next;
    });
    setCells(prev => {
      const next = { ...prev };
      for (const date of weekDates) {
        delete next[cellKey(rowKey, date)];
      }
      return next;
    });
    setNotesCells(prev => {
      const next = { ...prev };
      for (const date of weekDates) {
        delete next[cellKey(rowKey, date)];
      }
      return next;
    });
    setDirty(true);
  };

  // ----------------------------------------------------------------
  // Submit flow
  // ----------------------------------------------------------------

  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [confirmReject, setConfirmReject] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const handleSubmit = async () => {
    if (!id) return;
    // Force a final save first so the submit reflects the latest state.
    await new Promise<void>(resolve => {
      const payload = buildPayload();
      saveMutation.mutate(
        { timesheetId: id, rows: payload },
        {
          onSuccess: () => {
            setDirty(false);
            setLastSavedAt(new Date());
            resolve();
          },
          onError: error => {
            toast.error(error instanceof Error ? error.message : 'Save failed.');
            resolve();
          },
        },
      );
    });

    submitMutation.mutate(id, {
      onSuccess: () => {
        toast.success('Timesheet submitted for approval.');
        setConfirmSubmit(false);
      },
      onError: error => {
        toast.error(error instanceof Error ? error.message : 'Submit failed.');
      },
    });
  };

  // ----------------------------------------------------------------
  // Render
  // ----------------------------------------------------------------

  if (isLoading) {
    return (
      <Layout title="Timesheet">
        <GridSkeleton />
      </Layout>
    );
  }
  if (isError || !timesheet) {
    return (
      <Layout title="Timesheet">
        <div className="mx-auto max-w-md py-12 text-center">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Couldn't load this timesheet</AlertTitle>
            <AlertDescription>
              {' '}
              <button
                type="button"
                onClick={() => refetch()}
                className="underline underline-offset-2"
              >
                Try again
              </button>
              .
            </AlertDescription>
          </Alert>
        </div>
      </Layout>
    );
  }

  const availableProjectsToAdd = assignedProjects.filter(p => !visibleProjectIds.has(p.id));
  const availableNonBillable = nbCategories.filter(c => !visibleNonBillable.has(c.key as NonBillableCategory));

  // Browser tab reads e.g. "Week of 12 Apr 2026 · RegD ERP".
  const weekTitle = `Week of ${format(parseISO(timesheet.week_start_date), 'd MMM yyyy')}`;

  // Admin approve/reject — only when viewing an admin route AND the
  // sheet is still in the reviewer's queue (submitted, not yet decided).
  const canReview = variant === 'admin' && timesheet.status === 'submitted';

  const handleApprove = () => {
    if (!id) return;
    approveMutation.mutate(id, {
      onSuccess: () => {
        toast.success('Timesheet approved.');
        navigate('/admin/timesheets');
      },
      onError: error => {
        toast.error(error instanceof Error ? error.message : 'Approve failed.');
      },
    });
  };

  const handleReject = () => {
    if (!id) return;
    const trimmed = rejectReason.trim();
    if (trimmed.length < 3) {
      toast.error('Reject reason is required.');
      return;
    }
    rejectMutation.mutate(
      { id, reason: trimmed },
      {
        onSuccess: () => {
          toast.success('Timesheet sent back.');
          setConfirmReject(false);
          setRejectReason('');
          navigate('/admin/timesheets');
        },
        onError: error => {
          toast.error(error instanceof Error ? error.message : 'Reject failed.');
        },
      },
    );
  };

  return (
    <Layout title={weekTitle}>
      <GridHeader
        timesheet={timesheet}
        dirty={dirty}
        lastSavedAt={lastSavedAt}
        isSaving={saveMutation.isPending}
        isSubmitting={submitMutation.isPending}
        isReadOnly={isReadOnly}
        onSaveDraft={() => persist(true)}
        onSubmit={() => setConfirmSubmit(true)}
        grandTotal={grandTotal}
        variant={variant}
        canReview={canReview}
        isApproving={approveMutation.isPending}
        isRejecting={rejectMutation.isPending}
        onApprove={handleApprove}
        onRequestReject={() => setConfirmReject(true)}
      />

      <div className="pt-4">
        {timesheet.status === 'rejected' && timesheet.rejection_reason && (
          <Alert variant="destructive" className="mb-4">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>This timesheet was sent back</AlertTitle>
            <AlertDescription>{timesheet.rejection_reason}</AlertDescription>
          </Alert>
        )}

        {timesheet.status === 'approved' && (
          <Alert className="mb-4">
            <CheckCircle2 className="h-4 w-4" />
            <AlertTitle>Approved</AlertTitle>
            <AlertDescription>
              This timesheet is locked and feeds payroll. Contact your manager if a correction is needed.
            </AlertDescription>
          </Alert>
        )}

        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[960px] border-collapse text-sm [&_td]:border [&_td]:border-border [&_th]:border [&_th]:border-border">
              <thead>
                <tr className="border-b border-border bg-muted/50 text-xs uppercase">
                  <th className="sticky left-0 z-10 min-w-[260px] bg-muted/50 px-3 py-3 text-left font-medium">
                    Project / Category
                  </th>
                  <th className="px-2 py-3 text-center font-medium text-muted-foreground">C/T</th>
                  {weekDates.map((date, i) => {
                    const isWeekend = i === 5 || i === 6; // Fri / Sat
                    const isFutureCol = isAfter(startOfDay(parseISO(date)), startOfDay(new Date()));
                    const isToday = format(new Date(), 'yyyy-MM-dd') === date;
                    return (
                      <th
                        key={date}
                        className={cn(
                          'min-w-[70px] px-2 py-3 text-center font-medium',
                          isWeekend && 'bg-muted',
                          isFutureCol && 'text-muted-foreground/50',
                          isToday && 'bg-primary/10',
                        )}
                      >
                        <div>{DAY_LABELS[i]}</div>
                        <div className="text-[10px] text-muted-foreground">
                          {format(parseISO(date), 'd')}
                        </div>
                      </th>
                    );
                  })}
                  <th className="min-w-[70px] px-2 py-3 text-center font-medium">Total</th>
                  {!isReadOnly && <th className="w-10" />}
                </tr>
              </thead>

              <tbody>
                {rows.map((row, rowIndex) => (
                  <tr
                    key={row.key}
                    className={cn(
                      'border-b border-border',
                      row.kind === 'non_billable' && 'bg-muted/30',
                    )}
                  >
                    <td className="sticky left-0 z-10 bg-card px-3 py-2">
                      {row.kind === 'project' ? (
                        <>
                          <div className="font-medium text-foreground">{row.project.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {row.project.code}
                            {row.project.client_name ? ` · ${row.project.client_name}` : ''}
                          </div>
                        </>
                      ) : (
                        <div className="font-medium text-foreground">
                          {nbLabel(row.category)}
                        </div>
                      )}
                    </td>

                    <td className="px-2 py-2 text-center text-xs text-muted-foreground">
                      {row.kind === 'project' ? row.project.project_kind : '—'}
                    </td>

                    {weekDates.map((date, dayIndex) => {
                      const key = cellKey(row.key, date);
                      const value = cells[key] ?? '';
                      const hasNote = !!notesCells[key];
                      const isWeekend = dayIndex === 5 || dayIndex === 6;
                      const isFuture = isAfter(startOfDay(parseISO(date)), startOfDay(new Date()));
                      const cellDisabled = isReadOnly || isFuture;
                      const dayCellTotal = dayTotal(date);
                      const overflow = dayCellTotal > 24;
                      const rowLabel = row.kind === 'project' ? row.project.code : nbLabel(row.category);

                      return (
                        <td
                          key={date}
                          className={cn('px-1 py-1 group/cell relative', isWeekend && 'bg-muted/30', isFuture && 'bg-muted/50')}
                        >
                          <div className="relative">
                            <input
                              ref={el => {
                                if (el) inputRefs.current.set(key, el);
                                else inputRefs.current.delete(key);
                              }}
                              type="text"
                              inputMode="decimal"
                              value={value}
                              placeholder="0"
                              onChange={event => setCell(row.key, date, event.target.value)}
                              onKeyDown={event => handleKeyDown(event, rowIndex, dayIndex)}
                              disabled={cellDisabled}
                              className={cn(
                                'h-9 w-full rounded border border-border bg-transparent px-2 text-center font-mono text-sm placeholder:text-muted-foreground/40',
                                'focus:border-primary focus:bg-background focus:outline-none focus:ring-1 focus:ring-primary',
                                overflow && value && 'border-destructive bg-destructive/5',
                                cellDisabled && 'cursor-default opacity-70',
                              )}
                              aria-label={`${row.kind === 'project' ? row.project.code : row.category} on ${date}`}
                            />

                            {/* Notes indicator dot */}
                            {hasNote && (
                              <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-primary pointer-events-none" />
                            )}

                            {/* Edit mode: popover to add/edit notes (not for future days) */}
                            {!cellDisabled && (
                              <Popover>
                                <PopoverTrigger asChild>
                                  <button
                                    type="button"
                                    className={cn(
                                      'absolute -bottom-1 -right-1 h-4 w-4 rounded-full',
                                      'flex items-center justify-center bg-background border border-border shadow-sm',
                                      'opacity-0 transition-opacity group-hover/cell:opacity-100 focus:opacity-100',
                                      hasNote && 'opacity-60 border-primary/40',
                                    )}
                                    aria-label={`${hasNote ? 'Edit' : 'Add'} note for ${rowLabel} on ${format(parseISO(date), 'EEE d MMM')}`}
                                  >
                                    <MessageSquarePlus className="h-2.5 w-2.5 text-muted-foreground" />
                                  </button>
                                </PopoverTrigger>
                                <PopoverContent side="bottom" align="start" className="w-72">
                                  <div className="space-y-2">
                                    <label className="text-xs font-medium text-foreground">
                                      {rowLabel} — {format(parseISO(date), 'EEE d MMM')}
                                    </label>
                                    <Textarea
                                      dir="auto"
                                      value={notesCells[key] ?? ''}
                                      onChange={e => setNotes(row.key, date, e.target.value)}
                                      placeholder="What did you work on?"
                                      rows={3}
                                      maxLength={1000}
                                      className="text-sm"
                                    />
                                    <p className="text-right text-[10px] text-muted-foreground">
                                      {(notesCells[key] ?? '').length}/1000
                                    </p>
                                  </div>
                                </PopoverContent>
                              </Popover>
                            )}

                            {/* Read-only / future mode: tooltip showing the note */}
                            {cellDisabled && hasNote && (
                              <TooltipProvider delayDuration={200}>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-primary/80 cursor-help" />
                                  </TooltipTrigger>
                                  <TooltipContent side="bottom" className="max-w-xs">
                                    <p className="text-xs font-medium mb-1">{rowLabel} — {format(parseISO(date), 'EEE d MMM')}</p>
                                    <p dir="auto" className="text-xs whitespace-pre-wrap">{notesCells[key]}</p>
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            )}
                          </div>
                        </td>
                      );
                    })}

                    <td className="bg-muted/30 px-2 py-2 text-center font-mono text-sm font-semibold">
                      {rowTotal(row.key).toFixed(1)}
                    </td>

                    {!isReadOnly && (
                      <td className="px-1 py-2 text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Remove row"
                          onClick={() =>
                            row.kind === 'project'
                              ? removeProjectRow(row.projectId)
                              : removeNonBillableRow(row.category)
                          }
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}

                {rows.length === 0 && (
                  <tr>
                    <td
                      colSpan={isReadOnly ? 10 : 11}
                      className="px-3 py-8 text-center text-sm text-muted-foreground"
                    >
                      No rows yet. Use the buttons below to add a project or a non-billable category.
                    </td>
                  </tr>
                )}
              </tbody>

              {/* Day totals footer */}
              <tfoot>
                <tr className="border-t-2 border-border bg-muted/50 font-mono text-sm font-semibold">
                  <td colSpan={2} className="sticky left-0 z-10 bg-muted/50 px-3 py-2 text-right">
                    Day total
                  </td>
                  {weekDates.map(date => {
                    const total = dayTotal(date);
                    const overflow = total > 24;
                    return (
                      <td
                        key={date}
                        className={cn(
                          'px-2 py-2 text-center',
                          overflow && 'bg-destructive/10 text-destructive',
                        )}
                      >
                        {total.toFixed(1)}
                      </td>
                    );
                  })}
                  <td className="bg-primary/10 px-2 py-2 text-center text-base">
                    {grandTotal.toFixed(1)}
                  </td>
                  {!isReadOnly && <td />}
                </tr>
              </tfoot>
            </table>
          </CardContent>
        </Card>

        {/* Add row controls */}
        {!isReadOnly && (
          <div className="mt-4 flex flex-wrap gap-2">
            {availableProjectsToAdd.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm">
                    <Plus className="mr-2 h-4 w-4" />
                    Add project row
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="max-h-80 overflow-auto">
                  <DropdownMenuLabel>Your assigned projects</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {availableProjectsToAdd.map(project => (
                    <DropdownMenuItem key={project.id} onClick={() => addProjectRow(project.id)}>
                      <div>
                        <div className="font-medium">{project.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {project.code} · {project.client_name ?? '—'}
                        </div>
                      </div>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            {availableNonBillable.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm">
                    <Plus className="mr-2 h-4 w-4" />
                    Add non-billable
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="max-h-80 overflow-auto">
                  <DropdownMenuLabel>Categories</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {availableNonBillable.map(cat => (
                    <DropdownMenuItem
                      key={cat.key}
                      onClick={() => addNonBillableRow(cat.key as NonBillableCategory)}
                    >
                      {cat.name_en}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        )}

        {/* Tip strip */}
        {!isReadOnly && (
          <p className="mt-4 text-xs text-muted-foreground">
            Tip — Tab moves right, Enter moves down (Shift+Enter moves up). Auto-saves 2 seconds
            after you stop typing.
          </p>
        )}
      </div>

      <AlertDialog open={confirmSubmit} onOpenChange={setConfirmSubmit}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Submit this timesheet?</AlertDialogTitle>
            <AlertDialogDescription>
              Sending {grandTotal.toFixed(1)} hours to your manager for approval. After this you
              can't edit until they either approve or send it back.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleSubmit}
              disabled={submitMutation.isPending || saveMutation.isPending}
            >
              {submitMutation.isPending ? 'Submitting…' : 'Submit for approval'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Admin reject dialog — only reachable when variant === 'admin'. */}
      <AlertDialog open={confirmReject} onOpenChange={setConfirmReject}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send this timesheet back?</AlertDialogTitle>
            <AlertDialogDescription>
              The engineer will see the reason below and can edit + resubmit the week.
              Rejection is not final — nothing is deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="my-2">
            <Textarea
              value={rejectReason}
              onChange={event => setRejectReason(event.target.value)}
              placeholder="Why are you sending this back? (required)"
              rows={4}
              disabled={rejectMutation.isPending}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={rejectMutation.isPending}
              onClick={() => setRejectReason('')}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleReject}
              disabled={rejectMutation.isPending || rejectReason.trim().length < 3}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {rejectMutation.isPending ? 'Sending back…' : 'Send back'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Layout>
  );
}

function GridHeader({
  timesheet,
  dirty,
  lastSavedAt,
  isSaving,
  isSubmitting,
  isReadOnly,
  onSaveDraft,
  onSubmit,
  grandTotal,
  variant,
  canReview,
  isApproving,
  isRejecting,
  onApprove,
  onRequestReject,
}: {
  timesheet: Timesheet;
  dirty: boolean;
  lastSavedAt: Date | null;
  isSaving: boolean;
  isSubmitting: boolean;
  isReadOnly: boolean;
  onSaveDraft: () => void;
  onSubmit: () => void;
  grandTotal: number;
  variant: GridVariant;
  canReview: boolean;
  isApproving: boolean;
  isRejecting: boolean;
  onApprove: () => void;
  onRequestReject: () => void;
}) {
  const start = parseISO(timesheet.week_start_date);
  const end = parseISO(timesheet.week_end_date);

  let saveStatus = 'All changes saved';
  if (dirty) saveStatus = 'Unsaved changes';
  else if (isSaving) saveStatus = 'Saving…';
  else if (lastSavedAt) saveStatus = `Saved ${format(lastSavedAt, 'HH:mm:ss')}`;

  // Admin variant is always read-only — no save status noise needed.
  if (variant === 'admin') {
    saveStatus = `Submitted ${timesheet.submitted_at ? format(parseISO(timesheet.submitted_at), 'd MMM HH:mm') : ''}`.trim();
  }

  const hasAnyContent = grandTotal > 0;

  return (
    <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-base font-display font-bold text-foreground">
          {timesheet.employee?.display_name ?? 'Timesheet'} · {format(start, 'd MMM')} –{' '}
          {format(end, 'd MMM yyyy')}
        </h1>
        <p className="text-xs text-muted-foreground">
          {grandTotal.toFixed(1)} hours · {saveStatus}
        </p>
      </div>

      <div className="flex items-center gap-2">
        <StatusBadge status={timesheet.status} />

        {/* Engineer controls (variant === 'user', editable state). */}
        {variant === 'user' && !isReadOnly && (
          <>
            <Button variant="outline" size="sm" onClick={onSaveDraft} disabled={isSaving}>
              {isSaving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              Save draft
            </Button>
            <Button size="sm" onClick={onSubmit} disabled={isSubmitting || !hasAnyContent}>
              <Send className="mr-2 h-4 w-4" />
              Submit
            </Button>
          </>
        )}

        {/* Admin review controls — only while the sheet is pending. */}
        {canReview && (
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={onRequestReject}
              disabled={isApproving || isRejecting}
              className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <ThumbsDown className="mr-2 h-4 w-4" />
              Send back
            </Button>
            <Button
              size="sm"
              onClick={onApprove}
              disabled={isApproving || isRejecting}
            >
              {isApproving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <ThumbsUp className="mr-2 h-4 w-4" />
              )}
              Approve
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: Timesheet['status'] }) {
  const variant =
    status === 'approved' ? 'default'
    : status === 'submitted' ? 'outline'
    : status === 'rejected' ? 'destructive'
    : 'secondary';
  const label = status.charAt(0).toUpperCase() + status.slice(1);
  return (
    <Badge variant={variant}>
      {status === 'approved' && <Check className="mr-1 h-3 w-3" />}
      {label}
    </Badge>
  );
}

function GridSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-96 w-full" />
    </div>
  );
}
