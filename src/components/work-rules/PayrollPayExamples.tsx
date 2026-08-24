/**
 * Illustrative payroll formulas for full-time, part-time, and freelance /
 * contract — shown in the Payroll period modal and on Work rules as tabs.
 */

import type { ReactNode } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { PayrollPeriodHoursSummary } from '@/utils/workRulesPeriod';
import { formatDuration } from '@/utils/duration';

interface PayrollPayExamplesProps {
  summary: PayrollPeriodHoursSummary;
  hoursPerDay: number;
  overtimeMultiplier: number;
}

function egp(n: number): string {
  return `EGP ${n.toLocaleString('en-EG', { maximumFractionDigits: 2 })}`;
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
      <p className="mt-1 font-mono text-[11px] leading-relaxed text-muted-foreground">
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

/**
 * Fixed teaching numbers (as specified) plus a note that this month’s
 * live commitment comes from the period cards above.
 */
export function PayrollPayExamples({
  summary,
  hoursPerDay,
  overtimeMultiplier,
}: PayrollPayExamplesProps) {
  const salary = 15_000;
  const rate = 200;
  const mult = overtimeMultiplier > 0 ? overtimeMultiplier : 1.25;

  const ftOverOt = 10 * mult * (salary / 160);
  const ftUnderPay = salary * (150 / 160);

  const ptOverOt = 10 * rate * mult;
  const ptOverBase = 80 * rate;
  const ptUnder = 70 * rate;
  const ptExact = 80 * rate;

  return (
    <div className="space-y-3 border-t border-border/80 pt-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground">How pay is calculated</h3>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          Commitments change every month from weekends (
          <span className="font-medium text-foreground">
            this period: {formatDuration(summary.full_time_month_hours)} full-time /{' '}
            {formatDuration(summary.part_time_month_hours)} part-time
          </span>
          , at {hoursPerDay || '—'} h/day). Approved paid leave reduces the
          commitment further. Overtime only starts after the adjusted commitment
          is filled. Examples use round numbers for clarity; live payroll uses
          this month’s hours and OT multiplier ×{mult}.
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
          <Cases subtitle="Monthly base salary. OT only after full_time_month_hours (minus leave).">
            <Case
              title="Logged more than commitment (170h vs 160h)"
              formula={`Base = ${egp(salary)}  ·  OT = (170 − 160) × ${mult} × (${salary} ÷ 160)`}
              result={`Total = ${egp(salary)} + ${egp(ftOverOt)} = ${egp(salary + ftOverOt)}`}
            />
            <Case
              title="Logged exactly the commitment (160h)"
              formula={`Base = ${egp(salary)}  ·  OT = 0`}
              result={`Total = ${egp(salary)}`}
            />
            <Case
              title="Logged less than commitment (150h vs 160h)"
              formula={`Pay = salary × (hours ÷ commitment) = ${salary} × (150 ÷ 160)`}
              result={`Total = ${egp(ftUnderPay)} (prorated — no OT)`}
            />
          </Cases>
        </TabsContent>

        <TabsContent value="part_time" className="mt-3 focus-visible:ring-0">
          <Cases subtitle="Hourly rate. OT only after part_time_month_hours (minus leave).">
            <Case
              title="Logged more than commitment (90h vs 80h)"
              formula={`Base = 80 × ${rate}  ·  OT = (90 − 80) × ${rate} × ${mult}`}
              result={`Total = ${egp(ptOverBase)} + ${egp(ptOverOt)} = ${egp(ptOverBase + ptOverOt)}`}
            />
            <Case
              title="Logged exactly the commitment (80h)"
              formula={`Base = 80 × ${rate}  ·  OT = 0`}
              result={`Total = ${egp(ptExact)}`}
            />
            <Case
              title="Logged less than commitment (70h vs 80h)"
              formula={`Base = 70 × ${rate}  ·  OT = 0`}
              result={`Total = ${egp(ptUnder)}`}
            />
          </Cases>
        </TabsContent>

        <TabsContent value="freelance" className="mt-3 focus-visible:ring-0">
          <Cases subtitle="No monthly commitment — every logged hour is paid at the hourly rate. No OT.">
            <Case
              title="Logged 90h"
              formula={`Pay = hours × rate = 90 × ${rate}`}
              result={`Total = ${egp(90 * rate)}`}
            />
            <Case
              title="Logged 80h"
              formula={`Pay = hours × rate = 80 × ${rate}`}
              result={`Total = ${egp(80 * rate)}`}
            />
            <Case
              title="Logged 70h"
              formula={`Pay = hours × rate = 70 × ${rate}`}
              result={`Total = ${egp(70 * rate)}`}
            />
          </Cases>
        </TabsContent>
      </Tabs>
    </div>
  );
}
