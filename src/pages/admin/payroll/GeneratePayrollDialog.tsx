import { useEffect, useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import { Label } from '@/components/ui/label';
import { MultiSelect, type MultiSelectOption } from '@/components/ui/multi-select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

import { formatHours } from '@/utils/money';
import { useGeneratePayroll, usePayrollPreview } from '@/hooks/usePayroll';
import { useWorkRules } from '@/hooks/useWorkRules';
import { useEmployeesList } from '@/hooks/useEmployees';
import { useProjectsList } from '@/hooks/useProjects';
import { useClientsList } from '@/hooks/useClients';
import { usePermission } from '@/hooks/usePermission';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function computeCalendarMonth(reference = new Date()) {
  const year = reference.getFullYear();
  const month = reference.getMonth();
  const startDate = new Date(year, month, 1);
  const endDate = new Date(year, month + 1, 0);

  return {
    period_start: format(startDate, 'yyyy-MM-dd'),
    period_end: format(endDate, 'yyyy-MM-dd'),
  };
}

export function GeneratePayrollDialog({ open, onOpenChange }: Props) {
  const { data: workRules } = useWorkRules();
  const canCreateFull = usePermission('payroll.create');

  const defaultDates = useMemo(() => computeCalendarMonth(), []);

  const [periodStart, setPeriodStart] = useState(defaultDates.period_start);
  const [periodEnd, setPeriodEnd] = useState(defaultDates.period_end);

  const [employeeIds, setEmployeeIds] = useState<string[]>([]);
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [clientIds, setClientIds] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      const dates = computeCalendarMonth();
      setPeriodStart(dates.period_start);
      setPeriodEnd(dates.period_end);
      setEmployeeIds([]);
      setProjectIds([]);
      setClientIds([]);
    }
  }, [open]);

  const selectedMonth = useMemo(() => {
    if (!periodStart) return null;
    return parseISO(periodStart);
  }, [periodStart]);

  function handleMonthChange(date: Date | null) {
    if (!date) return;
    const startDate = new Date(date.getFullYear(), date.getMonth(), 1);
    const endDate = new Date(date.getFullYear(), date.getMonth() + 1, 0);
    setPeriodStart(format(startDate, 'yyyy-MM-dd'));
    setPeriodEnd(format(endDate, 'yyyy-MM-dd'));
  }

  // Filter option sources — searchable inside the combobox.
  const { data: employees } = useEmployeesList({ per_page: 100, sort: 'full_name_en', direction: 'asc' });
  const { data: projects } = useProjectsList({ per_page: 100 });
  const { data: clients } = useClientsList({ per_page: 100, sort: 'name_en', direction: 'asc' });

  const employeeOptions: MultiSelectOption[] = useMemo(
    () =>
      (employees?.data ?? []).map(e => ({
        value: e.id,
        label: e.employee_code ? `${e.full_name_en} (${e.employee_code})` : e.full_name_en,
      })),
    [employees],
  );
  const projectOptions: MultiSelectOption[] = useMemo(
    () => (projects?.data ?? []).map(p => ({ value: p.id, label: `${p.code} — ${p.name}` })),
    [projects],
  );
  const clientOptions: MultiSelectOption[] = useMemo(
    () => (clients?.data ?? []).map(c => ({ value: c.id, label: c.name_en })),
    [clients],
  );

  // Stable filter object so the preview query key only changes on real edits.
  const filters = useMemo(
    () => ({
      employee_ids: employeeIds.length ? employeeIds : undefined,
      project_ids: projectIds.length ? projectIds : undefined,
      client_ids: clientIds.length ? clientIds : undefined,
    }),
    [employeeIds, projectIds, clientIds],
  );

  const { data: preview, isLoading: isPreviewLoading, isFetching: isPreviewFetching } =
    usePayrollPreview(periodStart, periodEnd, filters);

  const generateMutation = useGeneratePayroll();

  function handleGenerate() {
    if (!canCreateFull && employeeIds.length === 0) {
      return;
    }
    generateMutation.mutate(
      { period_start: periodStart, period_end: periodEnd, ...filters },
      { onSuccess: () => onOpenChange(false) },
    );
  }

  // Group preview rows by employee for display.
  const employeeSummary = useMemo(() => {
    if (!preview) return [];
    const map = new Map<string, { name: string; regularHours: number; overtimeHours: number }>();
    for (const row of preview) {
      const existing = map.get(row.employee_id);
      if (existing) {
        existing.regularHours += Number(row.regular_hours) || 0;
        existing.overtimeHours += Number(row.overtime_hours) || 0;
      } else {
        map.set(row.employee_id, {
          name: row.employee_name,
          regularHours: Number(row.regular_hours) || 0,
          overtimeHours: Number(row.overtime_hours) || 0,
        });
      }
    }
    return Array.from(map.values());
  }, [preview]);

  // Column totals for the preview footer.
  const totals = useMemo(
    () =>
      employeeSummary.reduce(
        (acc, emp) => {
          acc.regularHours += emp.regularHours;
          acc.overtimeHours += emp.overtimeHours;
          return acc;
        },
        { regularHours: 0, overtimeHours: 0 },
      ),
    [employeeSummary],
  );

  const endIsValid = Boolean(periodStart && periodEnd);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Generate Payroll Period</DialogTitle>
          <DialogDescription>
            Pick a calendar month. Only approved timesheets with entries in that month will be included.
            {workRules?.payday ? ` Salaries are paid on day ${workRules.payday} of the following month.` : null}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Calendar month</Label>
            <DatePickerInput
              value={selectedMonth}
              onChange={handleMonthChange}
              placeholder="Pick a month"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Period range</Label>
            <p className="rounded-md border px-3 py-2 text-sm text-muted-foreground">
              {periodStart && periodEnd ? `${periodStart} → ${periodEnd}` : '—'}
            </p>
          </div>
        </div>

        {/* Optional scoping filters */}
        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">
            Scope{' '}
            <span className="font-normal text-muted-foreground">
              {canCreateFull
                ? '(optional — leave empty for everyone)'
                : '(select at least one engineer)'}
            </span>
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Engineers</Label>
              <MultiSelect
                options={employeeOptions}
                selected={employeeIds}
                onChange={setEmployeeIds}
                placeholder="All engineers"
                searchPlaceholder="Search engineers…"
                emptyText="No engineers."
                className="w-full"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Projects</Label>
              <MultiSelect
                options={projectOptions}
                selected={projectIds}
                onChange={setProjectIds}
                placeholder="All projects"
                searchPlaceholder="Search projects…"
                emptyText="No projects."
                className="w-full"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Clients</Label>
              <MultiSelect
                options={clientOptions}
                selected={clientIds}
                onChange={setClientIds}
                placeholder="All clients"
                searchPlaceholder="Search clients…"
                emptyText="No clients."
                className="w-full"
              />
            </div>
          </div>
        </div>

        {/* Preview */}
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-sm font-medium text-foreground">
            Preview — employees with approved hours in this range
            {isPreviewFetching && !isPreviewLoading && (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
            )}
          </p>
          {isPreviewLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-9" />)}
            </div>
          ) : !employeeSummary.length ? (
            <p className="rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
              No approved timesheet entries found for this range and scope.
            </p>
          ) : (
            <div className="scrollbar-thin max-h-64 overflow-y-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Employee</TableHead>
                    <TableHead className="text-right">Regular Hours</TableHead>
                    <TableHead className="text-right">Overtime Hours</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {employeeSummary.map(emp => (
                    <TableRow key={emp.name}>
                      <TableCell>{emp.name}</TableCell>
                      <TableCell className="text-right">{formatHours(emp.regularHours)}</TableCell>
                      <TableCell className="text-right">{formatHours(emp.overtimeHours)}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="border-t-2 bg-muted/40 font-semibold hover:bg-muted/40">
                    <TableCell>Total ({employeeSummary.length})</TableCell>
                    <TableCell className="text-right">{formatHours(totals.regularHours)}</TableCell>
                    <TableCell className="text-right">{formatHours(totals.overtimeHours)}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            onClick={handleGenerate}
            disabled={
              generateMutation.isPending
              || !periodStart
              || !periodEnd
              || !endIsValid
              || (!canCreateFull && employeeIds.length === 0)
            }
          >
            {generateMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Generate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
