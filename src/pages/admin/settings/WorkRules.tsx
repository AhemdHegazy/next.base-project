/**
 * Admin → Settings → Work Rules (editable) and accountant view (read-only).
 */

import { useEffect, type ComponentType, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, CalendarDays, DollarSign, Loader2, Save } from 'lucide-react';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { AccountantLayout } from '@/components/layout/AccountantLayout';
import { PayrollPeriodSummary } from '@/components/work-rules/PayrollPeriodSummary';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { useUpdateWorkRules, useWorkRules } from '@/hooks/useWorkRules';
import { LaravelApiError } from '@/integrations/laravel/client';

const WEEKDAY_OPTIONS = [
  { value: 0, label: 'Sun' },
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
] as const;

const workRulesFormSchema = z.object({
  standard_hours_per_day: z
    .number({ invalid_type_error: 'Hours per day must be a number.' })
    .min(1, 'Must be at least 1.')
    .max(24, 'Cannot exceed 24.'),
  overtime_multiplier: z
    .number({ invalid_type_error: 'Overtime multiplier must be a number.' })
    .min(1, 'OT multiplier cannot be less than 1 (regular rate).')
    .max(5, 'OT multiplier cannot exceed 5×.'),
});

type WorkRulesFormValues = z.infer<typeof workRulesFormSchema>;
type LayoutComponent = ComponentType<{ children: ReactNode; title?: string }>;

function WorkRulesPageBase({
  Layout,
  readOnly = false,
}: {
  Layout: LayoutComponent;
  readOnly?: boolean;
}) {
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
      overtime_multiplier: 1.5,
    },
  });

  useEffect(() => {
    if (!rules) return;
    reset({
      standard_hours_per_day: rules.standard_hours_per_day,
      overtime_multiplier: rules.overtime_multiplier,
    });
  }, [rules, reset]);

  const hoursPerDay = watch('standard_hours_per_day');
  const otMultiplier = watch('overtime_multiplier');
  const paydayValue = rules?.payday ?? null;
  const weekendDays = rules?.weekend_days ?? [5, 6];

  const onSubmit = (values: WorkRulesFormValues) => {
    if (readOnly) return;
    updateMutation.mutate(
      {
        standard_hours_per_day: values.standard_hours_per_day,
        overtime_multiplier: values.overtime_multiplier,
      },
      {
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
      },
    );
  };

  const body = (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h2 className="text-lg font-medium text-foreground">Company-wide work rules</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {readOnly
            ? 'Read-only view of the company standard working day, weekend days, pay day, and overtime multiplier used by payroll and time tracking.'
            : 'These numbers define the standard working day at Rigid, the monthly overtime multiplier, and which days are excluded from each month\'s required hours. Payroll uses calendar months (1st through last day). Changes apply to future runs only.'}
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
              <CardDescription>How long is a standard working day?</CardDescription>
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
                  disabled={readOnly}
                  readOnly={readOnly}
                  {...register('standard_hours_per_day', { valueAsNumber: true })}
                />
                {errors.standard_hours_per_day && (
                  <p className="text-xs text-destructive">
                    {errors.standard_hours_per_day.message}
                  </p>
                )}
                {!readOnly && (
                  <p className="text-xs text-muted-foreground">
                    Egyptian default: 8 hours. Decimal values allowed (e.g. 7.5).
                  </p>
                )}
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
                  step="any"
                  min="1"
                  max="5"
                  disabled={readOnly}
                  readOnly={readOnly}
                  {...register('overtime_multiplier', { valueAsNumber: true })}
                />
                {errors.overtime_multiplier && (
                  <p className="text-xs text-destructive">
                    {errors.overtime_multiplier.message}
                  </p>
                )}
                {!readOnly && (
                  <p className="text-xs text-muted-foreground">
                    Egyptian labor law: 1.35× daytime, 1.7× night, 2× weekend/holiday.
                    Most private-sector contracts use a flat 1.5×.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarDays className="h-4 w-4 text-muted-foreground" />
                Weekend
              </CardTitle>
              <CardDescription>
                Weekends are excluded when counting each month&apos;s required working days.
                Hours logged on a weekend still count toward the month total.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {WEEKDAY_OPTIONS.map(option => {
                  const checked = weekendDays.includes(option.value);
                  return (
                    <label
                      key={option.value}
                      className={
                        'flex cursor-not-allowed items-center gap-2 rounded-md border px-3 py-2 text-sm ' +
                        (checked
                          ? 'border-primary/50 bg-primary/10 text-foreground'
                          : 'border-border bg-muted/30 text-muted-foreground')
                      }
                    >
                      <Checkbox checked={checked} disabled />
                      <span>{option.label}</span>
                    </label>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <DollarSign className="h-4 w-4 text-muted-foreground" />
                Payroll
              </CardTitle>
              <CardDescription>
                Pay day and the current payroll period commitment hours.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="payday">Pay day (day of month)</Label>
                <Input
                  id="payday"
                  type="number"
                  step="1"
                  min="1"
                  max="31"
                  className="max-w-[8rem]"
                  value={paydayValue ?? ''}
                  disabled
                  readOnly
                />
              </div>
              <PayrollPeriodSummary
                variant="inline"
                hoursPerDayOverride={hoursPerDay > 0 ? hoursPerDay : undefined}
                overtimeMultiplierOverride={otMultiplier > 0 ? otMultiplier : undefined}
              />
            </CardContent>
          </Card>

          {!readOnly && (
            <div className="flex items-center justify-end gap-2">
              <Button type="submit" disabled={!isDirty || updateMutation.isPending}>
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
          )}
        </form>
      )}
    </div>
  );

  return <Layout title="Work rules">{body}</Layout>;
}

export default function WorkRulesSettingsPage() {
  return <WorkRulesPageBase Layout={AdminLayout} />;
}

export function AccountantWorkRulesPage() {
  return <WorkRulesPageBase Layout={AccountantLayout} readOnly />;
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
