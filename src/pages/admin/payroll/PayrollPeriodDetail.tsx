import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import {
  ArrowLeft,
  BarChart3,
  Briefcase,
  Building2,
  CheckCircle,
  Download,
  Eye,
  Loader2,
  Users,
} from 'lucide-react';

import { usePayrollArea } from './usePayrollArea';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { DataTablePagination } from '@/components/common/DataTablePagination';

import { formatEgpFromPiasters, formatHours } from '@/utils/money';
import {
  useDownloadBulkExcel,
  useDownloadClientsExcel,
  useDownloadEmployeesExcel,
  useDownloadProjectsExcel,
  useDownloadSlipExcel,
  useMarkPeriodPaid,
  useMarkSlipPaid,
  usePayrollBreakdown,
  usePayrollClientBreakdown,
  usePayrollPeriod,
  usePayrollSlips,
} from '@/hooks/usePayroll';
import { useProjectsList } from '@/hooks/useProjects';
import { useClientsList } from '@/hooks/useClients';
import type {
  PayrollBreakdownFilters,
  PayrollClientBreakdownFilters,
  PayrollSlipFilters,
  SalarySlip,
} from '@/types/payroll';
import { useSetBreadcrumb } from '@/contexts/BreadcrumbContext';
import { PayrollHoursBarChart } from '@/components/payroll/PayrollHoursBarChart';
import { PayrollSalaryPieChart } from '@/components/payroll/PayrollSalaryPieChart';
import {
  EMPLOYEES_FILTER_DEFAULTS,
  PayrollEmployeesFilters,
  type EmployeesFilterState,
  type SelectOption,
} from '@/components/payroll/PayrollEmployeesFilters';
import {
  BREAKDOWN_FILTER_DEFAULTS,
  PayrollBreakdownFilters as BreakdownFilterBar,
  type BreakdownFilterState,
} from '@/components/payroll/PayrollBreakdownFilters';

function slipStatusBadge(status: SalarySlip['status']) {
  return status === 'paid' ? (
    <Badge className="bg-green-100 text-green-800">Paid</Badge>
  ) : (
    <Badge className="bg-yellow-100 text-yellow-800">Pending</Badge>
  );
}

