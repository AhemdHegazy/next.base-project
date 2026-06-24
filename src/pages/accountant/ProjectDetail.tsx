/**
 * Accountant project detail page.
 *
 * Path: /accountant/projects/:id
 *
 * Read-only view of a project assigned to the signed-in accountant.
 * Uses AccountantLayout, shows project info + team.
 * No edit/delete/archive actions — those are admin-only.
 */

import { Link, useParams } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { ArrowLeft, FolderKanban, Loader2 } from 'lucide-react';

import { AccountantLayout } from '@/components/layout/AccountantLayout';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

import { useProject } from '@/hooks/useProjects';
import { ProjectStatusBadge } from '@/components/projects/ProjectStatusBadge';

function formatContract(piasters: number | null): string {
  if (piasters == null) return '—';
  return new Intl.NumberFormat('en-EG', {
    style: 'currency',
    currency: 'EGP',
    maximumFractionDigits: 0,
  }).format(piasters / 100);
}

export default function AccountantProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: project, isLoading, isError, refetch } = useProject(id);

  if (isLoading) {
    return (
      <AccountantLayout title="Project">
        <div className="mx-auto max-w-3xl space-y-4">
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
        <div className="mx-auto max-w-3xl space-y-4">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/accountant/projects">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to projects
            </Link>
          </Button>
          <Alert variant="destructive">
            <AlertTitle>Couldn't load this project</AlertTitle>
            <AlertDescription>
              The record may have been archived, or you don't have access.{' '}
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
      </AccountantLayout>
    );
  }

  return (
    <AccountantLayout title={project.code}>
      <div className="mx-auto max-w-3xl space-y-6">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/accountant/projects">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to projects
          </Link>
        </Button>

        {project.image_url && (
          <Card className="overflow-hidden">
            <img
              src={project.image_url}
              alt={project.name}
              className="h-64 w-full object-cover"
            />
          </Card>
        )}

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
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {project.description && (
              <div className="mb-6 rounded-md border border-border bg-muted/30 p-4">
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                  {project.description}
                </p>
              </div>
            )}

            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
              <DetailRow label="Client">{project.client?.name_en ?? '—'}</DetailRow>
              <DetailRow label="Service">{project.service?.name_en ?? '—'}</DetailRow>
              <DetailRow label="Sector">
                {project.project_kind
                  ? `${project.project_kind.name} (${project.project_kind.code})`
                  : '—'}
              </DetailRow>
              <DetailRow label="Contract value">
                {formatContract(project.contract_price_piasters)}
              </DetailRow>
              <DetailRow label="Status">
                <ProjectStatusBadge status={project.project_status} />
              </DetailRow>
              <DetailRow label="Created">
                {format(parseISO(project.created_at), 'MMM d, yyyy')}
              </DetailRow>
              <DetailRow label="Country">
                {project.country
                  ? `${project.country.name_en} (${project.country.code})`
                  : '—'}
              </DetailRow>
              <DetailRow label="Address" className="sm:col-span-2">
                {project.address ?? '—'}
              </DetailRow>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Team</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm">
              <DetailRow label="Project manager">
                {project.project_manager
                  ? `${project.project_manager.display_name} (${project.project_manager.employee_code})`
                  : '—'}
              </DetailRow>
              <DetailRow label={`Assigned engineers (${project.assigned_employees?.length ?? 0})`}>
                {project.assigned_employees && project.assigned_employees.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {project.assigned_employees.map(eng => (
                      <Badge
                        key={eng.id}
                        variant={eng.pivot_role === 'lead' ? 'default' : 'secondary'}
                      >
                        {eng.display_name}
                        {eng.pivot_role === 'lead' && (
                          <span className="ml-1 text-[10px] uppercase opacity-80">lead</span>
                        )}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <span className="text-muted-foreground">No engineers assigned yet.</span>
                )}
              </DetailRow>
            </dl>
          </CardContent>
        </Card>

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
      </div>
    </AccountantLayout>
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
