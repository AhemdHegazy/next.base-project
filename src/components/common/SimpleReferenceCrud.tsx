/**
 * Generic CRUD card for "simple reference tables" — entities that are
 * just a row in a dropdown elsewhere. Reused by the five Admin →
 * Settings pages: Services, Project Kinds, Departments, Positions,
 * Employee Types.
 *
 * The component is config-driven: you tell it which TanStack Query
 * mutation hooks to call, which columns to render, and which form
 * fields to show in the add/edit dialog.
 *
 * It uses `unknown`/`Record<string, unknown>` for the row/payload
 * types because every consuming entity has a slightly different
 * shape. The settings page wraps the component with a generic and
 * casts at the boundary — that's the only `any`-ish the project
 * tolerates because abstracting 5 nearly-identical CRUD pages over a
 * single component is worth the type laxity.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  GripVertical,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  UseMutationResult,
  UseQueryResult,
} from '@tanstack/react-query';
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { Textarea } from '@/components/ui/textarea';
import { LaravelApiError } from '@/integrations/laravel/client';
import { exportRowsToCsv, type CsvColumn } from '@/utils/csv';

// ----- Config shapes -----

type RefRow = Record<string, unknown> & { id: string };

type PaginatedListResponse<T> = {
  data: T[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
};

type ListHook = (params: {
  page?: number;
  per_page?: number;
}) => UseQueryResult<PaginatedListResponse<RefRow>>;

type CreateHook = () => UseMutationResult<unknown, unknown, Record<string, unknown>, unknown>;

type UpdateHook = () => UseMutationResult<
  unknown,
  unknown,
  { id: string; payload: Record<string, unknown> },
  unknown
>;

type DeleteHook = () => UseMutationResult<unknown, unknown, string, unknown>;

type ReorderHook = () => UseMutationResult<
  unknown,
  unknown,
  Array<{ id: string; sort_order: number }>,
  unknown
>;

export type RefColumn = {
  key: string;
  label: string;
  className?: string;
  render?: (value: unknown, row: RefRow) => React.ReactNode;
};

export type RefField =
  | { key: string; label: string; type: 'text'; placeholder?: string; required?: boolean; uppercase?: boolean; maxLength?: number; dir?: 'rtl' | 'ltr' }
  | { key: string; label: string; type: 'textarea'; placeholder?: string; required?: boolean; dir?: 'rtl' | 'ltr' }
  | { key: string; label: string; type: 'number'; required?: boolean; min?: number; max?: number }
  | { key: string; label: string; type: 'switch'; defaultValue?: boolean }
  | { key: string; label: string; type: 'select'; required?: boolean; options: Array<{ value: string; label: string }>; defaultValue?: string };

export interface SimpleReferenceCrudProps {
  /** Page title shown in the admin header. */
  pageTitle: string;
  /** Card title shown above the table. */
  cardTitle: string;
  cardDescription: string;
  itemLabel: { singular: string; plural: string };
  /** Columns rendered in the table. */
  columns: RefColumn[];
  /** Fields rendered in the add/edit dialog. */
  fields: RefField[];
  /** TanStack Query list hook (must accept `{ page, per_page }`). */
  useList: ListHook;
  useCreate: CreateHook;
  useUpdate: UpdateHook;
  useDelete: DeleteHook;
  /**
   * Optional reorder mutation hook. When provided, every row gets a
   * drag handle in a leftmost column and admins can rearrange the
   * order; on drop the new `sort_order` values are sent to the
   * backend in one request. Omit the prop to hide the drag UI.
   */
  useReorder?: ReorderHook;
  /** Function that extracts a label for the entity (used in toasts + delete dialog). */
  getName: (row: RefRow) => string;
  /**
   * Column keys the client-side search input matches against.
   * If omitted, search is hidden. Typical values: `['name']` for
   * Departments/Positions, `['name_en', 'name_ar']` for Services,
   * `['code', 'name']` for ProjectKinds / EmployeeTypes.
   */
  searchableKeys?: string[];
  /** Filename stem for CSV export. Defaults to `pageTitle`. */
  exportFilename?: string;
}

