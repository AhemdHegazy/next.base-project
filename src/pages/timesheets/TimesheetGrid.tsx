/**
 * Phase 2 Task 02-05 — Timesheet Grid (the flagship)
 *
 * Excel-like weekly grid that replaces the customer's per-engineer
 * Excel files. Path: `/timesheets/:id/edit`.
 *
 * Layout:
 *   Rows  = projects the engineer is assigned to + non-billable categories
 *   Cols  = the days the timesheet covers — a Sun→Sat week clipped to a
 *           calendar month, so 1 to 7 of them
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
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Info,
  ListChecks,
  Loader2,
  MessageSquarePlus,
  Plus,
  RotateCcw,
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
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { DatePickerInput } from '@/components/ui/date-picker-input';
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
import { LaravelApiError } from '@/integrations/laravel/client';

import {
  useApproveTimesheet,
  useBulkSaveEntries,
  useMyAssignedProjects,
  useRejectTimesheet,
  useReopenTimesheet,
  useSubmitTimesheet,
  useTimesheet,
  useTimesheetSalary,
} from '@/hooks/useTimesheets';
import { useActiveNonBillableCategories } from '@/hooks/useNonBillableCategories';
import { useWorkRules } from '@/hooks/useWorkRules';
import { useFeature } from '@/hooks/useFeatureFlags';
import { useSetBreadcrumb } from '@/contexts/BreadcrumbContext';
import { useAuth } from '@/contexts/AuthContext';
import { useAreaPath } from '@/hooks/useAreaPath';
import { CellAllocationPopover } from '@/components/timesheets/CellAllocationPopover';
import type { Project } from '@/types/project';
import type {
  BulkSaveRow,
  NonBillableCategory,
  ProjectBudgetWarning,
  TaskAllocation,
  Timesheet,
  TimesheetEntry,
  TimesheetLeave,
  TimesheetSalary,
} from '@/types/timesheet';
import { budgetLabel } from '@/utils/projectBudgetLabels';
import { timesheetGridLabel } from '@/utils/timesheetGridLabels';
import {
  formatDuration,
  formatDurationForEdit,
  isValidDurationInput,
  roundHours,
} from '@/utils/duration';
import { formatHours } from '@/utils/money';
import { allocationSum, cellValueFromAllocations, parseCellHours } from '@/utils/timesheetAllocations';
import { splitDayOvertimeByRow, splitLoggedDayHours } from '@/utils/timesheetOvertime';
import { segmentLabel } from '@/utils/timesheetSegment';

/**
 * A sheet covers a *segment* — one Sunday–Saturday week clipped to a calendar
 * month — so it can start on any weekday and hold anywhere from 1 to 7 days.
 * Label each column from its own date rather than its position in the week.
 */
const dayLabel = (date: string): string => format(parseISO(date), 'EEE');

function leaveColumnLabel(leave: TimesheetLeave): string {
  const name = leave.name.trim();
  return name !== '' ? name : timesheetGridLabel('leaveFallback');
}

function FooterRowLabel({
  label,
  hint,
  className,
}: {
  label: string;
  hint: string;
  className?: string;
}) {
  return (
    <td colSpan={2} className={cn('sticky left-0 z-10 px-3 py-2 text-left font-bold', className)}>
      <span className="inline-flex items-center gap-1.5">
        {label}
        <TooltipProvider delayDuration={200}>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="inline-flex text-muted-foreground hover:text-foreground"
                aria-label={hint}
              >
                <Info className="h-3.5 w-3.5 shrink-0" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top" className="max-w-xs text-xs font-sans font-normal">
              {hint}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </span>
    </td>
  );
}

