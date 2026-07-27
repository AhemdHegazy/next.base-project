/**
 * Phase 1 — Client detail page (/admin/clients/:id).
 */

import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { ArrowLeft, Building2, Pencil, PowerOff, Trash2 } from 'lucide-react';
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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

import {
  useClient,
  useDeleteClient,
  useToggleClientStatus,
} from '@/hooks/useClients';
import { useSetBreadcrumb } from '@/contexts/BreadcrumbContext';
import { useAreaPath } from '@/hooks/useAreaPath';

export default function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { area } = useAreaPath();

  const { data: client, isLoading, isError, refetch } = useClient(id);
  const deleteMutation = useDeleteClient();
  const toggleStatusMutation = useToggleClientStatus();

  useSetBreadcrumb([{ match: id, label: client?.name_en }]);

  const [deleteOpen, setDeleteOpen] = useState(false);

  const handleDelete = () => {
    if (!client) return;
    deleteMutation.mutate(client.id, {
      onSuccess: () => {
        toast.success(`${client.name_en} archived.`);
        navigate(area('/clients'));
      },
      onError: error => {
        toast.error(error instanceof Error ? error.message : 'Failed to archive.');
      },
    });
  };

  const handleToggleStatus = () => {
    if (!client) return;
    toggleStatusMutation.mutate(client.id, {
      onSuccess: updated => toast.success(`${updated.name_en} marked as ${updated.status}.`),
      onError: error => toast.error(error instanceof Error ? error.message : 'Failed.'),
    });
  };

  if (isLoading) {
    return (
      <AdminLayout title="Client">
        <div className="mx-auto max-w-3xl space-y-4">
          <Skeleton className="h-10 w-40" />
          <Skeleton className="h-64 w-full" />
        </div>
      </AdminLayout>
    );
  }

  if (isError || !client) {
    return (
      <AdminLayout title="Client">
        <div className="mx-auto max-w-3xl space-y-4">
          <Button variant="ghost" size="sm" asChild>
            <Link to={area('/clients')}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to clients
            </Link>
          </Button>
          <Alert variant="destructive">
            <AlertTitle>Couldn't load this client</AlertTitle>
            <AlertDescription>
              The record may have been archived.{' '}
              <button type="button" onClick={() => refetch()} className="underline">
                Try again
              </button>
            </AlertDescription>
          </Alert>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout title={client.name_en}>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="sm" asChild>
            <Link to={area('/clients')}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to clients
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
              {client.status === 'active' ? 'Deactivate' : 'Reactivate'}
            </Button>
            <Button asChild size="sm">
              <Link to={`/admin/clients/${client.id}/edit`}>
                <Pencil className="mr-2 h-4 w-4" />
                Edit
              </Link>
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-start gap-4">
              <div className="rounded-lg bg-muted p-3">
                <Building2 className="h-6 w-6 text-muted-foreground" />
              </div>
              <div className="min-w-0 flex-1">
                <CardTitle className="text-lg">{client.name_en}</CardTitle>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {client.name_ar && <span dir="rtl">{client.name_ar}</span>}
                  {client.type && (
                    <>
                      <span>·</span>
                      <span>{client.type}</span>
                    </>
                  )}
                  <Badge variant={client.status === 'active' ? 'default' : 'secondary'}>
                    {client.status}
                  </Badge>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
              <Row label="Contact">{client.contact_person ?? '—'}</Row>
              <Row label="Email">{client.email ?? '—'}</Row>
              <Row label="Phone">{client.phone ?? '—'}</Row>
              <Row label="Type">{client.type ?? '—'}</Row>
              <Row label="Address" className="sm:col-span-2">
                {client.address ?? '—'}
              </Row>
              <Row label="Created">
                {format(parseISO(client.created_at), 'MMM d, yyyy')}
              </Row>
              <Row label="Last updated">
                {format(parseISO(client.updated_at), 'MMM d, yyyy')}
              </Row>
              <Row label="Client ID" className="sm:col-span-2">
                <span className="font-mono text-xs break-all">{client.id}</span>
              </Row>
            </dl>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive hover:text-destructive"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="mr-2 h-4 w-4" />
            Archive client
          </Button>
        </div>
      </div>

      <AlertDialog
        open={deleteOpen}
        dismissible={!deleteMutation.isPending}
        onOpenChange={setDeleteOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive client?</AlertDialogTitle>
            <AlertDialogDescription>
              This will soft-delete <strong>{client.name_en}</strong>. Projects still
              reference it — the record isn't deleted, just hidden.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? 'Archiving…' : 'Archive'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}

function Row({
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