/** "12.5" → 12.5; empty / non-numeric → undefined. */
function toNum(value: string): number | undefined {
  if (value.trim() === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

/** EGP string → integer piasters; empty / non-numeric → undefined. */
function toPiasters(value: string): number | undefined {
  const n = toNum(value);
  return n === undefined ? undefined : Math.round(n * 100);
}

export default function PayrollPeriodDetail() {
  const { periodId } = useParams<{ periodId: string }>();
  const navigate = useNavigate();
  const { canManage, basePath, Layout } = usePayrollArea();
  const [confirmMarkPaid, setConfirmMarkPaid] = useState(false);

  // ---- Employees-tab filter state ----
  const [empFilters, setEmpFilters] = useState<EmployeesFilterState>(EMPLOYEES_FILTER_DEFAULTS);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);

  // ---- Projects / Clients tab filter state ----
  const [projFilters, setProjFilters] = useState<BreakdownFilterState>(BREAKDOWN_FILTER_DEFAULTS);
  const [cliFilters, setCliFilters] = useState<BreakdownFilterState>(BREAKDOWN_FILTER_DEFAULTS);

  // Debounce the free-text search; settling resets to the first page.
  useEffect(() => {
    const handle = setTimeout(() => {
      setDebouncedSearch(empFilters.search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(handle);
  }, [empFilters.search]);

  // Filters sent to exports (no pagination — export the whole filtered set).
  const slipFilters = useMemo<PayrollSlipFilters>(
    () => ({
      search: debouncedSearch || undefined,
      status: empFilters.status === 'all' ? undefined : empFilters.status,
      project_id: empFilters.projectId === 'all' ? undefined : empFilters.projectId,
      client_id: empFilters.clientId === 'all' ? undefined : empFilters.clientId,
      has_overtime: empFilters.hasOvertime || undefined,
      min_hours: toNum(empFilters.minHours),
      max_hours: toNum(empFilters.maxHours),
      min_pay_piasters: toPiasters(empFilters.minPay),
      max_pay_piasters: toPiasters(empFilters.maxPay),
      sort: empFilters.sort,
      direction: empFilters.direction,
    }),
    [debouncedSearch, empFilters],
  );

  // Filters sent to the slip listing query (paginated).
  const slipQueryFilters = useMemo<PayrollSlipFilters>(
    () => ({ ...slipFilters, page, per_page: perPage }),
    [slipFilters, page, perPage],
  );

  const projectBreakdownFilters = useMemo<PayrollBreakdownFilters>(
    () => ({
      project_id: projFilters.projectId === 'all' ? undefined : projFilters.projectId,
      client_id: projFilters.clientId === 'all' ? undefined : projFilters.clientId,
      sort: projFilters.sort === 'default' ? undefined : projFilters.sort,
      direction: projFilters.sort === 'default' ? undefined : projFilters.direction,
    }),
    [projFilters],
  );

  const clientBreakdownFilters = useMemo<PayrollClientBreakdownFilters>(
    () => ({
      client_id: cliFilters.clientId === 'all' ? undefined : cliFilters.clientId,
      sort: cliFilters.sort === 'default' ? undefined : cliFilters.sort,
      direction: cliFilters.sort === 'default' ? undefined : cliFilters.direction,
    }),
    [cliFilters],
  );

  const { data: period, isLoading: periodLoading, isError: periodError } = usePayrollPeriod(periodId);
  const {
    data: slipsResp,
    isLoading: slipsLoading,
    isFetching: slipsFetching,
  } = usePayrollSlips(periodId, slipQueryFilters);
  const { data: projectRows, isLoading: projectsLoading, isError: projectsError } =
    usePayrollBreakdown(periodId, projectBreakdownFilters);
  const { data: clientRows, isLoading: clientsLoading, isError: clientsError } =
    usePayrollClientBreakdown(periodId, clientBreakdownFilters);

  // Option lists for the project / client selects. Bounded to 100 rows —
  // these are small reference lists for a single consultancy.
  const { data: projectsList, isLoading: projectsOptLoading } = useProjectsList({
    per_page: 100,
    sort: 'name',
    direction: 'asc',
  });
  const { data: clientsList, isLoading: clientsOptLoading } = useClientsList({
    per_page: 100,
    sort: 'name_en',
    direction: 'asc',
  });

  const projectOptions = useMemo<SelectOption[]>(
    () =>
      (projectsList?.data ?? []).map(p => ({
        id: p.id,
        label: p.code ? `${p.name} (${p.code})` : p.name,
      })),
    [projectsList],
  );
  const clientOptions = useMemo<SelectOption[]>(
    () => (clientsList?.data ?? []).map(c => ({ id: c.id, label: c.name_en })),
    [clientsList],
  );

  const markPeriodPaidMutation = useMarkPeriodPaid();
  const markSlipPaidMutation = useMarkSlipPaid();
  const downloadBulk = useDownloadBulkExcel();
  const downloadEmployees = useDownloadEmployeesExcel();
  const downloadSlip = useDownloadSlipExcel();
  const downloadProjects = useDownloadProjectsExcel();
  const downloadClients = useDownloadClientsExcel();

  useSetBreadcrumb([
    {
      match: periodId,
      label: period
        ? `${format(parseISO(period.period_start), 'MMM d')} – ${format(parseISO(period.period_end), 'MMM d, yyyy')}`
        : undefined,
    },
  ]);

  // ---- Filter change handlers ----
  function handleEmpChange(patch: Partial<EmployeesFilterState>) {
    setEmpFilters(prev => ({ ...prev, ...patch }));
    // Any change except free-text search resets pagination immediately;
    // search resets via the debounce effect.
    const keys = Object.keys(patch);
    if (!(keys.length === 1 && keys[0] === 'search')) {
      setPage(1);
    }
  }

  function clearEmpFilters() {
    setEmpFilters(EMPLOYEES_FILTER_DEFAULTS);
    setDebouncedSearch('');
    setPage(1);
  }

  const empActiveCount = useMemo(() => {
    let n = 0;
    if (empFilters.search.trim()) n += 1;
    if (empFilters.status !== 'all') n += 1;
    if (empFilters.projectId !== 'all') n += 1;
    if (empFilters.clientId !== 'all') n += 1;
    if (empFilters.hasOvertime) n += 1;
    if (empFilters.minHours.trim()) n += 1;
    if (empFilters.maxHours.trim()) n += 1;
    if (empFilters.minPay.trim()) n += 1;
    if (empFilters.maxPay.trim()) n += 1;
    return n;
  }, [empFilters]);

  const projActiveCount =
    (projFilters.projectId !== 'all' ? 1 : 0) +
    (projFilters.clientId !== 'all' ? 1 : 0) +
    (projFilters.sort !== 'default' ? 1 : 0);
  const cliActiveCount =
    (cliFilters.clientId !== 'all' ? 1 : 0) + (cliFilters.sort !== 'default' ? 1 : 0);

  if (periodLoading) {
    return (
      <Layout>
        <div className="space-y-4">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-32" />
          <Skeleton className="h-64" />
        </div>
      </Layout>
    );
  }

  if (periodError || !period) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center py-20 text-red-500">
          <p className="text-lg font-medium">Failed to load payroll period.</p>
          <Button variant="outline" className="mt-4" onClick={() => navigate(basePath)}>
            Back to Payroll
          </Button>
        </div>
      </Layout>
    );
  }

  const slips = slipsResp?.data ?? [];
  const slipsMeta = slipsResp?.meta;
  const filteredTotalPay = slipsMeta?.totals.total_pay_piasters ?? 0;
  const filteredCount = slipsMeta?.total ?? 0;

  // Period-wide (unfiltered) headline figures.
  const periodEmployees = period.slips_count ?? 0;
  const periodTotalPay = period.slips_sum_total_pay_piasters ?? 0;

  const projectsTotal = projectRows?.reduce((sum, r) => sum + r.total_pay_piasters, 0) ?? 0;
  const clientsTotal = clientRows?.reduce((sum, r) => sum + r.total_pay_piasters, 0) ?? 0;

  return (
    <Layout>
      <div className="space-y-6">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Link to={basePath} className="flex items-center gap-1 hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />
            Payroll
          </Link>
          <span>/</span>
          <span className="text-foreground">
            {format(parseISO(period.period_start), 'MMM d')} –{' '}
            {format(parseISO(period.period_end), 'MMM d, yyyy')}
          </span>
        </div>

        {/* Period header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              {format(parseISO(period.period_start), 'MMM d')} –{' '}
              {format(parseISO(period.period_end), 'MMM d, yyyy')}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Pay day: {period.payday} · {periodEmployees} employees ·{' '}
              {formatEgpFromPiasters(periodTotalPay)} total
            </p>
          </div>
          {/* Mutating controls are admin-only (FEAT-010); accountants get a
              read-only, project-scoped view. */}
          {canManage && (
            <div className="flex flex-wrap gap-2">
              {period.status !== 'paid' && (
                <Button variant="outline" onClick={() => setConfirmMarkPaid(true)}>
                  <CheckCircle className="me-2 h-4 w-4" />
                  Mark All Paid
                </Button>
              )}
              <Button
                onClick={() => downloadBulk.mutate({ periodId: periodId!, filters: slipFilters })}
                disabled={downloadBulk.isPending}
              >
                {downloadBulk.isPending ? (
                  <Loader2 className="me-2 h-4 w-4 animate-spin" />
                ) : (
                  <Download className="me-2 h-4 w-4" />
                )}
                Export Workbook
              </Button>
            </div>
          )}
        </div>

        <Tabs defaultValue="employees">
          <TabsList className="flex-wrap">
            <TabsTrigger value="employees">
              <Users className="me-2 h-4 w-4" />
              Employees
            </TabsTrigger>
            <TabsTrigger value="projects">
              <Briefcase className="me-2 h-4 w-4" />
              Projects
            </TabsTrigger>
            <TabsTrigger value="clients">
              <Building2 className="me-2 h-4 w-4" />
              Clients
            </TabsTrigger>
            <TabsTrigger value="charts">
              <BarChart3 className="me-2 h-4 w-4" />
              Charts
            </TabsTrigger>
          </TabsList>

          {/* Employees tab */}
          <TabsContent value="employees" className="space-y-4">
            <PayrollEmployeesFilters
              value={empFilters}
              onChange={handleEmpChange}
              onClear={clearEmpFilters}
              activeCount={empActiveCount}
              projects={projectOptions}
              clients={clientOptions}
              projectsLoading={projectsOptLoading}
              clientsLoading={clientsOptLoading}
              disabled={slipsLoading}
            />

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-base">Salary Slips</CardTitle>
                {canManage && (
                  <Button
                    size="sm"
                    disabled={downloadEmployees.isPending || filteredCount === 0}
                    onClick={() =>
                      downloadEmployees.mutate({ periodId: periodId!, filters: slipFilters })
                    }
                  >
                    {downloadEmployees.isPending ? (
                      <Loader2 className="me-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="me-2 h-4 w-4" />
                    )}
                    Export Excel
                  </Button>
                )}
              </CardHeader>
              <CardContent className="p-0">
                {slipsLoading ? (
                  <div className="space-y-3 p-6">
                    {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12" />)}
                  </div>
                ) : filteredCount === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                    <Users className="mb-3 h-10 w-10 opacity-30" />
                    <p>
                      {empActiveCount > 0
                        ? 'No slips match these filters.'
                        : 'No salary slips in this period.'}
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="scrollbar-thin overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Employee</TableHead>
                            <TableHead className="text-right">Regular Hours</TableHead>
                            <TableHead className="text-right">OT Hours</TableHead>
                            <TableHead className="text-right">Regular Pay</TableHead>
                            <TableHead className="text-right">OT Pay</TableHead>
                            <TableHead className="text-right">Total Pay</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {slips.map(slip => (
                            <TableRow key={slip.id} className="hover:bg-muted/50">
                              <TableCell className="font-medium">
                                {slip.employee?.display_name ?? slip.employee?.full_name_en ?? slip.employee_id}
                                {slip.employee?.employee_code && (
                                  <span className="ms-1 text-xs text-muted-foreground">
                                    ({slip.employee.employee_code})
                                  </span>
                                )}
                              </TableCell>
                              <TableCell className="text-right">{formatHours(slip.regular_hours)}</TableCell>
                              <TableCell className="text-right">{formatHours(slip.overtime_hours)}</TableCell>
                              <TableCell className="text-right">{formatEgpFromPiasters(slip.regular_pay_piasters)}</TableCell>
                              <TableCell className="text-right">{formatEgpFromPiasters(slip.overtime_pay_piasters)}</TableCell>
                              <TableCell className="text-right font-semibold">
                                {formatEgpFromPiasters(slip.total_pay_piasters)}
                              </TableCell>
                              <TableCell>{slipStatusBadge(slip.status)}</TableCell>
                              <TableCell>
                                <div className="flex justify-end gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    title="View slip"
                                    onClick={() =>
                                      navigate(`${basePath}/${periodId}/slips/${slip.id}`)
                                    }
                                  >
                                    <Eye className="h-4 w-4" />
                                  </Button>
                                  {canManage && (
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      title="Download Excel"
                                      disabled={downloadSlip.isPending}
                                      onClick={() =>
                                        downloadSlip.mutate({ periodId: periodId!, slipId: slip.id })
                                      }
                                    >
                                      <Download className="h-4 w-4" />
                                    </Button>
                                  )}
                                  {canManage && slip.status !== 'paid' && (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="text-green-600 hover:text-green-800"
                                      disabled={markSlipPaidMutation.isPending}
                                      onClick={() =>
                                        markSlipPaidMutation.mutate({
                                          periodId: periodId!,
                                          slipId: slip.id,
                                        })
                                      }
                                    >
                                      Mark Paid
                                    </Button>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                      {/* Total row — reflects the whole filtered set, not just this page. */}
                      <div className="border-t bg-muted/50 px-4 py-3 text-right text-sm font-semibold text-foreground">
                        Grand Total: {formatEgpFromPiasters(filteredTotalPay)}
                      </div>
                    </div>
                    <DataTablePagination
                      page={slipsMeta?.page ?? 1}
                      perPage={slipsMeta?.per_page ?? perPage}
                      total={slipsMeta?.total ?? 0}
                      totalPages={slipsMeta?.last_page ?? 1}
                      onPageChange={setPage}
                      onPerPageChange={pp => {
                        setPerPage(pp);
                        setPage(1);
                      }}
                      itemLabel={{ singular: 'employee', plural: 'employees' }}
                      disabled={slipsFetching}
                    />
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Projects tab */}
          <TabsContent value="projects" className="space-y-4">
            <BreakdownFilterBar
              value={projFilters}
              onChange={patch => setProjFilters(prev => ({ ...prev, ...patch }))}
              onClear={() => setProjFilters(BREAKDOWN_FILTER_DEFAULTS)}
              activeCount={projActiveCount}
              showProject
              projects={projectOptions}
              clients={clientOptions}
              projectsLoading={projectsOptLoading}
              clientsLoading={clientsOptLoading}
              disabled={projectsLoading}
            />

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-base">Cost by Project</CardTitle>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(`${basePath}/${periodId}/breakdown`)}
                  >
                    <BarChart3 className="me-2 h-4 w-4" />
                    Detailed view
                  </Button>
                  {canManage && (
                    <Button
                      size="sm"
                      disabled={downloadProjects.isPending || !projectRows?.length}
                      onClick={() =>
                        downloadProjects.mutate({
                          periodId: periodId!,
                          filters: projectBreakdownFilters,
                        })
                      }
                    >
                      {downloadProjects.isPending ? (
                        <Loader2 className="me-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Download className="me-2 h-4 w-4" />
                      )}
                      Download Excel
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {projectsLoading ? (
                  <div className="space-y-3 p-6">
                    {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12" />)}
                  </div>
                ) : projectsError ? (
                  <div className="flex items-center justify-center py-16 text-red-500">
                    Failed to load project breakdown.
                  </div>
                ) : !projectRows || projectRows.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                    <Briefcase className="mb-3 h-10 w-10 opacity-30" />
                    <p>
                      {projActiveCount > 0
                        ? 'No projects match these filters.'
                        : 'No project cost data in this period.'}
                    </p>
                  </div>
                ) : (
                  <div className="scrollbar-thin overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Project</TableHead>
                          <TableHead>Code</TableHead>
                          <TableHead>Client</TableHead>
                          <TableHead className="text-right">Regular Hours</TableHead>
                          <TableHead className="text-right">OT Hours</TableHead>
                          <TableHead className="text-right">Regular Pay</TableHead>
                          <TableHead className="text-right">OT Pay</TableHead>
                          <TableHead className="text-right">Total Pay</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {projectRows.map((row, i) => (
                          <TableRow key={row.project_id ?? `nb-${i}`} className="hover:bg-muted/50">
                            <TableCell className="font-medium">
                              {row.project_name ?? '— Non-Billable —'}
                            </TableCell>
                            <TableCell className="text-muted-foreground">{row.project_code ?? ''}</TableCell>
                            <TableCell className="text-muted-foreground">{row.client_name ?? ''}</TableCell>
                            <TableCell className="text-right">{formatHours(row.regular_hours)}</TableCell>
                            <TableCell className="text-right">{formatHours(row.overtime_hours)}</TableCell>
                            <TableCell className="text-right">{formatEgpFromPiasters(row.regular_pay_piasters)}</TableCell>
                            <TableCell className="text-right">{formatEgpFromPiasters(row.overtime_pay_piasters)}</TableCell>
                            <TableCell className="text-right font-semibold">
                              {formatEgpFromPiasters(row.total_pay_piasters)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                      <TableFooter>
                        <TableRow>
                          <TableCell colSpan={7} className="font-semibold">Grand Total</TableCell>
                          <TableCell className="text-right font-semibold text-primary">
                            {formatEgpFromPiasters(projectsTotal)}
                          </TableCell>
                        </TableRow>
                      </TableFooter>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Clients tab */}
          <TabsContent value="clients" className="space-y-4">
            <BreakdownFilterBar
              value={cliFilters}
              onChange={patch => setCliFilters(prev => ({ ...prev, ...patch }))}
              onClear={() => setCliFilters(BREAKDOWN_FILTER_DEFAULTS)}
              activeCount={cliActiveCount}
              showProject={false}
              projects={projectOptions}
              clients={clientOptions}
              projectsLoading={projectsOptLoading}
              clientsLoading={clientsOptLoading}
              disabled={clientsLoading}
            />

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-base">Cost by Client</CardTitle>
                {canManage && (
                  <Button
                    size="sm"
                    disabled={downloadClients.isPending || !clientRows?.length}
                    onClick={() =>
                      downloadClients.mutate({
                        periodId: periodId!,
                        filters: clientBreakdownFilters,
                      })
                    }
                  >
                    {downloadClients.isPending ? (
                      <Loader2 className="me-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="me-2 h-4 w-4" />
                    )}
                    Download Excel
                  </Button>
                )}
              </CardHeader>
              <CardContent className="p-0">
                {clientsLoading ? (
                  <div className="space-y-3 p-6">
                    {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12" />)}
                  </div>
                ) : clientsError ? (
                  <div className="flex items-center justify-center py-16 text-red-500">
                    Failed to load client breakdown.
                  </div>
                ) : !clientRows || clientRows.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                    <Building2 className="mb-3 h-10 w-10 opacity-30" />
                    <p>
                      {cliActiveCount > 0
                        ? 'No clients match these filters.'
                        : 'No client cost data in this period.'}
                    </p>
                  </div>
                ) : (
                  <div className="scrollbar-thin overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Client</TableHead>
                          <TableHead className="text-right">Regular Hours</TableHead>
                          <TableHead className="text-right">OT Hours</TableHead>
                          <TableHead className="text-right">Regular Pay</TableHead>
                          <TableHead className="text-right">OT Pay</TableHead>
                          <TableHead className="text-right">Total Pay</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {clientRows.map((row, i) => (
                          <TableRow key={row.client_name ?? `nb-${i}`} className="hover:bg-muted/50">
                            <TableCell className="font-medium">
                              {row.client_name ?? '— Non-Billable —'}
                            </TableCell>
                            <TableCell className="text-right">{formatHours(row.regular_hours)}</TableCell>
                            <TableCell className="text-right">{formatHours(row.overtime_hours)}</TableCell>
                            <TableCell className="text-right">{formatEgpFromPiasters(row.regular_pay_piasters)}</TableCell>
                            <TableCell className="text-right">{formatEgpFromPiasters(row.overtime_pay_piasters)}</TableCell>
                            <TableCell className="text-right font-semibold">
                              {formatEgpFromPiasters(row.total_pay_piasters)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                      <TableFooter>
                        <TableRow>
                          <TableCell className="font-semibold">Grand Total</TableCell>
                          <TableCell colSpan={4} />
                          <TableCell className="text-right font-semibold text-primary">
                            {formatEgpFromPiasters(clientsTotal)}
                          </TableCell>
                        </TableRow>
                      </TableFooter>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Charts tab — reflects the current (filtered) Employees page. */}
          <TabsContent value="charts">
            {slips.length > 0 ? (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Hours by Employee</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <PayrollHoursBarChart slips={slips} />
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Salary Share</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <PayrollSalaryPieChart slips={slips} />
                  </CardContent>
                </Card>
              </div>
            ) : (
              <div className="flex items-center justify-center py-16 text-muted-foreground">
                No data to display.
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Mark all paid confirmation */}
      <AlertDialog open={confirmMarkPaid} onOpenChange={setConfirmMarkPaid}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mark all salaries as paid?</AlertDialogTitle>
            <AlertDialogDescription>
              This will mark all {periodEmployees} salary slips in this period as paid. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                markPeriodPaidMutation.mutate(periodId!, {
                  onSuccess: () => setConfirmMarkPaid(false),
                });
              }}
              disabled={markPeriodPaidMutation.isPending}
            >
              {markPeriodPaidMutation.isPending ? 'Processing…' : 'Confirm'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Layout>
  );
}
