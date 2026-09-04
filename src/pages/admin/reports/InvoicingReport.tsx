/**
 * Invoicing Reporting.
 *
 * Admin: `/admin/reports/invoicing` (AdminLayout).
 * Accountant: `/accountant/reports/invoicing` (AccountantLayout). An
 * accountant who still hits the admin URL is redirected to the accountant
 * shell so the sidebar stays populated.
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

import { useEffect, useMemo, useRef, useState, createContext, useContext, type ComponentType, type ReactNode } from 'react';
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
import { Link, Navigate } from 'react-router-dom';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { AccountantLayout } from '@/components/layout/AccountantLayout';
import { useAuth } from '@/contexts/AuthContext';
import { useCanSeeProjectActualCost } from '@/hooks/usePermission';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar as CalendarComponent } from '@/components/ui/calendar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

import { useInvoicingReport, useInvoicingReportDetails } from '@/hooks/useReporting';
import { invoicesGateway } from '@/services/invoicesGateway';
import { getAllClients } from '@/services/clientsGateway';
import { getCountries } from '@/services/countriesGateway';
import { currenciesGateway } from '@/services/currenciesGateway';
import { getAllProjects } from '@/services/projectsGateway';
import { getAllProjectKinds } from '@/services/projectKindsGateway';
import { getAllServices } from '@/services/servicesGateway';
import type {
  InvoicingMetricKey,
  InvoicingReportDetails,
  InvoicingReportDetailRecord,
  InvoicingReportCurrency,
  InvoicingReportFilters,
} from '@/types/reporting';
import {
  keepAllowedIds,
  projectClientId,
  type InvoicingFacet,
} from '@/utils/invoicingFilterFacets';

type LayoutComponent = ComponentType<{ children: ReactNode; title?: string }>;

const ProjectAreaContext = createContext('/admin/projects');

function useProjectInvoicesHref(uuid: string): string {
  const base = useContext(ProjectAreaContext);
  return `${base}/${uuid}?tab=invoices`;
}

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
    description:
      'Sum of each matching project’s contract value. Client / project / country / service / sector filters apply; the date range does not.',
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
    description: 'Projects with collections in the selected period — collected payments or invoices marked Paid. Collected is the greater of those lifetime totals; remaining is contract minus that.',
  },
  total_remaining: {
    title: 'Total remaining',
    description: 'Projects that still have an outstanding contract balance. Remaining = contract − the greater of lifetime collected payments and paid invoices.',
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
  | 'contract_value'
  | 'collected_amount'
  | 'remaining_amount'
  | 'status';

/**
 * Drawing-stamp inks for the filter legend. Each facet keeps a distinct
 * color so a selected client can never be mistaken for a selected project
 * — like the legend on a structural sheet, not a pile of identical chips.
 */
const FACET_TONE: Record<InvoicingFacet, {
  mark: string;
  chip: string;
  count: string;
  abbrev: string;
}> = {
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
  countries: {
    abbrev: 'Country',
    mark: 'bg-info text-info-foreground',
    chip: 'border-info/40 bg-info/10 text-info',
    count: 'bg-info/15 text-info',
  },
  services: {
    abbrev: 'Service',
    mark: 'bg-brand-brown text-white',
    chip: 'border-brand-brown/40 bg-brand-brown/10 text-brand-brown',
    count: 'bg-brand-brown/15 text-brand-brown',
  },
  sectors: {
    abbrev: 'Sector',
    mark: 'bg-warning text-warning-foreground',
    chip: 'border-warning/40 bg-warning/10 text-warning',
    count: 'bg-warning/15 text-warning',
  },
};

// ----------------------- filter dropdown -------------------------------

interface MultiSelectOption {
  id: string;
  label: string;
}

interface MultiSelectFilterProps {
  label: string;
  icon: typeof Users;
  facet: InvoicingFacet;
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
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const tone = FACET_TONE[facet];

  const toggle = (id: string) => {
    onChange(
      selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id],
    );
  };

  const needle = search.trim().toLowerCase();
  const visibleOptions = needle
    ? options.filter(option => option.label.toLowerCase().includes(needle))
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
            {visibleOptions.map(option => (
              <FilterOptionButton
                key={option.id}
                option={option}
                checked={selected.includes(option.id)}
                onToggle={() => toggle(option.id)}
              />
            ))}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Filter row that truncates long names and shows the full string on hover
 * only when the label is actually overflowing (the "…" case).
 * z-index sits above the filter popover (z-[102]).
 */
