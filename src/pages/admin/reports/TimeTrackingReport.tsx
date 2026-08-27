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
  Search,
  TrendingUp,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { type DateRange } from 'react-day-picker';
import { format } from 'date-fns';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { useAuth } from '@/contexts/AuthContext';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar as CalendarComponent } from '@/components/ui/calendar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

import { useTimeTrackingReport } from '@/hooks/useReporting';
import { getAllClients } from '@/services/clientsGateway';
import { getAllEmployees } from '@/services/employeesGateway';
import { getAllProjects } from '@/services/projectsGateway';
import { getAllProjectKinds } from '@/services/projectKindsGateway';
import { getAllServices } from '@/services/servicesGateway';
import { keepAllowedIds, projectClientId } from '@/utils/invoicingFilterFacets';
import { formatHours } from '@/utils/money';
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
  /** Extra tokens included in the in-list search (employee code, Arabic name). */
  searchText?: string;
}

type TimeTrackingFacet = 'employees' | 'clients' | 'projects' | 'sectors' | 'services';

const FACET_TONE: Record<TimeTrackingFacet, {
  mark: string;
  chip: string;
  count: string;
  abbrev: string;
}> = {
  employees: {
    abbrev: 'Employee',
    mark: 'bg-info text-info-foreground',
    chip: 'border-info/40 bg-info/10 text-info',
    count: 'bg-info/15 text-info',
  },
  clients: {
    abbrev: 'Client',
    mark: 'bg-brand-teal text-white',
    chip: 'border-brand-teal/40 bg-brand-teal/10 text-brand-teal',
    count: 'bg-brand-teal/15 text-brand-teal',
  },
  projects: {
    abbrev: 'Project',
    mark: 'bg-primary text-primary-foreground',
    chip: 'border-primary/40 bg-primary/10 text-primary',
    count: 'bg-primary/15 text-primary',
  },
  sectors: {
    abbrev: 'Sector',
    mark: 'bg-warning text-warning-foreground',
    chip: 'border-warning/40 bg-warning/10 text-warning',
    count: 'bg-warning/15 text-warning',
  },
  services: {
    abbrev: 'Service',
    mark: 'bg-brand-brown text-white',
    chip: 'border-brand-brown/40 bg-brand-brown/10 text-brand-brown',
    count: 'bg-brand-brown/15 text-brand-brown',
  },
};

interface MultiSelectFilterProps {
  label: string;
  icon: typeof Users;
  facet: TimeTrackingFacet;
  options: MultiSelectOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  loading?: boolean;
}

