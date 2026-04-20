/**
 * Phase 1 — Project detail page
 *
 * Path: /admin/projects/:id
 *
 * Read-only overview with Edit + Archive actions. Shows every field
 * from the 8-column projects table. Phase 6 will add tabs for
 * Assigned engineers and Hours rollup.
 */

import { Link, useNavigate, useParams } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import {
  ArrowLeft,
  FolderKanban,
  Pencil,
  PowerOff,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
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

import {
  useDeleteProject,
  useProject,
  useToggleProjectStatus,
} from '@/hooks/useProjects';
import {
  PROJECT_STATUS_LABELS,
  type Project,
} from '@/types/project';

const STATUS_VARIANTS: Record<
  Project['status'],
  'default' | 'secondary' | 'outline' | 'destructive'
> = {
  active: 'default',
  archived: 'secondary',
};

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: project, isLoading, isError, refetch } = useProject(id);
  const deleteMutation = useDeleteProject();
  const toggleStatusMutation = useToggleProjectStatus();

  const [deleteOpen, setDeleteOpen] = useState(false);

  const handleDelete = () => {
    if (!project) return;
    deleteMutation.mutate(project.id, {
      onSuccess: () => {
        toast.success(`${project.code} archived.`);
        navigate('/admin/projects');
      },
      onError: error => {
        toast.error(error instanceof Error ? error.message : 'Failed to archive.');
      },
    });
  };

  const handleToggleStatus = () => {
    if (!project) return;
    toggleStatusMutation.mutate(project.id, {
      onSuccess: updated => {
        toast.success(
          `${updated.code} marked as ${PROJECT_STATUS_LABELS[updated.status]}.`,
        );
      },
      onError: error => {
        toast.error(error instanceof Error ? error.message : 'Failed to update status.');
      },
    });
  };

  if (isLoading) {
    return (
      <AdminLayout title="Project">
        <div className="mx-auto max-w-3xl space-y-4">
          <Skeleton className="h-10 w-40" />
          <Skeleton className="h-64 w-full" />
        </div>
      </AdminLayout>
    );
  }

  if (isError || !project) {
    return (
      <AdminLayout title="Project">
        <div className="mx-auto max-w-3xl space-y-4">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/admin/projects">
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

  return (
    <AdminLayout title={project.code}>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/admin/projects">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to projects
            </Link>
          </Button>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleToggleStatus}
              disabled={toggleStatusMutation.isPending}
            >
              <PowerOff className="mr-2 h-4 w-4" />
              {project.status === 'active' ? 'Archive' : 'Reactivate'}
            </Button>
            <Button asChild size="sm">
              <Link to={`/admin/projects/${project.id}/edit`}>
                <Pencil className="mr-2 h-4 w-4" />
                Edit
              </Link>
            </Button>
          </div>
        </div>

        {/* Hero image — only rendered when an image has been uploaded. */}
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
                  <Badge variant={STATUS_VARIANTS[project.status]}>
                    {PROJECT_STATUS_LABELS[project.status]}
                  </Badge>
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
              <DetailRow label="Status">
                <Badge variant={STATUS_VARIANTS[project.status]}>
                  {PROJECT_STATUS_LABELS[project.status]}
                </Badge>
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
              <DetailRow label="Project ID" className="sm:col-span-2">
                <span className="font-mono text-xs break-all">{project.id}</span>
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
      </div>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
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
