/**
 * Time Tracking Reporting (/admin/reports/time-tracking).
 *
 * Aggregates approved-timesheet hours over an arbitrary date range with
 * dimensional filters, then renders:
 *   - 5 KPI cards
 *   - Hours by Client (bar)
 *   - Hours by Project (stacked bar — regular + overtime)
 *   - Hours by Sector (donut)
 *   - Hours by Service (bar)
 *   - Regular vs Overtime monthly trend (line)
 *
 * Aggregation reports are exempt from pagination (per CLAUDE.md), so
 * the gateway uses `laravelGet` and we render the full result set.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  BarChart3,
  Briefcase,
  Building2,
  CalendarRange,
  CheckCircle2,
  Clock,
  Filter,
  RefreshCw,
  TrendingUp,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { type DateRange } from 'react-day-picker';
import { format } from 'date-fns';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar as CalendarComponent } from '@/components/ui/calendar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

import { useTimeTrackingReport } from '@/hooks/useReporting';
import { getClients } from '@/services/clientsGateway';
import { getEmployees } from '@/services/employeesGateway';
import { getProjects } from '@/services/projectsGateway';
import { getProjectKinds } from '@/services/projectKindsGateway';
import { getServices } from '@/services/servicesGateway';
import { useQuery } from '@tanstack/react-query';
import type { TimeTrackingReportFilters } from '@/types/reporting';

// ----------------------- date range presets ---------------------------

type DatePresetKey = 'this_month' | 'last_month' | 'this_quarter' | 'this_year' | 'custom';

interface PresetDef {
  key: DatePresetKey;
  label: string;
  resolve: () => { from: Date; to: Date };
}

const startOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
const endOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
};

const PRESETS: PresetDef[] = [
  {
    key: 'this_month',
    label: 'This month',
    resolve: () => {
      const now = new Date();
      const from = new Date(now.getFullYear(), now.getMonth(), 1);
      const to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      return { from: startOfDay(from), to: endOfDay(to) };
    },
  },
  {
    key: 'last_month',
    label: 'Last month',
    resolve: () => {
      const now = new Date();
      const from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const to = new Date(now.getFullYear(), now.getMonth(), 0);
      return { from: startOfDay(from), to: endOfDay(to) };
    },
  },
  {
    key: 'this_quarter',
    label: 'This quarter',
    resolve: () => {
      const now = new Date();
      const quarter = Math.floor(now.getMonth() / 3);
      const from = new Date(now.getFullYear(), quarter * 3, 1);
      const to = new Date(now.getFullYear(), quarter * 3 + 3, 0);
      return { from: startOfDay(from), to: endOfDay(to) };
    },
  },
  {
    key: 'this_year',
    label: 'This year',
    resolve: () => {
      const now = new Date();
      const from = new Date(now.getFullYear(), 0, 1);
      const to = new Date(now.getFullYear(), 11, 31);
      return { from: startOfDay(from), to: endOfDay(to) };
    },
  },
];

const toIsoDate = (d: Date) => format(d, 'yyyy-MM-dd');

// ----------------------- filter dropdown -------------------------------

interface MultiSelectOption {
  id: string;
  label: string;
}

interface MultiSelectFilterProps {
  label: string;
  icon: typeof Users;
  options: MultiSelectOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  loading?: boolean;
}

function MultiSelectFilter({
  label,
  icon: Icon,
  options,
  selected,
  onChange,
  loading,
}: MultiSelectFilterProps) {
  const [open, setOpen] = useState(false);

  const toggle = (id: string) => {
    onChange(
      selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id],
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Icon className="h-3.5 w-3.5" />
          {label}
          {selected.length > 0 && (
            <Badge variant="secondary" className="ml-1 text-xs">
              {selected.length}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0" align="start">
        <div className="flex items-center justify-between border-b px-3 py-2 text-xs">
          <span className="font-medium">{label}</span>
          {selected.length > 0 && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-muted-foreground hover:text-foreground"
            >
              Clear
            </button>
          )}
        </div>
        <ScrollArea className="max-h-64">
          <div className="p-2 space-y-1">
            {loading && <p className="text-xs text-muted-foreground p-2">Loading…</p>}
            {!loading && options.length === 0 && (
              <p className="text-xs text-muted-foreground p-2">No options</p>
            )}
            {options.map(option => (
              <button
                key={option.id}
                type="button"
                onClick={() => toggle(option.id)}
                className="w-full flex items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted text-left"
              >
                <Checkbox
                  checked={selected.includes(option.id)}
                  className="pointer-events-none"
                />
                <span className="truncate">{option.label}</span>
              </button>
            ))}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}

// ----------------------- chart styling ---------------------------------

const CHART_COLORS = ['#1e3a5f', '#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#0ea5e9', '#84cc16'];

const tooltipStyle = {
  backgroundColor: 'hsl(var(--background))',
  border: '1px solid hsl(var(--border))',
  borderRadius: 8,
  fontSize: '12px',
};

// ----------------------- the page --------------------------------------

export default function TimeTrackingReportPage() {
  // Default to "This month" so the page renders something useful on load.
  const initialPreset = PRESETS[0].resolve();
  const [preset, setPreset] = useState<DatePresetKey>('this_month');
  const [range, setRange] = useState<DateRange>({
    from: initialPreset.from,
    to: initialPreset.to,
  });
  const [calendarOpen, setCalendarOpen] = useState(false);

  // Multi-select filters (each is an array of UUIDs).
  const [employeeIds, setEmployeeIds] = useState<string[]>([]);
  const [clientIds, setClientIds] = useState<string[]>([]);
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [sectorIds, setSectorIds] = useState<string[]>([]);
  const [serviceIds, setServiceIds] = useState<string[]>([]);

  // ----- Filter option fetching -----
  // Each dropdown loads its options once. We fetch the first 100 rows;
  // the customer's catalog is small enough that paging through more
  // would be overkill for v1.
  const employeesQuery = useQuery({
    queryKey: ['employees', 'filter-options'],
    queryFn: () => getEmployees({ per_page: 100 }),
    staleTime: 5 * 60 * 1000,
  });
  const clientsQuery = useQuery({
    queryKey: ['clients', 'filter-options'],
    queryFn: () => getClients({ per_page: 100 }),
    staleTime: 5 * 60 * 1000,
  });
  const projectsQuery = useQuery({
    queryKey: ['projects', 'filter-options'],
    queryFn: () => getProjects({ per_page: 100 }),
    staleTime: 5 * 60 * 1000,
  });
  const sectorsQuery = useQuery({
    queryKey: ['project-kinds', 'filter-options'],
    queryFn: () => getProjectKinds({ per_page: 100 }),
    staleTime: 5 * 60 * 1000,
  });
  const servicesQuery = useQuery({
    queryKey: ['services', 'filter-options'],
    queryFn: () => getServices({ per_page: 100 }),
    staleTime: 5 * 60 * 1000,
  });

  const employeeOptions: MultiSelectOption[] = useMemo(
    () =>
      (employeesQuery.data?.data ?? []).map(e => ({
        id: e.id,
        label: e.display_name || e.full_name_en,
      })),
    [employeesQuery.data],
  );
  const clientOptions: MultiSelectOption[] = useMemo(
    () =>
      (clientsQuery.data?.data ?? []).map(c => ({
        id: c.id,
        label: c.name_en,
      })),
    [clientsQuery.data],
  );
  const projectOptions: MultiSelectOption[] = useMemo(
    () =>
      (projectsQuery.data?.data ?? []).map(p => ({
        id: p.id,
        label: p.code ? `${p.code} — ${p.name}` : p.name,
      })),
    [projectsQuery.data],
  );
  const sectorOptions: MultiSelectOption[] = useMemo(
    () =>
      (sectorsQuery.data?.data ?? []).map(s => ({
        id: s.id,
        label: s.name,
      })),
    [sectorsQuery.data],
  );
  const serviceOptions: MultiSelectOption[] = useMemo(
    () =>
      (servicesQuery.data?.data ?? []).map(s => ({
        id: s.id,
        label: s.name_en,
      })),
    [servicesQuery.data],
  );

  // ----- Build the filter object that drives the report query -----
  const filters: TimeTrackingReportFilters = useMemo(
    () => ({
      from: range.from ? toIsoDate(range.from) : '',
      to: range.to ? toIsoDate(range.to) : range.from ? toIsoDate(range.from) : '',
      employee_ids: employeeIds.length > 0 ? employeeIds : undefined,
      client_ids: clientIds.length > 0 ? clientIds : undefined,
      project_ids: projectIds.length > 0 ? projectIds : undefined,
      project_kind_ids: sectorIds.length > 0 ? sectorIds : undefined,
      service_ids: serviceIds.length > 0 ? serviceIds : undefined,
    }),
    [range.from, range.to, employeeIds, clientIds, projectIds, sectorIds, serviceIds],
  );

  const reportQuery = useTimeTrackingReport(filters);

  // ----- Preset clicks reset the calendar selection -----
  const applyPreset = (key: DatePresetKey) => {
    setPreset(key);
    if (key !== 'custom') {
      const def = PRESETS.find(p => p.key === key);
      if (def) {
        const r = def.resolve();
        setRange({ from: r.from, to: r.to });
      }
    }
  };

  // If the calendar selection is split across two clicks, the range may
  // briefly have only `from`. Don't fire a refetch until both ends exist.
  useEffect(() => {
    if (range.from && range.to) {
      setPreset('custom');
    }
  }, [range.from, range.to]);

  const totalActiveFilters =
    employeeIds.length + clientIds.length + projectIds.length + sectorIds.length + serviceIds.length;

  const clearAllFilters = () => {
    setEmployeeIds([]);
    setClientIds([]);
    setProjectIds([]);
    setSectorIds([]);
    setServiceIds([]);
  };

  const data = reportQuery.data;
  const isLoading = reportQuery.isLoading || reportQuery.isFetching;
  const isError = reportQuery.isError;

  // Cap the per-chart row count so a hundred-project page doesn't
  // produce illegible bars. The "Other" bucket aggregates the tail.
  const TOP_N = 10;
  const topByClient = useMemo(() => takeTopN(data?.by_client ?? [], TOP_N, r => r.client_name, r => r.hours), [data]);
  const topByProject = useMemo(() => takeTopN(data?.by_project ?? [], TOP_N, r => `${r.project_code ?? ''} ${r.project_name}`.trim(), r => r.hours), [data]);

  return (
    <AdminLayout title="Time Tracking Reporting">
      <div className="space-y-6 w-full max-w-full overflow-x-hidden">
        {/* ---------------- Filter bar ---------------- */}
        <Card>
          <CardContent className="p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-2">
                    <CalendarRange className="h-3.5 w-3.5" />
                    {range.from && range.to
                      ? `${format(range.from, 'MMM d, yyyy')} – ${format(range.to, 'MMM d, yyyy')}`
                      : 'Pick a date range'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <div className="p-2 border-b space-y-1">
                    {PRESETS.map(p => (
                      <Button
                        key={p.key}
                        variant={preset === p.key ? 'secondary' : 'ghost'}
                        size="sm"
                        className="w-full justify-start"
                        onClick={() => {
                          applyPreset(p.key);
                          setCalendarOpen(false);
                        }}
                      >
                        {p.label}
                      </Button>
                    ))}
                    <Button
                      variant={preset === 'custom' ? 'secondary' : 'ghost'}
                      size="sm"
                      className="w-full justify-start"
                      onClick={() => setPreset('custom')}
                    >
                      Custom range
                    </Button>
                  </div>
                  <div className="p-2">
                    <CalendarComponent
                      mode="range"
                      selected={range}
                      onSelect={r => setRange(r ?? { from: undefined, to: undefined })}
                      numberOfMonths={2}
                    />
                  </div>
                </PopoverContent>
              </Popover>

              <div className="h-5 w-px bg-border mx-1" />

              <MultiSelectFilter
                label="Employees"
                icon={Users}
                options={employeeOptions}
                selected={employeeIds}
                onChange={setEmployeeIds}
                loading={employeesQuery.isLoading}
              />
              <MultiSelectFilter
                label="Clients"
                icon={Building2}
                options={clientOptions}
                selected={clientIds}
                onChange={setClientIds}
                loading={clientsQuery.isLoading}
              />
              <MultiSelectFilter
                label="Projects"
                icon={Briefcase}
                options={projectOptions}
                selected={projectIds}
                onChange={setProjectIds}
                loading={projectsQuery.isLoading}
              />
              <MultiSelectFilter
                label="Sectors"
                icon={Filter}
                options={sectorOptions}
                selected={sectorIds}
                onChange={setSectorIds}
                loading={sectorsQuery.isLoading}
              />
              <MultiSelectFilter
                label="Services"
                icon={Wrench}
                options={serviceOptions}
                selected={serviceIds}
                onChange={setServiceIds}
                loading={servicesQuery.isLoading}
              />

              {totalActiveFilters > 0 && (
                <Button variant="ghost" size="sm" className="gap-1 text-muted-foreground" onClick={clearAllFilters}>
                  <X className="h-3.5 w-3.5" />
                  Clear filters
                </Button>
              )}

              <div className="ml-auto">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2"
                  onClick={() => reportQuery.refetch()}
                  disabled={isLoading}
                >
                  <RefreshCw className={cn('h-3.5 w-3.5', isLoading && 'animate-spin')} />
                  Refresh
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* ---------------- Error banner ---------------- */}
        {isError && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="flex items-center justify-between gap-3">
              <span>Couldn't load the report. Please try again.</span>
              <Button size="sm" variant="outline" onClick={() => reportQuery.refetch()}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {/* ---------------- KPI cards ---------------- */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <KpiCard
            label="Total hours"
            value={formatHours(data?.kpis.total_hours)}
            icon={Clock}
            accent="text-info"
            bg="bg-info/10"
            loading={isLoading && !data}
          />
          <KpiCard
            label="Overtime hours"
            value={formatHours(data?.kpis.overtime_hours)}
            icon={TrendingUp}
            accent="text-warning"
            bg="bg-warning/10"
            loading={isLoading && !data}
          />
          <KpiCard
            label="Billable %"
            value={data ? `${data.kpis.billable_pct.toFixed(1)}%` : '—'}
            icon={CheckCircle2}
            accent="text-success"
            bg="bg-success/10"
            loading={isLoading && !data}
          />
          <KpiCard
            label="Active projects"
            value={data ? String(data.kpis.distinct_projects) : '—'}
            icon={Briefcase}
            accent="text-primary"
            bg="bg-primary/10"
            loading={isLoading && !data}
          />
          <KpiCard
            label="Active employees"
            value={data ? String(data.kpis.distinct_employees) : '—'}
            icon={Users}
            accent="text-info"
            bg="bg-info/10"
            loading={isLoading && !data}
          />
        </section>

        {/* ---------------- Charts grid ---------------- */}
        <section className="grid gap-4 lg:grid-cols-2">
          {/* Hours by Client */}
          <ChartCard title="Hours by Client" icon={Building2} loading={isLoading && !data} empty={!isLoading && (data?.by_client.length ?? 0) === 0}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topByClient} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis type="category" dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={11} width={120} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `${v.toFixed(1)}h`} />
                <Bar dataKey="value" fill={CHART_COLORS[0]} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Hours by Project (stacked: regular + overtime) */}
          <ChartCard title="Hours by Project (regular + overtime)" icon={Briefcase} loading={isLoading && !data} empty={!isLoading && (data?.by_project.length ?? 0) === 0}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topByProject} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis type="category" dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={11} width={140} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `${v.toFixed(1)}h`} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="value" name="Regular" stackId="hours" fill={CHART_COLORS[1]} radius={[0, 0, 0, 0]} />
                <Bar dataKey="overtime" name="Overtime" stackId="hours" fill={CHART_COLORS[3]} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Hours by Sector — donut */}
          <ChartCard title="Hours by Sector" icon={Filter} loading={isLoading && !data} empty={!isLoading && (data?.by_sector.length ?? 0) === 0}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `${v.toFixed(1)}h`} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Pie
                  data={data?.by_sector ?? []}
                  dataKey="hours"
                  nameKey="sector_name"
                  innerRadius={60}
                  outerRadius={95}
                  paddingAngle={2}
                >
                  {(data?.by_sector ?? []).map((_, i) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Hours by Service */}
          <ChartCard title="Hours by Service" icon={Wrench} loading={isLoading && !data} empty={!isLoading && (data?.by_service.length ?? 0) === 0}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.by_service ?? []} margin={{ left: 8, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="service_name" stroke="hsl(var(--muted-foreground))" fontSize={11} interval={0} angle={-25} textAnchor="end" height={60} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `${v.toFixed(1)}h`} />
                <Bar dataKey="hours" fill={CHART_COLORS[2]} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Regular vs Overtime monthly trend — full-width */}
          <Card className="lg:col-span-2">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <BarChart3 className="h-4 w-4" />
                Regular vs Overtime hours per month
              </CardTitle>
            </CardHeader>
            <CardContent className="h-[260px]">
              {isLoading && !data ? (
                <Skeleton className="h-full w-full" />
              ) : (data?.overtime_trend.length ?? 0) === 0 ? (
                <EmptyState />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data?.overtime_trend ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `${v.toFixed(1)}h`} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="regular" stroke={CHART_COLORS[1]} strokeWidth={2} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="overtime" stroke={CHART_COLORS[3]} strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </section>
      </div>
    </AdminLayout>
  );
}

