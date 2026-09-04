/**
 * Accountant finance dashboard (/accountant).
 *
 * Everything is driven by ONE batched, accountant-scoped request
 * (`useAccountantAnalytics` → GET /accountant/analytics). No per-project
 * finance-summary calls — the previous version fanned out one request per
 * row (N+1); this one aggregates server-side.
 *
 * Layout mirrors the admin dashboard's visual language (Recharts, shadcn
 * Card stat tiles with an icon chip, CHART_COLORS, skeleton loaders):
 *   - KPI stat cards: projects, contract value, paid, remaining, % paid,
 *     invoice counts by status.
 *   - Charts: payments collected over time (bar), invoices by status
 *     (donut), payment-progress overview.
 *   - Next-payment alerts table (overdue / due-soon badges).
 *   - Two over-budget tables: over estimated price, over contract price.
 *
 * Feature gating degrades gracefully: invoice sections need `invoicing`,
 * payment / next-payment sections need `accounting`; the dashboard itself
 * assumes `projects`. A disabled module hides its section, never the page.
 *
 * NOTE on i18n: this codebase has no i18n runtime wired up (no
 * react-i18next / ar.json / en.json) — every page, including the admin and
 * prior accountant dashboards, ships hardcoded English. This page matches
 * that established convention rather than introducing a one-off i18n layer.
 */

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  FileText,
  FolderKanban,
  Receipt,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { AccountantLayout } from '@/components/layout/AccountantLayout';
import { Feature } from '@/components/common/Feature';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { DataTablePagination } from '@/components/common/DataTablePagination';
import { useAccountantAnalytics } from '@/hooks/useAccountantAnalytics';
import { useCanSeeProjectActualCost } from '@/hooks/usePermission';
import { formatEgp } from '@/utils/formatting';
import { cn } from '@/lib/utils';
import type {
  InvoiceStatusCount,
  NextPaymentAlert,
  OverContractPriceRow,
  OverEstimatedPriceRow,
} from '@/types/accountant';

// Shared with the admin dashboard so both surfaces read identically.
const CHART_COLORS = ['#1e3a5f', '#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  sent: 'Sent',
  paid: 'Paid',
  cancelled: 'Cancelled',
};

/** Compact EGP for chart axes — piasters in, "EGP 1.2K" out. */
function compactEgp(piasters: number): string {
  const pounds = piasters / 100;
  return `EGP ${new Intl.NumberFormat('en-EG', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(pounds)}`;
}

/**
 * Invoice money in its own currency. Invoice minor units are assumed
 * 2-decimal for display; they are NEVER summed across currencies (the
 * backend groups by code, this only formats one group).
 */
function formatMinorUnits(minor: number, code: string): string {
  const major = minor / 100;
  return `${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(major)} ${code}`;
}

// ---------------- small building blocks ----------------

