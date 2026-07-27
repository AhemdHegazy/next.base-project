/**
 * Phase 1 — Clients list page (/admin/clients).
 *
 * Mirrors ProjectsList.tsx with simpler filters (just search + status).
 * Row action menu lets admins toggle status / archive. Uses the shared
 * DataTablePagination per the project-wide rule.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Building2,
  Eye,
  MoreHorizontal,
  Pencil,
  Plus,
  PowerOff,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { DataTablePagination } from '@/components/common/DataTablePagination';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

import {
  useClientsList,
  useDeleteClient,
  useToggleClientStatus,
} from '@/hooks/useClients';
import { useAreaPath } from '@/hooks/useAreaPath';
import type { Client, ClientListParams, ClientStatus } from '@/types/client';

export default function ClientsListPage() {
  const navigate = useNavigate();
  const { area } = useAreaPath();

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState<ClientStatus | 'all'>('all');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const params = useMemo<ClientListParams>(
    () => ({
      search: debouncedSearch || undefined,
      status: status === 'all' ? undefined : status,
      page,
      per_page: perPage,
    }),
    [debouncedSearch, status, page, perPage],
  );

  const { data, isLoading, isError, refetch, isFetching } = useClientsList(params);
  const deleteMutation = useDeleteClient();
  const toggleStatusMutation = useToggleClientStatus();

  const [pendingDelete, setPendingDelete] = useState<Client | null>(null);

  const handleDelete = () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    deleteMutation.mutate(target.id, {
      onSuccess: () => {
        toast.success(`${target.name_en} archived.`);
        setPendingDelete(null);
      },
      onError: error => {
        toast.error(error instanceof Error ? error.message : 'Failed to archive client.');
      },
    });
  };

  const handleToggleStatus = (client: Client) => {
    toggleStatusMutation.mutate(client.id, {
      onSuccess: updated => {
        toast.success(`${updated.name_en} marked as ${updated.status}.`);
      },
      onError: error => {
        toast.error(error instanceof Error ? error.message : 'Failed to update status.');
      },
    });
  };

  const clients = data?.data ?? [];
  const totalPages = data?.meta?.last_page ?? 1;
  const total = data?.meta?.total ?? 0;

  return (
    <AdminLayout title="Clients">
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {isLoading ? 'Loading…' : `${total} ${total === 1 ? 'client' : 'clients'} total`}
          </p>
          <Button asChild>
            <Link to="/admin/clients/new">
              <Plus className="mr-2 h-4 w-4" />
              Add client
            </Link>
          </Button>
        </div>

        <Card>
          <CardContent className="grid gap-3 p-4 sm:grid-cols-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search name, contact, email…"
                value={searchInput}
                onChange={e => setSearchInput(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select
              value={status}
              onValueChange={value => {
                setStatus(value as ClientStatus | 'all');
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="space-y-3 p-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : isError ? (
              <div className="flex flex-col items-center gap-3 py-12 text-center">
                <p className="text-sm text-muted-foreground">Couldn't load clients.</p>
                <Button variant="outline" onClick={() => refetch()}>
                  Try again
                </Button>
              </div>
            ) : clients.length === 0 ? (
              <div className="flex flex-col items-center gap-4 py-12 text-center">
                <div className="rounded-full bg-muted p-4">
                  <Building2 className="h-8 w-8 text-muted-foreground" />
                </div>
                <div>
                  <h3 className="font-medium">No clients yet</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Add your first client to link it to a project.
                  </p>
                </div>
                <Button asChild>
                  <Link to="/admin/clients/new">
                    <Plus className="mr-2 h-4 w-4" />
                    Add first client
                  </Link>
                </Button>
              </div>
            ) : (
              <div className={cn('overflow-x-auto', isFetching && 'opacity-70 transition-opacity')}>
                {/*
                  Compact table theme — matches the SimpleReferenceCrud
                  pattern. Header row drops to 36px, body cells use
                  tight vertical padding, and the action column is a
                  fixed 88px so edit + delete sit side-by-side without
                  wrapping to a second line.
                */}
                <Table className="text-sm [&_th]:h-9 [&_th]:px-3 [&_th]:py-0 [&_td]:px-3 [&_td]:py-1.5">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Contact</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="w-[60px] text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {clients.map(client => (
                      <TableRow
                        key={client.id}
                        className="h-10 cursor-pointer"
                        onClick={() => navigate(area(`/clients/${client.id}`))}
                      >
                        <TableCell>
                          <div className="font-medium">{client.name_en}</div>
                          {client.name_ar && (
                            <div className="text-xs text-muted-foreground">{client.name_ar}</div>
                          )}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {client.type ?? '—'}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {client.contact_person && <div>{client.contact_person}</div>}
                          {client.email && <div>{client.email}</div>}
                          {client.phone && <div>{client.phone}</div>}
                          {!client.contact_person && !client.email && !client.phone && '—'}
                        </TableCell>
                        <TableCell>
                          <Badge variant={client.status === 'active' ? 'default' : 'secondary'}>
                            {client.status}
                          </Badge>
                        </TableCell>
                        <TableCell
                          className="w-[60px]"
                          onClick={e => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-end">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7"
                                  aria-label="Open row actions"
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem asChild>
                                  <Link to={`/admin/clients/${client.id}`}>
                                    <Eye className="mr-2 h-4 w-4" />
                                    View
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild>
                                  <Link to={`/admin/clients/${client.id}/edit`}>
                                    <Pencil className="mr-2 h-4 w-4" />
                                    Edit
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleToggleStatus(client)}>
                                  <PowerOff className="mr-2 h-4 w-4" />
                                  {client.status === 'active' ? 'Deactivate' : 'Reactivate'}
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() => setPendingDelete(client)}
                                  className="text-destructive focus:text-destructive"
                                >
                                  <Trash2 className="mr-2 h-4 w-4" />
                                  Archive
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                <DataTablePagination
                  page={page}
                  perPage={perPage}
                  total={total}
                  totalPages={totalPages}
                  onPageChange={setPage}
                  onPerPageChange={setPerPage}
                  itemLabel={{ singular: 'client', plural: 'clients' }}
                  disabled={isFetching}
                />
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <AlertDialog
        open={pendingDelete !== null}
        dismissible={!deleteMutation.isPending}
        onOpenChange={o => !o && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive client?</AlertDialogTitle>
            <AlertDialogDescription>
              This will soft-delete <strong>{pendingDelete?.name_en}</strong>. Projects that
              reference this client keep their link intact — the client just disappears from
              the active picker.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? 'Archiving…' : 'Archive client'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
