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
  useTaskStatuses,
  useCreateTaskStatus,
  useUpdateTaskStatus,
  useDeleteTaskStatus,
  useReorderTaskStatuses,
} from '@/hooks/useTaskStatuses';
import type { TaskStatus } from '@/types/task';

interface StatusFormState {
  name: string;
  color: string;
  is_default: boolean;
  is_terminal: boolean;
  shows_overdue_badge: boolean;
  requires_responsible: boolean;
  requires_accountable: boolean;
  requires_consulted: boolean;
  requires_informed: boolean;
  requires_due_date: boolean;
}

const EMPTY_FORM: StatusFormState = {
  name: '',
  color: '#6b7280',
  is_default: false,
  is_terminal: false,
  shows_overdue_badge: true,
  requires_responsible: true,
  requires_accountable: false,
  requires_consulted: false,
  requires_informed: false,
  requires_due_date: false,
};

const REQUIREMENT_SWITCHES: { key: keyof Pick<StatusFormState,
  'requires_responsible' | 'requires_accountable' | 'requires_consulted' | 'requires_informed' | 'requires_due_date'
>; label: string; hint: string }[] = [
  { key: 'requires_responsible', label: 'Responsible', hint: 'At least one R' },
  { key: 'requires_accountable', label: 'Accountable', hint: 'At least one A' },
  { key: 'requires_consulted', label: 'Consulted', hint: 'At least one C' },
  { key: 'requires_informed', label: 'Informed', hint: 'At least one I' },
  { key: 'requires_due_date', label: 'Due date', hint: 'Task must have a due date' },
];

export default function TaskStatusesPage() {
  const { data: statuses, isLoading } = useTaskStatuses();
  const createMutation  = useCreateTaskStatus();
  const updateMutation  = useUpdateTaskStatus();
  const deleteMutation  = useDeleteTaskStatus();
  const reorderMutation = useReorderTaskStatuses();

  const [formOpen, setFormOpen]   = useState(false);
  const [editTarget, setEditTarget] = useState<TaskStatus | null>(null);
  const [formState, setFormState] = useState<StatusFormState>(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<TaskStatus | null>(null);

  function openCreate() {
    setEditTarget(null);
    setFormState(EMPTY_FORM);
    setFormOpen(true);
  }

  function openEdit(status: TaskStatus) {
    setEditTarget(status);
    setFormState({
      name: status.name,
      color: status.color,
      is_default: status.is_default,
      is_terminal: status.is_terminal,
      shows_overdue_badge: status.shows_overdue_badge ?? !status.is_terminal,
      requires_responsible: status.requires_responsible,
      requires_accountable: status.requires_accountable,
      requires_consulted: status.requires_consulted,
      requires_informed: status.requires_informed,
      requires_due_date: status.requires_due_date,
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
    <AdminLayout title="Task Statuses">
      <div className="max-w-2xl space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Drag to reorder. These columns appear in the kanban board.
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
                          {status.shows_overdue_badge === false && (
                            <span className="text-xs text-muted-foreground bg-muted rounded px-1.5 py-0.5">no overdue</span>
                          )}
                          {status.requires_responsible && (
                            <span className="text-xs text-muted-foreground bg-muted rounded px-1.5 py-0.5">R</span>
                          )}
                          {status.requires_accountable && (
                            <span className="text-xs text-muted-foreground bg-muted rounded px-1.5 py-0.5">A</span>
                          )}
                          {status.requires_consulted && (
                            <span className="text-xs text-muted-foreground bg-muted rounded px-1.5 py-0.5">C</span>
                          )}
                          {status.requires_informed && (
                            <span className="text-xs text-muted-foreground bg-muted rounded px-1.5 py-0.5">I</span>
                          )}
                          {status.requires_due_date && (
                            <span className="text-xs text-muted-foreground bg-muted rounded px-1.5 py-0.5">Due</span>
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
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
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
              <Label>Terminal (final) status</Label>
              <Switch
                checked={formState.is_terminal}
                onCheckedChange={(v) => setFormState((p) => ({ ...p, is_terminal: v }))}
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <Label>View overdue badge when overdue</Label>
                <p className="text-xs text-muted-foreground">
                  Show Overdue / Today on tasks in this status when the due date is today or in the past.
                </p>
              </div>
              <Switch
                checked={formState.shows_overdue_badge}
                onCheckedChange={(v) => setFormState((p) => ({ ...p, shows_overdue_badge: v }))}
              />
            </div>
            <div className="space-y-2 rounded-md border p-3">
              <p className="text-sm font-medium">Required on this status</p>
              <p className="text-xs text-muted-foreground">
                A task cannot use this status until these fields are filled in.
              </p>
              {REQUIREMENT_SWITCHES.map(item => (
                <div key={item.key} className="flex items-center justify-between gap-3">
                  <div>
                    <Label>{item.label}</Label>
                    <p className="text-xs text-muted-foreground">{item.hint}</p>
                  </div>
                  <Switch
                    checked={formState[item.key]}
                    onCheckedChange={(v) => setFormState((p) => ({ ...p, [item.key]: v }))}
                  />
                </div>
              ))}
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
              This status cannot be deleted if any tasks are currently using it.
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