function StatCard({
  title,
  value,
  icon: Icon,
  accent,
  bg,
  loading,
  hint,
}: {
  title: string;
  value: string | number;
  icon: typeof Wallet;
  accent: string;
  bg: string;
  loading: boolean;
  hint?: string;
}) {
  return (
    <Card className="relative overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-xs font-medium text-muted-foreground">{title}</CardTitle>
        <div className={cn('rounded-md p-1.5', bg)}>
          <Icon className={cn('h-4 w-4', accent)} />
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        {loading ? (
          <Skeleton className="h-7 w-20" />
        ) : (
          <p className="text-2xl font-bold leading-none tabular-nums">{value}</p>
        )}
        {hint && !loading && <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
      {message}
    </div>
  );
}

/** Overdue / due-soon / upcoming badge derived from signed `days_until`. */
function PaymentStatusBadge({ daysUntil }: { daysUntil: number }) {
  if (daysUntil < 0) {
    return <Badge variant="destructive">{Math.abs(daysUntil)}d overdue</Badge>;
  }
  if (daysUntil <= 7) {
    return (
      <Badge className="border-transparent bg-warning/15 text-warning hover:bg-warning/25">
        Due in {daysUntil}d
      </Badge>
    );
  }
  return <Badge variant="secondary">In {daysUntil}d</Badge>;
}

/**
 * "Projects over <X>" table. Pagination is intentionally omitted — this is
 * an aggregation summary bounded by the (small) number of over-budget
 * projects, the same exemption CLAUDE.md grants dashboard KPI summaries.
 */
function OverBudgetCard<T extends { project_id: string; code: string; name: string; over_by_piasters: number }>({
  title,
  description,
  rows,
  loading,
  primaryLabel,
  primaryValue,
  secondaryLabel,
  secondaryValue,
}: {
  title: string;
  description: string;
  rows: T[];
  loading: boolean;
  primaryLabel: string;
  primaryValue: (row: T) => number;
  secondaryLabel: string;
  secondaryValue: (row: T) => number;
}) {
  const navigate = useNavigate();

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <div className="flex items-center gap-2">
          <div className="rounded-md bg-destructive/10 p-1.5">
            <AlertTriangle className="h-4 w-4 text-destructive" aria-hidden="true" />
          </div>
          <div>
            <CardTitle className="text-base">{title}</CardTitle>
            <CardDescription className="text-xs">{description}</CardDescription>
          </div>
        </div>
        {!loading && rows.length > 0 && (
          <Badge variant="destructive" className="flex-shrink-0">
            {rows.length}
          </Badge>
        )}
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No projects over budget.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Project</TableHead>
                <TableHead className="text-right">{secondaryLabel}</TableHead>
                <TableHead className="text-right">{primaryLabel}</TableHead>
                <TableHead className="text-right">Over by</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow
                  key={row.project_id}
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => navigate(`/accountant/projects/${row.project_id}`)}
                >
                  <TableCell>
                    <div className="font-medium">{row.name}</div>
                    <div className="font-mono text-xs text-muted-foreground">{row.code}</div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatEgp(secondaryValue(row))}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatEgp(primaryValue(row))}
                  </TableCell>
                  <TableCell className="text-right">
                    <span className="font-medium tabular-nums text-destructive">
                      {formatEgp(row.over_by_piasters)}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------- next-payment alerts (client-side paginated) ----------------

