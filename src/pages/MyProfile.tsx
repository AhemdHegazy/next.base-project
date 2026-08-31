/**
 * Self-service profile page.
 *
 * The account page every role gets: engineers/managers/admins land here
 * from their shell, accountants from `/accountant/me`. It shows the
 * user's own details and lets them edit the personal ones (name, email,
 * phone, address, avatar) plus change their password on the Security tab.
 * Employment/HR fields (role, salary, department, status) are read-only —
 * those stay HR-managed.
 *
 * Two data sources drive it: the auth user (every role has one) and the
 * linked employee record (richer, but absent for accountants and
 * not-yet-provisioned accounts). The page degrades gracefully to a
 * user-only view when there's no employee record.
 *
 * The `Layout` prop picks the shell so the same content renders inside
 * the engineer, admin/manager, and accountant sidebars.
 */

import { useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  Building2,
  Calendar,
  CreditCard,
  FileText,
  IdCard,
  Key,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Shield,
  Users,
} from 'lucide-react';
import { format } from 'date-fns';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { AccountantLayout } from '@/components/layout/AccountantLayout';
import { MyTimesheetsContent } from '@/pages/timesheets/MyTimesheets';
import { EditProfileDialog } from '@/components/profile/EditProfileDialog';
import { EmployeeIdImagesCard } from '@/components/profile/EmployeeIdImagesCard';
import { ChangePasswordCard } from '@/components/profile/ChangePasswordCard';
import { useMyEmployee } from '@/hooks/useEmployees';
import { useFeature } from '@/hooks/useFeatureFlags';
import { useAuth, type User as AuthUser } from '@/contexts/AuthContext';
import { useCanSeeCompensation } from '@/hooks/usePermission';
import { LaravelApiError } from '@/integrations/laravel/client';
import type { Employee, EmployeeStatus } from '@/types/employee';

/** Shared shape between the three role shells. */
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

const ROLE_LABELS: Record<NonNullable<AuthUser['role']>, string> = {
  user: 'Engineer',
  manager: 'Manager',
  admin: 'Administrator',
  accountant: 'Accountant',
};

/**
 * Shared page body used by every role's profile route. The `Layout` prop
 * lets each route pick its own shell while the content stays identical.
 */
function MyProfileBase({ Layout }: { Layout: LayoutComponent }) {
  const { user } = useAuth();
  const { data: employee, isLoading, isError, error } = useMyEmployee();

  // A 404 here just means "this account has no employee record" (e.g. an
  // accountant) — that's a valid state, not an error. Fall through to the
  // user-only view. Any OTHER failure is a real error worth surfacing.
  const notProvisioned =
    isError && error instanceof LaravelApiError && error.code === 'EMPLOYEE_NOT_PROVISIONED';

  return (
    <Layout title="My profile">
      {!user || isLoading ? (
        <ProfileSkeleton />
      ) : isError && !notProvisioned ? (
        <ProfileErrorState error={error} />
      ) : (
        <ProfileContent user={user} employee={employee ?? null} />
      )}
    </Layout>
  );
}

/** Engineer self-service route (`/me`). */
export default function MyProfilePage() {
  return <MyProfileBase Layout={UserLayout} />;
}

/** Admin/manager variant (`/admin/me`, `/manager/me`) — admin sidebar. */
export function AdminMyProfilePage() {
  return <MyProfileBase Layout={AdminLayout} />;
}

/** Accountant variant (`/accountant/me`) — accountant sidebar. */
export function AccountantMyProfilePage() {
  return <MyProfileBase Layout={AccountantLayout} />;
}

