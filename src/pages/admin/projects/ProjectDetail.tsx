/**
 * Phase 1 — Project detail page with Files and Payments tabs.
 *
 * Path: /admin/projects/:id
 *
 * Read-only overview with Edit + Archive actions. Shows every field
 * from the projects table plus the lead PM and assigned team roster.
 * Includes tabs for Files and Payments (shared components).
 */

import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import {
  ArrowLeft,
  FolderKanban,
  Pencil,
  Tag,
  Trash2,
  Loader2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { AdminLayout } from '@/components/admin/AdminLayout';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

import { FilesTab } from '@/components/projects/FilesTab';
import { HoursTab } from '@/components/projects/HoursTab';
import { InvoicesTab } from '@/components/projects/InvoicesTab';
import { PaymentsTab } from '@/components/projects/PaymentsTab';
import { ProjectTasksTab } from './ProjectTasksTab';
import { useFeature } from '@/hooks/useFeatureFlags';
import { FinanceSummaryCard } from '@/components/projects/FinanceSummaryCard';
import { ProjectMetricsCard } from '@/pages/admin/projects/ProjectMetricsCard';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  useChangeProjectStatus,
  useDeleteProject,
  useProject,
} from '@/hooks/useProjects';
import { useProjectStatuses } from '@/hooks/useProjectStatuses';
import { useSetBreadcrumb } from '@/contexts/BreadcrumbContext';
import { useAreaPath } from '@/hooks/useAreaPath';
import { useAuth } from '@/contexts/AuthContext';
import { ProjectStatusBadge } from '@/components/projects/ProjectStatusBadge';
import { formatEgp } from '@/utils/formatting';

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { area } = useAreaPath();
  const { user } = useAuth();
  // Managers don't see any financial data: no Finance Summary, no cost/price
  // metrics, no Payments or Invoices tabs, and no next-payment row.
  const isManager = user?.role === 'manager';
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') ?? 'overview');

  const { data: project, isLoading, isError, refetch } = useProject(id);
  const deleteMutation = useDeleteProject();
  const changeStatusMutation = useChangeProjectStatus();
  const statusesQuery = useProjectStatuses();
  const invoicingEnabled = useFeature('invoicing');
  const tasksEnabled = useFeature('tasks');
  // Payments + Invoices are financial and stay hidden from managers.
  const showPayments = !isManager;
  const showInvoices = invoicingEnabled && !isManager;
  // Overview + Files + Hours are always shown; the rest are conditional.
  const tabCount = 3 + (showPayments ? 1 : 0) + (tasksEnabled ? 1 : 0) + (showInvoices ? 1 : 0);

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab && tab !== activeTab) {
      setActiveTab(tab);
    }
  }, [activeTab, searchParams]);

  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    setSearchParams(previous => {
      const next = new URLSearchParams(previous);
      if (tab === 'overview') {
        next.delete('tab');
      } else {
        next.set('tab', tab);
      }
      return next;
    });
  };

  useSetBreadcrumb([{ match: id, label: project?.code ?? project?.name }]);

  const [deleteOpen, setDeleteOpen] = useState(false);

  const handleDelete = () => {
    if (!project) return;
    deleteMutation.mutate(project.id, {
      onSuccess: () => {
        toast.success(`${project.code} archived.`);
        navigate(area('/projects'));
      },
      onError: error => {
        toast.error(error instanceof Error ? error.message : 'Failed to archive.');
      },
    });
  };

  const handleChangeStatus = (projectStatusId: string) => {
    if (!project || project.project_status_id === projectStatusId) return;
    changeStatusMutation.mutate(
      { id: project.id, projectStatusId },
      {
        onSuccess: updated => {
          toast.success(`${updated.code} marked as ${updated.project_status?.name ?? 'updated'}.`);
        },
        onError: error => {
          toast.error(error instanceof Error ? error.message : 'Failed to update status.');
        },
      },
    );
  };

  if (isLoading) {
    return (
      <AdminLayout title="Project">
        <div className="mx-auto max-w-5xl space-y-4">
          <Skeleton className="h-10 w-40" />
          <Skeleton className="h-64 w-full" />
        </div>
      </AdminLayout>
    );
  }

  if (isError || !project) {
    return (
      <AdminLayout title="Project">
        <div className="mx-auto max-w-5xl space-y-4">
          <Button variant="ghost" size="sm" asChild>
            <Link to={area('/projects')}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to projects
            </Link>
          </Button>
          <Alert variant="destructive">
            <AlertTitle>Couldn't load this project</AlertTitle>
            <AlertDescription>
              The record may have been archived, or the server isn't responding.{' '}
              <button
                type="button"
                onClick={() => refetch()}
                className="underline underline-offset-2"
              >
                Try again
              </button>
              .
            </AlertDescription>
          </Alert>
        </div>
      </AdminLayout>
    );
  }

  const assignedAccountants = project.accountants && project.accountants.length > 0
    ? project.accountants
    : project.accountant
      ? [project.accountant]
      : [];
  const assignedManagers = project.managers && project.managers.length > 0
    ? project.managers
    : project.project_manager
      ? [project.project_manager]
      : [];

  return (
    <AdminLayout title={project.code}>
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="sm" asChild>
            <Link to={area('/projects')}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to projects
            </Link>
          </Button>

          <div className="flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={changeStatusMutation.isPending}
                >
                  <Tag className="mr-2 h-4 w-4" />
                  Change status
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {(statusesQuery.data ?? []).map(s => (
                  <DropdownMenuItem
                    key={s.id}
                    disabled={s.id === project.project_status_id}
                    onClick={() => handleChangeStatus(s.id)}
                  >
                    <span
                      className="mr-2 h-2.5 w-2.5 rounded-full border flex-shrink-0"
                      style={{ backgroundColor: s.color }}
                    />
                    {s.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button asChild size="sm">
              <Link to={area(`/projects/${project.id}/edit`)}>
                <Pencil className="mr-2 h-4 w-4" />
                Edit
              </Link>
            </Button>
          </div>
        </div>

        {/* Hero image */}
        {project.image_url && (
          <Card className="overflow-hidden">
            <img
              src={project.image_url}
              alt={project.name}
              className="h-64 w-full object-cover"
            />
          </Card>
        )}

        {/* Header Card */}
        <Card>
          <CardHeader>
            <div className="flex items-start gap-4">
              <div className="rounded-lg bg-muted p-3">
                <FolderKanban className="h-6 w-6 text-muted-foreground" />
              </div>
              <div className="min-w-0 flex-1">
                <CardTitle className="text-lg">{project.name}</CardTitle>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-mono">{project.code}</span>
                  <span>·</span>
                  <Badge variant="outline">
                    {project.project_kind?.name ?? '—'}
                  </Badge>
                  <ProjectStatusBadge status={project.project_status} />
                  {(() => {
                    if (assignedAccountants.length === 0) return null;
                    return (
                      <>
                        <span>·</span>
                        <span>
                          {assignedAccountants.length === 1 ? 'Accountant' : 'Accountants'}:{' '}
                          {assignedAccountants.map(accountant => accountant.name).join(', ')}
                        </span>
                      </>
                    );
                  })()}
                </div>
              </div>
            </div>
          </CardHeader>
        </Card>

        {/* Finance Summary — hidden from managers */}
        {!isManager && <FinanceSummaryCard projectId={project.id} />}

        {/* Profitability metrics — surfaces threshold warnings (margin / contract /
            estimated price / hours) directly on the project view. */}
        <ProjectMetricsCard projectId={project.id} />

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
          <TabsList className={`grid w-full ${
            tabCount === 6 ? 'grid-cols-6' :
            tabCount === 5 ? 'grid-cols-5' :
            tabCount === 4 ? 'grid-cols-4' :
            'grid-cols-3'
          } lg:w-auto`}>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="files">Files</TabsTrigger>
            {showPayments && <TabsTrigger value="payments">Payments</TabsTrigger>}
            <TabsTrigger value="hours">Hours</TabsTrigger>
            {tasksEnabled && <TabsTrigger value="tasks">Tasks</TabsTrigger>}
            {showInvoices && <TabsTrigger value="invoices">Invoices</TabsTrigger>}
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <Card>
              <CardContent className="pt-6">
                <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
                  <DetailRow label="Client">
                    {project.client ? (
                      <Link to={`/admin/clients/${project.client.id}`} className="text-primary underline">
                        {project.client.name_en}
                      </Link>
                    ) : '—'}
                  </DetailRow>
                  <DetailRow label="Services">
                    <ProjectServices services={project.services?.length ? project.services : (project.service ? [project.service] : [])} />
                  </DetailRow>
                  <DetailRow label="Sector">
                    {project.project_kind
                      ? `${project.project_kind.name} (${project.project_kind.code})`
                      : '—'}
                  </DetailRow>
                  <DetailRow label="Year">{project.year ?? '—'}</DetailRow>
                  <DetailRow label="Version">
                    {project.version !== null
                      ? String(project.version).padStart(2, '0')
                      : '—'}
                  </DetailRow>
                  {!isManager && (
                    <DetailRow label="Contract value">
                      {formatEgp(project.contract_price_piasters)}
                    </DetailRow>
                  )}
                  {!isManager && project.next_payment_date && project.next_payment_value_piasters && (
                    <DetailRow label="Next payment">
                      {format(parseISO(project.next_payment_date), 'MMM d, yyyy')} · {formatEgp(project.next_payment_value_piasters)}
                    </DetailRow>
                  )}
                  <DetailRow label="Status">
                    <ProjectStatusBadge status={project.project_status} />
                  </DetailRow>
                  <DetailRow label="Created">
                    {format(parseISO(project.created_at), 'MMM d, yyyy')}
                  </DetailRow>
                  <DetailRow label="Last updated">
                    {format(parseISO(project.updated_at), 'MMM d, yyyy')}
                  </DetailRow>
                  <DetailRow label="Country">
                    {project.country
                      ? `${project.country.name_en} (${project.country.code})`
                      : '—'}
                  </DetailRow>
                  <DetailRow label="Address" className="sm:col-span-2">
                    {project.address ?? '—'}
                  </DetailRow>
                  {project.description && (
                    <DetailRow label="Description" className="sm:col-span-2">
                      <p className="whitespace-pre-wrap text-muted-foreground">{project.description}</p>
                    </DetailRow>
                  )}
                </dl>
              </CardContent>
            </Card>

            {/* Team */}
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Team</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm">
                  <DetailRow label="Project managers">
                    {assignedManagers.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {assignedManagers.map(manager => (
                          <Link key={manager.id} to={`/admin/employees/${manager.id}`}>
                            <Badge variant="secondary" className="cursor-pointer">
                              {manager.display_name} ({manager.employee_code})
                            </Badge>
                          </Link>
                        ))}
                      </div>
                    ) : '—'}
                  </DetailRow>
                  <DetailRow label={`Accountants (${assignedAccountants.length})`}>
                    {assignedAccountants.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {assignedAccountants.map(accountant => (
                          <Badge key={accountant.id} variant="secondary">
                            {accountant.name}
                            {accountant.email ? ` (${accountant.email})` : ''}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">No accountants assigned yet.</span>
                    )}
                  </DetailRow>
                  <DetailRow label={`Assigned team (${project.assigned_employees?.length ?? 0})`}>
                    {project.assigned_employees && project.assigned_employees.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {project.assigned_employees.map(eng => (
                          <Link key={eng.id} to={`/admin/employees/${eng.id}`}>
                            <Badge
                              variant={eng.pivot_role === 'lead' ? 'default' : 'secondary'}
                              className="cursor-pointer"
                            >
                              {eng.display_name}
                              {eng.pivot_role === 'lead' && (
                                <span className="ml-1 text-[10px] uppercase opacity-80">lead</span>
                              )}
                            </Badge>
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">No team members assigned yet.</span>
                    )}
                  </DetailRow>
                </dl>
              </CardContent>
            </Card>

            {/* Contact Details */}
            {(project.contact_person_name || project.contact_person_email || project.contact_person_phone) && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Contact details</CardTitle>
                </CardHeader>
                <CardContent>
                  <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
                    <DetailRow label="Contact person">{project.contact_person_name ?? '—'}</DetailRow>
                    <DetailRow label="Email">
                      {project.contact_person_email ? (
                        <a href={`mailto:${project.contact_person_email}`} className="text-primary underline">
                          {project.contact_person_email}
                        </a>
                      ) : '—'}
                    </DetailRow>
                    <DetailRow label="Phone">
                      {project.contact_person_phone ? (
                        <a href={`tel:${project.contact_person_phone}`} className="text-primary underline">
                          {project.contact_person_phone}
                        </a>
                      ) : '—'}
                    </DetailRow>
                  </dl>
                </CardContent>
              </Card>
            )}

            <div className="flex justify-end">
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Delete project
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="files">
            <FilesTab projectId={project.id} mode="admin" />
          </TabsContent>

          {showPayments && (
            <TabsContent value="payments">
              <PaymentsTab
                projectId={project.id}
                contractPricePiasters={project.contract_price_piasters}
                nextPaymentDate={project.next_payment_date}
                nextPaymentValuePiasters={project.next_payment_value_piasters}
              />
            </TabsContent>
          )}

          <TabsContent value="hours">
            <HoursTab projectId={project.id} />
          </TabsContent>

          {tasksEnabled && (
            <TabsContent value="tasks">
              <ProjectTasksTab projectId={project.id} />
            </TabsContent>
          )}

          {showInvoices && (
            <TabsContent value="invoices">
              <InvoicesTab
                projectId={project.id}
                projectName={project.name}
                projectClientId={project.client_id ?? null}
                projectClientName={project.client?.name ?? null}
                contactPersonEmail={project.contact_person_email ?? null}
              />
            </TabsContent>
          )}
        </Tabs>
      </div>

      <AlertDialog
        open={deleteOpen}
        dismissible={!deleteMutation.isPending}
        onOpenChange={setDeleteOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive project?</AlertDialogTitle>
            <AlertDialogDescription>
              This will soft-delete <strong>{project.code}</strong>. Existing
              timesheet entries still reference it, so history stays intact — the
              project just disappears from the default project picker.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? 'Archiving…' : 'Archive project'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}

function ProjectServices({
  services,
}: {
  services: Array<{ id: string; name_en: string }>;
}) {
  if (services.length === 0) {
    return <span className="text-muted-foreground">—</span>;
  }

  return (
    <div className="flex flex-wrap gap-2">
      {services.map(service => (
        <Badge key={service.id} variant="secondary">
          {service.name_en}
        </Badge>
      ))}
    </div>
  );
}

function DetailRow({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}
