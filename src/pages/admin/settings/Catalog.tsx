/**
 * Admin → Settings → Catalog
 *
 * Combined inline CRUD for the project reference tables that don't
 * justify full list/form/detail pages:
 *   - Services catalog (/services API)
 *   - Project Kinds reference table (/project-kinds API)
 *
 * Both tabs follow the same pattern: paginated table + "Add" button
 * that opens a dialog + row actions (edit / delete). Admin-only.
 */

import { useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';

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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LaravelApiError } from '@/integrations/laravel/client';

import {
  useCreateService,
  useDeleteService,
  useServicesList,
  useUpdateService,
} from '@/hooks/useServices';
import {
  useCreateProjectKind,
  useDeleteProjectKind,
  useProjectKindsList,
  useUpdateProjectKind,
} from '@/hooks/useProjectKinds';
import type { Service } from '@/types/service';
import type { ProjectKind } from '@/types/projectKind';

export default function CatalogSettingsPage() {
  return (
    <AdminLayout title="Catalog">
      <Tabs defaultValue="services" className="space-y-6">
        <TabsList>
          <TabsTrigger value="services">Services</TabsTrigger>
          <TabsTrigger value="kinds">Project sectors</TabsTrigger>
        </TabsList>

        <TabsContent value="services">
          <ServicesTab />
        </TabsContent>

        <TabsContent value="kinds">
          <KindsTab />
        </TabsContent>
      </Tabs>
    </AdminLayout>
  );
}

