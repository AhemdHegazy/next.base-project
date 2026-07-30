/**
 * HoursTab — Project-detail Hours rollup.
 *
 * Two KPI cards (Estimated vs. Logged), a date-range filter, and a
 * per-team-member breakdown table. Approved-hours only — matches the
 * rest of the reporting stack.
 */

import { useState } from 'react';
import { format } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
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
import { Clock, Target, Loader2, Users } from 'lucide-react';

interface HoursTabProps {
  projectId: string;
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
  const variance = estimated !== null ? Math.round((logged - estimated) * 100) / 100 : null;
  const utilisation = estimated && estimated > 0 ? Math.round((logged / estimated) * 1000) / 10 : null;

  const clearFilters = () => {
    setFrom(null);
    setTo(null);
  };

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Target className="h-4 w-4" />
                  <span className="text-xs uppercase tracking-wide">Estimated Hours</span>
                </div>
                <p className="text-3xl font-bold mt-2">
                  {estimated !== null ? `${estimated.toFixed(1)} hrs` : '—'}
                </p>
                <p className="text-xs text-muted-foreground mt-1">Admin planner input</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Clock className="h-4 w-4" />
                  <span className="text-xs uppercase tracking-wide">Hours Logged</span>
                </div>
                <p className="text-3xl font-bold mt-2">{logged.toFixed(1)} hrs</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {utilisation !== null ? (
                    <span className={utilisation > 100 ? 'text-orange-600 font-medium' : ''}>
                      {utilisation}% of estimate
                      {variance !== null && variance !== 0 && (
                        <> · {variance > 0 ? '+' : ''}{variance.toFixed(1)} hrs</>
                      )}
                    </span>
                  ) : (
                    'Approved timesheets'
                  )}
                </p>
              </div>
            </div>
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
                ({data.by_engineer.length})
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
                No approved hours logged{from || to ? ' in this period' : ' yet'}.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Team member</TableHead>
                  <TableHead className="text-right">Regular</TableHead>
                  <TableHead className="text-right">Overtime</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.by_engineer.map((row) => (
                  <TableRow key={row.employee_id}>
                    <TableCell className="font-medium">{row.name}</TableCell>
                    <TableCell className="text-right">{row.regular_hours.toFixed(1)}</TableCell>
                    <TableCell className="text-right">{row.overtime_hours.toFixed(1)}</TableCell>
                    <TableCell className="text-right font-semibold">
                      {row.total_hours.toFixed(1)}
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow className="border-t-2">
                  <TableCell className="font-semibold">Total</TableCell>
                  <TableCell className="text-right font-semibold">
                    {data.regular_hours.toFixed(1)}
                  </TableCell>
                  <TableCell className="text-right font-semibold">
                    {data.overtime_hours.toFixed(1)}
                  </TableCell>
                  <TableCell className="text-right font-bold">
                    {data.total_hours.toFixed(1)}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