function ProfileContent({ user, employee }: { user: AuthUser; employee: Employee | null }) {
  const timeTrackingEnabled = useFeature('time_tracking');
  const [editing, setEditing] = useState(false);

  const hasEmployee = employee !== null;
  const displayName = employee?.full_name_en || user.name || user.email;
  const avatarUrl = user.avatar_url ?? employee?.avatar_url ?? undefined;
  const roleLabel = user.role ? ROLE_LABELS[user.role] : undefined;

  const initials = displayName
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="space-y-6">
      {/* Header card */}
      <Card>
        <CardContent className="flex flex-col items-start gap-6 p-6 sm:flex-row sm:items-center">
          <Avatar className="h-20 w-20">
            <AvatarImage src={avatarUrl} alt={displayName} />
            <AvatarFallback className="text-xl font-semibold">{initials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <h2 className="text-xl font-display font-bold text-foreground">{displayName}</h2>
              {employee?.full_name_ar && (
                <p className="text-sm text-muted-foreground" dir="rtl">
                  {employee.full_name_ar}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {employee && (
                <>
                  <Badge variant={STATUS_VARIANTS[employee.status]}>
                    {STATUS_LABELS[employee.status]}
                  </Badge>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {employee.employee_code}
                  </Badge>
                </>
              )}
              {roleLabel && (
                <Badge variant="secondary" className="text-[10px]">
                  {roleLabel}
                </Badge>
              )}
              {employee?.position?.name && (
                <>
                  <span className="text-xs text-muted-foreground">·</span>
                  <span className="text-xs text-muted-foreground">{employee.position.name}</span>
                </>
              )}
              {employee?.department && (
                <>
                  <span className="text-xs text-muted-foreground">·</span>
                  <span className="text-xs text-muted-foreground">{employee.department}</span>
                </>
              )}
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            className="w-full shrink-0 sm:w-auto"
            onClick={() => setEditing(true)}
          >
            <Pencil className="mr-2 h-4 w-4" />
            Edit profile
          </Button>
        </CardContent>
      </Card>

      <Tabs defaultValue="info" className="space-y-4">
        <TabsList>
          <TabsTrigger value="info">My information</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
          {hasEmployee && (
            <>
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
            </>
          )}
        </TabsList>

        <TabsContent value="info" className="space-y-4">
          {employee ? (
            <EmployeeInfo employee={employee} user={user} />
          ) : (
            <AccountInfo user={user} roleLabel={roleLabel} />
          )}
        </TabsContent>

        <TabsContent value="security" className="space-y-4">
          <ChangePasswordCard />
        </TabsContent>

        {hasEmployee && timeTrackingEnabled && (
          <TabsContent value="timesheets" className="space-y-4">
            <MyTimesheetsContent showHeading={false} />
          </TabsContent>
        )}
      </Tabs>

      <EditProfileDialog
        open={editing}
        onOpenChange={setEditing}
        user={user}
        employee={employee}
      />
    </div>
  );
}

/** Rich, employee-backed "My information" view. */
function EmployeeInfo({ employee, user }: { employee: Employee; user: AuthUser }) {
  // Compensation is admin-only. Managers, accountants, and engineers don't
  // see a salary figure — not even their own. The backend omits the field
  // from the response for these roles too, so this is display-only defence.
  const canSeeSalary = useCanSeeCompensation();

  return (
    <>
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
            <DetailRow icon={IdCard} label="Type" value={EMPLOYMENT_LABELS[employee.employment_type]} />
            {canSeeSalary && (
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
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Contact</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <DetailRow icon={Mail} label="Email" value={user.email} />
            <DetailRow icon={Phone} label="Phone" value={employee.phone || user.phone || '—'} />
            <DetailRow icon={MapPin} label="Address" value={employee.address || '—'} />
            <DetailRow icon={Users} label="Reports to" value={employee.manager?.display_name || '—'} />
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

      <EmployeeIdImagesCard employee={employee} />

      {/* Phase placeholders */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Coming soon</CardTitle>
          <CardDescription>
            Other modules will land here as they ship. You'll see your data without needing to ask
            HR.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {COMING_SOON.map((item) => (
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
    </>
  );
}

/** Lightweight, user-only view for accounts with no employee record. */
function AccountInfo({ user, roleLabel }: { user: AuthUser; roleLabel?: string }) {
  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle className="text-sm">Account</CardTitle>
        <CardDescription>Your login details.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <DetailRow icon={Users} label="Name" value={user.name || '—'} />
        <DetailRow icon={Mail} label="Email" value={user.email} />
        <DetailRow icon={Phone} label="Phone" value={user.phone || '—'} />
        <DetailRow icon={Shield} label="Role" value={roleLabel ?? '—'} />
      </CardContent>
    </Card>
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
  // With the not-provisioned case handled upstream, anything reaching here
  // is an unexpected failure — show the message, not a stack trace.
  return (
    <Alert className="mx-auto max-w-xl">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>Couldn't load your profile</AlertTitle>
      <AlertDescription>
        {error instanceof Error
          ? error.message
          : 'Please try again later, or contact your administrator.'}
      </AlertDescription>
    </Alert>
  );
}
