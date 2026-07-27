/**
 * Invoicing Reporting (/admin/reports/invoicing).
 *
 * Aggregates project contract value, work-in-progress activity, and
 * invoice collection over a date range. Surfaces two risk lists:
 * projects exceeding margin cost and projects exceeding contract cost.
 *
 * Hybrid data source on the backend (matches FinanceSummaryCard): the
 * `invoices` table powers gross issued/draft amounts; `project_payments`
 * powers collected/remaining math. Currency filter is required for
 * invoice amounts to be comparable; defaults to the system default.
 *
 * Aggregation report — exempt from pagination per CLAUDE.md.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Briefcase,
  Building2,
  CalendarRange,
  Coins,
  Download,
  ExternalLink,
  FileText,
  Filter,
  Globe,
  Loader2,
  Receipt,
  RefreshCw,
  Search,
  TrendingDown,
  Users,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { type DateRange } from 'react-day-picker';
import { format } from 'date-fns';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar as CalendarComponent } from '@/components/ui/calendar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { DataTablePagination } from '@/components/common/DataTablePagination';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

import { useInvoicingReport, useInvoicingReportDetails } from '@/hooks/useReporting';
import { invoicesGateway } from '@/services/invoicesGateway';
import { getClients } from '@/services/clientsGateway';
import { getCountries } from '@/services/countriesGateway';
import { currenciesGateway } from '@/services/currenciesGateway';
import { getProjects } from '@/services/projectsGateway';
import { getProjectKinds } from '@/services/projectKindsGateway';
import { getServices } from '@/services/servicesGateway';
import type {
  InvoicingMetricKey,
  InvoicingReportDetails,
  InvoicingReportDetailRecord,
  InvoicingReportCurrency,
  InvoicingReportFilters,
} from '@/types/reporting';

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

const METRIC_LABELS: Record<InvoicingMetricKey, { title: string; description: string; isCount?: boolean }> = {
  projects_value: {
    title: 'Projects value',
    description: 'Projects contributing contract value under the selected filters.',
  },
  wip_projects: {
    title: 'WIP projects',
    description: 'Active, non-terminal projects under the selected filters.',
    isCount: true,
  },
  wip_clients: {
    title: 'WIP clients',
    description:
      'The active projects behind each work-in-progress client. A client with multiple active projects appears on multiple rows; the client count stays distinct.',
    isCount: true,
  },
  total_collected: {
    title: 'Total collected',
    description: 'Collected project payments in the selected reporting period.',
  },
  total_remaining: {
    title: 'Total remaining',
    description: 'Outstanding project balances using lifetime collected payments.',
  },
  drafts_not_collected: {
    title: 'Draft invoices — not collected',
    description: 'Draft invoices included in the selected reporting period and filters.',
  },
  total_invoicing: {
    title: 'Total invoicing',
    description: 'Draft, sent, and paid invoices included in the selected reporting period and filters.',
  },
};

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  draft: { label: 'Draft', className: 'bg-slate-200 text-slate-800 hover:bg-slate-200' },
  sent: { label: 'Sent', className: 'bg-blue-100 text-blue-800 hover:bg-blue-100' },
  paid: { label: 'Paid', className: 'bg-emerald-100 text-emerald-800 hover:bg-emerald-100' },
  cancelled: { label: 'Cancelled', className: 'bg-rose-100 text-rose-800 hover:bg-rose-100' },
};

const PROJECT_ROW_METRICS = new Set<InvoicingMetricKey>([
  'projects_value',
  'wip_projects',
  'wip_clients',
  'total_collected',
  'total_remaining',
]);

type InvoicingDetailsSortBy =
  | 'invoice_date'
  | 'invoice_number'
  | 'client_name'
  | 'project_name'
  | 'invoice_amount'
  | 'collected_amount'
  | 'remaining_amount'
  | 'status';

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

// ----------------------- the page --------------------------------------

export default function InvoicingReportPage() {
  // Default to "This month" so the page renders something useful on load.
  const initialPreset = PRESETS[0].resolve();
  const [preset, setPreset] = useState<DatePresetKey>('this_month');
  const [range, setRange] = useState<DateRange>({
    from: initialPreset.from,
    to: initialPreset.to,
  });
  const [calendarOpen, setCalendarOpen] = useState(false);

  const [clientIds, setClientIds] = useState<string[]>([]);
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [countryIds, setCountryIds] = useState<string[]>([]);
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [sectorIds, setSectorIds] = useState<string[]>([]);
  const [currencyId, setCurrencyId] = useState<string | undefined>(undefined);
  const [selectedMetric, setSelectedMetric] = useState<InvoicingMetricKey | null>(null);
  const [detailsPage, setDetailsPage] = useState(1);
  const [detailsPerPage, setDetailsPerPage] = useState(25);
  const [detailsSearch, setDetailsSearch] = useState('');
  const [detailsSortBy, setDetailsSortBy] = useState<InvoicingDetailsSortBy>('invoice_date');
  const [detailsSortDirection, setDetailsSortDirection] = useState<'asc' | 'desc'>('desc');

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
  const countriesQuery = useQuery({
    queryKey: ['countries', 'filter-options'],
    queryFn: () => getCountries({ per_page: 100 }),
    staleTime: 5 * 60 * 1000,
  });
  const servicesQuery = useQuery({
    queryKey: ['services', 'filter-options'],
    queryFn: () => getServices({ per_page: 100 }),
    staleTime: 5 * 60 * 1000,
  });
  const sectorsQuery = useQuery({
    queryKey: ['project-kinds', 'filter-options'],
    queryFn: () => getProjectKinds({ per_page: 100 }),
    staleTime: 5 * 60 * 1000,
  });
  const currenciesQuery = useQuery({
    queryKey: ['currencies', 'filter-options'],
    queryFn: () => currenciesGateway.list({ is_active: true, per_page: 100 }),
    staleTime: 5 * 60 * 1000,
  });

  const clientOptions: MultiSelectOption[] = useMemo(
    () => (clientsQuery.data?.data ?? []).map(c => ({ id: c.id, label: c.name_en })),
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
  const countryOptions: MultiSelectOption[] = useMemo(
    () => (countriesQuery.data?.data ?? []).map(c => ({ id: c.id, label: c.name_en })),
    [countriesQuery.data],
  );
  const serviceOptions: MultiSelectOption[] = useMemo(
    () => (servicesQuery.data?.data ?? []).map(s => ({ id: s.id, label: s.name_en })),
    [servicesQuery.data],
  );
  const sectorOptions: MultiSelectOption[] = useMemo(
    () => (sectorsQuery.data?.data ?? []).map(s => ({ id: s.id, label: s.name })),
    [sectorsQuery.data],
  );
  const currencyOptions = useMemo(
    () => currenciesQuery.data?.data ?? [],
    [currenciesQuery.data],
  );

  // Default to the system default currency once the list loads — keeps
  // the Total Invoicing / Draft KPIs populated even before the user
  // touches the dropdown.
  useEffect(() => {
    if (currencyId === undefined && currencyOptions.length > 0) {
      const def = currencyOptions.find(c => c.is_default) ?? currencyOptions[0];
      setCurrencyId(def.id);
    }
  }, [currencyOptions, currencyId]);

  const filters: InvoicingReportFilters = useMemo(
    () => ({
      from: range.from ? toIsoDate(range.from) : '',
      to: range.to ? toIsoDate(range.to) : range.from ? toIsoDate(range.from) : '',
      client_ids: clientIds.length > 0 ? clientIds : undefined,
      project_ids: projectIds.length > 0 ? projectIds : undefined,
      country_ids: countryIds.length > 0 ? countryIds : undefined,
      service_ids: serviceIds.length > 0 ? serviceIds : undefined,
      project_kind_ids: sectorIds.length > 0 ? sectorIds : undefined,
      currency_id: currencyId ?? null,
    }),
    [range.from, range.to, clientIds, projectIds, countryIds, serviceIds, sectorIds, currencyId],
  );

  const reportQuery = useInvoicingReport(filters);
  const detailsFilters = useMemo(
    () =>
      selectedMetric
        ? {
            ...filters,
            metric: selectedMetric,
            page: detailsPage,
            per_page: detailsPerPage,
            sort_by: detailsSortBy,
            sort_direction: detailsSortDirection,
            search: detailsSearch || undefined,
          }
        : null,
    [
      filters,
      selectedMetric,
      detailsPage,
      detailsPerPage,
      detailsSortBy,
      detailsSortDirection,
      detailsSearch,
    ],
  );
  const detailsQuery = useInvoicingReportDetails(detailsFilters, selectedMetric !== null);

  useEffect(() => {
    setDetailsPage(1);
  }, [selectedMetric, filters, detailsSearch, detailsSortBy, detailsSortDirection, detailsPerPage]);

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

  useEffect(() => {
    if (range.from && range.to) {
      setPreset('custom');
    }
  }, [range.from, range.to]);

  const totalActiveFilters =
    clientIds.length + projectIds.length + countryIds.length + serviceIds.length + sectorIds.length;

  const clearAllFilters = () => {
    setClientIds([]);
    setProjectIds([]);
    setCountryIds([]);
    setServiceIds([]);
    setSectorIds([]);
  };

  const data = reportQuery.data;
  const isLoading = reportQuery.isLoading || reportQuery.isFetching;
  const isError = reportQuery.isError;

  const currency = data?.currency ?? null;
  const formatMoney = (minor: number | null | undefined) => formatMinorUnits(minor, currency);

  return (
    <AdminLayout title="Invoicing Reporting">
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
                label="Countries"
                icon={Globe}
                options={countryOptions}
                selected={countryIds}
                onChange={setCountryIds}
                loading={countriesQuery.isLoading}
              />
              <MultiSelectFilter
                label="Services"
                icon={Wrench}
                options={serviceOptions}
                selected={serviceIds}
                onChange={setServiceIds}
                loading={servicesQuery.isLoading}
              />
              <MultiSelectFilter
                label="Sectors"
                icon={Filter}
                options={sectorOptions}
                selected={sectorIds}
                onChange={setSectorIds}
                loading={sectorsQuery.isLoading}
              />

              <Select
                value={currencyId ?? ''}
                onValueChange={v => setCurrencyId(v || undefined)}
              >
                <SelectTrigger className="h-9 w-[140px] gap-2">
                  <Coins className="h-3.5 w-3.5" />
                  <SelectValue placeholder="Currency" />
                </SelectTrigger>
                <SelectContent>
                  {currencyOptions.map(c => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.code} {c.symbol ? `(${c.symbol})` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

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
        {/* Cap at 4 columns so the 7 KPI cards wrap 4-then-3 instead of one
            cramped row of 7 at xl (BUG-004). */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4">
          <KpiCard
            label="Projects value"
            value={formatMoney(data?.kpis.projects_value_total)}
            icon={Briefcase}
            accent="text-primary"
            bg="bg-primary/10"
            loading={isLoading && !data}
            onClick={() => setSelectedMetric('projects_value')}
            active={selectedMetric === 'projects_value'}
            fetchingDetails={selectedMetric === 'projects_value' && detailsQuery.isFetching}
          />
          <KpiCard
            label="WIP projects"
            value={data ? String(data.kpis.wip_projects_count) : '—'}
            icon={Briefcase}
            accent="text-info"
            bg="bg-info/10"
            loading={isLoading && !data}
            onClick={() => setSelectedMetric('wip_projects')}
            active={selectedMetric === 'wip_projects'}
            fetchingDetails={selectedMetric === 'wip_projects' && detailsQuery.isFetching}
          />
          <KpiCard
            label="WIP clients"
            value={data ? String(data.kpis.wip_clients_count) : '—'}
            icon={Users}
            accent="text-info"
            bg="bg-info/10"
            loading={isLoading && !data}
            onClick={() => setSelectedMetric('wip_clients')}
            active={selectedMetric === 'wip_clients'}
            fetchingDetails={selectedMetric === 'wip_clients' && detailsQuery.isFetching}
          />
          <KpiCard
            label="Total collected"
            value={formatMoney(data?.kpis.total_collected)}
            icon={Wallet}
            accent="text-success"
            bg="bg-success/10"
            loading={isLoading && !data}
            onClick={() => setSelectedMetric('total_collected')}
            active={selectedMetric === 'total_collected'}
            fetchingDetails={selectedMetric === 'total_collected' && detailsQuery.isFetching}
          />
          <KpiCard
            label="Total remaining"
            value={formatMoney(data?.kpis.total_remaining)}
            icon={TrendingDown}
            accent="text-warning"
            bg="bg-warning/10"
            loading={isLoading && !data}
            onClick={() => setSelectedMetric('total_remaining')}
            active={selectedMetric === 'total_remaining'}
            fetchingDetails={selectedMetric === 'total_remaining' && detailsQuery.isFetching}
          />
          <KpiCard
            label="Drafts (not collected)"
            value={formatMoney(data?.kpis.total_not_collected_drafts)}
            icon={Receipt}
            accent="text-warning"
            bg="bg-warning/10"
            loading={isLoading && !data}
            onClick={() => setSelectedMetric('drafts_not_collected')}
            active={selectedMetric === 'drafts_not_collected'}
            fetchingDetails={selectedMetric === 'drafts_not_collected' && detailsQuery.isFetching}
          />
          <KpiCard
            label="Total invoicing"
            value={formatMoney(data?.kpis.total_invoicing)}
            icon={Receipt}
            accent="text-primary"
            bg="bg-primary/10"
            loading={isLoading && !data}
            onClick={() => setSelectedMetric('total_invoicing')}
            active={selectedMetric === 'total_invoicing'}
            fetchingDetails={selectedMetric === 'total_invoicing' && detailsQuery.isFetching}
          />
        </section>

        {/* ---------------- Exceedance tables ---------------- */}
        <section className="grid gap-4 lg:grid-cols-2">
          <ExceedanceTable
            title="Projects exceeding margin cost"
            description="Cost has reached or passed the project's margin price."
            rows={data?.exceeds_margin ?? []}
            tone="amber"
            thresholdLabel="Margin"
            currency={currency}
            loading={isLoading && !data}
          />
          <ExceedanceTable
            title="Projects exceeding contract cost"
            description="Cost has reached or passed the project's contract price."
            rows={data?.exceeds_contract ?? []}
            tone="rose"
            thresholdLabel="Contract"
            currency={currency}
            loading={isLoading && !data}
          />
        </section>

        <InvoicingDetailsDialog
          metric={selectedMetric}
          open={selectedMetric !== null}
          onOpenChange={open => {
            if (!open) {
              setSelectedMetric(null);
              setDetailsSearch('');
            }
          }}
          data={detailsQuery.data}
          loading={detailsQuery.isLoading || detailsQuery.isFetching}
          error={detailsQuery.isError}
          page={detailsPage}
          perPage={detailsPerPage}
          onPageChange={setDetailsPage}
          onPerPageChange={setDetailsPerPage}
          search={detailsSearch}
          onSearchChange={setDetailsSearch}
          sortBy={detailsSortBy}
          onSortByChange={setDetailsSortBy}
          sortDirection={detailsSortDirection}
          onSortDirectionChange={setDetailsSortDirection}
          activeFilters={{
            date: `${filters.from} to ${filters.to}`,
            clients: clientIds.length,
            projects: projectIds.length,
            countries: countryIds.length,
            services: serviceIds.length,
            sectors: sectorIds.length,
            currency: currency?.code ?? '—',
          }}
          formatMoney={formatMoney}
        />
      </div>
    </AdminLayout>
  );
}