function FilterOptionButton({
  option,
  checked,
  onToggle,
}: {
  option: MultiSelectOption;
  checked: boolean;
  onToggle: () => void;
}) {
  const labelRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <Tooltip
      delayDuration={150}
      open={open}
      onOpenChange={next => {
        const el = labelRef.current;
        const truncated = !!el && el.scrollWidth > el.clientWidth + 1;
        setOpen(next && truncated);
      }}
    >
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onToggle}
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
          <span ref={labelRef} className="min-w-0 flex-1 truncate">
            {option.label}
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        collisionPadding={8}
        className="z-[110] max-w-sm break-words"
      >
        {option.label}
      </TooltipContent>
    </Tooltip>
  );
}

function FilterStamp({
  facet,
  label,
  onRemove,
}: {
  facet: InvoicingFacet;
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

// ----------------------- the page --------------------------------------

function InvoicingReportPageBase({
  Layout,
  projectBase,
}: {
  Layout: LayoutComponent;
  projectBase: string;
}) {
  const canSeeActualCost = useCanSeeProjectActualCost();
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

  function openMetric(metric: InvoicingMetricKey) {
    setSelectedMetric(metric);
    setDetailsPage(1);
    setDetailsSearch('');
    if (metric === 'projects_value') {
      setDetailsSortBy('contract_value');
      setDetailsSortDirection('desc');
      return;
    }
    if (metric === 'total_remaining') {
      setDetailsSortBy('remaining_amount');
      setDetailsSortDirection('desc');
      return;
    }
    if (metric === 'total_collected') {
      setDetailsSortBy('collected_amount');
      setDetailsSortDirection('desc');
      return;
    }
    if (PROJECT_ROW_METRICS.has(metric)) {
      setDetailsSortBy('project_name');
      setDetailsSortDirection('asc');
      return;
    }
    setDetailsSortBy('invoice_date');
    setDetailsSortDirection('desc');
  }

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
  const countriesQuery = useQuery({
    queryKey: ['countries', 'filter-options'],
    queryFn: () => getCountries({ per_page: 100 }),
    staleTime: 5 * 60 * 1000,
  });
  const servicesQuery = useQuery({
    queryKey: ['services', 'filter-options', 'all'],
    queryFn: () => getAllServices(),
    staleTime: 5 * 60 * 1000,
  });
  const sectorsQuery = useQuery({
    queryKey: ['project-kinds', 'filter-options', 'all'],
    queryFn: () => getAllProjectKinds(),
    staleTime: 5 * 60 * 1000,
  });
  const currenciesQuery = useQuery({
    queryKey: ['currencies', 'filter-options'],
    queryFn: () => currenciesGateway.list({ is_active: true, per_page: 100 }),
    staleTime: 5 * 60 * 1000,
  });

  const allClients = clientsQuery.data ?? [];
  const allProjects = projectsQuery.data ?? [];
  const allCountries = countriesQuery.data?.data ?? [];
  const allServices = servicesQuery.data ?? [];
  const allSectors = sectorsQuery.data ?? [];

  const clientOptions: MultiSelectOption[] = useMemo(
    () =>
      allClients.map(c => ({
        id: c.id,
        label: c.name_en || c.name_ar || c.id,
      })),
    [allClients],
  );

  // The only coupled lists: picking clients narrows the project dropdown.
  // Countries / services / sectors stay independent so choosing one never
  // deletes another filter's tags.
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
    }));
  }, [allProjects, clientIds]);

  const countryOptions: MultiSelectOption[] = useMemo(
    () => allCountries.map(c => ({ id: c.id, label: c.name_en || c.name_ar || c.code })),
    [allCountries],
  );

  const serviceOptions: MultiSelectOption[] = useMemo(
    () => allServices.map(s => ({ id: s.id, label: s.name_en || s.name_ar || s.id })),
    [allServices],
  );

  const sectorOptions: MultiSelectOption[] = useMemo(
    () => allSectors.map(s => ({ id: s.id, label: s.name })),
    [allSectors],
  );

  const currencyOptions = useMemo(
    () => currenciesQuery.data?.data ?? [],
    [currenciesQuery.data],
  );

  const selectedStamps = useMemo(() => {
    const clientLabel = (id: string) => {
      const row = allClients.find(c => c.id === id);
      return row ? (row.name_en || row.name_ar || id) : id;
    };
    const projectLabel = (id: string) => {
      const row = allProjects.find(p => p.id === id);
      return row ? (row.code ? `${row.code} — ${row.name}` : row.name) : id;
    };
    const countryLabel = (id: string) => {
      const row = allCountries.find(c => c.id === id);
      return row ? (row.name_en || row.name_ar || row.code) : id;
    };
    const serviceLabel = (id: string) => {
      const row = allServices.find(s => s.id === id);
      return row ? (row.name_en || row.name_ar || id) : id;
    };
    const sectorLabel = (id: string) => allSectors.find(s => s.id === id)?.name ?? id;

    return [
      ...clientIds.map(id => ({ facet: 'clients' as const, id, label: clientLabel(id) })),
      ...projectIds.map(id => ({ facet: 'projects' as const, id, label: projectLabel(id) })),
      ...countryIds.map(id => ({ facet: 'countries' as const, id, label: countryLabel(id) })),
      ...serviceIds.map(id => ({ facet: 'services' as const, id, label: serviceLabel(id) })),
      ...sectorIds.map(id => ({ facet: 'sectors' as const, id, label: sectorLabel(id) })),
    ];
  }, [
    clientIds,
    projectIds,
    countryIds,
    serviceIds,
    sectorIds,
    allClients,
    allProjects,
    allCountries,
    allServices,
    allSectors,
  ]);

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

  const removeStamp = (facet: InvoicingFacet, id: string) => {
    const drop = (ids: string[]) => ids.filter(value => value !== id);
    if (facet === 'clients') {
      setClientsAndScopeProjects(clientIds.filter(value => value !== id));
      return;
    }
    if (facet === 'projects') setProjectIds(drop);
    if (facet === 'countries') setCountryIds(drop);
    if (facet === 'services') setServiceIds(drop);
    if (facet === 'sectors') setSectorIds(drop);
  };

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
    <ProjectAreaContext.Provider value={projectBase}>
    <Layout title="Invoicing Reporting">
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
                facet="clients"
                icon={Building2}
                options={clientOptions}
                selected={clientIds}
                onChange={setClientsAndScopeProjects}
                loading={clientsQuery.isLoading}
              />
              <MultiSelectFilter
                label="Projects"
                facet="projects"
                icon={Briefcase}
                options={projectOptions}
                selected={projectIds}
                onChange={setProjectIds}
                loading={projectsQuery.isLoading}
              />
              <MultiSelectFilter
                label="Countries"
                facet="countries"
                icon={Globe}
                options={countryOptions}
                selected={countryIds}
                onChange={setCountryIds}
                loading={countriesQuery.isLoading}
              />
              <MultiSelectFilter
                label="Services"
                facet="services"
                icon={Wrench}
                options={serviceOptions}
                selected={serviceIds}
                onChange={setServiceIds}
                loading={servicesQuery.isLoading}
              />
              <MultiSelectFilter
                label="Sectors"
                facet="sectors"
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
            onClick={() => openMetric('projects_value')}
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
            onClick={() => openMetric('wip_projects')}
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
            onClick={() => openMetric('wip_clients')}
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
            onClick={() => openMetric('total_collected')}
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
            onClick={() => openMetric('total_remaining')}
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
            onClick={() => openMetric('drafts_not_collected')}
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
            onClick={() => openMetric('total_invoicing')}
            active={selectedMetric === 'total_invoicing'}
            fetchingDetails={selectedMetric === 'total_invoicing' && detailsQuery.isFetching}
          />
        </section>

        {/* ---------------- Exceedance tables ---------------- */}
        {canSeeActualCost && (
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
        )}

        <InvoicingDetailsDialog
          metric={selectedMetric}
          open={selectedMetric !== null}
          onOpenChange={open => {
            if (!open) {
              setSelectedMetric(null);
              setDetailsSearch('');
            }
          }}
          data={detailsQuery.data?.metric === selectedMetric ? detailsQuery.data : undefined}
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
    </Layout>
    </ProjectAreaContext.Provider>
  );
}