function MultiSelectFilter({
  label,
  icon: Icon,
  facet,
  options,
  selected,
  onChange,
  loading,
}: MultiSelectFilterProps) {
  const tone = FACET_TONE[facet];
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const toggle = (id: string) => {
    onChange(
      selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id],
    );
  };

  const needle = search.trim().toLowerCase();
  const visibleOptions = needle
    ? options.filter(option => {
        const haystack = `${option.label} ${option.searchText ?? ''}`.toLowerCase();
        return haystack.includes(needle);
      })
    : options;

  return (
    <Popover
      open={open}
      onOpenChange={next => {
        setOpen(next);
        if (!next) {
          setSearch('');
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Icon className="h-3.5 w-3.5" />
          {label}
          {selected.length > 0 && (
            <Badge variant="secondary" className={cn('ml-1 border-0 text-xs', tone.count)}>
              {selected.length}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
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
        <div className="border-b p-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={event => setSearch(event.target.value)}
              className="h-8 pl-8 text-sm"
              placeholder={`Search ${label.toLowerCase()}`}
              aria-label={`Search ${label.toLowerCase()}`}
            />
          </div>
        </div>
        <div className="max-h-64 overflow-y-auto overscroll-contain p-2 [scrollbar-gutter:stable] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border hover:[&::-webkit-scrollbar-thumb]:bg-muted-foreground/40">
          <div className="space-y-1">
            {loading && <p className="text-xs text-muted-foreground p-2">Loading…</p>}
            {!loading && options.length === 0 && (
              <p className="text-xs text-muted-foreground p-2">No options</p>
            )}
            {!loading && options.length > 0 && visibleOptions.length === 0 && (
              <p className="text-xs text-muted-foreground p-2">No matches</p>
            )}
            {visibleOptions.map(option => {
              const checked = selected.includes(option.id);
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => toggle(option.id)}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-muted"
                >
                  <span
                    aria-hidden
                    className={cn(
                      'flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-primary',
                      checked && 'bg-primary text-primary-foreground',
                    )}
                  >
                    {checked ? <span className="block h-2 w-2 rounded-[1px] bg-primary-foreground" /> : null}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function FilterStamp({
  facet,
  label,
  onRemove,
}: {
  facet: TimeTrackingFacet;
  label: string;
  onRemove: () => void;
}) {
  const tone = FACET_TONE[facet];
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-stretch overflow-hidden rounded-sm border font-body text-xs shadow-sm',
        tone.chip,
      )}
    >
      <span
        className={cn(
          'flex shrink-0 items-center px-1.5 py-1 font-display text-[9px] font-semibold uppercase leading-none tracking-[0.16em]',
          tone.mark,
        )}
      >
        {tone.abbrev}
      </span>
      <span className="max-w-[11rem] truncate px-2 py-1" title={label}>
        {label}
      </span>
      <button
        type="button"
        onClick={onRemove}
        className="px-1.5 text-current/70 hover:bg-black/10 hover:text-current dark:hover:bg-white/10"
        aria-label={`Remove ${label}`}
      >
        <X className="h-3 w-3" />
      </button>
    </span>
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
  const { user } = useAuth();
  const isManager = user?.role === 'manager';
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
  // Page through every catalog so factory-seeded rows on later pages
  // (and managers sorted after the newest seeds) are not dropped.
  const employeesQuery = useQuery({
    queryKey: ['employees', 'filter-options', 'all'],
    queryFn: () => getAllEmployees({ sort: 'full_name_en', direction: 'asc' }),
    staleTime: 5 * 60 * 1000,
  });
  const clientsQuery = useQuery({
    queryKey: ['clients', 'filter-options', 'all'],
    queryFn: () => getAllClients({ sort: 'name_en', direction: 'asc' }),
    staleTime: 5 * 60 * 1000,
  });
  const projectsQuery = useQuery({
    queryKey: ['projects', 'filter-options', 'all'],
    queryFn: () => getAllProjects({ sort: 'name', direction: 'asc' }),
    staleTime: 5 * 60 * 1000,
  });
  const sectorsQuery = useQuery({
    queryKey: ['project-kinds', 'filter-options', 'all'],
    queryFn: () => getAllProjectKinds(),
    staleTime: 5 * 60 * 1000,
  });
  const servicesQuery = useQuery({
    queryKey: ['services', 'filter-options', 'all'],
    queryFn: () => getAllServices(),
    staleTime: 5 * 60 * 1000,
  });

  const employeeOptions: MultiSelectOption[] = useMemo(
    () =>
      (employeesQuery.data ?? []).map(e => ({
        id: e.id,
        label: e.display_name || e.full_name_en,
        searchText: [e.employee_code, e.full_name_en, e.full_name_ar, e.user?.role]
          .filter(Boolean)
          .join(' '),
      })),
    [employeesQuery.data],
  );
  const clientOptions: MultiSelectOption[] = useMemo(
    () =>
      (clientsQuery.data ?? []).map(c => ({
        id: c.id,
        label: c.name_en || c.name_ar || c.id,
        searchText: [c.name_en, c.name_ar].filter(Boolean).join(' '),
      })),
    [clientsQuery.data],
  );
  const allProjects = projectsQuery.data ?? [];
  const projectOptions: MultiSelectOption[] = useMemo(() => {
    const rows =
      clientIds.length === 0
        ? allProjects
        : allProjects.filter(project => {
            const clientId = projectClientId(project);
            return clientId !== null && clientIds.includes(clientId);
          });
    return rows.map(p => ({
      id: p.id,
      label: p.code ? `${p.code} — ${p.name}` : p.name,
      searchText: [p.code, p.name].filter(Boolean).join(' '),
    }));
  }, [allProjects, clientIds]);
  const sectorOptions: MultiSelectOption[] = useMemo(
    () =>
      (sectorsQuery.data ?? []).map(s => ({
        id: s.id,
        label: s.name,
        searchText: [s.name, s.name_ar, s.code].filter(Boolean).join(' '),
      })),
    [sectorsQuery.data],
  );
  const serviceOptions: MultiSelectOption[] = useMemo(
    () =>
      (servicesQuery.data ?? []).map(s => ({
        id: s.id,
        label: s.name_en || s.name_ar || s.id,
        searchText: [s.name_en, s.name_ar].filter(Boolean).join(' '),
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

  const setClientsAndScopeProjects = (nextClientIds: string[]) => {
    setClientIds(nextClientIds);
    if (nextClientIds.length === 0) {
      return;
    }
    const allowedProjectIds = new Set(
      allProjects
        .filter(project => {
          const clientId = projectClientId(project);
          return clientId !== null && nextClientIds.includes(clientId);
        })
        .map(project => project.id),
    );
    setProjectIds(prev => keepAllowedIds(prev, allowedProjectIds));
  };

  const selectedStamps = useMemo(() => {
    const employeeLabel = (id: string) =>
      employeeOptions.find(option => option.id === id)?.label ?? id;
    const clientLabel = (id: string) =>
      clientOptions.find(option => option.id === id)?.label ?? id;
    const projectLabel = (id: string) => {
      const row = allProjects.find(p => p.id === id);
      return row ? (row.code ? `${row.code} — ${row.name}` : row.name) : id;
    };
    const sectorLabel = (id: string) =>
      sectorOptions.find(option => option.id === id)?.label ?? id;
    const serviceLabel = (id: string) =>
      serviceOptions.find(option => option.id === id)?.label ?? id;

    return [
      ...employeeIds.map(id => ({ facet: 'employees' as const, id, label: employeeLabel(id) })),
      ...clientIds.map(id => ({ facet: 'clients' as const, id, label: clientLabel(id) })),
      ...projectIds.map(id => ({ facet: 'projects' as const, id, label: projectLabel(id) })),
      ...sectorIds.map(id => ({ facet: 'sectors' as const, id, label: sectorLabel(id) })),
      ...serviceIds.map(id => ({ facet: 'services' as const, id, label: serviceLabel(id) })),
    ];
  }, [
    employeeIds,
    clientIds,
    projectIds,
    sectorIds,
    serviceIds,
    employeeOptions,
    clientOptions,
    allProjects,
    sectorOptions,
    serviceOptions,
  ]);

  const removeStamp = (facet: TimeTrackingFacet, id: string) => {
    const drop = (ids: string[]) => ids.filter(value => value !== id);
    if (facet === 'employees') setEmployeeIds(drop);
    if (facet === 'clients') setClientsAndScopeProjects(clientIds.filter(value => value !== id));
    if (facet === 'projects') setProjectIds(drop);
    if (facet === 'sectors') setSectorIds(drop);
    if (facet === 'services') setServiceIds(drop);
  };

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
  const topByClient = useMemo(
    () => takeTopN(data?.by_client ?? [], TOP_N, r => r.client_name, r => r.hours),
    [data],
  );
  const topByProject = useMemo(
    () =>
      takeTopN(
        data?.by_project ?? [],
        TOP_N,
        r => (r.project_code ? `${r.project_code} — ${r.project_name}` : r.project_name),
        r => r.hours,
      ),
    [data],
  );
  const topByService = useMemo(
    () => takeTopN(data?.by_service ?? [], TOP_N, r => r.service_name, r => r.hours),
    [data],
  );

  return (
    <AdminLayout
      title="Time Tracking Reporting"
      description="Shows approved timesheet hours only. Draft, submitted, and rejected hours are not counted."
    >
      <div className="space-y-6 w-full max-w-full overflow-x-hidden">
        {isManager && (
          <p className="text-xs text-muted-foreground">
            Showing approved hours on projects you manage, for engineers staffed on those projects.
          </p>
        )}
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
                facet="employees"
                options={employeeOptions}
                selected={employeeIds}
                onChange={setEmployeeIds}
                loading={employeesQuery.isLoading}
              />
              <MultiSelectFilter
                label="Clients"
                icon={Building2}
                facet="clients"
                options={clientOptions}
                selected={clientIds}
                onChange={setClientsAndScopeProjects}
                loading={clientsQuery.isLoading}
              />
              <MultiSelectFilter
                label="Projects"
                icon={Briefcase}
                facet="projects"
                options={projectOptions}
                selected={projectIds}
                onChange={setProjectIds}
                loading={projectsQuery.isLoading}
              />
              <MultiSelectFilter
                label="Sectors"
                icon={Filter}
                facet="sectors"
                options={sectorOptions}
                selected={sectorIds}
                onChange={setSectorIds}
                loading={sectorsQuery.isLoading}
              />
              <MultiSelectFilter
                label="Services"
                icon={Wrench}
                facet="services"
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

            {selectedStamps.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 border-t pt-3">
                {selectedStamps.map(stamp => (
                  <FilterStamp
                    key={`${stamp.facet}-${stamp.id}`}
                    facet={stamp.facet}
                    label={stamp.label}
                    onRemove={() => removeStamp(stamp.facet, stamp.id)}
                  />
                ))}
              </div>
            )}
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
            detail="projects that have approved sheets"
          />
          <KpiCard
            label="Active employees"
            value={data ? String(data.kpis.distinct_employees) : '—'}
            icon={Users}
            accent="text-info"
            bg="bg-info/10"
            loading={isLoading && !data}
            detail="employees that have approved sheets"
          />
        </section>

        {/* ---------------- Charts grid ---------------- */}
        <section className="grid gap-4 lg:grid-cols-2">
          {/* Hours by Client */}
          <ChartCard
            title="Hours by Client"
            icon={Building2}
            loading={isLoading && !data}
            empty={!isLoading && (data?.by_client.length ?? 0) === 0}
            height={horizontalChartHeight(topByClient.length)}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topByClient}
                layout="vertical"
                margin={{ top: 4, left: 8, right: 16, bottom: 4 }}
                barCategoryGap={10}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis
                  type="category"
                  dataKey="label"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={11}
                  width={132}
                  interval={0}
                  tickLine={false}
                  tick={(props) => <TruncatedTick {...props} maxChars={22} />}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: number) => formatHours(v)}
                  labelFormatter={label => String(label)}
                />
                <Bar dataKey="value" fill={CHART_COLORS[0]} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Hours by Project (stacked: regular + overtime) */}
          <ChartCard
            title="Hours by Project (regular + overtime)"
            icon={Briefcase}
            loading={isLoading && !data}
            empty={!isLoading && (data?.by_project.length ?? 0) === 0}
            height={horizontalChartHeight(topByProject.length, 40)}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topByProject}
                layout="vertical"
                margin={{ top: 4, left: 8, right: 16, bottom: 20 }}
                barCategoryGap={10}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis
                  type="category"
                  dataKey="label"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={11}
                  width={168}
                  interval={0}
                  tickLine={false}
                  tick={(props) => <TruncatedTick {...props} maxChars={26} />}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: number) => formatHours(v)}
                  labelFormatter={label => String(label)}
                />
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
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => formatHours(v)} />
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
              <BarChart data={topByService} margin={{ left: 8, right: 16, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis
                  dataKey="label"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={11}
                  interval={0}
                  angle={-20}
                  textAnchor="end"
                  height={64}
                  tickFormatter={value => truncateLabel(String(value), 16)}
                />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: number) => formatHours(v)}
                  labelFormatter={label => String(label)}
                />
                <Bar dataKey="value" fill={CHART_COLORS[2]} radius={[4, 4, 0, 0]} />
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
                    <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => formatHours(v)} />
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
  height?: number;
  children: React.ReactNode;
}

function ChartCard({ title, icon: Icon, loading, empty, height = 280, children }: ChartCardProps) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          <Icon className="h-4 w-4" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent style={{ height }} className="min-h-[240px]">
        {loading ? <Skeleton className="h-full w-full" /> : empty ? <EmptyState /> : children}
      </CardContent>
    </Card>
  );
}

