/**
 * Admin → Settings → Access
 *
 * Primary-admin-only matrix: which admins / accountants / managers may
 * open payroll, invoicing reports, timesheets review, monthly summary,
 * time-tracking reports, employee salary fields, and (accountants)
 * actual cost / actual price on projects. The primary admin is always
 * granted and cannot be removed.
 *
 * Copy is English-first like the rest of Settings (no react-i18next
 * runtime in this app). Catalog labels come from the API.
 */

import { useMemo } from 'react';
import { AlertCircle, Lock } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { MultiSelect, type MultiSelectOption } from '@/components/ui/multi-select';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { useAccessCatalog, useUpdateAccessGrants } from '@/hooks/useAccess';
import { useAuth } from '@/contexts/AuthContext';
import type { AccessPermissionRow, AccessUser } from '@/types/access';

const GROUP_LABELS: Record<string, string> = {
  payroll: 'Payroll',
  invoicing: 'Invoicing',
  time_tracking: 'Time tracking',
  employees: 'Employees',
  projects: 'Projects',
};

export default function AccessSettingsPage() {
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useAccessCatalog();
  const updateMutation = useUpdateAccessGrants();
  const { toast } = useToast();

  const grouped = useMemo(() => {
    if (!data) return {};
    return data.permissions.reduce<Record<string, AccessPermissionRow[]>>((acc, row) => {
      acc[row.group] ??= [];
      acc[row.group].push(row);
      return acc;
    }, {});
  }, [data]);

  if (!user?.is_primary) {
    return (
      <AdminLayout title="Access">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Primary admin only</AlertTitle>
          <AlertDescription>
            Only the first admin account can change who may open payroll, reports, and timesheets.
          </AlertDescription>
        </Alert>
      </AdminLayout>
    );
  }

  const handleChange = (row: AccessPermissionRow, nextIds: string[]) => {
    const primaryIds = (data?.users ?? []).filter(u => u.is_primary).map(u => u.id);
    const merged = Array.from(new Set([...primaryIds, ...nextIds]));

    updateMutation.mutate(
      { permission: row.key, userIds: merged },
      {
        onSuccess: () => {
          toast({ title: `${row.label} updated` });
        },
        onError: error => {
          toast({
            variant: 'destructive',
            title: `Couldn't update ${row.label}`,
            description: error instanceof Error ? error.message : 'Please try again.',
          });
        },
      },
    );
  };

  return (
    <AdminLayout title="Access">
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h2 className="text-lg font-medium text-foreground">Who can open each module</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Pick admins, accountants, or managers for each capability. The primary admin
            always has every grant and cannot be removed. Managers and accountants still
            only see projects and people assigned to them. Actual cost and Actual Price
            on projects are accountant-only — uncheck to hide both, while contract,
            collected, and expected price stay visible.
          </p>
        </div>

        {isLoading && <AccessSkeleton />}

        {isError && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Couldn't load access settings</AlertTitle>
            <AlertDescription>
              <button
                type="button"
                onClick={() => refetch()}
                className="underline underline-offset-2 hover:text-foreground"
              >
                Try again
              </button>
            </AlertDescription>
          </Alert>
        )}

        {data &&
          Object.entries(grouped).map(([group, rows]) => (
            <Card key={group}>
              <CardHeader>
                <CardTitle className="text-base">{GROUP_LABELS[group] ?? group}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {rows.map(row => (
                  <PermissionPicker
                    key={row.key}
                    row={row}
                    users={data.users}
                    disabled={updateMutation.isPending}
                    onChange={ids => handleChange(row, ids)}
                  />
                ))}
              </CardContent>
            </Card>
          ))}
      </div>
    </AdminLayout>
  );
}

function PermissionPicker({
  row,
  users,
  disabled,
  onChange,
}: {
  row: AccessPermissionRow;
  users: AccessUser[];
  disabled: boolean;
  onChange: (ids: string[]) => void;
}) {
  const eligible = users.filter(u => row.eligible_roles.includes(u.role as never));
  const options: MultiSelectOption[] = eligible.map(u => ({
    value: u.id,
    label: `${u.name} (${u.role}${u.is_primary ? ', primary' : ''})`,
    keywords: `${u.email} ${u.role}`,
  }));

  const primaryIds = eligible.filter(u => u.is_primary).map(u => u.id);
  const selected = row.user_ids.filter(id => eligible.some(u => u.id === id));
  const editableSelected = selected.filter(id => !primaryIds.includes(id));

  const handleChange = (next: string[]) => {
    onChange(Array.from(new Set([...primaryIds, ...next])));
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-medium text-foreground">{row.label}</h3>
        <Badge variant="outline" className="font-mono text-[10px]">
          {row.key}
        </Badge>
      </div>
      <CardDescription>{row.description}</CardDescription>
      {primaryIds.length > 0 && (
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          <Lock className="h-3 w-3" />
          Primary admin is always included.
        </p>
      )}
      <MultiSelect
        options={options.filter(o => !primaryIds.includes(o.value))}
        selected={editableSelected}
        onChange={handleChange}
        disabled={disabled}
        placeholder="Select people…"
        searchPlaceholder="Search by name or email…"
        emptyText="No eligible users."
      />
    </div>
  );
}

function AccessSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-24" />
      </CardHeader>
      <CardContent className="space-y-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-2 py-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-72" />
            <Skeleton className="h-9 w-full" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