// ----------------------- helpers ---------------------------------------

interface KpiCardProps {
  label: string;
  value: string;
  icon: typeof Briefcase;
  accent: string;
  bg: string;
  loading?: boolean;
  active?: boolean;
  fetchingDetails?: boolean;
  onClick?: () => void;
}

function KpiCard({
  label,
  value,
  icon: Icon,
  accent,
  bg,
  loading,
  active,
  fetchingDetails,
  onClick,
}: KpiCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading || fetchingDetails}
      aria-label={`Show records for ${label}`}
      className="group text-left focus:outline-none disabled:cursor-wait"
    >
      <Card
        className={cn(
          'relative h-full overflow-hidden transition-colors group-hover:border-primary/60 group-hover:bg-muted/40 group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-offset-2',
          active && 'border-primary/70 bg-muted/40',
        )}
      >
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-xs font-medium text-muted-foreground">
          {label}
        </CardTitle>
        <div className={cn('rounded-md p-1.5', bg)}>
          {fetchingDetails ? (
            <Loader2 className={cn('h-4 w-4 animate-spin', accent)} />
          ) : (
            <Icon className={cn('h-4 w-4', accent)} />
          )}
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        {loading ? (
          <Skeleton className="h-7 w-24" />
        ) : (
          <p className="text-xl font-bold leading-none truncate" title={value}>{value}</p>
        )}
      </CardContent>
    </Card>
    </button>
  );
}