export default function InvoicingReportPage() {
  const { user } = useAuth();
  if (user?.role === 'accountant') {
    return <Navigate to="/accountant/reports/invoicing" replace />;
  }
  return <InvoicingReportPageBase Layout={AdminLayout} projectBase="/admin/projects" />;
}

export function AccountantInvoicingReportPage() {
  return <InvoicingReportPageBase Layout={AccountantLayout} projectBase="/accountant/projects" />;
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
  const isProjectsValue = metric === 'projects_value';
  const highlightColumn =
    metric === 'projects_value'
      ? 'contract'
      : metric === 'total_collected'
        ? 'collected'
        : metric === 'total_remaining'
          ? 'remaining'
          : metric === 'drafts_not_collected' || metric === 'total_invoicing'
            ? 'invoice'
            : null;
  const uniqueClients = data?.summary.unique_clients ?? data?.summary.total_amount ?? 0;
  const projectRecords = data?.summary.project_records ?? pagination?.total ?? 0;
  const pageContractTotal = records.reduce(
    (sum, record) => sum + (record.financials?.contract_value ?? 0),
    0,
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[90vh] max-h-[90vh] flex-col overflow-hidden sm:max-w-6xl">
        <DialogHeader className="shrink-0 pr-8">
          <DialogTitle>{config?.title ?? 'Invoicing details'}</DialogTitle>
          <DialogDescription>
            {config?.description ?? 'Invoices included in the selected reporting period and filters.'}
          </DialogDescription>
        </DialogHeader>

        <div className="shrink-0 rounded-md border bg-muted/30 p-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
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
                {isProjectsValue && records.length > 0 && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    This page {formatMoney(pageContractTotal)}
                    {pagination && pagination.total > records.length
                      ? ` · ${records.length} of ${pagination.total} projects`
                      : null}
                  </p>
                )}
              </div>
            )}
            <ActiveReportFilters filters={activeFilters} />
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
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
                {projectRows ? (
                  <>
                    <SelectItem value="contract_value">Contract value</SelectItem>
                    <SelectItem value="project_name">Project name</SelectItem>
                    <SelectItem value="client_name">Client name</SelectItem>
                    <SelectItem value="collected_amount">Collected amount</SelectItem>
                    <SelectItem value="remaining_amount">Remaining amount</SelectItem>
                  </>
                ) : (
                  <>
                    <SelectItem value="invoice_date">Invoice date</SelectItem>
                    <SelectItem value="invoice_number">Invoice number</SelectItem>
                    <SelectItem value="client_name">Client name</SelectItem>
                    <SelectItem value="project_name">Project name</SelectItem>
                    <SelectItem value="invoice_amount">Invoice amount</SelectItem>
                    <SelectItem value="collected_amount">Collected amount</SelectItem>
                    <SelectItem value="remaining_amount">Remaining amount</SelectItem>
                    <SelectItem value="status">Status</SelectItem>
                  </>
                )}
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

        <div className="min-h-0 flex-1 overflow-auto overscroll-contain rounded-md border [&>div]:h-full [&>div]:max-h-full">
          {error ? (
            <div className="p-3">
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>Unable to load invoicing details. Please try again.</AlertDescription>
              </Alert>
            </div>
          ) : loading && records.length === 0 ? (
            <div className="space-y-2 p-3">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ) : records.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              No records were found for this statistic and the selected filters.
            </div>
          ) : projectRows ? (
            <Table key={`${metric}-projects`}>
              <TableHeader>
                <TableRow>
                  <TableHead>Client</TableHead>
                  <TableHead>Project</TableHead>
                  <TableHead className={cn('text-right', highlightColumn === 'contract' && 'bg-primary/15 font-semibold text-primary')}>
                    Contract value
                  </TableHead>
                  <TableHead className="text-right">Total invoiced</TableHead>
                  <TableHead className={cn('text-right', highlightColumn === 'collected' && 'bg-primary/15 font-semibold text-primary')}>
                    Total collected
                  </TableHead>
                  <TableHead className={cn('text-right', highlightColumn === 'remaining' && 'bg-primary/15 font-semibold text-primary')}>
                    Remaining
                  </TableHead>
                  <TableHead className="text-right">Invoices</TableHead>
                  <TableHead>Invoice state</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.map((record, index) => (
                  <ProjectFinancialDetailsRow
                    key={`${metric}-${record.record_type}-${record.project?.id ?? record.client.id ?? 'row'}-${index}`}
                    record={record}
                    formatMoney={formatMoney}
                    highlightColumn={highlightColumn}
                  />
                ))}
              </TableBody>
            </Table>
          ) : (
            <Table key={`${metric}-invoices`}>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice number</TableHead>
                  <TableHead>Invoice subject</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead>Project</TableHead>
                  <TableHead className={cn('text-right', highlightColumn === 'invoice' && 'bg-primary/15 font-semibold text-primary')}>
                    Invoice amount
                  </TableHead>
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
                      key={`${metric}-${record.record_type}-${record.invoice?.id ?? record.invoice?.number ?? record.project?.id ?? 'row'}-${index}`}
                      record={record}
                      formatMoney={formatMoney}
                      highlightInvoiceAmount={highlightColumn === 'invoice'}
                    />
                ))}
              </TableBody>
            </Table>
          )}
        </div>

        {pagination && pagination.total > 0 && (
          <div className="shrink-0">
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
          </div>
        )}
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
  highlightInvoiceAmount = false,
}: {
  record: InvoicingReportDetailRecord;
  formatMoney: (minor: number | null | undefined) => string;
  highlightInvoiceAmount?: boolean;
}) {
  const invoice = record.invoice;
  const project = record.project;
  const status = invoice?.status ? STATUS_BADGE[invoice.status] : null;
  const projectHref = useProjectInvoicesHref(project?.uuid ?? '');

  return (
    <TableRow>
      <TableCell className="font-mono text-xs">{invoice?.number ?? '—'}</TableCell>
      <TableCell className="max-w-[14rem] truncate" title={invoice?.subject ?? undefined}>
        {invoice?.subject ?? (record.record_type === 'payment' ? 'Unlinked project payment' : '—')}
      </TableCell>
      <TableCell className="max-w-[12rem] truncate" title={record.client.name ?? undefined}>
        {record.client.name ?? '—'}
      </TableCell>
      <TableCell className="max-w-[18rem]">
        <ProjectIdentity record={record} />
      </TableCell>
      <TableCell
        className={cn(
          'text-right tabular-nums',
          highlightInvoiceAmount && 'bg-primary/15 font-semibold text-foreground',
        )}
      >
        {formatMoney(record.amounts.invoice_amount)}
      </TableCell>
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
              <Link to={projectHref}>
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

function ProjectIdentity({ record }: { record: InvoicingReportDetailRecord }) {
  const project = record.project;
  const sector = record.sector?.name;
  const projectHref = useProjectInvoicesHref(project?.uuid ?? '');

  if (!project) {
    return <span>—</span>;
  }

  return (
    <div className="min-w-0">
      <Link
        to={projectHref}
        className="block truncate font-medium text-primary underline-offset-2 hover:underline"
        title={project.name}
      >
        {project.name}
      </Link>
      <p className="mt-0.5 truncate text-[11px] leading-4 text-muted-foreground">
        {project.code ?? 'No code'}
        {sector ? ` · ${sector}` : ' · No sector'}
      </p>
    </div>
  );
}

function ProjectFinancialDetailsRow({
  record,
  formatMoney,
  highlightColumn = null,
}: {
  record: InvoicingReportDetailRecord;
  formatMoney: (minor: number | null | undefined) => string;
  highlightColumn?: 'contract' | 'collected' | 'remaining' | 'invoice' | null;
}) {
  const project = record.project;
  const projectHref = useProjectInvoicesHref(project?.uuid ?? '');
  const invoiceState = record.invoice_state === 'no_invoices'
    ? { label: 'No invoices', className: 'bg-slate-100 text-slate-700 hover:bg-slate-100' }
    : { label: 'Has invoices', className: 'bg-blue-100 text-blue-800 hover:bg-blue-100' };

  return (
    <TableRow>
      <TableCell className="max-w-[12rem] truncate" title={record.client.name ?? undefined}>
        {record.client.name ?? '—'}
      </TableCell>
      <TableCell className="max-w-[20rem]">
        <ProjectIdentity record={record} />
      </TableCell>
      <TableCell
        className={cn(
          'text-right tabular-nums',
          highlightColumn === 'contract' && 'bg-primary/15 font-semibold text-foreground',
        )}
      >
        {formatMoney(record.financials.contract_value)}
      </TableCell>
      <TableCell className="text-right tabular-nums">{formatMoney(record.financials.total_invoiced)}</TableCell>
      <TableCell
        className={cn(
          'text-right tabular-nums',
          highlightColumn === 'collected' && 'bg-primary/15 font-semibold text-foreground',
        )}
      >
        {formatMoney(record.financials.total_collected)}
      </TableCell>
      <TableCell
        className={cn(
          'text-right tabular-nums',
          highlightColumn === 'remaining' && 'bg-primary/15 font-semibold text-foreground',
        )}
      >
        {formatMoney(record.financials.total_remaining)}
      </TableCell>
      <TableCell className="text-right tabular-nums">{record.financials.invoice_count}</TableCell>
      <TableCell>
        <Badge className={invoiceState.className} variant="secondary">{invoiceState.label}</Badge>
      </TableCell>
      <TableCell>
        <div className="flex justify-end">
          {project && (
            <Button asChild variant="ghost" size="sm" title="View project">
              <Link to={projectHref}>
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
