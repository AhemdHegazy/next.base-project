/**
 * Engineer self-service profile page (`/me`).
 *
 * The first page non-admin users see after logging in. Read-only view
 * of the engineer's own employee record, with placeholder cards for
 * the modules that haven't shipped yet (timesheets, attendance,
 * leave, payroll). Admins and managers can also visit this page.
 *
 * Wrapped in `UserLayout` — the engineer-facing shell with a trimmed
 * sidebar. Admins/managers hit this page from the admin user menu.
 */

import {
  AlertCircle,
  Briefcase,
  Building2,
  Calendar,
  CreditCard,
  FileText,
  IdCard,
  Key,
  MapPin,
  Phone,
  Users,
} from 'lucide-react';
import { format } from 'date-fns';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';

import type { ComponentType, ReactNode } from 'react';
import { UserLayout } from '@/components/layout/UserLayout';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { MyTimesheetsContent } from '@/pages/timesheets/MyTimesheets';
import { useMyEmployee } from '@/hooks/useEmployees';
import { useFeature } from '@/hooks/useFeatureFlags';
import { LaravelApiError } from '@/integrations/laravel/client';
import type { Employee, EmployeeStatus } from '@/types/employee';

/** Shared shape between AdminLayout and UserLayout. */
type LayoutComponent = ComponentType<{ children: ReactNode; title?: string }>;

const STATUS_LABELS: Record<EmployeeStatus, string> = {
  active: 'Active',
  inactive: 'Inactive',
  terminated: 'Terminated',
};

const STATUS_VARIANTS: Record<EmployeeStatus, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  active: 'default',
  inactive: 'secondary',
  terminated: 'destructive',
};

const EMPLOYMENT_LABELS = {
  full_time: 'Full Time',
  part_time: 'Part Time',
  contract: 'Contract',
} as const;

/**
 * Shared page body used by both `/me` (engineer shell) and `/admin/me`
 * (admin shell). The `Layout` prop lets the route pick the right
 * wrapper — engineers see the trimmed user sidebar, admins/managers
 * see the full admin sidebar with the same profile content inside.
 */
function MyProfileBase({ Layout }: { Layout: LayoutComponent }) {
  const { data: employee, isLoading, isError, error } = useMyEmployee();

  return (
    <Layout title="My profile">
      {isLoading ? (
        <ProfileSkeleton />
      ) : isError ? (
        <ProfileErrorState error={error} />
      ) : employee ? (
        <ProfileContent employee={employee} />
      ) : null}
    </Layout>
  );
}

/** Engineer self-service route (`/me`). */
export default function MyProfilePage() {
  return <MyProfileBase Layout={UserLayout} />;
}

/** Admin/manager variant (`/admin/me`) — same content, admin sidebar. */
export function AdminMyProfilePage() {
  return <MyProfileBase Layout={AdminLayout} />;
}

