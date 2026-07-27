import { useState } from 'react';
import { DragDropContext, Droppable, Draggable, type DropResult } from '@hello-pangea/dnd';
import { GripVertical, Plus, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import {
  useProjectStatuses,
  useCreateProjectStatus,
  useUpdateProjectStatus,
  useDeleteProjectStatus,
  useReorderProjectStatuses,
} from '@/hooks/useProjectStatuses';
import type { ProjectStatus } from '@/types/project';

interface StatusFormState {
  name: string;
  color: string;
  is_default: boolean;
  is_terminal: boolean;
}

const EMPTY_FORM: StatusFormState = { name: '', color: '#6b7280', is_default: false, is_terminal: false };

export default function ProjectStatusesPage() {
  const { data: statuses, isLoading } = useProjectStatuses();
  const createMutation  = useCreateProjectStatus();
  const updateMutation  = useUpdateProjectStatus();
  const deleteMutation  = useDeleteProjectStatus();
  const reorderMutation = useReorderProjectStatuses();

  const [formOpen, setFormOpen]   = useState(false);
  const [editTarget, setEditTarget] = useState<ProjectStatus | null>(null);
  const [formState, setFormState] = useState<StatusFormState>(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<ProjectStatus | null>(null);

  function openCreate() {
    setEditTarget(null);
    setFormState(EMPTY_FORM);
    setFormOpen(true);
  }

  function openEdit(status: ProjectStatus) {
    setEditTarget(status);
    setFormState({
      name: status.name,
      color: status.color,
      is_default: status.is_default,
      is_terminal: status.is_terminal,
    });
    setFormOpen(true);
  }

  async function handleSave() {
    try {
      if (editTarget) {
        await updateMutation.mutateAsync({ id: editTarget.id, payload: formState });
        toast.success('Status updated');
      } else {
        await createMutation.mutateAsync(formState);
        toast.success('Status created');
      }
      setFormOpen(false);
    } catch {
      toast.error('Failed to save status');
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
      toast.success('Status deleted');
      setDeleteTarget(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete status';
      toast.error(msg);
    }
  }

  async function onDragEnd(result: DropResult) {
    if (!result.destination || !statuses) return;
    const ordered = Array.from(statuses);
    const [moved] = ordered.splice(result.source.index, 1);
    ordered.splice(result.destination.index, 0, moved);
    try {
      await reorderMutation.mutateAsync(ordered.map((s) => s.id));
    } catch {
      toast.error('Failed to reorder statuses');
    }
  }

  return (
    <AdminLayout title="Project Statuses">
      <div className="max-w-2xl space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Drag to reorder. These statuses appear when creating or changing a project's status.
          </p>
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4 mr-1.5" />
            New Status
          </Button>
        </div>

        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-14 rounded-lg" />
            ))}
          </div>
        ) : (statuses?.length ?? 0) === 0 ? (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            No project statuses yet. Create one to get started.
          </div>
        ) : (
          <DragDropContext onDragEnd={onDragEnd}>
            <Droppable droppableId="statuses">
              {(provided) => (
                <ul
                  ref={provided.innerRef}
                  {...provided.droppableProps}
                  className="space-y-2"
                >
                  {(statuses ?? []).map((status, index) => (
                    <Draggable key={status.id} draggableId={status.id} index={index}>
                      {(dragProvided, dragSnapshot) => (
                        <li
                          ref={dragProvided.innerRef}
                          {...dragProvided.draggableProps}
                          className={`flex items-center gap-3 rounded-lg border p-3 bg-background ${
                            dragSnapshot.isDragging ? 'shadow-lg' : ''
                          }`}
                        >
                          <span {...dragProvided.dragHandleProps} className="text-muted-foreground cursor-grab">
                            <GripVertical className="h-4 w-4" />
                          </span>
                          <span
                            className="h-4 w-4 rounded-full flex-shrink-0 border"
                            style={{ backgroundColor: status.color }}
                          />
                          <span className="flex-1 text-sm font-medium">{status.name}</span>
                          {status.is_default && (
                            <span className="text-xs text-muted-foreground bg-muted rounded px-1.5 py-0.5">default</span>
                          )}
                          {status.is_terminal && (
                            <span className="text-xs text-muted-foreground bg-muted rounded px-1.5 py-0.5">terminal</span>
                          )}
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(status)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            onClick={() => setDeleteTarget(status)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </li>
                      )}
                    </Draggable>
                  ))}
                  {provided.placeholder}
                </ul>
              )}
            </Droppable>
          </DragDropContext>
        )}
      </div>

      {/* Create / Edit dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{editTarget ? 'Edit Status' : 'New Status'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input
                value={formState.name}
                onChange={(e) => setFormState((p) => ({ ...p, name: e.target.value }))}
                placeholder="Status name..."
              />
            </div>
            <div className="space-y-1.5">
              <Label>Color</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={formState.color}
                  onChange={(e) => setFormState((p) => ({ ...p, color: e.target.value }))}
                  className="h-9 w-12 rounded border cursor-pointer p-0.5"
                />
                <Input
                  value={formState.color}
                  onChange={(e) => setFormState((p) => ({ ...p, color: e.target.value }))}
                  placeholder="#6b7280"
                  className="font-mono text-sm"
                />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <Label>Default status</Label>
              <Switch
                checked={formState.is_default}
                onCheckedChange={(v) => setFormState((p) => ({ ...p, is_default: v }))}
              />
            </div>
            <div className="flex items-center justify-between">
              <Label>Terminal (archived) status</Label>
              <Switch
                checked={formState.is_terminal}
                onCheckedChange={(v) => setFormState((p) => ({ ...p, is_terminal: v }))}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button
                onClick={handleSave}
                disabled={!formState.name.trim() || createMutation.isPending || updateMutation.isPending}
              >
                Save
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog
        open={!!deleteTarget}
        dismissible={!deleteMutation.isPending}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{deleteTarget?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              This status cannot be deleted if any projects are currently using it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