// ----------------------------------------------------------------
// Services tab
// ----------------------------------------------------------------
function ServicesTab() {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Service | null>(null);

  const { data, isFetching } = useServicesList({ page, per_page: perPage });
  const createMutation = useCreateService();
  const updateMutation = useUpdateService();
  const deleteMutation = useDeleteService();

  const items = data?.data ?? [];
  const totalPages = data?.meta?.last_page ?? 1;
  const total = data?.meta?.total ?? 0;

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (service: Service) => {
    setEditing(service);
    setFormOpen(true);
  };

  const handleDelete = () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    deleteMutation.mutate(target.id, {
      onSuccess: () => {
        toast.success(`${target.name_en} deleted.`);
        setPendingDelete(null);
      },
      onError: error => {
        toast.error(error instanceof Error ? error.message : 'Failed to delete.');
      },
    });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="text-base">Services catalog</CardTitle>
          <CardDescription>
            The service vocabulary projects can choose from (Concrete Design,
            Steel Design, Technical Report, …). Changes are live immediately.
          </CardDescription>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Add service
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name (EN)</TableHead>
              <TableHead>Name (AR)</TableHead>
              <TableHead className="w-[80px]">Order</TableHead>
              <TableHead className="w-[100px]">Active</TableHead>
              <TableHead className="w-[100px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {!data &&
              Array.from({ length: 4 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={5}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ))}
            {items.length === 0 && data && (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                  No services yet.
                </TableCell>
              </TableRow>
            )}
            {items.map(item => (
              <TableRow key={item.id}>
                <TableCell className="font-medium">{item.name_en}</TableCell>
                <TableCell dir="rtl" className="text-muted-foreground">
                  {item.name_ar ?? '—'}
                </TableCell>
                <TableCell className="text-muted-foreground">{item.sort_order}</TableCell>
                <TableCell>
                  <Badge variant={item.is_active ? 'default' : 'secondary'}>
                    {item.is_active ? 'Active' : 'Inactive'}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <Button size="icon" variant="ghost" onClick={() => openEdit(item)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setPendingDelete(item)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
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
          itemLabel={{ singular: 'service', plural: 'services' }}
          disabled={isFetching}
        />
      </CardContent>

      <ServiceDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editing={editing}
        onSubmit={async values => {
          try {
            if (editing) {
              await updateMutation.mutateAsync({ id: editing.id, payload: values });
              toast.success(`${values.name_en} updated.`);
            } else {
              await createMutation.mutateAsync(values);
              toast.success(`${values.name_en} added.`);
            }
            setFormOpen(false);
          } catch (error) {
            if (error instanceof LaravelApiError && error.code === 'VALIDATION_ERROR') {
              const details = error.details as Record<string, string[]> | undefined;
              const first = details ? Object.values(details)[0]?.[0] : undefined;
              toast.error(first || error.message);
            } else {
              toast.error(error instanceof Error ? error.message : 'Failed.');
            }
          }
        }}
        isSaving={createMutation.isPending || updateMutation.isPending}
      />

      <AlertDialog
        open={pendingDelete !== null}
        dismissible={!deleteMutation.isPending}
        onOpenChange={o => !o && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete service?</AlertDialogTitle>
            <AlertDialogDescription>
              <strong>{pendingDelete?.name_en}</strong> will be removed from the catalog.
              Projects currently using it keep the reference intact.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? 'Deleting…' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function ServiceDialog({
  open,
  onOpenChange,
  editing,
  onSubmit,
  isSaving,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Service | null;
  onSubmit: (values: {
    name_en: string;
    name_ar: string | null;
    is_active: boolean;
    sort_order: number;
  }) => void | Promise<void>;
  isSaving: boolean;
}) {
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [sortOrder, setSortOrder] = useState(0);

  // Reset form every time the dialog opens with a different editing target.
  useState(() => {
    // noop — initial render
  });

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setNameEn(editing?.name_en ?? '');
      setNameAr(editing?.name_ar ?? '');
      setIsActive(editing?.is_active ?? true);
      setSortOrder(editing?.sort_order ?? 0);
    }
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit service' : 'Add service'}</DialogTitle>
          <DialogDescription>
            Name (EN) is required. The Arabic name, sort order, and active flag are
            all optional.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Name (English) *</Label>
            <Input value={nameEn} onChange={e => setNameEn(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Name (Arabic)</Label>
            <Input dir="rtl" value={nameAr} onChange={e => setNameAr(e.target.value)} />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-xs font-medium">Active</Label>
              <p className="text-xs text-muted-foreground">
                Inactive services are hidden from project dropdowns.
              </p>
            </div>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Sort order</Label>
            <Input
              type="number"
              min={0}
              value={sortOrder}
              onChange={e => setSortOrder(Number(e.target.value))}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            onClick={() =>
              onSubmit({
                name_en: nameEn.trim(),
                name_ar: nameAr.trim() || null,
                is_active: isActive,
                sort_order: sortOrder,
              })
            }
            disabled={isSaving || nameEn.trim().length === 0}
          >
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {editing ? 'Save' : 'Add'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ----------------------------------------------------------------
// Project Sectors tab
// ----------------------------------------------------------------
function KindsTab() {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectKind | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ProjectKind | null>(null);

  const { data, isFetching } = useProjectKindsList({ page, per_page: perPage });
  const createMutation = useCreateProjectKind();
  const updateMutation = useUpdateProjectKind();
  const deleteMutation = useDeleteProjectKind();

  const items = data?.data ?? [];
  const totalPages = data?.meta?.last_page ?? 1;
  const total = data?.meta?.total ?? 0;

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (k: ProjectKind) => {
    setEditing(k);
    setFormOpen(true);
  };

  const handleDelete = () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    deleteMutation.mutate(target.id, {
      onSuccess: () => {
        toast.success(`${target.name} deleted.`);
        setPendingDelete(null);
      },
      onError: error => {
        if (error instanceof LaravelApiError && error.code === 'PROJECT_KIND_IN_USE') {
          toast.error('This kind is assigned to projects — reassign them first.');
        } else {
          toast.error(error instanceof Error ? error.message : 'Failed.');
        }
      },
    });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="text-base">Project sectors</CardTitle>
          <CardDescription>
            The short label shown next to each project on timesheets and reports
            (C = Concrete, T = Technical). Add new sectors as your scope expands.
          </CardDescription>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Add sector
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[80px]">Code</TableHead>
              <TableHead>Name</TableHead>
              <TableHead className="w-[80px]">Order</TableHead>
              <TableHead className="w-[100px]">Active</TableHead>
              <TableHead className="w-[100px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {!data &&
              Array.from({ length: 4 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={5}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ))}
            {items.length === 0 && data && (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                  No project sectors yet.
                </TableCell>
              </TableRow>
            )}
            {items.map(item => (
              <TableRow key={item.id}>
                <TableCell className="font-mono font-medium">{item.code}</TableCell>
                <TableCell>{item.name}</TableCell>
                <TableCell className="text-muted-foreground">{item.sort_order}</TableCell>
                <TableCell>
                  <Badge variant={item.is_active ? 'default' : 'secondary'}>
                    {item.is_active ? 'Active' : 'Inactive'}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <Button size="icon" variant="ghost" onClick={() => openEdit(item)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setPendingDelete(item)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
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
          itemLabel={{ singular: 'sector', plural: 'sectors' }}
          disabled={isFetching}
        />
      </CardContent>

      <KindDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editing={editing}
        onSubmit={async values => {
          try {
            if (editing) {
              await updateMutation.mutateAsync({ id: editing.id, payload: values });
              toast.success(`${values.name} updated.`);
            } else {
              await createMutation.mutateAsync(values);
              toast.success(`${values.name} added.`);
            }
            setFormOpen(false);
          } catch (error) {
            if (error instanceof LaravelApiError && error.code === 'VALIDATION_ERROR') {
              const details = error.details as Record<string, string[]> | undefined;
              const first = details ? Object.values(details)[0]?.[0] : undefined;
              toast.error(first || error.message);
            } else {
              toast.error(error instanceof Error ? error.message : 'Failed.');
            }
          }
        }}
        isSaving={createMutation.isPending || updateMutation.isPending}
      />

      <AlertDialog
        open={pendingDelete !== null}
        dismissible={!deleteMutation.isPending}
        onOpenChange={o => !o && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete project sector?</AlertDialogTitle>
            <AlertDialogDescription>
              <strong>{pendingDelete?.name}</strong> will be removed. If any projects
              reference it the backend will refuse to delete it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? 'Deleting…' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function KindDialog({
  open,
  onOpenChange,
  editing,
  onSubmit,
  isSaving,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: ProjectKind | null;
  onSubmit: (values: {
    code: string;
    name: string;
    is_active: boolean;
    sort_order: number;
  }) => void | Promise<void>;
  isSaving: boolean;
}) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [sortOrder, setSortOrder] = useState(0);

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setCode(editing?.code ?? '');
      setName(editing?.name ?? '');
      setIsActive(editing?.is_active ?? true);
      setSortOrder(editing?.sort_order ?? 0);
    }
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit kind' : 'Add kind'}</DialogTitle>
          <DialogDescription>
            Code is a short uppercase identifier (e.g. C, T, ST). Name is the
            human-readable label.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Code *</Label>
            <Input
              value={code}
              onChange={e => setCode(e.target.value.toUpperCase())}
              maxLength={8}
              placeholder="C"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Name *</Label>
            <Input
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Concrete"
            />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-xs font-medium">Active</Label>
              <p className="text-xs text-muted-foreground">
                Inactive kinds are hidden from the project form.
              </p>
            </div>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Sort order</Label>
            <Input
              type="number"
              min={0}
              value={sortOrder}
              onChange={e => setSortOrder(Number(e.target.value))}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            onClick={() =>
              onSubmit({
                code: code.trim().toUpperCase(),
                name: name.trim(),
                is_active: isActive,
                sort_order: sortOrder,
              })
            }
            disabled={isSaving || code.trim().length === 0 || name.trim().length === 0}
          >
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {editing ? 'Save' : 'Add'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