function NextPaymentAlertsCard({
  alerts,
  loading,
}: {
  alerts: NextPaymentAlert[];
  loading: boolean;
}) {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);

  const total = alerts.length;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const start = (page - 1) * perPage;
  const visible = alerts.slice(start, start + perPage);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <div className="rounded-md bg-warning/10 p-1.5">
            <CalendarClock className="h-4 w-4 text-warning" aria-hidden="true" />
          </div>
          <div>
            <CardTitle className="text-base">Next payment alerts</CardTitle>
            <CardDescription className="text-xs">
              Upcoming and overdue scheduled payments across your projects.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : total === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No upcoming payments scheduled.
          </p>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Project</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((alert) => (
                  <TableRow
                    key={alert.project_id}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => navigate(`/accountant/projects/${alert.project_id}`)}
                  >
                    <TableCell className="whitespace-nowrap tabular-nums">
                      {alert.next_payment_date}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{alert.name}</div>
                      <div className="font-mono text-xs text-muted-foreground">{alert.code}</div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {alert.next_payment_value_piasters !== null
                        ? formatEgp(alert.next_payment_value_piasters)
                        : '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      <PaymentStatusBadge daysUntil={alert.days_until} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="mt-4">
              <DataTablePagination
                page={page}
                perPage={perPage}
                total={total}
                totalPages={totalPages}
                onPageChange={setPage}
                onPerPageChange={(size) => {
                  setPerPage(size);
                  setPage(1);
                }}
                disabled={loading}
                itemLabel={{ singular: 'payment', plural: 'payments' }}
              />
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------- page ----------------

export default function AccountantDashboard() {
  const query = useAccountantAnalytics();
  const canSeeActualCost = useCanSeeProjectActualCost();
  const data = query.data;
  const loading = query.isLoading;

  // Error state — explicit, never an infinite spinner.
  if (query.isError) {
    return (
      <AccountantLayout title="Dashboard">
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <AlertTriangle className="h-10 w-10 text-destructive opacity-70" />
            <p className="text-sm text-muted-foreground">
              We couldn't load your finance dashboard.
            </p>
            <button
              type="button"
              onClick={() => query.refetch()}
              className="text-sm font-medium text-primary underline underline-offset-4"
            >
              Try again
            </button>
          </CardContent>
        </Card>
      </AccountantLayout>
    );
  }

  // Empty state — accountant has no assigned projects.
  if (!loading && data && data.totals.project_count === 0) {
    return (
      <AccountantLayout title="Dashboard">
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
            <FolderKanban className="mb-3 h-10 w-10 opacity-50" />
            <p className="text-sm">No projects assigned to you yet.</p>
            <p className="mt-1 text-xs">
              An admin will assign projects to you from the project form.
            </p>
          </CardContent>
        </Card>
      </AccountantLayout>
    );
  }

  const totals = data?.totals;
  const invoiceCount = (status: InvoiceStatusCount['status']): number =>
    data?.invoices_by_status.find((s) => s.status === status)?.count ?? 0;

  const paymentsSeries = (data?.payments_over_time ?? []).map((p) => ({
    label: p.label,
    collected: p.collected_piasters,
  }));

  const invoiceDonut = (data?.invoices_by_status ?? [])
    .filter((s) => s.count > 0)
    .map((s) => ({ name: STATUS_LABELS[s.status] ?? s.status, value: s.count }));

  const percentPaid = totals?.percent_paid ?? 0;

  return (
    <AccountantLayout title="Dashboard">
      <div className="w-full max-w-full space-y-6 overflow-x-hidden">
        {/* KPI stat cards */}
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Overview
          </h2>
          {/* Cap at 4 columns so the 8 KPI cards (with both accounting +
              invoicing flags on) wrap into two even rows of 4 instead of a
              lopsided 6-then-2 split (BUG-003). */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4">
            <StatCard
              title="Projects"
              value={totals?.project_count ?? 0}
              icon={FolderKanban}
              accent="text-info"
              bg="bg-info/10"
              loading={loading}
            />
            <StatCard
              title="Contract value"
              value={formatEgp(totals?.contract_value_piasters)}
              icon={Wallet}
              accent="text-primary"
              bg="bg-primary/10"
              loading={loading}
            />
            <Feature flag="accounting">
              <StatCard
                title="Total paid"
                value={formatEgp(totals?.total_paid_piasters)}
                icon={TrendingUp}
                accent="text-success"
                bg="bg-success/10"
                loading={loading}
                hint={`${totals?.collected_count ?? 0} collected`}
              />
            </Feature>
            <Feature flag="accounting">
              <StatCard
                title="Remaining"
                value={formatEgp(totals?.remaining_piasters)}
                icon={Wallet}
                accent="text-warning"
                bg="bg-warning/10"
                loading={loading}
              />
            </Feature>
            <Feature flag="accounting">
              <StatCard
                title="% Paid"
                value={`${percentPaid}%`}
                icon={TrendingUp}
                accent="text-success"
                bg="bg-success/10"
                loading={loading}
              />
            </Feature>
            <Feature flag="invoicing">
              <StatCard
                title="Invoices · Draft"
                value={invoiceCount('draft')}
                icon={FileText}
                accent="text-info"
                bg="bg-info/10"
                loading={loading}
              />
            </Feature>
            <Feature flag="invoicing">
              <StatCard
                title="Invoices · Sent"
                value={invoiceCount('sent')}
                icon={Receipt}
                accent="text-warning"
                bg="bg-warning/10"
                loading={loading}
              />
            </Feature>
            <Feature flag="invoicing">
              <StatCard
                title="Invoices · Paid"
                value={invoiceCount('paid')}
                icon={Receipt}
                accent="text-success"
                bg="bg-success/10"
                loading={loading}
              />
            </Feature>
          </div>
        </section>

        {/* Charts */}
        <section className="grid gap-4 lg:grid-cols-2">
          {/* Payments collected over time */}
          <Feature flag="accounting">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Payments collected · last 6 months</CardTitle>
              </CardHeader>
              <CardContent className="h-[260px]">
                {loading ? (
                  <Skeleton className="h-full w-full" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={paymentsSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                      <YAxis
                        stroke="hsl(var(--muted-foreground))"
                        fontSize={12}
                        width={70}
                        tickFormatter={(v: number) => compactEgp(v)}
                      />
                      <Tooltip
                        formatter={(v: number) => [formatEgp(v), 'Collected']}
                        contentStyle={{
                          background: 'hsl(var(--background))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: 8,
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="collected" fill={CHART_COLORS[2]} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </Feature>

          {/* Invoices by status */}
          <Feature flag="invoicing">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Invoices by status</CardTitle>
              </CardHeader>
              <CardContent className="h-[260px]">
                {loading ? (
                  <Skeleton className="h-full w-full" />
                ) : invoiceDonut.length === 0 ? (
                  <EmptyChart message="No invoices yet" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={invoiceDonut}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={55}
                        outerRadius={90}
                        paddingAngle={2}
                      >
                        {invoiceDonut.map((_, idx) => (
                          <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          background: 'hsl(var(--background))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: 8,
                          fontSize: 12,
                        }}
                      />
                      <Legend verticalAlign="bottom" height={24} iconSize={10} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </Feature>

          {/* Payment progress overview (paid filled, remaining amber) */}
          <Feature flag="accounting">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Collection progress</CardTitle>
                <CardDescription className="text-xs">
                  Collected vs. remaining across your contract value.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {loading ? (
                  <Skeleton className="h-24 w-full" />
                ) : (
                  <>
                    <div className="flex items-end justify-between">
                      <span className="text-3xl font-bold tabular-nums">{percentPaid}%</span>
                      <span className="text-xs text-muted-foreground">
                        of {formatEgp(totals?.contract_value_piasters)}
                      </span>
                    </div>
                    <div className="flex h-3 w-full overflow-hidden rounded-full bg-warning/30">
                      <div
                        className="h-full bg-success transition-all"
                        style={{ width: `${Math.min(100, percentPaid)}%` }}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div className="flex items-center gap-2">
                        <span className="inline-block h-3 w-3 rounded-sm bg-success" />
                        <div>
                          <div className="text-xs text-muted-foreground">Collected</div>
                          <div className="font-medium tabular-nums">
                            {formatEgp(totals?.total_paid_piasters)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="inline-block h-3 w-3 rounded-sm bg-warning" />
                        <div>
                          <div className="text-xs text-muted-foreground">Remaining</div>
                          <div className="font-medium tabular-nums">
                            {formatEgp(totals?.remaining_piasters)}
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </Feature>

          {/* Invoice totals by currency — counts/sums never cross-summed */}
          <Feature flag="invoicing">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Invoice totals by currency</CardTitle>
                <CardDescription className="text-xs">
                  Grouped per currency — amounts are never combined across currencies.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <Skeleton className="h-24 w-full" />
                ) : (data?.invoices_total_by_currency.length ?? 0) === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">No invoices yet.</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {data?.invoices_total_by_currency.map((c) => (
                      <li
                        key={c.currency_code}
                        className="flex items-center justify-between py-3"
                      >
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="font-mono">
                            {c.currency_code}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {c.count} {c.count === 1 ? 'invoice' : 'invoices'}
                          </span>
                        </div>
                        <span className="font-medium tabular-nums">
                          {formatMinorUnits(c.total_minor_units, c.currency_code)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </Feature>
        </section>

        {/* Next payment alerts */}
        <Feature flag="accounting">
          <NextPaymentAlertsCard alerts={data?.next_payment_alerts ?? []} loading={loading} />
        </Feature>

        {/* Over-budget tables */}
        <section className="grid gap-4 lg:grid-cols-2">
          {canSeeActualCost && (
          <OverBudgetCard<OverEstimatedPriceRow>
            title="Projects over estimated price"
            description="Actual cost has passed the estimated price."
            rows={data?.over_estimated_price ?? []}
            loading={loading}
            primaryLabel="Actual cost"
            primaryValue={(r) => r.actual_price_piasters}
            secondaryLabel="Estimated"
            secondaryValue={(r) => r.estimated_price_piasters}
          />
          )}
          <Feature flag="accounting">
            <OverBudgetCard<OverContractPriceRow>
              title="Projects over contract price"
              description="Collected payments have passed the contract price."
              rows={data?.over_contract_price ?? []}
              loading={loading}
              primaryLabel="Collected"
              primaryValue={(r) => r.total_paid_piasters}
              secondaryLabel="Contract"
              secondaryValue={(r) => r.contract_price_piasters}
            />
          </Feature>
        </section>
      </div>
    </AccountantLayout>
  );
}