/** Money is stored as integer piasters (1 EGP = 100 piasters). */
const formatEgp = (piasters: number): string =>
  (piasters / 100).toLocaleString('en-EG', {
    style: 'currency',
    currency: 'EGP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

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

/**
 * Per-cell task allocations: rowKey + dateStr → the task splits for that
 * day-cell. Only project rows carry these. When a cell has allocations,
 * its total is the SUM of them (the numeric input goes read-only) — this
 * mirrors the backend rule that cell hours === sum of allocations.
 */
type AllocMap = Record<string, TaskAllocation[]>;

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

/**
 * A day is either frozen (approved, feeds payroll), waiting on a reviewer,
 * or the engineer's to edit. Since partial submit these can all coexist
 * inside one week.
 */
type DayState = 'approved' | 'pending' | 'open';

/** Which cut-off the engineer picked in the submit dialog. */
type SubmitPreset = 'today' | 'week' | 'custom';

const cellKey = (rowKey: string, dateStr: string) => `${rowKey}__${dateStr}`;

/** Own-timesheet grid — `/timesheets/:id/edit` (engineer) and
 *  `/manager/my-timesheets/:id/edit` (manager). Engineers get the slim
 *  shell; admins/managers keep their management shell. */
export default function TimesheetGridPage() {
  const { user } = useAuth();
  const Layout = user?.role === 'user' ? UserLayout : AdminLayout;
  return <TimesheetGridBase Layout={Layout} variant="user" />;
}

/** Review grid — `/admin/timesheets/:id/edit` and
 *  `/manager/timesheets/:id/edit`. */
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
  const { area } = useAreaPath();

  const { data: timesheet, isLoading, isError, refetch } = useTimesheet(id);
  const { data: assignedProjects = [] } = useMyAssignedProjects(variant === 'user');
  const { data: nbCategoriesData } = useActiveNonBillableCategories();
  const nbCategories = nbCategoriesData?.data ?? [];
  // Work rules drive visual weekend highlighting on the grid.
  const { data: workRules } = useWorkRules();
  // Memoise the fallback so a missing workRules row doesn't reallocate
  // the array on every render and break the weekend/OT useCallback deps.
  const weekendDays = useMemo(
    () => workRules?.weekend_days ?? [5, 6],
    [workRules?.weekend_days],
  );
  const isWeekendDate = useCallback(
    (date: string) => weekendDays.includes(parseISO(date).getDay()),
    [weekendDays],
  );

  // Label the `:id` crumb with the timesheet's week (no-op in the
  // engineer shell, which renders no breadcrumb trail).
  useSetBreadcrumb([
    {
      match: id,
      label: timesheet
        ? segmentLabel(timesheet.week_start_date, timesheet.week_end_date)
        : undefined,
    },
  ]);

  // Weekly salary preview for the grid header. Literal admins only — the
  // hook stays disabled for managers and engineers, so `salary` is
  // undefined for them and the header's pay line never renders. Time
  // Tracking is an hours module; money lives in Payroll.
  const { data: salary } = useTimesheetSalary(id);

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
  const reopenMutation = useReopenTimesheet();
  const approveMutation = useApproveTimesheet();
  const rejectMutation = useRejectTimesheet();

  // The dates this sheet covers, derived from the timesheet header.
  //
  // A sheet is a week clipped to a calendar month, so this is 7 days for a
  // normal week but only 2 for the 30–31 Aug 2026 head segment. Always walk
  // week_start_date → week_end_date; never assume seven.
  const weekDates = useMemo<string[]>(() => {
    if (!timesheet) return [];
    const end = parseISO(timesheet.week_end_date);
    const dates: string[] = [];
    for (let day = parseISO(timesheet.week_start_date); day <= end; day = addDays(day, 1)) {
      dates.push(format(day, 'yyyy-MM-dd'));
    }
    return dates;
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

  // Per-cell task allocations — keyed the same way as cells. Only used
  // for project rows, and only when the tasks module is enabled.
  const [allocCells, setAllocCells] = useState<AllocMap>({});

  // The allocation picker only appears when the tasks module is on. When
  // it's off the grid behaves exactly as it did pre-tasks (no picker, no
  // allocations) while any previously-stored allocations still render.
  const tasksEnabled = useFeature('tasks');

  // Hydrate state once the timesheet loads — and only once per sheet.
  //
  // Every save invalidates the detail query, so this effect re-runs on
  // the refetched object a beat later. Re-seeding from that response
  // would throw away anything typed or picked in the meantime: a task
  // added to a still-0h cell is dropped from the payload (the backend
  // only stores entries that have hours), comes back missing, and the
  // grid would wipe it ~2s after the click. While the grid is open the
  // grid is the source of truth; the server round-trip is not.
  const hydratedIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!timesheet) return;
    if (hydratedIdRef.current === timesheet.id) return;
    hydratedIdRef.current = timesheet.id;

    const projectIds = new Set<string>();
    const nonBillable = new Set<NonBillableCategory>();
    const initialCells: CellMap = {};
    const initialNotes: NotesMap = {};
    const initialAllocs: AllocMap = {};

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

      // The backend stores the regular/OT split, but the grid shows
      // a single total-hours input per cell. Add them back together
      // when hydrating so the engineer sees what they actually logged.
      const cellTotal = (Number(entry.hours) || 0) + (Number(entry.overtime_hours) || 0);
      if (cellTotal > 0) {
        initialCells[cellKey(rowKey, entry.work_date)] = cellTotal.toString();
      }
      if (entry.notes) {
        initialNotes[cellKey(rowKey, entry.work_date)] = entry.notes;
      }
      if (entry.task_allocations && entry.task_allocations.length > 0) {
        initialAllocs[cellKey(rowKey, entry.work_date)] = entry.task_allocations.map((a) => ({
          task_id: a.task_id,
          hours: Number(a.hours) || 0,
          notes: a.notes ?? null,
          task: a.task ?? null,
        }));
      }
    }

    setVisibleProjectIds(projectIds);
    setVisibleNonBillable(nonBillable);
    setCells(initialCells);
    setNotesCells(initialNotes);
    setAllocCells(initialAllocs);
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
      weekDates.reduce((sum, date) => sum + parseCellHours(cells[cellKey(rowKey, date)]), 0),
    [cells, weekDates],
  );

  const dayTotal = useCallback(
    (date: string) =>
      rows.reduce((sum, row) => sum + parseCellHours(cells[cellKey(row.key, date)]), 0),
    [cells, rows],
  );

  const grandTotal = useMemo(
    () => weekDates.reduce((sum, date) => sum + dayTotal(date), 0),
    [weekDates, dayTotal],
  );

  const holidayByDate = useMemo(() => {
    const map = new Map<string, { date: string; name: string; on_weekend: boolean }>();
    for (const holiday of timesheet?.holidays ?? []) {
      map.set(holiday.date, holiday);
    }
    return map;
  }, [timesheet]);

  const leaveByDate = useMemo(() => {
    const map = new Map<string, TimesheetLeave>();
    for (const leave of timesheet?.leaves ?? []) {
      map.set(leave.date, leave);
    }
    return map;
  }, [timesheet]);

  const paidLeaveFractions = useMemo(() => {
    const fractions: Record<string, number> = {};
    for (const leave of timesheet?.leaves ?? []) {
      if (leave.is_paid) {
        fractions[leave.date] = leave.fraction;
      }
    }
    return fractions;
  }, [timesheet]);

  // Grid OT is display-only: daily cap on working days, all hours on
  // weekends, public holidays, and full paid-leave days. Payroll and the
  // review list do not use this.
  const hoursPerDay = timesheet?.hours_per_day
    || workRules?.standard_hours_per_day
    || 8;
  const holidayDates = useMemo(
    () => (timesheet?.holidays ?? []).map(holiday => holiday.date),
    [timesheet],
  );

  const overtimeByRow = useMemo(
    () =>
      splitDayOvertimeByRow(
        weekDates,
        rows.length,
        (rowIndex, date) => parseCellHours(cells[cellKey(rows[rowIndex].key, date)]),
        hoursPerDay,
        weekendDays,
        holidayDates,
        paidLeaveFractions,
      ),
    [rows, weekDates, cells, hoursPerDay, weekendDays, holidayDates, paidLeaveFractions],
  );

  const weekOvertime = useMemo(
    () => roundHours(overtimeByRow.reduce((sum, value) => sum + value, 0)),
    [overtimeByRow],
  );

  const weekRegular = useMemo(
    () => roundHours(Math.max(0, grandTotal - weekOvertime)),
    [grandTotal, weekOvertime],
  );

  const dayHoursByDate = useMemo(() => {
    const map = new Map<string, { regular: number; overtime: number }>();
    for (const date of weekDates) {
      map.set(
        date,
        splitLoggedDayHours(
          date,
          dayTotal(date),
          hoursPerDay,
          weekendDays,
          holidayDates,
          paidLeaveFractions,
        ),
      );
    }
    return map;
  }, [weekDates, dayTotal, hoursPerDay, weekendDays, holidayDates, paidLeaveFractions]);

  const restDayNotes = useMemo(
    () =>
      weekDates.flatMap(date => {
        const holiday = holidayByDate.get(date);
        if (holiday) {
          return [{ date, label: holiday.name }];
        }
        const leave = leaveByDate.get(date);
        if (leave) {
          return [{ date, label: leaveColumnLabel(leave) }];
        }
        if (isWeekendDate(date)) {
          return [{ date, label: 'Weekend' }];
        }
        return [];
      }),
    [weekDates, holidayByDate, leaveByDate, isWeekendDate],
  );

  // ----------------------------------------------------------------
  // Auto-save (debounced 2s after last edit, only if there are unsaved changes)
  // ----------------------------------------------------------------

  const [dirty, setDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Live hours-budget warnings from the last save — projects this save
  // pushed over their estimate. Drives the inline banner + toast.
  const [budgetWarnings, setBudgetWarnings] = useState<ProjectBudgetWarning[]>([]);

  const applyBudgetWarnings = useCallback(
    (warnings: ProjectBudgetWarning[], showSavedToast: boolean) => {
      setBudgetWarnings(warnings);
      if (warnings.length === 1) {
        const w = warnings[0];
        toast.warning(
          `${w.code} is over its estimated hours — ${budgetLabel('overBy').toLowerCase()} ${formatDuration(w.over_by)}.`,
        );
      } else if (warnings.length > 1) {
        toast.warning(`${warnings.length} projects are over their estimated hours.`);
      } else if (showSavedToast) {
        toast.success('Saved.');
      }
    },
    [],
  );

  // Admins viewing someone else's sheet never edit — they approve/reject.
  // For the engineer this is now only the WHOLE-SHEET gate: since partial
  // submit a week can be half locked and half open, so per-day state is what
  // actually decides each cell (see dayState below).
  const isReadOnly = !timesheet || variant === 'admin' || !timesheet.has_open_days;

  // Project/Category + C/T + one per day + Total, and the delete column
  // when the sheet is editable. Derived rather than hard-coded: a segment can
  // be as short as one day, so a fixed 11 would break the empty-state row.
  const emptyRowColSpan = weekDates.length + (isReadOnly ? 3 : 4);

  // Pulled out as plain strings so memos and effects depend on the values
  // rather than on the timesheet object's identity.
  const openFrom = timesheet?.open_from ?? '';
  const approvedThrough = timesheet?.approved_through ?? null;

  /**
   * Which of the three states a day is in.
   *
   * The locked range is always a PREFIX of the week, and `YYYY-MM-DD` sorts
   * lexicographically the same way it sorts chronologically — so all three
   * states fall out of plain string comparisons, with no date parsing and no
   * timezone to get wrong.
   */
  const dayState = useCallback(
    (date: string): DayState => {
      if (approvedThrough && date <= approvedThrough) return 'approved';
      if (openFrom && date < openFrom) return 'pending';
      return 'open';
    },
    [approvedThrough, openFrom],
  );

  /**
   * The first open column, when part of the week is locked. Gets a hard
   * left border — "everything left of this line is settled" reads at a
   * glance in a way no amount of cell tinting does.
   */
  const boundaryDate =
    timesheet && openFrom > timesheet.week_start_date && openFrom <= timesheet.week_end_date
      ? openFrom
      : null;

  const buildPayload = useCallback((): BulkSaveRow[] => {
    const payload: BulkSaveRow[] = [];
    for (const row of rows) {
      const rowIdentity =
        row.kind === 'project'
          ? { project_id: row.projectId }
          : { non_billable_category: row.category };

      for (const date of weekDates) {
        // Locked days are left out entirely. The save is wipe-and-replace
        // across the OPEN range only, and the server rejects any row on a
        // submitted or approved day (TIMESHEET_DATE_LOCKED) — sending one
        // would fail the whole save, autosave included.
        if (openFrom && date < openFrom) continue;

        const key = cellKey(row.key, date);
        const note = notesCells[key] || null;

        // Allocations (project rows only) are the source of truth for the
        // cell total when present — sum them and ship the splits. Otherwise
        // fall back to the raw typed hours.
        const allocs =
          row.kind === 'project' && tasksEnabled ? allocCells[key] ?? [] : [];
        const hours =
          allocs.length > 0
            ? allocationSum(allocs)
            : parseCellHours(cells[key]);

        // Emit entry if it has hours or a note worth preserving. The
        // frontend only sends the logged total; regular vs OT is a
        // read-time classification (daily on the grid, weekly on the
        // review table, monthly on payroll).
        if (hours > 0 || note) {
          payload.push({
            ...rowIdentity,
            work_date: date,
            hours: Math.max(0, hours),
            notes: note,
            ...(allocs.length > 0
              ? {
                  task_allocations: allocs.map((a) => ({
                    task_id: a.task_id,
                    hours: Number(a.hours) || 0,
                    notes: a.notes ?? null,
                  })),
                }
              : {}),
          });
        }
      }
    }
    return payload;
  }, [rows, weekDates, cells, notesCells, allocCells, tasksEnabled, openFrom]);

  const persist = useCallback(
    (showToast: boolean) => {
      if (!id || isReadOnly) return;
      const payload = buildPayload();

      saveMutation.mutate(
        { timesheetId: id, rows: payload },
        {
          onSuccess: saved => {
            setDirty(false);
            setLastSavedAt(new Date());
            applyBudgetWarnings(saved?.warnings ?? [], showToast);
          },
          onError: error => {
            // Someone else moved the lock while this grid was open — a
            // second tab, or a reviewer acting on the week. Refetching is
            // the fix; a red toast re-firing every 2 seconds is not.
            if (error instanceof LaravelApiError && error.code === 'TIMESHEET_DATE_LOCKED') {
              toast.info('This sheet was submitted elsewhere — refreshing.');
              void refetch();
              return;
            }
            toast.error(error instanceof Error ? error.message : 'Save failed.');
          },
        },
      );
    },
    [id, isReadOnly, buildPayload, saveMutation, applyBudgetWarnings, refetch],
  );

  useEffect(() => {
    if (!dirty || isReadOnly) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => persist(false), 2000);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [cells, notesCells, allocCells, dirty, isReadOnly, persist]);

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
  const [focusedCell, setFocusedCell] = useState<string | null>(null);

  const setCell = (rowKey: string, date: string, value: string) => {
    if (value !== '' && !isValidDurationInput(value)) return;
    setCells(prev => ({ ...prev, [cellKey(rowKey, date)]: value }));
    setDirty(true);
  };

  const handleCellFocus = (rowKey: string, date: string) => {
    const key = cellKey(rowKey, date);
    setFocusedCell(key);
    setCells(prev => {
      const parsed = parseCellHours(prev[key] ?? '');
      if (parsed <= 0) return prev;
      return { ...prev, [key]: formatDurationForEdit(parsed) };
    });
  };

  const handleCellBlur = (rowKey: string, date: string) => {
    const key = cellKey(rowKey, date);
    setFocusedCell(null);
    setCells(prev => {
      const parsed = parseCellHours(prev[key] ?? '');
      if (parsed <= 0) return { ...prev, [key]: '' };
      return { ...prev, [key]: formatDurationForEdit(parsed) };
    });
  };

  const setNotes = (rowKey: string, date: string, value: string) => {
    setNotesCells(prev => ({ ...prev, [cellKey(rowKey, date)]: value }));
    setDirty(true);
  };

  // Replace a cell's task allocations. The cell total is derived from the
  // allocation sum and mirrored back into `cells` so the row/day/grand
  // totals (which read `cells`) stay correct without special-casing them.
  const setAllocations = (rowKey: string, date: string, next: TaskAllocation[]) => {
    const key = cellKey(rowKey, date);
    setAllocCells(prev => {
      const copy = { ...prev };
      if (next.length === 0) delete copy[key];
      else copy[key] = next;
      return copy;
    });
    setCells(prev => ({ ...prev, [key]: cellValueFromAllocations(prev[key] ?? '', next) }));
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
    // Also clear any cells, notes and allocations in that row.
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
    setAllocCells(prev => {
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
  const [submitPreset, setSubmitPreset] = useState<SubmitPreset>('today');
  const [customThrough, setCustomThrough] = useState<Date | undefined>(undefined);

  const [confirmReopen, setConfirmReopen] = useState(false);
  const [reopenFrom, setReopenFrom] = useState<Date | undefined>(undefined);
  const [reopenReason, setReopenReason] = useState('');

  const todayStr = format(new Date(), 'yyyy-MM-dd');

  // A preset is offered only if its date is inside the open range.
  const presetTodayStr = useMemo(() => {
    if (!timesheet) return null;
    const capped = todayStr > timesheet.week_end_date ? timesheet.week_end_date : todayStr;
    return capped >= timesheet.open_from ? capped : null;
  }, [timesheet, todayStr]);

  const submitThrough = useMemo<string | null>(() => {
    if (!timesheet) return null;
    switch (submitPreset) {
      case 'today':
        return presetTodayStr;
      case 'week':
        return timesheet.week_end_date;
      case 'custom':
        return customThrough ? format(customThrough, 'yyyy-MM-dd') : null;
    }
  }, [timesheet, submitPreset, presetTodayStr, customThrough]);

  /** Hours the engineer is actually committing — the open range up to the cut-off. */
  const submitRangeHours = useMemo(() => {
    if (!timesheet || !submitThrough) return 0;
    let sum = 0;
    for (const date of weekDates) {
      if (date < timesheet.open_from || date > submitThrough) continue;
      sum += dayTotal(date);
    }
    return sum;
  }, [timesheet, submitThrough, weekDates, dayTotal]);

  const submitIsFuture = !!submitThrough && submitThrough > todayStr;

  // Default the cut-off to today while the week is still running, and to the
  // whole week once it has passed. Reset each time the dialog opens so a
  // stale pick can't carry over.
  const openSubmitDialog = useCallback(() => {
    setSubmitPreset(presetTodayStr ? 'today' : 'week');
    setCustomThrough(undefined);
    setConfirmSubmit(true);
  }, [presetTodayStr]);

  const handleReopen = () => {
    if (!id || !reopenFrom) return;
    reopenMutation.mutate(
      { id, fromDate: format(reopenFrom, 'yyyy-MM-dd'), reason: reopenReason.trim() },
      {
        onSuccess: () => {
          toast.success(`Reopened from ${format(reopenFrom, 'd MMM')}.`);
          setConfirmReopen(false);
          setReopenReason('');
          setReopenFrom(undefined);
        },
        onError: error => {
          toast.error(error instanceof Error ? error.message : 'Reopen failed.');
        },
      },
    );
  };

  const handleSubmit = async () => {
    if (!id) return;
    // Force a final save first so the submit reflects the latest state.
    await new Promise<void>(resolve => {
      const payload = buildPayload();
      saveMutation.mutate(
        { timesheetId: id, rows: payload },
        {
          onSuccess: saved => {
            setDirty(false);
            setLastSavedAt(new Date());
            applyBudgetWarnings(saved?.warnings ?? [], false);
            resolve();
          },
          onError: error => {
            toast.error(error instanceof Error ? error.message : 'Save failed.');
            resolve();
          },
        },
      );
    });

    submitMutation.mutate(
      { id, throughDate: submitThrough },
      {
        onSuccess: () => {
          toast.success(
            submitThrough && timesheet && submitThrough < timesheet.week_end_date
              ? `Submitted through ${format(parseISO(submitThrough), 'd MMM')}. The rest of the sheet is still yours.`
              : 'Timesheet submitted for approval.',
          );
          setConfirmSubmit(false);
        },
        onError: error => {
          toast.error(error instanceof Error ? error.message : 'Submit failed.');
        },
      },
    );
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

  // Browser tab reads e.g. "30–31 Aug 2026 · Rigid ERP". Named by its real
  // range, since a sheet is a week clipped to a month and "Week of 30 Aug"
  // would not say which of the two segments this is.
  const weekTitle = segmentLabel(timesheet.week_start_date, timesheet.week_end_date);

  // Admin approve/reject — only when viewing an admin route AND the
  // sheet is still in the reviewer's queue (submitted, not yet decided).
  const canReview = variant === 'admin' && timesheet.status === 'submitted';

  const handleApprove = () => {
    if (!id) return;
    approveMutation.mutate(id, {
      onSuccess: () => {
        toast.success('Timesheet approved.');
        navigate(area('/timesheets'));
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
          navigate(area('/timesheets'));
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
        onSubmit={openSubmitDialog}
        canReopen={variant === 'admin' && !!timesheet.approved_through}
        onRequestReopen={() => setConfirmReopen(true)}
        grandTotal={grandTotal}
        dayHoursTotal={weekRegular}
        overtimeTotal={weekOvertime}
        variant={variant}
        canReview={canReview}
        isApproving={approveMutation.isPending}
        isRejecting={rejectMutation.isPending}
        onApprove={handleApprove}
        onRequestReject={() => setConfirmReject(true)}
        salary={salary}
      />

      <div className="pt-4">
        {timesheet.status === 'rejected' && timesheet.rejection_reason && (
          <Alert variant="destructive" className="mb-4">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>
              {timesheet.approved_through
                ? `Days from ${format(parseISO(timesheet.open_from), 'd MMM')} were sent back`
                : 'This timesheet was sent back'}
            </AlertTitle>
            <AlertDescription>
              {timesheet.rejection_reason}
              {timesheet.approved_through && (
                <>
                  {' '}
                  Anything approved through{' '}
                  {format(parseISO(timesheet.approved_through), 'd MMM')} stays approved.
                </>
              )}
            </AlertDescription>
          </Alert>
        )}

        {/* Fully approved — nothing left to do on this week. */}
        {timesheet.is_fully_approved && (
          <Alert className="mb-4">
            <CheckCircle2 className="h-4 w-4" />
            <AlertTitle>Approved</AlertTitle>
            <AlertDescription>
              This timesheet is locked and feeds payroll. Contact your manager if a correction is needed.
            </AlertDescription>
          </Alert>
        )}

        {/* Part of the week is approved, the rest is still the engineer's. */}
        {timesheet.is_partially_approved && timesheet.status !== 'rejected' && (
          <Alert className="mb-4">
            <CheckCircle2 className="h-4 w-4" />
            <AlertTitle>
              Approved through {format(parseISO(timesheet.approved_through!), 'd MMM')}
            </AlertTitle>
            <AlertDescription>
              Those days are locked and feed payroll. Everything from{' '}
              {format(parseISO(timesheet.open_from), 'd MMM')} is still yours to edit and submit.
            </AlertDescription>
          </Alert>
        )}

        {/* Waiting on a reviewer, but the tail is still open. */}
        {timesheet.status === 'submitted' && timesheet.has_open_days && (
          <Alert className="mb-4">
            <Clock className="h-4 w-4" />
            <AlertTitle>
              Submitted through{' '}
              {format(parseISO(timesheet.submitted_through ?? timesheet.week_end_date), 'd MMM')}
            </AlertTitle>
            <AlertDescription>
              Waiting on your manager. You can keep logging hours from{' '}
              {format(parseISO(timesheet.open_from), 'd MMM')} onward and submit them separately.
            </AlertDescription>
          </Alert>
        )}

        {budgetWarnings.length > 0 && (
          <Alert variant="destructive" className="mb-4">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>{budgetLabel('gridWarningTitle')}</AlertTitle>
            <AlertDescription>
              <ul className="mt-1 list-inside list-disc space-y-0.5">
                {budgetWarnings.map(w => (
                  <li key={w.project_id}>
                    <span className="font-medium">{w.code}</span> — {budgetLabel('overBy').toLowerCase()}{' '}
                    {formatDuration(w.over_by)} ({formatDuration(w.actual_hours)}/
                    {formatDuration(w.estimated_hours)})
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        <Card className="overflow-hidden border-border/80 shadow-sm">
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[960px] border-collapse text-sm [&_td]:border [&_td]:border-border/70 [&_th]:border [&_th]:border-border/70">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide">
                  <th className="sticky left-0 z-10 min-w-[260px] bg-muted/50 px-3 py-3 text-left font-medium">
                    Project / Category
                  </th>
                  <th className="px-2 py-3 text-center font-medium text-muted-foreground">C/T</th>
                  {weekDates.map(date => {
                    const isWeekend = isWeekendDate(date);
                    const holiday = holidayByDate.get(date);
                    const leave = leaveByDate.get(date);
                    const isFutureCol = isAfter(startOfDay(parseISO(date)), startOfDay(new Date()));
                    const isToday = format(new Date(), 'yyyy-MM-dd') === date;
                    // The lock state lives on the column header — a 2px bar
                    // across seven headers reads instantly, where thirty
                    // tinted cells just read as noise.
                    const colState = dayState(date);
                    const restLabel = holiday?.name
                      ?? (leave ? leaveColumnLabel(leave) : isWeekend ? 'Weekend' : null);
                    return (
                      <th
                        key={date}
                        className={cn(
                          'min-w-[80px] px-2 py-3 text-center font-medium',
                          isWeekend && 'bg-muted',
                          holiday && 'bg-amber-500/20',
                          leave && !holiday && 'bg-sky-500/20',
                          isFutureCol && 'text-muted-foreground/50',
                          isToday && !isWeekend && !holiday && !leave && 'bg-primary/10',
                          colState === 'approved' && 'border-t-2 border-t-emerald-500/50',
                          colState === 'pending' && 'border-t-2 border-t-amber-500/50',
                          date === boundaryDate && 'border-l-2 border-l-border',
                        )}
                        title={
                          restLabel
                            ? restLabel
                            : colState === 'approved'
                              ? 'Approved — feeds payroll'
                              : colState === 'pending'
                                ? 'Submitted, waiting on a reviewer'
                                : undefined
                        }
                      >
                        <div className="flex items-center justify-center gap-1">
                          {colState === 'approved' && (
                            <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                          )}
                          {colState === 'pending' && (
                            <Clock className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                          )}
                          {dayLabel(date)}
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          {format(parseISO(date), 'd')}
                        </div>
                        {restLabel && (
                          <div
                            className={cn(
                              'mt-0.5 text-[9px] font-semibold tracking-wide',
                              holiday
                                ? 'normal-case text-amber-800 dark:text-amber-400'
                                : leave
                                  ? 'normal-case text-sky-800 dark:text-sky-400'
                                  : 'uppercase text-amber-800 dark:text-amber-400',
                            )}
                          >
                            {restLabel}
                          </div>
                        )}
                      </th>
                    );
                  })}
                  <th
                    className="min-w-[76px] bg-primary/5 px-2 py-3 text-center font-semibold text-primary"
                    title="Row total hours"
                  >
                    Total
                  </th>
                  {!isReadOnly && <th className="w-10" />}
                </tr>
              </thead>

              <tbody>
                {rows.map((row) => {
                  const total = rowTotal(row.key);
                  return (
                  <tr
                    key={row.key}
                    className={cn(
                      'border-b border-border',
                      row.kind === 'non_billable' && 'bg-muted/30',
                      // Tint the whole row red when this project's team-wide
                      // logged hours have passed its estimate.
                      row.kind === 'project' && row.project.is_over_estimate &&
                        'bg-red-50 dark:bg-red-950/40',
                    )}
                  >
                    <td
                      className={cn(
                        'sticky left-0 z-10 px-3 py-2',
                        row.kind === 'project' && row.project.is_over_estimate
                          ? 'bg-red-50 dark:bg-red-950/40'
                          : 'bg-card',
                      )}
                    >
                      {row.kind === 'project' ? (
                        <>
                          <div className="flex items-start gap-1.5 font-medium text-foreground">
                            <span className="min-w-0 break-words">{row.project.name}</span>
                            {row.project.is_over_estimate && (
                              <TooltipProvider delayDuration={200}>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <AlertTriangle
                                      className="h-3.5 w-3.5 flex-shrink-0 text-destructive"
                                      aria-label={budgetLabel('overEstimateBadge')}
                                    />
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    {budgetLabel('overBy')} {formatDuration(row.project.over_by ?? 0)}
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            )}
                          </div>
                          <div className="break-all text-xs text-muted-foreground">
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
                      const rawValue = cells[key] ?? '';
                      const hasNote = !!notesCells[key];
                      const isWeekend = isWeekendDate(date);
                      const holiday = holidayByDate.get(date);
                      const leave = leaveByDate.get(date);
                      const isFuture = isAfter(startOfDay(parseISO(date)), startOfDay(new Date()));
                      const cellState = dayState(date);
                      const isLocked = cellState !== 'open';
                      const cellDisabled = isReadOnly || isFuture || isLocked;
                      const dayCellTotal = dayTotal(date);
                      const overflow = dayCellTotal > 24;
                      const rowLabel = row.kind === 'project' ? row.project.code : nbLabel(row.category);

                      // Task allocations apply only to project rows when the
                      // tasks module is on. When a cell has them its total is
                      // the allocation sum and the input goes read-only.
                      const allocations =
                        row.kind === 'project' && tasksEnabled ? allocCells[key] ?? [] : [];
                      const allocCount = allocations.length;
                      const hasAllocations = allocCount > 0;

                      const isCellFocused = focusedCell === key;
                      const displayValue =
                        cellDisabled || hasAllocations
                          ? formatDuration(parseCellHours(rawValue), { emptyZero: true })
                          : isCellFocused
                            ? rawValue
                            : formatDuration(parseCellHours(rawValue), { emptyZero: true });

                      return (
                        <td
                          key={date}
                          className={cn(
                            'px-1 py-1 group/cell relative',
                            isWeekend && 'bg-muted/50',
                            holiday && 'bg-amber-500/15',
                            leave && !holiday && 'bg-sky-500/15',
                            isFuture && 'bg-muted/50',
                            // Lock state beats the weekend / holiday / leave tint.
                            cellState === 'approved' && 'bg-emerald-500/[0.06]',
                            cellState === 'pending' && 'bg-amber-500/[0.06]',
                            date === boundaryDate && 'border-l-2 border-l-border',
                          )}
                          title={holiday?.name ?? (leave ? leaveColumnLabel(leave) : undefined)}
                        >
                          <div className="relative">
                            <input
                              ref={el => {
                                if (el) inputRefs.current.set(key, el);
                                else inputRefs.current.delete(key);
                              }}
                              type="text"
                              inputMode="numeric"
                              value={displayValue}
                              placeholder="0"
                              onChange={event => setCell(row.key, date, event.target.value)}
                              onFocus={() => handleCellFocus(row.key, date)}
                              onBlur={() => handleCellBlur(row.key, date)}
                              onKeyDown={event => handleKeyDown(event, rowIndex, dayIndex)}
                              disabled={cellDisabled}
                              readOnly={hasAllocations}
                              title={
                                cellState === 'approved'
                                  ? 'Approved — these hours feed payroll'
                                  : cellState === 'pending'
                                    ? 'Submitted — waiting on your manager'
                                    : hasAllocations
                                      ? 'Split across tasks — edit in the task panel'
                                      : 'Type 6:30 or 6 30 for hours and minutes'
                              }
                              className={cn(
                                'h-9 w-full rounded-md border border-border/80 bg-background/80 px-1 text-center font-mono text-xs shadow-sm sm:text-sm',
                                'placeholder:text-muted-foreground/40',
                                'focus:border-primary focus:bg-background focus:outline-none focus:ring-2 focus:ring-primary/20',
                                overflow && rawValue && 'border-destructive bg-destructive/5 focus:ring-destructive/20',
                                cellDisabled && 'cursor-default shadow-none',
                                // Only genuinely empty days get faded. A locked
                                // cell holds the hours payroll will pay —
                                // dimming it would say the opposite.
                                cellDisabled && !isLocked && 'bg-muted/30 opacity-70',
                                cellState === 'approved' && 'border-emerald-500/25 bg-emerald-500/5',
                                cellState === 'pending' && 'border-amber-500/25 bg-amber-500/5',
                                hasAllocations && !cellDisabled && 'cursor-default border-primary/30 bg-primary/5',
                              )}
                              aria-label={`${row.kind === 'project' ? row.project.code : row.category} on ${date}`}
                            />

                            {/* Notes indicator dot */}
                            {hasNote && (
                              <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-primary pointer-events-none" />
                            )}

                            {/* Edit mode (project row + tasks module on): the
                                allocation popover owns both the task split AND
                                the free-text note. */}
                            {row.kind === 'project' && tasksEnabled && !cellDisabled ? (
                              <CellAllocationPopover
                                projectId={row.projectId}
                                date={date}
                                rowLabel={rowLabel}
                                currentEmployeeId={timesheet.employee_id}
                                cellHours={rawValue}
                                allocations={allocations}
                                note={notesCells[key] ?? ''}
                                disabled={false}
                                onChangeAllocations={next => setAllocations(row.key, date, next)}
                                onChangeNote={val => setNotes(row.key, date, val)}
                              >
                                <button
                                  type="button"
                                  className={cn(
                                    'absolute -bottom-1 -end-1 flex h-5 items-center justify-center rounded-full border shadow-md transition-all',
                                    'opacity-0 group-hover/cell:opacity-100 focus:opacity-100',
                                    hasAllocations || hasNote
                                      ? 'border-primary/40 bg-primary text-primary-foreground opacity-90'
                                      : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-primary',
                                    hasAllocations ? 'min-w-5 gap-0.5 px-1' : 'w-5',
                                  )}
                                  aria-label={`${hasAllocations ? `${allocCount} task allocation${allocCount > 1 ? 's' : ''} —` : 'Split by task or add a note'} for ${rowLabel} on ${format(parseISO(date), 'EEE d MMM')}`}
                                >
                                  {hasAllocations ? (
                                    <>
                                      <ListChecks className="h-2.5 w-2.5" />
                                      <span className="text-[9px] font-semibold leading-none tabular-nums">{allocCount}</span>
                                    </>
                                  ) : (
                                    <MessageSquarePlus className="h-2.5 w-2.5 text-muted-foreground" />
                                  )}
                                </button>
                              </CellAllocationPopover>
                            ) : (
                              // Non-billable rows, or tasks module off: note-only popover.
                              !cellDisabled && (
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
                              )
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

                            {/* Read-only / future mode: badge showing this cell
                                was split across tasks. */}
                            {cellDisabled && hasAllocations && (
                              <span
                                className="pointer-events-none absolute -bottom-1 -right-1 flex h-4 min-w-4 items-center justify-center gap-0.5 rounded-full border border-accent/40 bg-background px-0.5 text-accent shadow-sm"
                                title={`${allocCount} task${allocCount > 1 ? 's' : ''}`}
                              >
                                <ListChecks className="h-2.5 w-2.5" />
                                <span className="text-[9px] font-semibold leading-none tabular-nums">{allocCount}</span>
                              </span>
                            )}
                          </div>
                        </td>
                      );
                    })}

                    <td className="bg-muted/30 px-2 py-2 text-center font-mono text-sm font-semibold">
                      {formatDuration(total)}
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
                  );
                })}

                {rows.length === 0 && (
                  <tr>
                    <td
                      colSpan={emptyRowColSpan}
                      className="px-3 py-8 text-center text-sm text-muted-foreground"
                    >
                      No rows yet. Use the buttons below to add a project or a non-billable category.
                    </td>
                  </tr>
                )}
              </tbody>

              {/* Day totals footer */}
              <tfoot>
                <tr className="border-t-2 border-border bg-sky-500/10 font-mono text-sm">
                  <FooterRowLabel
                    label="Day hours"
                    hint="Regular hours for each day — up to hours per day on working days, and 0 on weekends, public holidays, and full leave days."
                    className="bg-sky-500/15 text-sky-900 dark:text-sky-200"
                  />
                  {weekDates.map(date => {
                    const split = dayHoursByDate.get(date);
                    return (
                      <td
                        key={date}
                        className={cn(
                          'px-2 py-2 text-center font-semibold text-sky-900 dark:text-sky-200',
                          isWeekendDate(date) && 'bg-muted/40',
                          holidayByDate.has(date) && 'bg-amber-500/15',
                          leaveByDate.has(date) && !holidayByDate.has(date) && 'bg-sky-500/15',
                        )}
                      >
                        {formatDuration(split?.regular ?? 0)}
                      </td>
                    );
                  })}
                  <td className="bg-sky-500/20 px-2 py-2 text-center text-base font-bold text-sky-900 dark:text-sky-200">
                    {formatDuration(weekRegular)}
                  </td>
                  {!isReadOnly && <td />}
                </tr>
                <tr className="bg-amber-500/10 font-mono text-sm">
                  <FooterRowLabel
                    label="Overtime"
                    hint="Hours past the daily cap, plus every hour on weekends, public holidays, and full leave days. Display only — not used by payroll."
                    className="bg-amber-500/15 text-amber-900 dark:text-amber-300"
                  />
                  {weekDates.map(date => {
                    const split = dayHoursByDate.get(date);
                    return (
                      <td
                        key={date}
                        className={cn(
                          'px-2 py-2 text-center font-semibold tabular-nums text-amber-900 dark:text-amber-300',
                          isWeekendDate(date) && 'bg-muted/40',
                          holidayByDate.has(date) && 'bg-amber-500/20',
                          leaveByDate.has(date) && !holidayByDate.has(date) && 'bg-sky-500/20',
                        )}
                      >
                        {formatDuration(split?.overtime ?? 0)}
                      </td>
                    );
                  })}
                  <td className="bg-amber-500/20 px-2 py-2 text-center text-base font-bold tabular-nums text-amber-900 dark:text-amber-300">
                    {formatDuration(weekOvertime)}
                  </td>
                  {!isReadOnly && <td />}
                </tr>
                <tr className="border-t border-border bg-emerald-500/10 font-mono text-sm">
                  <FooterRowLabel
                    label="Day total"
                    hint="Everything logged that day — regular hours plus overtime. Turns red if the day goes past 24 hours."
                    className="bg-emerald-500/15 text-emerald-950 dark:text-emerald-200"
                  />
                  {weekDates.map(date => {
                    const total = dayTotal(date);
                    const overflow = total > 24;
                    return (
                      <td
                        key={date}
                        className={cn(
                          'px-2 py-2 text-center font-semibold text-emerald-950 dark:text-emerald-200',
                          isWeekendDate(date) && 'bg-muted/40',
                          holidayByDate.has(date) && 'bg-amber-500/15',
                          leaveByDate.has(date) && !holidayByDate.has(date) && 'bg-sky-500/15',
                          overflow && 'bg-destructive/10 text-destructive',
                        )}
                      >
                        {formatDuration(total)}
                      </td>
                    );
                  })}
                  <td className="bg-emerald-500/20 px-2 py-2 text-center text-base font-bold text-emerald-950 dark:text-emerald-200">
                    {formatDuration(grandTotal)}
                  </td>
                  {!isReadOnly && <td />}
                </tr>
              </tfoot>
            </table>
          </CardContent>
        </Card>

        {restDayNotes.length > 0 && (
          <p className="mt-3 text-xs text-muted-foreground">
            {restDayNotes.map((note, index) => (
              <span key={note.date}>
                {index > 0 && ' · '}
                {format(parseISO(note.date), 'EEE d MMM')} — {note.label}
              </span>
            ))}
          </p>
        )}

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
          <p className="mt-4 rounded-lg border border-border/60 bg-muted/20 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">Tip</span> — Type hours as{' '}
            <kbd className="rounded border border-border/80 bg-background px-1 py-0.5 font-mono text-[10px]">
              6:30
            </kbd>{' '}
            or{' '}
            <kbd className="rounded border border-border/80 bg-background px-1 py-0.5 font-mono text-[10px]">
              6 30
            </kbd>
            . Tab moves right, Enter moves down (Shift+Enter moves up). Auto-saves 2 seconds after you stop
            typing.
          </p>
        )}

        {/* Only worth the space once part of the week is actually locked. */}
        {boundaryDate && (
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500/60" />
              Approved
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500/60" />
              Awaiting review
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full border border-border bg-background" />
              Open
            </span>
          </div>
        )}
      </div>

      <AlertDialog open={confirmSubmit} onOpenChange={setConfirmSubmit}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>How much of this week are you submitting?</AlertDialogTitle>
            <AlertDialogDescription>
              Days up to your cut-off lock while your manager reviews them. Everything after it
              stays yours to edit.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="my-1 space-y-3">
            <RadioGroup
              value={submitPreset}
              onValueChange={value => setSubmitPreset(value as SubmitPreset)}
              className="gap-2"
            >
              {presetTodayStr && (
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="today" id="submit-today" />
                  <Label htmlFor="submit-today" className="cursor-pointer font-normal">
                    Through today —{' '}
                    <span className="font-medium">
                      {format(parseISO(presetTodayStr), 'EEE d MMM')}
                    </span>
                  </Label>
                </div>
              )}

              <div className="flex items-center gap-2">
                <RadioGroupItem value="week" id="submit-week" />
                <Label htmlFor="submit-week" className="cursor-pointer font-normal">
                  All of it —{' '}
                  <span className="font-medium">
                    {format(parseISO(timesheet.week_end_date), 'EEE d MMM')}
                  </span>
                </Label>
              </div>

              <div className="flex items-center gap-2">
                <RadioGroupItem value="custom" id="submit-custom" />
                <Label htmlFor="submit-custom" className="cursor-pointer font-normal">
                  A specific date
                </Label>
              </div>
            </RadioGroup>

            {submitPreset === 'custom' && (
              <DatePickerInput
                value={customThrough}
                onChange={date => setCustomThrough(date ?? undefined)}
                minDate={parseISO(timesheet.open_from)}
                maxDate={parseISO(timesheet.week_end_date)}
                placeholder="Pick the last day to submit"
              />
            )}

            <div className="rounded-md border border-border/60 bg-muted/30 px-3 py-2 text-xs">
              {submitThrough ? (
                <>
                  Submitting{' '}
                  <span className="font-medium text-foreground">
                    {format(parseISO(timesheet.open_from), 'd MMM')} –{' '}
                    {format(parseISO(submitThrough), 'd MMM')}
                  </span>{' '}
                  · <span className="font-mono">{formatDuration(submitRangeHours)}</span>
                  {submitThrough < timesheet.week_end_date && (
                    <span className="mt-1 block text-muted-foreground">
                      {format(addDays(parseISO(submitThrough), 1), 'd MMM')} –{' '}
                      {format(parseISO(timesheet.week_end_date), 'd MMM')} stays open for you.
                    </span>
                  )}
                </>
              ) : (
                <span className="text-muted-foreground">Pick a cut-off date to continue.</span>
              )}
            </div>

            {submitIsFuture && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>That's past today</AlertTitle>
                <AlertDescription>
                  You'd be locking days that haven't happened yet — you won't be able to log
                  hours on them until your manager decides.
                </AlertDescription>
              </Alert>
            )}
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleSubmit}
              disabled={submitMutation.isPending || saveMutation.isPending || !submitThrough}
            >
              {submitMutation.isPending ? 'Submitting…' : 'Submit for approval'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Admin reopen dialog — the escape hatch for a mis-picked cut-off. */}
      <AlertDialog open={confirmReopen} onOpenChange={setConfirmReopen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reopen part of this week?</AlertDialogTitle>
            <AlertDialogDescription>
              Everything from the date you pick becomes editable for the engineer again. No hours
              are deleted, and days before it stay approved.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="my-1 space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="reopen-from">Reopen from</Label>
              <DatePickerInput
                value={reopenFrom}
                onChange={date => setReopenFrom(date ?? undefined)}
                minDate={parseISO(timesheet.week_start_date)}
                maxDate={
                  timesheet.approved_through
                    ? parseISO(timesheet.approved_through)
                    : parseISO(timesheet.week_end_date)
                }
                placeholder="Pick the first day to reopen"
              />
            </div>
            <Textarea
              value={reopenReason}
              onChange={event => setReopenReason(event.target.value)}
              placeholder="Why are you reopening this? (required — the engineer sees it)"
              rows={3}
              disabled={reopenMutation.isPending}
            />
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={reopenMutation.isPending}
              onClick={() => {
                setReopenReason('');
                setReopenFrom(undefined);
              }}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleReopen}
              disabled={
                reopenMutation.isPending || !reopenFrom || reopenReason.trim().length < 5
              }
            >
              {reopenMutation.isPending ? 'Reopening…' : 'Reopen'}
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
  dayHoursTotal,
  overtimeTotal,
  variant,
  canReview,
  isApproving,
  isRejecting,
  onApprove,
  onRequestReject,
  canReopen,
  onRequestReopen,
  salary,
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
  dayHoursTotal: number;
  overtimeTotal: number;
  variant: GridVariant;
  canReview: boolean;
  isApproving: boolean;
  isRejecting: boolean;
  onApprove: () => void;
  onRequestReject: () => void;
  canReopen: boolean;
  onRequestReopen: () => void;
  salary: TimesheetSalary | undefined;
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

  const hasAnyContent = grandTotal > 0 || dayHoursTotal > 0 || overtimeTotal > 0;

  return (
    <div className="space-y-3 border-b border-border/80 pb-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="space-y-2">
        <h1 className="font-display text-lg font-bold tracking-tight text-foreground">
          {timesheet.employee?.display_name ?? 'Timesheet'}
        </h1>
        <p className="text-sm text-muted-foreground">
          {format(start, 'd MMM')} – {format(end, 'd MMM yyyy')}
        </p>
        <p className="text-xs text-muted-foreground">
          {dirty ? (
            <span className="text-amber-600 dark:text-amber-400">Unsaved changes</span>
          ) : isSaving ? (
            'Saving…'
          ) : (
            saveStatus
          )}
        </p>
        {/* Pay line — admin-only. `useTimesheetSalary` is disabled for
            managers and engineers, so `salary` is undefined and nothing
            below renders for them. Don't loosen this to show the Reg/OT
            hours split: the same payload carries the money. */}
        {salary && (salary.regular_hours > 0 || salary.overtime_hours > 0) && (
          <p className="mt-1 text-xs text-muted-foreground">
            <span className="font-mono text-foreground">
              Reg {formatHours(salary.regular_hours)}
            </span>
            {' · '}
            <span className="font-mono text-foreground">
              OT {formatHours(salary.overtime_hours)}
            </span>
            {' · '}
            <span className="font-mono text-foreground">
              Pay {formatEgp(salary.total_pay_piasters)}
            </span>
            {salary.overtime_pay_piasters > 0 && (
              <span className="text-muted-foreground">
                {' '}(OT {formatEgp(salary.overtime_pay_piasters)})
              </span>
            )}
          </p>
        )}
      </div>

      <div className="flex items-center gap-2">
        <StatusBadge timesheet={timesheet} />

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

        {/* Reviewer escape hatch: undo a lock that was set by mistake. */}
        {canReopen && (
          <Button variant="outline" size="sm" onClick={onRequestReopen}>
            <RotateCcw className="mr-2 h-4 w-4" />
            Reopen
          </Button>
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

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <WeekSummaryCard
          label="Week total"
          value={grandTotal}
          variant="week"
        />
        <WeekSummaryCard
          label="Day hours"
          value={dayHoursTotal}
          variant="hours"
        />
        <WeekSummaryCard
          label="Overtime"
          value={overtimeTotal}
          variant="overtime"
        />
      </div>
    </div>
  );
}

function WeekSummaryCard({
  label,
  value,
  variant,
}: {
  label: string;
  value: number;
  variant: 'week' | 'hours' | 'overtime';
}) {
  return (
    <div
      className={cn(
        'rounded-lg border',
        variant === 'week' && 'border-primary/40 bg-primary/10 px-4 py-3 shadow-sm',
        variant === 'hours' && 'border-sky-500/30 bg-sky-500/10 px-3 py-2',
        variant === 'overtime' && 'border-amber-500/30 bg-amber-500/10 px-3 py-2',
      )}
    >
      <p
        className={cn(
          'font-sans uppercase tracking-wide',
          variant === 'week'
            ? 'text-xs font-extrabold text-primary'
            : 'text-[10px] font-bold text-muted-foreground',
        )}
      >
        {label}
      </p>
      <p
        className={cn(
          'font-mono tabular-nums',
          variant === 'week' && 'text-2xl font-extrabold text-foreground',
          variant === 'hours' && 'text-lg font-bold text-sky-900 dark:text-sky-200',
          variant === 'overtime' && 'text-lg font-bold text-amber-900 dark:text-amber-300',
        )}
      >
        {formatDuration(value)}
      </p>
    </div>
  );
}

/**
 * `status` describes the current submission, so on a partially handled week
 * the bare word is misleading — "Approved" on a sheet the engineer is still
 * filling in reads as done. The suffix says how far the state reaches.
 */
function StatusBadge({ timesheet }: { timesheet: Timesheet }) {
  const { status } = timesheet;
  const variant =
    status === 'approved' ? 'default'
    : status === 'submitted' ? 'outline'
    : status === 'rejected' ? 'destructive'
    : 'secondary';

  let label: string = status.charAt(0).toUpperCase() + status.slice(1);

  if (status === 'approved' && timesheet.is_partially_approved && timesheet.approved_through) {
    label += ` · thru ${format(parseISO(timesheet.approved_through), 'd MMM')}`;
  } else if (
    status === 'submitted' &&
    timesheet.submitted_through &&
    timesheet.submitted_through < timesheet.week_end_date
  ) {
    label += ` · thru ${format(parseISO(timesheet.submitted_through), 'd MMM')}`;
  }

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