// ----------------------- helpers ---------------------------------------

interface ChartCardProps {
  title: string;
  icon: typeof Clock;
  loading?: boolean;
  empty?: boolean;
  children: React.ReactNode;
}

function ChartCard({ title, icon: Icon, loading, empty, children }: ChartCardProps) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          <Icon className="h-4 w-4" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="h-[280px]">
        {loading ? <Skeleton className="h-full w-full" /> : empty ? <EmptyState /> : children}
      </CardContent>
    </Card>
  );
}

function EmptyState() {
  return (
    <div className="h-full w-full flex flex-col items-center justify-center text-center gap-2 text-muted-foreground">
      <BarChart3 className="h-8 w-8 opacity-50" />
      <p className="text-sm">No data for this range</p>
      <p className="text-xs">Try widening the date range or clearing filters.</p>
    </div>
  );
}

interface KpiCardProps {
  label: string;
  value: string;
  icon: typeof Clock;
  accent: string;
  bg: string;
  loading?: boolean;
}

function KpiCard({ label, value, icon: Icon, accent, bg, loading }: KpiCardProps) {
  return (
    <Card className="relative overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-xs font-medium text-muted-foreground">
          {label}
        </CardTitle>
        <div className={cn('rounded-md p-1.5', bg)}>
          <Icon className={cn('h-4 w-4', accent)} />
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        {loading ? (
          <Skeleton className="h-7 w-20" />
        ) : (
          <p className="text-2xl font-bold leading-none">{value}</p>
        )}
      </CardContent>
    </Card>
  );
}

