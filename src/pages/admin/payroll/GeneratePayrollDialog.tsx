import { useEffect, useMemo, useState } from 'react';
import { addDays, format, getDaysInMonth, parseISO } from 'date-fns';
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

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function computePeriodDates(payday: number) {
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth() + 1; // 1-based

  // Clamp payday to the month's last day.
  const startDate = new Date(year, month - 1, Math.min(payday, getDaysInMonth(new Date(year, month - 1))));
  const endDate = new Date(startDate);
  endDate.setMonth(endDate.getMonth() + 1);
  endDate.setDate(endDate.getDate() - 1);

  return {
    period_start: format(startDate, 'yyyy-MM-dd'),
    period_end: format(endDate, 'yyyy-MM-dd'),
  };
}

export function GeneratePayrollDialog({ open, onOpenChange }: Props) {
  const { data: workRules } = useWorkRules();
  const payday = workRules?.payday ?? 1;

  const defaultDates = useMemo(() => computePeriodDates(payday), [payday]);

  const [periodStart, setPeriodStart] = useState(defaultDates.period_start);
  const [periodEnd, setPeriodEnd] = useState(defaultDates.period_end);

  // Optional scoping filters.
  const [employeeIds, setEmployeeIds] = useState<string[]>([]);
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [clientIds, setClientIds] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      const dates = computePeriodDates(payday);
      setPeriodStart(dates.period_start);
      setPeriodEnd(dates.period_end);
      setEmployeeIds([]);
      setProjectIds([]);
      setClientIds([]);
    }
  }, [open, payday]);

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

  const startDate = periodStart ? parseISO(periodStart) : null;
  const endDate = periodEnd ? parseISO(periodEnd) : null;
  const endIsValid = !!startDate && !!endDate && endDate > startDate;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Generate Payroll Period</DialogTitle>
          <DialogDescription>
            Set the period date range. Only approved timesheets with entries in this range will be included.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Period Start</Label>
            <DatePickerInput
              value={startDate}
              onChange={d => d && setPeriodStart(format(d, 'yyyy-MM-dd'))}
              placeholder="Pick a start date"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Period End</Label>
            <DatePickerInput
              value={endDate}
              onChange={d => d && setPeriodEnd(format(d, 'yyyy-MM-dd'))}
              placeholder="Pick an end date"
              minDate={startDate ? addDays(startDate, 1) : undefined}
            />
            {!endIsValid && (
              <p className="text-xs text-destructive">End date must be after the start date.</p>
            )}
          </div>
        </div>

        {/* Optional scoping filters */}
        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">
            Scope <span className="font-normal text-muted-foreground">(optional — leave empty for everyone)</span>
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
            disabled={generateMutation.isPending || !periodStart || !periodEnd || !endIsValid}
          >
            {generateMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Generate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
