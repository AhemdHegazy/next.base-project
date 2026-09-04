/**
 * FinanceSummaryCard — KPI tiles for project finance.
 *
 * Displays Contract, Total Paid, Remaining, and (when granted)
 * Actual Price. Used in project detail for admin and accountant.
 */

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { formatEgp } from '@/utils/formatting';
import { useCanSeeProjectActualCost } from '@/hooks/usePermission';
import { useProjectFinanceSummary } from '@/hooks/useProjectFinanceSummary';
import { Loader2, Receipt, Calculator, TrendingUp, Wallet } from 'lucide-react';

interface FinanceSummaryCardProps {
  projectId: string;
}

export function FinanceSummaryCard({ projectId }: FinanceSummaryCardProps) {
  const canSeeActualPrice = useCanSeeProjectActualCost();
  const { data: finance, isLoading } = useProjectFinanceSummary(projectId);

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  if (!finance) {
    return (
      <Card>
        <CardContent className="text-center py-8 text-muted-foreground">
          <p>Failed to load finance summary.</p>
        </CardContent>
      </Card>
    );
  }

  const percentPaid = finance.percent_paid ?? 0;
  // Paid portion (filled) colored by progress; remaining/unpaid track shown
  // in a distinct amber tint so paid vs. remaining read apart at a glance.
  const progressColor =
    percentPaid >= 100 ? 'bg-green-500' : percentPaid >= 50 ? 'bg-blue-500' : 'bg-primary';
  const remainingTrack = percentPaid >= 100 ? 'bg-green-500/15' : 'bg-amber-500/25';

  const tiles = [
    {
      icon: Wallet,
      label: 'Contract Value',
      value: formatEgp(finance.contract_price_piasters),
      color: 'text-blue-600',
    },
    {
      icon: Receipt,
      label: 'Total Paid',
      value: formatEgp(finance.total_paid_piasters),
      color: 'text-green-600',
    },
    {
      icon: TrendingUp,
      label: 'Remaining',
      value: formatEgp(finance.remaining_piasters),
      color: finance.remaining_piasters > 0 ? 'text-orange-600' : 'text-green-600',
    },
    ...(canSeeActualPrice
      ? [{
          icon: Calculator,
          label: 'Actual Price',
          value: finance.actual_price_piasters != null ? formatEgp(finance.actual_price_piasters) : '—',
          color: 'text-purple-600',
        }]
      : []),
  ];

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Finance Summary</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* KPI Tiles */}
        <div className={`grid grid-cols-2 gap-4 ${tiles.length === 4 ? 'md:grid-cols-4' : 'md:grid-cols-3'}`}>
          {tiles.map((tile) => (
            <div key={tile.label} className="p-4 rounded-lg bg-muted/50">
              <tile.icon className={`h-5 w-5 mb-2 ${tile.color}`} />
              <p className="text-xs text-muted-foreground uppercase tracking-wide">
                {tile.label}
              </p>
              <p className="text-lg font-semibold mt-1">{tile.value}</p>
            </div>
          ))}
        </div>

        {/* Progress Bar */}
        <div className="space-y-3">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Payment Progress</p>
              <p className="text-2xl font-bold leading-tight">
                {formatEgp(finance.total_paid_piasters)}
                <span className="text-sm font-normal text-muted-foreground ml-1">
                  / {formatEgp(finance.contract_price_piasters)}
                </span>
              </p>
            </div>
            <span className="text-2xl font-bold tabular-nums">{percentPaid}%</span>
          </div>
          <Progress value={percentPaid} className={`h-3 ${remainingTrack}`} indicatorClassName={progressColor} />
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {finance.payment_count} payment{finance.payment_count !== 1 ? 's' : ''} recorded
              {finance.attachment_count > 0 && ` · ${finance.attachment_count} file${finance.attachment_count !== 1 ? 's' : ''} attached`}
            </span>
            <span>Remaining: {formatEgp(finance.remaining_piasters)}</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
