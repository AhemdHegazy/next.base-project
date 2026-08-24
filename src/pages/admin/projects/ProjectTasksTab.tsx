import { useState } from 'react';
import { LayoutList, LayoutGrid, Kanban, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TasksTable } from '@/pages/admin/tasks/TasksTable';
import { TasksCards } from '@/pages/admin/tasks/TasksCards';
import { TasksBoard } from '@/pages/admin/tasks/TasksBoard';
import { TaskDetail } from '@/pages/admin/tasks/TaskDetail';
import { TaskForm } from '@/pages/admin/tasks/TaskForm';
import { useAuth } from '@/contexts/AuthContext';
import type { Task } from '@/types/task';

type ViewMode = 'table' | 'cards' | 'kanban';

interface ProjectTasksTabProps {
  projectId: string;
}

export function ProjectTasksTab({ projectId }: ProjectTasksTabProps) {
  const { user } = useAuth();
  // Admin, manager and engineer may all create tasks; the API enforces
  // project scope (managed project / membership). Accountants cannot.
  const canCreate = !!user && ['admin', 'manager', 'user'].includes(user.role);

  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [sort, setSort] = useState('due_date');
  const [direction, setDirection] = useState<'asc' | 'desc'>('asc');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [editTask, setEditTask] = useState<Task | undefined>();
  const [formOpen, setFormOpen] = useState(false);

  const filters = { project_id: projectId };

  const viewButtons: { mode: ViewMode; icon: React.ReactNode; label: string }[] = [
    { mode: 'table',  icon: <LayoutList className="h-4 w-4" />,  label: 'Table' },
    { mode: 'cards',  icon: <LayoutGrid className="h-4 w-4" />,  label: 'Cards' },
    { mode: 'kanban', icon: <Kanban className="h-4 w-4" />,      label: 'Board' },
  ];

  function openEdit(task: Task) {
    setEditTask(task);
    setFormOpen(true);
  }

  function openNew() {
    setEditTask(undefined);
    setFormOpen(true);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center rounded-md border p-0.5 gap-0.5">
          {viewButtons.map(({ mode, icon, label }) => (
            <Button
              key={mode}
              variant={viewMode === mode ? 'secondary' : 'ghost'}
              size="sm"
              className="h-7 px-2"
              onClick={() => setViewMode(mode)}
              title={label}
            >
              {icon}
            </Button>
          ))}
        </div>

        {canCreate && (
          <Button size="sm" onClick={openNew}>
            <Plus className="h-4 w-4 mr-1.5" />
            New Task
          </Button>
        )}
      </div>

      {viewMode === 'table' && (
        <TasksTable
          filters={filters}
          page={page}
          perPage={perPage}
          sort={sort}
          direction={direction}
          onPageChange={setPage}
          onPerPageChange={(pp) => { setPerPage(pp); setPage(1); }}
          onSortChange={(s, d) => { setSort(s); setDirection(d); setPage(1); }}
          onViewDetail={setSelectedTaskId}
          onEdit={openEdit}
        />
      )}
      {viewMode === 'cards' && (
        <TasksCards
          filters={filters}
          page={page}
          perPage={perPage}
          sort={sort}
          direction={direction}
          onPageChange={setPage}
          onPerPageChange={(pp) => { setPerPage(pp); setPage(1); }}
          onViewDetail={setSelectedTaskId}
        />
      )}
      {viewMode === 'kanban' && (
        <TasksBoard filters={filters} onViewDetail={setSelectedTaskId} />
      )}

      <TaskDetail taskId={selectedTaskId} onClose={() => setSelectedTaskId(null)} />

      <TaskForm
        open={formOpen}
        onOpenChange={setFormOpen}
        task={editTask}
        defaultProjectId={projectId}
        lockProject={true}
      />
    </div>
  );
}
