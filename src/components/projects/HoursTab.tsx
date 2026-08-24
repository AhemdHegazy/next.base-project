/**
 * HoursTab — Project-detail Hours rollup.
 *
 * Four KPI cards (Estimated, Logged, Submitted, Approved), a date-range
 * filter, and a per-team-member breakdown table. Submitted + approved
 * hours — matches the Hours-worked card. Draft and rejected stay out.
 */

import { useState } from 'react';
import { format } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import { useProjectHoursBreakdown } from '@/hooks/useProjectHoursBreakdown';
import type { ProjectHoursStatus } from '@/services/projectHoursGateway';
import { CheckCircle2, Clock, Loader2, Send, Target, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDuration } from '@/utils/duration';

interface HoursTabProps {
  projectId: string;
}

const STATUS_LABEL: Record<ProjectHoursStatus, string> = {
  submitted: 'Submitted',
  approved: 'Approved',
};

function statusVariant(status: ProjectHoursStatus): 'outline' | 'default' {
  return status === 'approved' ? 'default' : 'outline';
}

export function HoursTab({ projectId }: HoursTabProps) {
  const [from, setFrom] = useState<Date | null>(null);
  const [to, setTo] = useState<Date | null>(null);

  const params = {
    from: from ? format(from, 'yyyy-MM-dd') : undefined,
    to: to ? format(to, 'yyyy-MM-dd') : undefined,
  };

  const { data, isLoading, isFetching } = useProjectHoursBreakdown(projectId, params);

  const estimated = data?.estimated_hours_admin ?? null;
  const logged = data?.total_hours ?? 0;
  const submitted = data?.submitted_hours ?? 0;
  const approved = data?.approved_hours ?? 0;
  const variance = estimated !== null ? Math.round((logged - estimated) * 100) / 100 : null;
  const utilisation = estimated && estimated > 0 ? Math.round((logged / estimated) * 1000) / 10 : null;

  const clearFilters = () => {
    setFrom(null);
    setTo(null);
  };

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Target className="h-4 w-4" />
              <span className="text-xs uppercase tracking-wide">Estimated Hours</span>
            </div>
            <p className="text-3xl font-bold mt-2">
              {estimated !== null ? formatDuration(estimated) : '—'}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Admin planner input</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Clock className="h-4 w-4" />
              <span className="text-xs uppercase tracking-wide">Hours Logged</span>
            </div>
            <p className="text-3xl font-bold mt-2">{formatDuration(logged)}</p>
            <p className="text-xs text-muted-foreground mt-1">Submitted + approved</p>
            {utilisation !== null && (
              <p className={`text-xs mt-1 ${utilisation > 100 ? 'text-orange-600 font-medium' : 'text-muted-foreground'}`}>
                {utilisation}% of estimate
                {variance !== null && variance !== 0 && (
                  <> · {variance > 0 ? '+' : ''}{formatDuration(Math.abs(variance))}</>
                )}
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="border-warning/40 bg-warning/5">
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-warning">
              <Send className="h-4 w-4" />
              <span className="text-xs uppercase tracking-wide">Submitted Hours</span>
            </div>
            <p className="text-3xl font-bold mt-2 text-warning">{formatDuration(submitted)}</p>
            <p className="text-xs text-muted-foreground mt-1">
              Regular {formatDuration(data?.submitted_regular_hours ?? 0)} · OT {formatDuration(data?.submitted_overtime_hours ?? 0)}
            </p>
          </CardContent>
        </Card>

        <Card className="border-success/40 bg-success/5">
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-success">
              <CheckCircle2 className="h-4 w-4" />
              <span className="text-xs uppercase tracking-wide">Approved Hours</span>
            </div>
            <p className="text-3xl font-bold mt-2 text-success">{formatDuration(approved)}</p>
            <p className="text-xs text-muted-foreground mt-1">
              Regular {formatDuration(data?.approved_regular_hours ?? 0)} · OT {formatDuration(data?.approved_overtime_hours ?? 0)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Date Range Filter */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Filter by date</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col md:flex-row md:items-end gap-3">
            <div className="space-y-1 flex-1">
              <label className="text-xs text-muted-foreground">From</label>
              <DatePickerInput
                value={from}
                onChange={(d) => setFrom(d ?? null)}
                placeholder="Start date"
                maxDate={to ?? undefined}
              />
            </div>
            <div className="space-y-1 flex-1">
              <label className="text-xs text-muted-foreground">To</label>
              <DatePickerInput
                value={to}
                onChange={(d) => setTo(d ?? null)}
                placeholder="End date"
                minDate={from ?? undefined}
              />
            </div>
            <Button
              variant="outline"
              onClick={clearFilters}
              disabled={!from && !to}
            >
              Clear
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Per-Team-Member Breakdown. `by_engineer` is the API field name —
          keep it; only the display text below changed to match the
          "assigned team" vocabulary (a rostered manager can appear here). */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="h-4 w-4 text-muted-foreground" />
            Hours by Team Member
            {data && (
              <span className="text-xs font-normal text-muted-foreground ml-2">
                ({new Set(data.by_engineer.map(row => row.employee_id)).size})
              </span>
            )}
          </CardTitle>
          {isFetching && !isLoading && (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          )}
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : !data || data.by_engineer.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Clock className="h-10 w-10 mx-auto mb-2 opacity-50" />
              <p className="text-sm">
                No submitted or approved hours logged{from || to ? ' in this period' : ' yet'}.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table className="border-separate border-spacing-0">
                <TableHeader>
                  <TableRow>
                    <TableHead>Team member</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Regular</TableHead>
                    <TableHead className="text-right">Overtime</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.by_engineer.map((row) => (
                    <TableRow key={`${row.employee_id}-${row.status}`}>
                      <TableCell className="font-medium">{row.name}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(row.status)}>
                          {STATUS_LABEL[row.status]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">{formatDuration(row.regular_hours)}</TableCell>
                      <TableCell className="text-right">{formatDuration(row.overtime_hours)}</TableCell>
                      <TableCell className="text-right font-semibold">
                        {formatDuration(row.total_hours)}
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow
                    className={cn(
                      'bg-warning/10 text-warning hover:bg-warning/15',
                      '[&>td]:border-y [&>td]:border-dashed [&>td]:border-warning/50',
                      '[&>td:first-child]:border-l [&>td:last-child]:border-r',
                    )}
                  >
                    <TableCell className="font-semibold">Total submitted</TableCell>
                    <TableCell className="text-muted-foreground">-</TableCell>
                    <TableCell className="text-right font-semibold">
                      {formatDuration(data.submitted_regular_hours)}
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      {formatDuration(data.submitted_overtime_hours)}
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      {formatDuration(data.submitted_hours)}
                    </TableCell>
                  </TableRow>
                  <TableRow
                    className={cn(
                      'bg-success/10 text-success hover:bg-success/15',
                      '[&>td]:border-y [&>td]:border-dashed [&>td]:border-success/50',
                      '[&>td:first-child]:border-l [&>td:last-child]:border-r',
                    )}
                  >
                    <TableCell className="font-semibold">Total approved</TableCell>
                    <TableCell className="text-muted-foreground">-</TableCell>
                    <TableCell className="text-right font-semibold">
                      {formatDuration(data.approved_regular_hours)}
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      {formatDuration(data.approved_overtime_hours)}
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      {formatDuration(data.approved_hours)}
                    </TableCell>
                  </TableRow>
                  <TableRow
                    className={cn(
                      'bg-primary/10 text-primary hover:bg-primary/15',
                      '[&>td]:border-y [&>td]:border-dashed [&>td]:border-primary/60',
                      '[&>td:first-child]:border-l [&>td:last-child]:border-r',
                    )}
                  >
                    <TableCell className="font-bold">Total</TableCell>
                    <TableCell className="text-muted-foreground">-</TableCell>
                    <TableCell className="text-right font-bold">
                      {formatDuration(data.regular_hours)}
                    </TableCell>
                    <TableCell className="text-right font-bold">
                      {formatDuration(data.overtime_hours)}
                    </TableCell>
                    <TableCell className="text-right font-bold">
                      {formatDuration(data.total_hours)}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
