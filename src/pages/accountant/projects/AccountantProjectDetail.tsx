/**
 * Accountant project detail page with tabs.
 *
 * Tabs: Overview, Files, Payments, Invoices (Hours stays admin/manager).
 * Uses the shared FilesTab, PaymentsTab, and FinanceSummaryCard components.
 */

import { useState, useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { ArrowLeft, FolderKanban, Loader2 } from 'lucide-react';

import { AccountantLayout } from '@/components/layout/AccountantLayout';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

import { PaymentsTab } from '@/components/projects/PaymentsTab';
import { InvoicesTab } from '@/components/projects/InvoicesTab';
import { FilesTab } from '@/components/projects/FilesTab';
import { FinanceSummaryCard } from '@/components/projects/FinanceSummaryCard';
import { ProjectMetricsCard } from '@/pages/admin/projects/ProjectMetricsCard';
import { useProject } from '@/hooks/useProjects';
import { useFeature } from '@/hooks/useFeatureFlags';
import { useSetBreadcrumb } from '@/contexts/BreadcrumbContext';
import { ProjectStatusBadge } from '@/components/projects/ProjectStatusBadge';

export default function AccountantProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') ?? 'overview');
  const { data: project, isLoading, isError, refetch } = useProject(id);
  const invoicingEnabled = useFeature('invoicing');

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

  if (isLoading) {
    return (
      <AccountantLayout title="Project">
        <div className="mx-auto max-w-5xl space-y-4">
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        </div>
      </AccountantLayout>
    );
  }

  if (isError || !project) {
    return (
      <AccountantLayout title="Project">
        <div className="mx-auto max-w-5xl space-y-4">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/accountant">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to dashboard
            </Link>
          </Button>
          <Alert variant="destructive">
            <AlertTitle>Couldn't load this project</AlertTitle>
            <AlertDescription>
              The record may have been archived, or you don't have access.{' '}
              <button type="button" onClick={() => refetch()} className="underline underline-offset-2">
                Try again
              </button>
              .
            </AlertDescription>
          </Alert>
        </div>
      </AccountantLayout>
    );
  }

  return (
    <AccountantLayout title={project.code}>
      <div className="mx-auto max-w-5xl space-y-6">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/accountant">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to dashboard
          </Link>
        </Button>

        {/* Project Header */}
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
                  <Badge variant="outline">{project.project_kind?.name ?? '—'}</Badge>
                  <ProjectStatusBadge status={project.project_status} />
                </div>
              </div>
            </div>
          </CardHeader>
        </Card>

        {/* Finance Summary + profitability metrics (money cards; Hours card
            is hidden for accountants inside ProjectMetricsCard). */}
        <FinanceSummaryCard projectId={project.id} />
        <ProjectMetricsCard projectId={project.id} />

        {/* Tabs: Overview, Files, Payments, Invoices. Hours stay admin/manager. */}
        <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
          <TabsList className={`grid w-full ${invoicingEnabled ? 'grid-cols-4' : 'grid-cols-3'} lg:w-auto`}>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="files">Files</TabsTrigger>
            <TabsTrigger value="payments">Payments</TabsTrigger>
            {invoicingEnabled && <TabsTrigger value="invoices">Invoices</TabsTrigger>}
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <Card>
              <CardContent className="pt-6">
                <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
                  <DetailRow label="Client">{project.client?.name_en ?? '—'}</DetailRow>
                  <DetailRow label="Services">
                    <ProjectServices services={project.services?.length ? project.services : (project.service ? [project.service] : [])} />
                  </DetailRow>
                  <DetailRow label="Contract value">
                    {project.contract_price_piasters
                      ? new Intl.NumberFormat('en-EG', {
                          style: 'currency',
                          currency: 'EGP',
                          maximumFractionDigits: 0,
                        }).format(project.contract_price_piasters / 100)
                      : '—'}
                  </DetailRow>
                  <DetailRow label="Created">{format(parseISO(project.created_at), 'MMM d, yyyy')}</DetailRow>
                  <DetailRow label="Project Managers">
                    {(project.managers && project.managers.length > 0
                      ? project.managers.map(manager => `${manager.display_name} (${manager.employee_code})`).join(', ')
                      : project.project_manager
                        ? `${project.project_manager.display_name} (${project.project_manager.employee_code})`
                        : '—')}
                  </DetailRow>
                  <DetailRow label="Country">
                    {project.country ? `${project.country.name_en} (${project.country.code})` : '—'}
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
          </TabsContent>

          <TabsContent value="files">
            <FilesTab projectId={project.id} mode="accountant" />
          </TabsContent>

          <TabsContent value="payments">
            <PaymentsTab
              projectId={project.id}
              contractPricePiasters={project.contract_price_piasters}
              nextPaymentDate={project.next_payment_date}
              nextPaymentValuePiasters={project.next_payment_value_piasters}
            />
          </TabsContent>

          {invoicingEnabled && (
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
    </AccountantLayout>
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
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}
