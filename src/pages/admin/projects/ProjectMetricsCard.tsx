/**
 * Project profitability dashboard — sits on the project detail page
 * between Overview and Team. Reads the rollup from
 * `GET /api/v1/projects/{id}/metrics` and renders:
 *   1. Hours card     — actual hours vs admin/manager estimates
 *   2. Cost card      — actual cost with two threshold bars (margin + contract)
 *   3. Estimate card  — avg hourly rate × admin estimate = expected price
 *
 * Money sub-cards hide for engineer accounts (the backend already
 * nulls the cost fields for `role=user`; the UI mirrors that).
 *
 * Threshold semantics (kept in lockstep with `ProjectMetricsService`):
 *   ≥ 80%    → "near"    (yellow)
 *   ≥ 100%   → "breached" (red, destructive Alert)
 */

import { AlertTriangle, CheckCircle2, Clock, DollarSign, Send, Sparkles } from 'lucide-react';

import { AnimatedNumber } from '@/components/common/AnimatedNumber';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { useCanSeeProjectActualCost } from '@/hooks/usePermission';
import { useProjectMetrics } from '@/hooks/useProjects';
import {
  formatEgpFromPiasters,
  formatHours,
  formatPercent,
} from '@/utils/money';

interface ProjectMetricsCardProps {
  projectId: string;
}