interface InvoicingDetailsDialogProps {
  metric: InvoicingMetricKey | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: InvoicingReportDetails | undefined;
  loading: boolean;
  error: boolean;
  page: number;
  perPage: number;
  onPageChange: (page: number) => void;
  onPerPageChange: (perPage: number) => void;
  search: string;
  onSearchChange: (search: string) => void;
  sortBy: InvoicingDetailsSortBy;
  onSortByChange: (sortBy: InvoicingDetailsSortBy) => void;
  sortDirection: 'asc' | 'desc';
  onSortDirectionChange: (direction: 'asc' | 'desc') => void;
  activeFilters: {
    date: string;
    clients: number;
    projects: number;
    countries: number;
    services: number;
    sectors: number;
    currency: string;
  };
  formatMoney: (minor: number | null | undefined) => string;
}

function InvoicingDetailsDialog({
  metric,
  open,
  onOpenChange,
  data,
  loading,
  error,
  page,
  perPage,
  onPageChange,
  onPerPageChange,
  search,
  onSearchChange,
  sortBy,
  onSortByChange,
  sortDirection,
  onSortDirectionChange,
  activeFilters,
  formatMoney,
}: InvoicingDetailsDialogProps) {
  const config = metric ? METRIC_LABELS[metric] : null;
  const records = data?.records ?? [];
  const pagination = data?.pagination;
  const projectRows = metric ? PROJECT_ROW_METRICS.has(metric) : false;
  const totalLabel = config?.isCount
    ? String(data?.summary.total_amount ?? 0)
    : formatMoney(data?.summary.total_amount);

  // WIP clients: the card total is a distinct-client count while the rows
  // are projects, so show both so the row count is never mistaken for the
  // client count.
  const isWipClients = metric === 'wip_clients';
  const uniqueClients = data?.summary.unique_clients ?? data?.summary.total_amount ?? 0;
  const projectRecords = data?.summary.project_records ?? pagination?.total ?? 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-hidden sm:max-w-6xl">
        <DialogHeader>
          <DialogTitle>{config?.title ?? 'Invoicing details'}</DialogTitle>
          <DialogDescription>
            {config?.description ?? 'Invoices included in the selected reporting period and filters.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 overflow-y-auto pr-1">
          <div className="flex flex-col gap-3 rounded-md border bg-muted/30 p-3 lg:flex-row lg:items-center lg:justify-between">
            {isWipClients ? (
              <div className="flex gap-6">
                <div>
                  <p className="text-xs text-muted-foreground">Selected clients</p>
                  <p className="text-lg font-semibold">{uniqueClients}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Matching projects</p>
                  <p className="text-lg font-semibold">{projectRecords}</p>
                </div>
              </div>
            ) : (
              <div>
                <p className="text-xs text-muted-foreground">Selected total</p>
                <p className="text-lg font-semibold">{totalLabel}</p>
              </div>
            )}
            <ActiveReportFilters filters={activeFilters} />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative sm:w-80">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={event => onSearchChange(event.target.value)}
                className="pl-8"
                placeholder="Search invoices, clients, projects"
                aria-label="Search invoicing details"
              />
            </div>
            <div className="flex gap-2">
              <Select value={sortBy} onValueChange={value => onSortByChange(value as InvoicingDetailsSortBy)}>
                <SelectTrigger className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="invoice_date">Invoice date</SelectItem>
                  <SelectItem value="invoice_number">Invoice number</SelectItem>
                  <SelectItem value="client_name">Client name</SelectItem>
                  <SelectItem value="project_name">Project name</SelectItem>
                  <SelectItem value="invoice_amount">Invoice amount</SelectItem>
                  <SelectItem value="collected_amount">Collected amount</SelectItem>
                  <SelectItem value="remaining_amount">Remaining amount</SelectItem>
                  <SelectItem value="status">Status</SelectItem>
                </SelectContent>
              </Select>
              <Select value={sortDirection} onValueChange={value => onSortDirectionChange(value as 'asc' | 'desc')}>
                <SelectTrigger className="w-28">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="desc">Desc</SelectItem>
                  <SelectItem value="asc">Asc</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {error ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>Unable to load invoicing details. Please try again.</AlertDescription>
            </Alert>
          ) : loading && records.length === 0 ? (
            <div className="space-y-2 rounded-md border p-3">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ) : records.length === 0 ? (
            <div className="rounded-md border p-10 text-center text-sm text-muted-foreground">
              No records were found for this statistic and the selected filters.
            </div>
          ) : projectRows ? (
            <div className="overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Client</TableHead>
                    <TableHead>Project</TableHead>
                    <TableHead>Project code</TableHead>
                    <TableHead>Sector</TableHead>
                    <TableHead className="text-right">Contract value</TableHead>
                    <TableHead className="text-right">Total invoiced</TableHead>
                    <TableHead className="text-right">Total collected</TableHead>
                    <TableHead className="text-right">Remaining</TableHead>
                    <TableHead className="text-right">Invoices</TableHead>
                    <TableHead>Invoice state</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {records.map((record, index) => (
                    <ProjectFinancialDetailsRow
                      key={`${record.record_type}-${record.project?.id ?? record.client.id ?? index}`}
                      record={record}
                      formatMoney={formatMoney}
                    />
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice number</TableHead>
                    <TableHead>Invoice subject</TableHead>
                    <TableHead>Client name</TableHead>
                    <TableHead>Project name</TableHead>
                    <TableHead>Sector</TableHead>
                    <TableHead className="text-right">Invoice amount</TableHead>
                    <TableHead className="text-right">Collected</TableHead>
                    <TableHead className="text-right">Remaining</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Invoice date</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {records.map((record, index) => (
                    <InvoicingDetailsRow
                      key={`${record.record_type}-${record.invoice?.id ?? record.project?.id ?? record.client.id ?? index}`}
                      record={record}
                      formatMoney={formatMoney}
                    />
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {pagination && pagination.total > 0 && (
            <DataTablePagination
              page={page}
              perPage={perPage}
              total={pagination.total}
              totalPages={pagination.last_page}
              onPageChange={onPageChange}
              onPerPageChange={onPerPageChange}
              disabled={loading}
              itemLabel={{ singular: 'record', plural: 'records' }}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ActiveReportFilters({ filters }: { filters: InvoicingDetailsDialogProps['activeFilters'] }) {
  const chips = [
    `Date: ${filters.date}`,
    `Currency: ${filters.currency}`,
    filters.clients > 0 ? `${filters.clients} clients` : 'All clients',
    filters.projects > 0 ? `${filters.projects} projects` : 'All projects',
    filters.countries > 0 ? `${filters.countries} countries` : 'All countries',
    filters.services > 0 ? `${filters.services} services` : 'All services',
    filters.sectors > 0 ? `${filters.sectors} sectors` : 'All sectors',
  ];

  return (
    <div className="flex flex-wrap gap-1.5">
      {chips.map(chip => (
        <Badge key={chip} variant="secondary" className="text-[11px]">
          {chip}
        </Badge>
      ))}
    </div>
  );
}

function InvoicingDetailsRow({
  record,
  formatMoney,
}: {
  record: InvoicingReportDetailRecord;
  formatMoney: (minor: number | null | undefined) => string;
}) {
  const invoice = record.invoice;
  const project = record.project;
  const status = invoice?.status ? STATUS_BADGE[invoice.status] : null;

  return (
    <TableRow>
      <TableCell className="font-mono text-xs">{invoice?.number ?? '—'}</TableCell>
      <TableCell className="max-w-[14rem] truncate" title={invoice?.subject ?? undefined}>
        {invoice?.subject ?? (record.record_type === 'payment' ? 'Unlinked project payment' : '—')}
      </TableCell>
      <TableCell className="max-w-[12rem] truncate" title={record.client.name ?? undefined}>
        {record.client.name ?? '—'}
      </TableCell>
      <TableCell className="max-w-[14rem] truncate">
        {project ? (
          <Link
            to={`/admin/projects/${project.uuid}?tab=invoices`}
            className="text-primary underline-offset-2 hover:underline"
            title={project.name}
          >
            {project.name}
          </Link>
        ) : (
          '—'
        )}
      </TableCell>
      <TableCell>{record.sector?.name ?? '—'}</TableCell>
      <TableCell className="text-right tabular-nums">{formatMoney(record.amounts.invoice_amount)}</TableCell>
      <TableCell className="text-right tabular-nums">{formatMoney(record.amounts.collected_amount)}</TableCell>
      <TableCell className="text-right tabular-nums">{formatMoney(record.amounts.remaining_amount)}</TableCell>
      <TableCell>
        {status ? (
          <Badge className={status.className} variant="secondary">{status.label}</Badge>
        ) : (
          '—'
        )}
      </TableCell>
      <TableCell>{invoice?.invoice_date ?? '—'}</TableCell>
      <TableCell>
        <div className="flex justify-end gap-1">
          {project && (
            <Button asChild variant="ghost" size="sm" title="View project">
              <Link to={`/admin/projects/${project.uuid}?tab=invoices`}>
                <ExternalLink className="h-4 w-4" />
              </Link>
            </Button>
          )}
          {project && invoice && (
            <>
              <Button
                variant="ghost"
                size="sm"
                title="Open invoice PDF"
                onClick={() => invoicesGateway.openPdf(project.id, invoice.id)}
              >
                <FileText className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                title="Download invoice PDF"
                onClick={() => invoicesGateway.downloadPdf(project.id, invoice.id)}
              >
                <Download className="h-4 w-4" />
              </Button>
            </>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

function ProjectFinancialDetailsRow({
  record,
  formatMoney,
}: {
  record: InvoicingReportDetailRecord;
  formatMoney: (minor: number | null | undefined) => string;
}) {
  const project = record.project;
  const invoiceState = record.invoice_state === 'no_invoices'
    ? { label: 'No invoices', className: 'bg-slate-100 text-slate-700 hover:bg-slate-100' }
    : { label: 'Has invoices', className: 'bg-blue-100 text-blue-800 hover:bg-blue-100' };

  return (
    <TableRow>
      <TableCell className="max-w-[12rem] truncate" title={record.client.name ?? undefined}>
        {record.client.name ?? '—'}
      </TableCell>
      <TableCell className="max-w-[14rem] truncate">
        {project ? (
          <Link
            to={`/admin/projects/${project.uuid}?tab=invoices`}
            className="text-primary underline-offset-2 hover:underline"
            title={project.name}
          >
            {project.name}
          </Link>
        ) : (
          record.project?.name ?? '—'
        )}
      </TableCell>
      <TableCell className="font-mono text-xs">{project?.code ?? '—'}</TableCell>
      <TableCell>
        {record.sector?.name ?? (
          project ? (
            <span className="text-muted-foreground italic">No sector assigned</span>
          ) : (
            '—'
          )
        )}
      </TableCell>
      <TableCell className="text-right tabular-nums">{formatMoney(record.financials.contract_value)}</TableCell>
      <TableCell className="text-right tabular-nums">{formatMoney(record.financials.total_invoiced)}</TableCell>
      <TableCell className="text-right tabular-nums">{formatMoney(record.financials.total_collected)}</TableCell>
      <TableCell className="text-right tabular-nums">{formatMoney(record.financials.total_remaining)}</TableCell>
      <TableCell className="text-right tabular-nums">{record.financials.invoice_count}</TableCell>
      <TableCell>
        <Badge className={invoiceState.className} variant="secondary">{invoiceState.label}</Badge>
      </TableCell>
      <TableCell>
        <div className="flex justify-end">
          {project && (
            <Button asChild variant="ghost" size="sm" title="View project">
              <Link to={`/admin/projects/${project.uuid}?tab=invoices`}>
                <ExternalLink className="h-4 w-4" />
              </Link>
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

interface ExceedanceTableProps {
  title: string;
  description: string;
  rows: Array<{
    project_id: string;
    code: string | null;
    name: string;
    threshold_piasters: number;
    actual_cost_piasters: number;
    pct: number;
  }>;
  tone: 'amber' | 'rose';
  thresholdLabel: string;
  currency: InvoicingReportCurrency | null;
  loading?: boolean;
}

function ExceedanceTable({
  title,
  description,
  rows,
  tone,
  thresholdLabel,
  currency,
  loading,
}: ExceedanceTableProps) {
  const toneClasses = tone === 'rose'
    ? 'text-rose-600 dark:text-rose-400'
    : 'text-amber-600 dark:text-amber-400';

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <AlertTriangle className={cn('h-4 w-4', toneClasses)} />
          {title}
        </CardTitle>
        <p className="text-xs text-muted-foreground">{description}</p>
      </CardHeader>
      <CardContent className="p-0">
        {loading ? (
          <div className="p-4 space-y-2">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No projects over {thresholdLabel.toLowerCase()}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Project</TableHead>
                  <TableHead className="text-right">{thresholdLabel}</TableHead>
                  <TableHead className="text-right">Actual cost</TableHead>
                  <TableHead className="text-right">% over</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(row => (
                  <TableRow key={row.project_id}>
                    <TableCell className="font-mono text-xs">{row.code ?? '—'}</TableCell>
                    <TableCell className="max-w-[16rem] truncate" title={row.name}>{row.name}</TableCell>
                    <TableCell className="text-right">{formatMinorUnits(row.threshold_piasters, currency)}</TableCell>
                    <TableCell className="text-right">{formatMinorUnits(row.actual_cost_piasters, currency)}</TableCell>
                    <TableCell className={cn('text-right font-medium', toneClasses)}>
                      {row.pct.toFixed(1)}%
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const NUMBER_FORMATTERS = new Map<string, Intl.NumberFormat>();
function getNumberFormatter(decimals: number): Intl.NumberFormat {
  const key = String(decimals);
  let f = NUMBER_FORMATTERS.get(key);
  if (!f) {
    f = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    NUMBER_FORMATTERS.set(key, f);
  }
  return f;
}

/**
 * Formats minor units (e.g. piasters / cents) using the active currency's
 * decimals. Falls back to a piaster-style "EGP" rendering if no currency
 * was returned (e.g. while the first request is in flight).
 */
function formatMinorUnits(
  minor: number | null | undefined,
  currency: InvoicingReportCurrency | null,
): string {
  if (minor === null || minor === undefined || Number.isNaN(minor)) {
    return '—';
  }
  const decimals = currency?.decimals ?? 2;
  const code = currency?.code ?? 'EGP';
  const factor = 10 ** decimals;
  const major = minor / factor;
  return `${code} ${getNumberFormatter(decimals).format(major)}`;
}