function formatHours(value?: number): string {
  if (value === undefined || value === null) return '—';
  return `${value.toFixed(1)}h`;
}

/**
 * Keep the top N rows by `value`, group the rest into a single "Other"
 * bucket so the bar chart stays legible. Maps each row to a Recharts-
 * friendly shape with `label` + `value` (+ optional overtime carry).
 */
function takeTopN<T>(
  rows: T[],
  n: number,
  getLabel: (row: T) => string,
  getValue: (row: T) => number,
): Array<{ label: string; value: number; overtime?: number }> {
  if (rows.length === 0) return [];

  const mapped = rows.map(r => {
    const overtimeKey = (r as unknown as { overtime?: number }).overtime;
    return {
      label: getLabel(r) || 'Unassigned',
      value: getValue(r),
      overtime: typeof overtimeKey === 'number' ? overtimeKey : undefined,
    };
  });

  if (mapped.length <= n) return mapped;

  const top = mapped.slice(0, n);
  const rest = mapped.slice(n);
  const otherValue = rest.reduce((s, r) => s + r.value, 0);
  const otherOvertime = rest.reduce((s, r) => s + (r.overtime ?? 0), 0);

  return [
    ...top,
    {
      label: `Other (${rest.length})`,
      value: otherValue,
      overtime: otherOvertime || undefined,
    },
  ];
}