export function ProjectMetricsCard({ projectId }: ProjectMetricsCardProps) {
  const { user } = useAuth();
  // Engineers and managers don't see cost/price figures — only the Hours card.
  const hideMoney = user?.role === 'user' || user?.role === 'manager';
  // Accountants are the inverse (FEAT-009): they see the money cards but not
  // the Hours-worked card (their view is finance-only). Actual cost itself
  // is a separate Access grant for accountants.
  const hideHours = user?.role === 'accountant';
  const canSeeActualCost = useCanSeeProjectActualCost();
  const hideActualCost = hideMoney || !canSeeActualCost;
  const { data, isLoading, isError } = useProjectMetrics(projectId);

  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-44 w-full" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Alert variant="destructive">
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>Couldn't load profitability metrics</AlertTitle>
        <AlertDescription>
          The rest of the project page is still available. Try refreshing in a moment.
        </AlertDescription>
      </Alert>
    );
  }

  const adminEstimate = data.estimated_hours_admin;
  const managerEstimate = data.estimated_hours_manager;
  const hoursPct = clampPct(data.utilisation.hours_used_pct);
  const costVsMarginPct = clampPct(data.utilisation.cost_vs_margin_pct);
  const costVsContractPct = clampPct(data.utilisation.cost_vs_contract_pct);
  const costVsEstimatedPct = clampPct(data.utilisation.cost_vs_estimated_pct);

  const overBy = (rawPct: number | null) =>
    rawPct !== null && rawPct >= 100 ? `${Math.round(rawPct - 100)}%` : null;

  return (
    <div className="space-y-4">
      {/* Threshold alerts surface above the cards so they're impossible to miss. */}
      {!hideActualCost && data.alerts.contract_breached && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Contract price exceeded</AlertTitle>
          <AlertDescription>
            تحذير: تم تجاوز مبلغ التعاقد — المشروع في خسارة. Actual cost has crossed the contract price ({formatEgpFromPiasters(data.contract_price_piasters)}).
          </AlertDescription>
        </Alert>
      )}
      {!hideActualCost && !data.alerts.contract_breached && data.alerts.margin_breached && (
        <Alert className="border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Margin price exceeded</AlertTitle>
          <AlertDescription>
            تنبيه: تم تجاوز مبلغ الهامش — بدأت تأكل من المكسب المتوقع. Actual cost is past the margin threshold ({formatEgpFromPiasters(data.margin_price_piasters)}).
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* Hours — hidden from accountants (finance-only view, FEAT-009). */}
        {!hideHours && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Hours worked (submitted + approved)</CardTitle>
            <div className="rounded-md bg-blue-50 p-1.5 text-blue-600 dark:bg-blue-950 dark:text-blue-400">
              <Clock className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="text-2xl font-semibold tabular-nums">
              <AnimatedNumber value={data.actual_hours} format={formatHours} />
            </div>
            {adminEstimate !== null ? (
              <ThresholdBar
                label={`of ${formatHours(adminEstimate)} (admin)`}
                threshold={`${formatHours(adminEstimate)}`}
                pct={hoursPct}
                rawPct={data.utilisation.hours_used_pct}
                near={
                  data.utilisation.hours_used_pct !== null
                  && data.utilisation.hours_used_pct >= 80
                  && !data.alerts.hours_breached
                }
                breached={data.alerts.hours_breached}
                tone="rose"
                warningText={
                  data.alerts.hours_breached
                    ? `Logged hours exceed estimate${overBy(data.utilisation.hours_used_pct) ? ` by ${overBy(data.utilisation.hours_used_pct)}` : ''}`
                    : undefined
                }
              />
            ) : (
              <div className="space-y-1.5">
                <Progress value={0} />
                <p className="text-xs text-muted-foreground">No admin estimate yet</p>
              </div>
            )}
            {managerEstimate !== null && (
              <p className="text-xs text-muted-foreground">
                Manager estimate: {formatHours(managerEstimate)}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <HoursSplitCard
                label="Submitted"
                icon={Send}
                hours={data.submitted_hours}
                regular={data.submitted_regular_hours}
                overtime={data.submitted_overtime_hours}
                tone="warning"
              />
              <HoursSplitCard
                label="Approved"
                icon={CheckCircle2}
                hours={data.approved_hours}
                regular={data.approved_regular_hours}
                overtime={data.approved_overtime_hours}
                tone="success"
              />
            </div>
          </CardContent>
        </Card>
        )}

        {/* Cost — hidden from engineers, managers, and accountants without the grant. */}
        {!hideActualCost && (
          <Card className="lg:col-span-1 sm:col-span-2">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Actual cost</CardTitle>
              <div className="rounded-md bg-emerald-50 p-1.5 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
                <DollarSign className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="text-2xl font-semibold tabular-nums">
                <AnimatedNumber
                  value={data.actual_cost_piasters ?? 0}
                  format={formatEgpFromPiasters}
                />
              </div>

              {/* Margin bar */}
              {data.margin_price_piasters !== null && (
                <ThresholdBar
                  label="vs. margin"
                  threshold={formatEgpFromPiasters(data.margin_price_piasters)}
                  pct={costVsMarginPct}
                  rawPct={data.utilisation.cost_vs_margin_pct}
                  near={data.alerts.near_margin}
                  breached={data.alerts.margin_breached}
                  tone="amber"
                  warningText={
                    data.alerts.margin_breached
                      ? `Exceeds margin cost${overBy(data.utilisation.cost_vs_margin_pct) ? ` by ${overBy(data.utilisation.cost_vs_margin_pct)}` : ''}`
                      : undefined
                  }
                />
              )}

              {/* Contract bar */}
              {data.contract_price_piasters !== null && (
                <ThresholdBar
                  label="vs. contract"
                  threshold={formatEgpFromPiasters(data.contract_price_piasters)}
                  pct={costVsContractPct}
                  rawPct={data.utilisation.cost_vs_contract_pct}
                  near={data.alerts.near_contract}
                  breached={data.alerts.contract_breached}
                  tone="rose"
                  warningText={
                    data.alerts.contract_breached
                      ? `Exceeds contract cost${overBy(data.utilisation.cost_vs_contract_pct) ? ` by ${overBy(data.utilisation.cost_vs_contract_pct)}` : ''}`
                      : undefined
                  }
                />
              )}

              {data.margin_price_piasters === null && data.contract_price_piasters === null && (
                <p className="text-xs text-muted-foreground">
                  Set margin and contract prices on the edit page to see threshold tracking.
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {/* Expected price — hidden from engineers and managers. */}
        {!hideMoney && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Expected price</CardTitle>
              <div className="rounded-md bg-violet-50 p-1.5 text-violet-600 dark:bg-violet-950 dark:text-violet-400">
                <Sparkles className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="text-2xl font-semibold tabular-nums">
                <AnimatedNumber
                  value={data.estimated_price_piasters ?? 0}
                  format={formatEgpFromPiasters}
                />
              </div>
              {data.estimated_price_piasters === null ? (
                <p className="text-xs text-muted-foreground">
                  Set the admin estimate and assign a team to compute an expected price.
                </p>
              ) : (
                <>
                  {!hideActualCost && (
                  <ThresholdBar
                    label="cost vs. expected"
                    threshold={formatEgpFromPiasters(data.estimated_price_piasters)}
                    pct={costVsEstimatedPct}
                    rawPct={data.utilisation.cost_vs_estimated_pct}
                    near={
                      data.utilisation.cost_vs_estimated_pct !== null
                      && data.utilisation.cost_vs_estimated_pct >= 80
                      && !data.alerts.estimated_price_breached
                    }
                    breached={data.alerts.estimated_price_breached}
                    tone="amber"
                    warningText={
                      data.alerts.estimated_price_breached
                        ? `Exceeds expected price${overBy(data.utilisation.cost_vs_estimated_pct) ? ` by ${overBy(data.utilisation.cost_vs_estimated_pct)}` : ''}`
                        : undefined
                    }
                  />
                  )}
                  <p className="text-xs text-muted-foreground">
                    {formatEgpFromPiasters(data.avg_hourly_rate_piasters)} avg/hour ×{' '}
                    {formatHours(data.estimated_hours_admin)} (admin estimate)
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

function HoursSplitCard({
  label,
  icon: Icon,
  hours,
  regular,
  overtime,
  tone,
}: {
  label: string;
  icon: typeof Send;
  hours: number;
  regular: number;
  overtime: number;
  tone: 'warning' | 'success';
}) {
  const palette =
    tone === 'warning'
      ? {
          wrap: 'border-warning/40 bg-warning/10',
          icon: 'bg-warning/15 text-warning',
          value: 'text-warning',
        }
      : {
          wrap: 'border-success/40 bg-success/10',
          icon: 'bg-success/15 text-success',
          value: 'text-success',
        };

  return (
    <div className={cn('rounded-md border p-2', palette.wrap)}>
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
        <span className={cn('rounded p-0.5', palette.icon)}>
          <Icon className="h-3 w-3" />
        </span>
      </div>
      <p className={cn('mt-1 text-sm font-semibold tabular-nums leading-none', palette.value)}>
        {formatHours(hours)}
      </p>
      <p className="mt-1 text-[10px] leading-snug text-muted-foreground">
        Regular {formatHours(regular)} · OT {formatHours(overtime)}
      </p>
    </div>
  );
}

/**
 * Single threshold-tracking bar with a colored fill that shifts from
 * neutral → tone (amber/rose) as we approach and breach the threshold.
 */
function ThresholdBar({
  label,
  threshold,
  pct,
  rawPct,
  near,
  breached,
  tone,
  warningText,
}: {
  label: string;
  threshold: string;
  pct: number;
  rawPct: number | null;
  near: boolean;
  breached: boolean;
  tone: 'amber' | 'rose';
  warningText?: string;
}) {
  const fillClass = breached
    ? tone === 'rose'
      ? 'bg-rose-500'
      : 'bg-amber-500'
    : near
      ? tone === 'rose'
        ? 'bg-rose-400'
        : 'bg-amber-400'
      : 'bg-muted-foreground/40';

  const accentClass = tone === 'rose' ? 'text-rose-600 font-medium' : 'text-amber-600 font-medium';

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className={cn('tabular-nums', breached && accentClass)}>
          {formatPercent(rawPct)}
        </span>
      </div>
      <div className="relative h-2 w-full overflow-hidden rounded-full bg-secondary">
        <div
          className={cn('h-full transition-all duration-700 ease-out', fillClass)}
          style={{ width: `${pct}%` }}
        />
      </div>
      {breached && warningText ? (
        <p className={cn('text-[11px] flex items-center gap-1', accentClass)}>
          <AlertTriangle className="h-3 w-3" />
          {warningText}
        </p>
      ) : (
        <p className="text-[11px] text-muted-foreground">Threshold: {threshold}</p>
      )}
    </div>
  );
}

/** Clamp 0–100 and coerce null → 0 so we never feed Progress a NaN. */
function clampPct(value: number | null): number {
  if (value === null || Number.isNaN(value)) return 0;
  return Math.max(0, Math.min(100, value));
}
