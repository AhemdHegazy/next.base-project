/**
 * Admin → Settings → Work Rules
 *
 * Singleton settings page for the company-wide work rules:
 *   - standard hours per day   (default 8)
 *   - standard working days per month  (default 22)
 *   - overtime multiplier      (default 1.5×)
 *
 * The values feed the employee form's "calculate hourly rate from
 * basic salary" helper and Phase 5 payroll's OT amount formula. The
 * backend caches the row for 60 s and flushes on every PUT, so admin
 * edits propagate to other browser tabs within one refetch cycle.
 *
 * RHF + Zod, form reset when the query data hydrates so the form
 * always reflects the latest saved values.
 */

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, Loader2, Save, Sparkles } from 'lucide-react';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { useUpdateWorkRules, useWorkRules } from '@/hooks/useWorkRules';
import { LaravelApiError } from '@/integrations/laravel/client';

const workRulesFormSchema = z.object({
  standard_hours_per_day: z
    .number({ invalid_type_error: 'Hours per day must be a number.' })
    .min(1, 'Must be at least 1.')
    .max(24, 'Cannot exceed 24.'),
  standard_working_days_per_month: z
    .number({ invalid_type_error: 'Days per month must be a number.' })
    .int('Days per month must be a whole number.')
    .min(1, 'Must be at least 1.')
    .max(31, 'Cannot exceed 31.'),
  overtime_multiplier: z
    .number({ invalid_type_error: 'Overtime multiplier must be a number.' })
    .min(1, 'OT multiplier cannot be less than 1 (regular rate).')
    .max(5, 'OT multiplier cannot exceed 5×.'),
});

type WorkRulesFormValues = z.infer<typeof workRulesFormSchema>;

export default function WorkRulesSettingsPage() {
  const { data: rules, isLoading, isError, refetch } = useWorkRules();
  const updateMutation = useUpdateWorkRules();
  const { toast } = useToast();

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isDirty },
  } = useForm<WorkRulesFormValues>({
    resolver: zodResolver(workRulesFormSchema),
    defaultValues: {
      standard_hours_per_day: 8,
      standard_working_days_per_month: 22,
      overtime_multiplier: 1.5,
    },
  });

  // Hydrate the form with the fetched row once it's available.
  useEffect(() => {
    if (!rules) return;
    reset({
      standard_hours_per_day: rules.standard_hours_per_day,
      standard_working_days_per_month: rules.standard_working_days_per_month,
      overtime_multiplier: rules.overtime_multiplier,
    });
  }, [rules, reset]);

  const hoursPerDay = watch('standard_hours_per_day');
  const daysPerMonth = watch('standard_working_days_per_month');
  const otMultiplier = watch('overtime_multiplier');

  // Preview: for a nominal monthly salary of EGP 10,000, what's the derived
  // hourly rate and OT rate? Gives admins an intuitive check before saving.
  const nominalSalary = 10000;
  const derivedHourly =
    hoursPerDay > 0 && daysPerMonth > 0
      ? nominalSalary / daysPerMonth / hoursPerDay
      : 0;
  const derivedOtRate = derivedHourly * (otMultiplier ?? 0);

  const onSubmit = (values: WorkRulesFormValues) => {
    updateMutation.mutate(values, {
      onSuccess: () => {
        toast({
          title: 'Work rules updated',
          description: 'New values are live — they apply to every future payroll run.',
        });
      },
      onError: error => {
        toast({
          variant: 'destructive',
          title: "Couldn't save work rules",
          description:
            error instanceof LaravelApiError
              ? error.message
              : 'Please try again in a moment.',
        });
      },
    });
  };

  return (
    <AdminLayout title="Work rules">
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h2 className="text-lg font-medium text-foreground">Company-wide work rules</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            These numbers define the standard working day at Rigid, and drive the
            employee form's hourly rate helper plus the overtime multiplier used by
            payroll. Changes take effect immediately for every future payroll run —
            they do <strong>not</strong> retroactively recompute approved months.
          </p>
        </div>

        {isLoading && <WorkRulesSkeleton />}

        {isError && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Couldn't load work rules</AlertTitle>
            <AlertDescription>
              The settings service didn't respond.{' '}
              <button
                type="button"
                onClick={() => refetch()}
                className="underline underline-offset-2 hover:text-foreground"
              >
                try again
              </button>
              .
            </AlertDescription>
          </Alert>
        )}

        {rules && (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Working time</CardTitle>
                <CardDescription>
                  How long is a standard working day and a standard working month?
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="hours_per_day">Hours per day</Label>
                  <Input
                    id="hours_per_day"
                    type="number"
                    step="0.5"
                    min="1"
                    max="24"
                    {...register('standard_hours_per_day', { valueAsNumber: true })}
                  />
                  {errors.standard_hours_per_day && (
                    <p className="text-xs text-destructive">
                      {errors.standard_hours_per_day.message}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Egyptian default: 8 hours. Decimal values allowed (e.g. 7.5).
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="days_per_month">Working days per month</Label>
                  <Input
                    id="days_per_month"
                    type="number"
                    step="1"
                    min="1"
                    max="31"
                    {...register('standard_working_days_per_month', { valueAsNumber: true })}
                  />
                  {errors.standard_working_days_per_month && (
                    <p className="text-xs text-destructive">
                      {errors.standard_working_days_per_month.message}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    22 for a Sun–Thu working week (Fri+Sat weekend), 26 for a six-day week.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Overtime</CardTitle>
                <CardDescription>
                  The multiplier applied to the hourly rate when computing overtime pay.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="overtime_multiplier">Overtime multiplier</Label>
                  <Input
                    id="overtime_multiplier"
                    type="number"
                    step="0.1"
                    min="1"
                    max="5"
                    {...register('overtime_multiplier', { valueAsNumber: true })}
                  />
                  {errors.overtime_multiplier && (
                    <p className="text-xs text-destructive">
                      {errors.overtime_multiplier.message}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Egyptian labor law: 1.35× daytime, 1.7× night, 2× weekend/holiday.
                    Most private-sector contracts use a flat 1.5×.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="border-primary/30 bg-primary/5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Sparkles className="h-4 w-4 text-primary" />
                  Preview — effect on a nominal EGP 10,000 monthly salary
                </CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
                <div>
                  <div className="text-xs text-muted-foreground">Hourly rate</div>
                  <div className="font-mono text-base font-semibold text-foreground">
                    EGP {derivedHourly.toFixed(2)}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    10,000 / {daysPerMonth || '—'} / {hoursPerDay || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">OT rate</div>
                  <div className="font-mono text-base font-semibold text-foreground">
                    EGP {derivedOtRate.toFixed(2)}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    × {otMultiplier || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">One hour of OT pays</div>
                  <div className="font-mono text-base font-semibold text-foreground">
                    EGP {derivedOtRate.toFixed(2)}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    for this nominal engineer
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="flex items-center justify-end gap-2">
              <Button
                type="submit"
                disabled={!isDirty || updateMutation.isPending}
              >
                {updateMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving…
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />
                    Save changes
                  </>
                )}
              </Button>
            </div>
          </form>
        )}
      </div>
    </AdminLayout>
  );
}

function WorkRulesSkeleton() {
  return (
    <div className="space-y-4">
      {Array.from({ length: 2 }).map((_, i) => (
        <Card key={i}>
          <CardHeader>
            <Skeleton className="h-5 w-40" />
          </CardHeader>
          <CardContent className="space-y-3">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-3 w-64" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