function horizontalChartHeight(rows: number, rowPx = 36): number {
  return Math.max(280, rows * rowPx + 56);
}

function truncateLabel(label: string, maxChars: number): string {
  if (label.length <= maxChars) return label;
  return `${label.slice(0, Math.max(1, maxChars - 1))}…`;
}

function TruncatedTick({
  x = 0,
  y = 0,
  payload,
  maxChars = 22,
}: {
  x?: number;
  y?: number;
  payload?: { value?: string | number };
  maxChars?: number;
}) {
  const full = String(payload?.value ?? '');
  return (
    <g transform={`translate(${x},${y})`}>
      <title>{full}</title>
      <text
        x={0}
        y={0}
        dy={4}
        textAnchor="end"
        fill="currentColor"
        fontSize={11}
      >
        {truncateLabel(full, maxChars)}
      </text>
    </g>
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
  detail?: string;
}

function KpiCard({ label, value, icon: Icon, accent, bg, loading, detail }: KpiCardProps) {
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
          <p className="text-2xl font-bold leading-none" title={detail}>
            {value}
          </p>
        )}
        {detail ? (
          <p className="mt-2 text-[11px] leading-snug text-muted-foreground" title={detail}>
            {detail}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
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

  mapped.sort((a, b) => (b.value + (b.overtime ?? 0)) - (a.value + (a.overtime ?? 0)));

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
