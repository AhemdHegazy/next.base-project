/**
 * Worked payroll formulas for full-time, part-time, and freelance /
 * contract — shown in the Payroll period modal and on Work rules.
 *
 * The numbers are the selected month's real commitment, not a rounded
 * teaching figure, so an admin can check a month's arithmetic directly.
 */

import type { ReactNode } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatDuration } from '@/utils/duration';

interface PayrollPayExamplesProps {
  /** That month's full-time commitment, in hours. */
  fullTimeMonthHours: number;
  /** That month's part-time commitment, in hours. */
  partTimeMonthHours: number;
  hoursPerDay: number;
  overtimeMultiplier: number;
  /** Names the month the figures belong to, e.g. `August 2026`. */
  periodLabel?: string;
}

/** Illustrative figures — the shapes of a salary and an hourly rate. */
const SAMPLE_SALARY = 15_000;
const SAMPLE_RATE = 200;
/** How far over / under the commitment the examples sit. */
const DELTA = 10;

function egp(n: number): string {
  return `EGP ${n.toLocaleString('en-EG', { maximumFractionDigits: 2 })}`;
}

function hrs(n: number): string {
  return `${Math.round(n * 100) / 100}h`;
}

function Case({
  title,
  formula,
  result,
}: {
  title: string;
  formula: string;
  result: string;
}) {
  return (
    <li className="rounded-md border border-border/70 bg-muted/20 px-3 py-2.5">
      <p className="text-xs font-medium text-foreground">{title}</p>
      <p className="mt-1 overflow-x-auto font-mono text-[11px] leading-relaxed text-muted-foreground">
        {formula}
      </p>
      <p className="mt-1 text-xs font-medium tabular-nums text-foreground">{result}</p>
    </li>
  );
}

function Cases({ subtitle, children }: { subtitle: string; children: ReactNode }) {
  return (
    <div className="space-y-2 pt-1">
      <p className="text-xs text-muted-foreground">{subtitle}</p>
      <ul className="space-y-2">{children}</ul>
    </div>
  );
}