/**
 * Fallback hook used when the consumer doesn't pass a `useReorder`
 * prop. Returns a mutation-shaped object whose `mutate` / `mutateAsync`
 * are no-ops so the drag handlers still type-check — the actual drag
 * UI is hidden via `reorderEnabled` so this is never reached at runtime.
 *
 * We call this unconditionally in the component body to satisfy the
 * rules of hooks, without actually enabling reorder behaviour.
 */
function useNoopReorderMutation() {
  return {
    mutate: () => {},
    mutateAsync: async () => undefined,
    isPending: false,
    isError: false,
    isIdle: true,
    isSuccess: false,
    status: 'idle' as const,
    reset: () => {},
  } as unknown as UseMutationResult<
    unknown,
    unknown,
    Array<{ id: string; sort_order: number }>,
    unknown
  >;
}

/**
 * Render a full list-plus-dialog CRUD page for a simple reference
 * table. Handles pagination, create, edit, and delete.
 */
export function SimpleReferenceCrud({
  pageTitle,
  cardTitle,
  cardDescription,
  itemLabel,
  columns,
  fields,
  useList,
  useCreate,
  useUpdate,
  useDelete,
  useReorder,
  getName,
  searchableKeys,
  exportFilename,
}: SimpleReferenceCrudProps) {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RefRow | null>(null);
  const [pendingDelete, setPendingDelete] = useState<RefRow | null>(null);

  // Client-side search + active filter. The backend already supports
  // these via query params, but filtering locally against the current
  // page is instant and good enough for reference tables with <100
  // rows each.
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const { data, isFetching } = useList({ page, per_page: perPage });
  const createMutation = useCreate();
  const updateMutation = useUpdate();
  const deleteMutation = useDelete();

  // Reorder plumbing. Hook-like values must be called unconditionally
  // at the top level; we call the `useReorder` prop once per render
  // either to the real hook or to a no-op stub so the rules-of-hooks
  // invariant holds regardless of whether reorder is enabled.
  const reorderEnabled = Boolean(useReorder);
  const reorderMutation = (useReorder ?? (useNoopReorderMutation as ReorderHook))();

  // Local "optimistic" row ordering while a drag is in progress.
  // Falls back to the server's ordering when not dragging.
  const [localOrder, setLocalOrder] = useState<RefRow[] | null>(null);
  const draggedIdRef = useRef<string | null>(null);

  // Does any form field represent the is_active flag? Used to decide
  // whether to render the Active/Inactive filter.
  const hasActiveFlag = useMemo(
    () => fields.some(f => f.key === 'is_active' && f.type === 'switch'),
    [fields],
  );

  const serverRows = data?.data ?? [];

  // When `localOrder` is set (during / just after a drag) it overrides
  // the server's row order — the server refetches will eventually
  // reconcile it. When the server returns a fresh page the local
  // override is dropped so we don't hold a stale copy forever.
  useEffect(() => {
    setLocalOrder(null);
  }, [data]);

  const orderedServerRows = localOrder ?? serverRows;

  // Apply client-side search + active filter to the rows the server
  // returned for the current page.
  const rows = useMemo(() => {
    let out = orderedServerRows;

    if (searchTerm.trim() && searchableKeys && searchableKeys.length > 0) {
      const needle = searchTerm.trim().toLowerCase();
      out = out.filter(row =>
        searchableKeys.some(key => {
          const value = row[key];
          if (value === null || value === undefined) return false;
          return String(value).toLowerCase().includes(needle);
        }),
      );
    }

    if (hasActiveFlag && activeFilter !== 'all') {
      const want = activeFilter === 'active';
      out = out.filter(row => Boolean(row.is_active) === want);
    }

    return out;
  }, [orderedServerRows, searchTerm, searchableKeys, hasActiveFlag, activeFilter]);

  // ---------- Drag-and-drop handlers ----------
  // Native HTML5 DnD — no library. Reorder is disabled while search
  // or active filter is narrowing the list, because "drop row 3
  // below row 5" is meaningless when some rows are hidden.
  const reorderable =
    reorderEnabled &&
    !searchTerm.trim() &&
    activeFilter === 'all';

  const commitReorder = (nextRows: RefRow[]) => {
    // Optimistic local update so the row moves immediately.
    setLocalOrder(nextRows);

    // Send the new order to the backend. We set sort_order starting
    // at 1 and monotonically increasing so admins can visually trust
    // the numbers in the "Order" column after a drop.
    const items = nextRows.map((row, index) => ({
      id: row.id,
      sort_order: index + 1,
    }));
    reorderMutation.mutate(items, {
      onSuccess: () => {
        toast.success('Order updated.');
      },
      onError: error => {
        // Roll back on failure so the UI reflects the real state.
        setLocalOrder(null);
        toast.error(error instanceof Error ? error.message : 'Failed to save order.');
      },
    });
  };

  const handleDragStart = (event: React.DragEvent<HTMLTableRowElement>, row: RefRow) => {
    draggedIdRef.current = row.id;
    event.dataTransfer.effectAllowed = 'move';
    // Firefox requires data to be set for the drag to fire.
    event.dataTransfer.setData('text/plain', row.id);
  };

  const handleDragOver = (event: React.DragEvent<HTMLTableRowElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (event: React.DragEvent<HTMLTableRowElement>, targetRow: RefRow) => {
    event.preventDefault();
    const draggedId = draggedIdRef.current;
    draggedIdRef.current = null;
    if (!draggedId || draggedId === targetRow.id) return;

    const current = rows;
    const fromIndex = current.findIndex(r => r.id === draggedId);
    const toIndex = current.findIndex(r => r.id === targetRow.id);
    if (fromIndex === -1 || toIndex === -1) return;

    const next = [...current];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    commitReorder(next);
  };

  const handleDragEnd = () => {
    draggedIdRef.current = null;
  };

  const totalPages = data?.meta?.last_page ?? 1;
  const total = data?.meta?.total ?? 0;

  // Build a CSV from the columns + filtered rows.
  const handleExport = () => {
    if (rows.length === 0) {
      toast.info('Nothing to export on this page.');
      return;
    }
    const csvColumns: CsvColumn<RefRow>[] = columns.map(col => ({
      header: col.label,
      value: row => {
        const v = row[col.key];
        if (typeof v === 'boolean') return v ? 'Yes' : 'No';
        if (v === null || v === undefined) return '';
        return String(v);
      },
    }));
    exportRowsToCsv(
      exportFilename ?? pageTitle.toLowerCase().replace(/\s+/g, '-'),
      rows,
      csvColumns,
    );
    toast.success(`Exported ${rows.length} ${rows.length === 1 ? itemLabel.singular : itemLabel.plural}.`);
  };

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (row: RefRow) => {
    setEditing(row);
    setFormOpen(true);
  };

  const handleDelete = () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    deleteMutation.mutate(target.id, {
      onSuccess: () => {
        toast.success(`${getName(target)} deleted.`);
        setPendingDelete(null);
      },
      onError: error => {
        toast.error(error instanceof Error ? error.message : 'Failed to delete.');
      },
    });
  };

  return (
    <AdminLayout title={pageTitle}>
      <Card>
        <CardHeader className="flex flex-col gap-4 space-y-0 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <CardTitle className="text-base">{cardTitle}</CardTitle>
            <CardDescription>{cardDescription}</CardDescription>
          </div>
          <div className="flex flex-shrink-0 flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleExport}>
              <Download className="mr-2 h-4 w-4" />
              Export
            </Button>
            <Button onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" />
              Add
            </Button>
          </div>
        </CardHeader>

        {/* Search + filter bar */}
        {(searchableKeys || hasActiveFlag) && (
          <div className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center">
            {searchableKeys && searchableKeys.length > 0 && (
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder={`Search ${itemLabel.plural}…`}
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  className="h-9 pl-9"
                  aria-label={`Search ${itemLabel.plural}`}
                />
              </div>
            )}
            {hasActiveFlag && (
              <Select
                value={activeFilter}
                onValueChange={value => setActiveFilter(value as 'all' | 'active' | 'inactive')}
              >
                <SelectTrigger className="h-9 sm:w-[160px]" aria-label="Filter by active state">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="active">Active only</SelectItem>
                  <SelectItem value="inactive">Inactive only</SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>
        )}

        <CardContent className="p-0">
          {/*
            Compact table theme — overrides shadcn's default
            12-unit row height + 4-unit cell padding with tighter
            values, and fixes a `w-[88px]` action column so the
            edit/delete icon buttons sit side-by-side without
            wrapping to a second line.
          */}
          <Table className="text-sm [&_th]:h-9 [&_th]:px-3 [&_th]:py-0 [&_td]:px-3 [&_td]:py-1.5">
            <TableHeader>
              <TableRow>
                {reorderEnabled && (
                  <TableHead className="w-[32px] p-0" aria-label="Drag handle" />
                )}
                {columns.map(col => (
                  <TableHead key={col.key} className={col.className}>
                    {col.label}
                  </TableHead>
                ))}
                <TableHead className="w-[60px] text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!data &&
                Array.from({ length: 4 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={columns.length + 1 + (reorderEnabled ? 1 : 0)}>
                      <Skeleton className="h-5 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {rows.length === 0 && data && (
                <TableRow>
                  <TableCell
                    colSpan={columns.length + 1 + (reorderEnabled ? 1 : 0)}
                    className="py-8 text-center text-sm text-muted-foreground"
                  >
                    No {itemLabel.plural} yet.
                  </TableCell>
                </TableRow>
              )}
              {rows.map(row => (
                <TableRow
                  key={row.id}
                  className="h-10"
                  draggable={reorderable}
                  onDragStart={reorderable ? e => handleDragStart(e, row) : undefined}
                  onDragOver={reorderable ? handleDragOver : undefined}
                  onDrop={reorderable ? e => handleDrop(e, row) : undefined}
                  onDragEnd={reorderable ? handleDragEnd : undefined}
                >
                  {reorderEnabled && (
                    <TableCell className="w-[32px] p-0 text-center">
                      {reorderable ? (
                        <span
                          className="inline-flex cursor-grab items-center justify-center text-muted-foreground hover:text-foreground active:cursor-grabbing"
                          aria-label="Drag to reorder"
                          title="Drag to reorder"
                        >
                          <GripVertical className="h-4 w-4" />
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center justify-center text-muted-foreground/40"
                          title="Clear the search / filter to reorder"
                        >
                          <GripVertical className="h-4 w-4" />
                        </span>
                      )}
                    </TableCell>
                  )}
                  {columns.map(col => (
                    <TableCell key={col.key} className={col.className}>
                      {col.render
                        ? col.render(row[col.key], row)
                        : String(row[col.key] ?? '—')}
                    </TableCell>
                  ))}
                  <TableCell className="w-[60px]">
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
                          <DropdownMenuItem onClick={() => openEdit(row)}>
                            <Pencil className="mr-2 h-4 w-4" />
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => setPendingDelete(row)}
                            className="text-destructive focus:text-destructive"
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            Delete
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
            itemLabel={itemLabel}
            disabled={isFetching}
          />
        </CardContent>

        <EntryDialog
          open={formOpen}
          onOpenChange={setFormOpen}
          fields={fields}
          editing={editing}
          isSaving={createMutation.isPending || updateMutation.isPending}
          onSubmit={async values => {
            try {
              if (editing) {
                await updateMutation.mutateAsync({ id: editing.id, payload: values });
                toast.success(`${getName({ ...editing, ...values } as RefRow)} updated.`);
              } else {
                await createMutation.mutateAsync(values);
                toast.success(`Added.`);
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
        />

        <AlertDialog
          open={pendingDelete !== null}
          dismissible={!deleteMutation.isPending}
          onOpenChange={open => !open && setPendingDelete(null)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete {itemLabel.singular}?</AlertDialogTitle>
              <AlertDialogDescription>
                <strong>{pendingDelete ? getName(pendingDelete) : ''}</strong> will be
                removed. If anything references it the backend will refuse the delete.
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
    </AdminLayout>
  );
}

// ----------------------------------------------------------------
// Dialog — dynamic field rendering
// ----------------------------------------------------------------

function EntryDialog({
  open,
  onOpenChange,
  fields,
  editing,
  onSubmit,
  isSaving,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fields: RefField[];
  editing: RefRow | null;
  onSubmit: (values: Record<string, unknown>) => void | Promise<void>;
  isSaving: boolean;
}) {
  const [values, setValues] = useState<Record<string, unknown>>({});

  // Reset the internal form state every time the dialog opens.
  useEffect(() => {
    if (!open) return;
    const next: Record<string, unknown> = {};
    for (const field of fields) {
      if (editing && editing[field.key] !== undefined) {
        next[field.key] = editing[field.key];
      } else if (field.type === 'switch') {
        next[field.key] = field.defaultValue ?? true;
      } else if (field.type === 'select') {
        next[field.key] = field.defaultValue ?? field.options[0]?.value ?? '';
      } else if (field.type === 'number') {
        next[field.key] = 0;
      } else {
        next[field.key] = '';
      }
    }
    setValues(next);
  }, [open, editing, fields]);

  const setField = (key: string, value: unknown) => {
    setValues(prev => ({ ...prev, [key]: value }));
  };

  const canSubmit = fields.every(f => {
    if ((f.type === 'text' || f.type === 'textarea') && f.required) {
      const v = values[f.key];
      return typeof v === 'string' && v.trim().length > 0;
    }
    if (f.type === 'select' && f.required) {
      const v = values[f.key];
      return typeof v === 'string' && v.length > 0;
    }
    return true;
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit' : 'Add'}</DialogTitle>
          <DialogDescription>
            Fields marked <span className="text-destructive">*</span> are required.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {fields.map(field => {
            const value = values[field.key];

            if (field.type === 'switch') {
              return (
                <div key={field.key} className="flex items-center justify-between">
                  <Label className="text-xs font-medium">{field.label}</Label>
                  <Switch
                    checked={Boolean(value)}
                    onCheckedChange={checked => setField(field.key, checked)}
                  />
                </div>
              );
            }

            if (field.type === 'number') {
              return (
                <div key={field.key} className="space-y-1.5">
                  <Label className="text-xs font-medium">
                    {field.label}
                    {field.required && <span className="text-destructive"> *</span>}
                  </Label>
                  <Input
                    type="number"
                    min={field.min ?? 0}
                    max={field.max}
                    value={typeof value === 'number' ? value : 0}
                    onChange={e => setField(field.key, Number(e.target.value))}
                  />
                </div>
              );
            }

            if (field.type === 'select') {
              return (
                <div key={field.key} className="space-y-1.5">
                  <Label className="text-xs font-medium">
                    {field.label}
                    {field.required && <span className="text-destructive"> *</span>}
                  </Label>
                  <Select
                    value={typeof value === 'string' ? value : ''}
                    onValueChange={next => setField(field.key, next)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select…" />
                    </SelectTrigger>
                    <SelectContent>
                      {field.options.map(option => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              );
            }

            if (field.type === 'textarea') {
              return (
                <div key={field.key} className="space-y-1.5">
                  <Label className="text-xs font-medium">
                    {field.label}
                    {field.required && <span className="text-destructive"> *</span>}
                  </Label>
                  <Textarea
                    rows={3}
                    placeholder={field.placeholder}
                    value={typeof value === 'string' ? value : ''}
                    onChange={e => setField(field.key, e.target.value)}
                    dir={field.dir}
                  />
                </div>
              );
            }

            // Default: text
            return (
              <div key={field.key} className="space-y-1.5">
                <Label className="text-xs font-medium">
                  {field.label}
                  {field.required && <span className="text-destructive"> *</span>}
                </Label>
                <Input
                  placeholder={field.placeholder}
                  maxLength={field.maxLength}
                  value={typeof value === 'string' ? value : ''}
                  onChange={e =>
                    setField(
                      field.key,
                      field.uppercase ? e.target.value.toUpperCase() : e.target.value,
                    )
                  }
                  dir={field.dir}
                />
              </div>
            );
          })}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            disabled={isSaving || !canSubmit}
            onClick={() => {
              // Trim text fields, coerce numbers, serialize empty strings to null for optional text fields.
              const payload: Record<string, unknown> = {};
              for (const field of fields) {
                const v = values[field.key];
                if (field.type === 'switch') {
                  payload[field.key] = Boolean(v);
                } else if (field.type === 'number') {
                  payload[field.key] = typeof v === 'number' ? v : Number(v ?? 0);
                } else {
                  const str = typeof v === 'string' ? v.trim() : '';
                  payload[field.key] = field.required ? str : str === '' ? null : str;
                }
              }
              void onSubmit(payload);
            }}
          >
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {editing ? 'Save' : 'Add'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