function ProfileContent({ employee }: { employee: Employee }) {
  const timeTrackingEnabled = useFeature('time_tracking');

  const initials = employee.full_name_en
    .split(' ')
    .map(part => part.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="space-y-6">
      {/* Header card */}
      <Card>
        <CardContent className="flex flex-col items-start gap-6 p-6 sm:flex-row sm:items-center">
          <Avatar className="h-20 w-20">
            <AvatarFallback className="text-xl font-semibold">{initials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <h2 className="text-xl font-display font-bold text-foreground">
                {employee.full_name_en}
              </h2>
              <p className="text-sm text-muted-foreground" dir="rtl">
                {employee.full_name_ar}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={STATUS_VARIANTS[employee.status]}>
                {STATUS_LABELS[employee.status]}
              </Badge>
              <Badge variant="outline" className="font-mono text-[10px]">
                {employee.employee_code}
              </Badge>
              {employee.position?.name && (
                <>
                  <span className="text-xs text-muted-foreground">·</span>
                  <span className="text-xs text-muted-foreground">{employee.position.name}</span>
                </>
              )}
              <span className="text-xs text-muted-foreground">·</span>
              <span className="text-xs text-muted-foreground">{employee.department}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="info" className="space-y-4">
        <TabsList>
          <TabsTrigger value="info">My information</TabsTrigger>
          <TabsTrigger value="timesheets" disabled={!timeTrackingEnabled}>
            Timesheets
          </TabsTrigger>
          <TabsTrigger value="attendance" disabled>
            Attendance
          </TabsTrigger>
          <TabsTrigger value="leave" disabled>
            Leave
          </TabsTrigger>
          <TabsTrigger value="salary" disabled>
            Payslips
          </TabsTrigger>
        </TabsList>

        <TabsContent value="info" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Employment</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <DetailRow icon={Building2} label="Department" value={employee.department} />
                <DetailRow icon={Briefcase} label="Position" value={employee.position?.name ?? '—'} />
                <DetailRow
                  icon={Calendar}
                  label="Joined"
                  value={
                    employee.hire_date
                      ? `${format(new Date(employee.hire_date), 'd MMM yyyy')} · ${employee.years_of_service} ${employee.years_of_service === 1 ? 'year' : 'years'}`
                      : '—'
                  }
                />
                <DetailRow
                  icon={IdCard}
                  label="Type"
                  value={EMPLOYMENT_LABELS[employee.employment_type]}
                />
                <DetailRow
                  icon={CreditCard}
                  label="Basic salary"
                  value={`${employee.basic_salary_egp.toLocaleString('en-EG', {
                    style: 'currency',
                    currency: 'EGP',
                    minimumFractionDigits: 0,
                    maximumFractionDigits: 2,
                  })} / month`}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Contact</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <DetailRow icon={Phone} label="Phone" value={employee.phone || '—'} />
                <DetailRow icon={MapPin} label="Address" value={employee.address || '—'} />
                <DetailRow
                  icon={Users}
                  label="Reports to"
                  value={employee.manager?.display_name || '—'}
                />
                {employee.user && (
                  <DetailRow
                    icon={Key}
                    label="Login"
                    value={`${employee.user.email} (${employee.user.role})`}
                  />
                )}
              </CardContent>
            </Card>
          </div>

          {/* Phase placeholders */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Coming soon</CardTitle>
              <CardDescription>
                Other modules will land here as they ship. You'll see your data without
                needing to ask HR.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {COMING_SOON.map(item => (
                <div
                  key={item.title}
                  className="flex items-center gap-3 rounded-lg border border-dashed border-border bg-muted/30 p-3 text-sm"
                >
                  <FileText className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span className="text-foreground">{item.title}</span>
                  <span className="ml-auto text-xs text-muted-foreground">{item.phase}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {timeTrackingEnabled && (
          <TabsContent value="timesheets" className="space-y-4">
            <MyTimesheetsContent showHeading={false} />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

const COMING_SOON = [
  { title: 'My weekly timesheets', phase: 'Phase 2' },
  { title: 'Check in / check out', phase: 'Phase 3' },
  { title: 'Request leave', phase: 'Phase 4' },
  { title: 'My payslips', phase: 'Phase 5' },
];

function DetailRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Building2;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="mt-0.5 h-4 w-4 flex-shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="break-words text-foreground">{value}</div>
      </div>
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="flex gap-6 p-6">
          <Skeleton className="h-20 w-20 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-5 w-64" />
          </div>
        </CardContent>
      </Card>
      <Skeleton className="h-10 w-96" />
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}

function ProfileErrorState({ error }: { error: unknown }) {
  // The most common case: HR hasn't provisioned an employee row for
  // this user yet. Tell them what to do, don't dump a stack trace.
  const isMissing =
    error instanceof LaravelApiError && error.code === 'EMPLOYEE_NOT_PROVISIONED';

  return (
    <Alert className="mx-auto max-w-xl">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>{isMissing ? 'Profile not set up yet' : "Couldn't load your profile"}</AlertTitle>
      <AlertDescription>
        {isMissing
          ? 'Your account is not linked to an employee record. Please ask HR to add you to the employee directory.'
          : error instanceof Error
          ? error.message
          : 'Please try again later, or contact your administrator.'}
      </AlertDescription>
    </Alert>
  );
}