export function PayrollPayExamples({
  fullTimeMonthHours,
  partTimeMonthHours,
  hoursPerDay,
  overtimeMultiplier,
  periodLabel,
}: PayrollPayExamplesProps) {
  const mult = overtimeMultiplier > 0 ? overtimeMultiplier : 1.25;

  // Guard the "logged less" case for a month too short to subtract from.
  const ftCommit = Math.max(1, fullTimeMonthHours);
  const ptCommit = Math.max(1, partTimeMonthHours);
  const ftUnder = Math.max(0, ftCommit - DELTA);
  const ptUnder = Math.max(0, ptCommit - DELTA);

  const ftHourly = SAMPLE_SALARY / ftCommit;
  const ftOverOt = DELTA * mult * ftHourly;
  const ftUnderPay = SAMPLE_SALARY * (ftUnder / ftCommit);

  const ptBase = ptCommit * SAMPLE_RATE;
  const ptOverOt = DELTA * SAMPLE_RATE * mult;
  const ptUnderPay = ptUnder * SAMPLE_RATE;

  return (
    <div className="space-y-3 border-t border-border/80 pt-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground">How pay is calculated</h3>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          Every month commits a different number of hours, because weekends and
          public holidays move (
          <span className="font-medium text-foreground">
            {periodLabel ? `${periodLabel}: ` : 'this period: '}
            {formatDuration(fullTimeMonthHours)} full-time /{' '}
            {formatDuration(partTimeMonthHours)} part-time
          </span>
          , at {hoursPerDay || '—'} h/day). Approved paid leave lowers the
          commitment further. <strong className="font-medium text-foreground">
            Overtime only starts once that commitment is filled
          </strong>{' '}
          — a long day or a weekend shift is not overtime on its own, and each
          month is counted on its own. OT multiplier ×{mult}.
        </p>
      </div>

      <Tabs defaultValue="full_time" className="w-full">
        <TabsList className="grid h-auto w-full grid-cols-3 gap-1">
          <TabsTrigger value="full_time" className="text-xs sm:text-sm">
            Full-time
          </TabsTrigger>
          <TabsTrigger value="part_time" className="text-xs sm:text-sm">
            Part-time
          </TabsTrigger>
          <TabsTrigger value="freelance" className="text-xs sm:text-sm">
            Freelance / contract
          </TabsTrigger>
        </TabsList>

        <TabsContent value="full_time" className="mt-3 focus-visible:ring-0">
          <Cases
            subtitle={`Monthly base salary. OT only past ${hrs(ftCommit)} (minus paid leave).`}
          >
            <Case
              title={`Logged more than the commitment (${hrs(ftCommit + DELTA)} vs ${hrs(ftCommit)})`}
              formula={`Base = ${egp(SAMPLE_SALARY)}  ·  OT = ${DELTA} × ${mult} × (${SAMPLE_SALARY} ÷ ${ftCommit})`}
              result={`Total = ${egp(SAMPLE_SALARY)} + ${egp(ftOverOt)} = ${egp(SAMPLE_SALARY + ftOverOt)}`}
            />
            <Case
              title={`Logged exactly the commitment (${hrs(ftCommit)})`}
              formula={`Base = ${egp(SAMPLE_SALARY)}  ·  OT = 0`}
              result={`Total = ${egp(SAMPLE_SALARY)}`}
            />
            <Case
              title={`Logged less than the commitment (${hrs(ftUnder)} vs ${hrs(ftCommit)})`}
              formula={`Pay = salary × (hours ÷ commitment) = ${SAMPLE_SALARY} × (${ftUnder} ÷ ${ftCommit})`}
              result={`Total = ${egp(ftUnderPay)} (prorated — no OT)`}
            />
          </Cases>
        </TabsContent>

        <TabsContent value="part_time" className="mt-3 focus-visible:ring-0">
          <Cases
            subtitle={`Hourly rate. OT only past ${hrs(ptCommit)} (minus paid leave).`}
          >
            <Case
              title={`Logged more than the commitment (${hrs(ptCommit + DELTA)} vs ${hrs(ptCommit)})`}
              formula={`Base = ${ptCommit} × ${SAMPLE_RATE}  ·  OT = ${DELTA} × ${SAMPLE_RATE} × ${mult}`}
              result={`Total = ${egp(ptBase)} + ${egp(ptOverOt)} = ${egp(ptBase + ptOverOt)}`}
            />
            <Case
              title={`Logged exactly the commitment (${hrs(ptCommit)})`}
              formula={`Base = ${ptCommit} × ${SAMPLE_RATE}  ·  OT = 0`}
              result={`Total = ${egp(ptBase)}`}
            />
            <Case
              title={`Logged less than the commitment (${hrs(ptUnder)} vs ${hrs(ptCommit)})`}
              formula={`Base = ${ptUnder} × ${SAMPLE_RATE}  ·  OT = 0`}
              result={`Total = ${egp(ptUnderPay)}`}
            />
          </Cases>
        </TabsContent>

        <TabsContent value="freelance" className="mt-3 focus-visible:ring-0">
          <Cases subtitle="No monthly commitment — every logged hour is paid at the hourly rate. No OT, ever.">
            <Case
              title={`Logged ${hrs(ptCommit + DELTA)}`}
              formula={`Pay = hours × rate = ${ptCommit + DELTA} × ${SAMPLE_RATE}`}
              result={`Total = ${egp((ptCommit + DELTA) * SAMPLE_RATE)}`}
            />
            <Case
              title={`Logged ${hrs(ptCommit)}`}
              formula={`Pay = hours × rate = ${ptCommit} × ${SAMPLE_RATE}`}
              result={`Total = ${egp(ptBase)}`}
            />
            <Case
              title={`Logged ${hrs(ptUnder)}`}
              formula={`Pay = hours × rate = ${ptUnder} × ${SAMPLE_RATE}`}
              result={`Total = ${egp(ptUnderPay)}`}
            />
          </Cases>
        </TabsContent>
      </Tabs>
    </div>
  );
}
