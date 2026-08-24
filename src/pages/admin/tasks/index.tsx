import { useEffect, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LayoutList, LayoutGrid, Kanban, Users, Plus } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { UserLayout } from '@/components/layout/UserLayout';
import { Button } from '@/components/ui/button';
import { TaskFilters } from '@/components/tasks/TaskFilters';
import { TasksTable } from './TasksTable';
import { TasksCards } from './TasksCards';
import { TasksBoard } from './TasksBoard';
import { TasksByEmployee } from './TasksByEmployee';
import { TaskDetail } from './TaskDetail';
import { TaskForm } from './TaskForm';
import { useAuth } from '@/contexts/AuthContext';
import type { TaskListParams, Task } from '@/types/task';

type ViewMode = 'table' | 'cards' | 'kanban' | 'by-employee';

/** Shared shape between AdminLayout and UserLayout. */
type LayoutComponent = ComponentType<{ children: ReactNode; title?: string }>;

/**
 * Shared tasks page body, used by both `/admin/tasks` (admin shell) and
 * `/tasks` (engineer shell). The `Layout` prop lets the route pick the
 * right wrapper — admins/managers keep their full sidebar, engineers see
 * the trimmed user sidebar — while the page, its filters, views and
 * per-record capability flags stay identical. Mirrors the
 * `MyProfileBase` pattern in `src/pages/MyProfile.tsx`.
 */
function TasksPageBase({ Layout }: { Layout: LayoutComponent }) {
  const { user } = useAuth();
  // Admin, manager and engineer may all create tasks; the API enforces
  // project scope (managed project / membership). Accountants cannot.
  const canCreate = !!user && ['admin', 'manager', 'user'].includes(user.role);

  const [viewMode, setViewMode]     = useState<ViewMode>('kanban');
  const [filters, setFilters]       = useState<TaskListParams>({});
  const [page, setPage]             = useState(1);
  const [perPage, setPerPage]       = useState(25);
  const [sort, setSort]             = useState('due_date');
  const [direction, setDirection]   = useState<'asc' | 'desc'>('asc');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  // Notifications deep-link here as /tasks?task=<id>, and comment/mention
  // notifications add &tab=comments&comment=<id> so the Sheet opens straight
  // on the conversation. Without this the param was navigated to and silently
  // ignored, so clicking a notification appeared to do nothing.
  const [searchParams, setSearchParams] = useSearchParams();
  const deepLinkedTaskId = searchParams.get('task');
  const deepLinkedTab    = searchParams.get('tab');
  const deepLinkedComment = searchParams.get('comment');

  useEffect(() => {
    if (deepLinkedTaskId) setSelectedTaskId(deepLinkedTaskId);
  }, [deepLinkedTaskId]);

  function closeDetail() {
    setSelectedTaskId(null);

    // Drop the deep-link params so re-opening the Sheet later doesn't snap
    // back to this task, and so Back doesn't re-trigger it.
    if (searchParams.has('task')) {
      const next = new URLSearchParams(searchParams);
      ['task', 'tab', 'comment'].forEach((key) => next.delete(key));
      setSearchParams(next, { replace: true });
    }
  }
  const [editTask, setEditTask]     = useState<Task | undefined>();
  const [formOpen, setFormOpen]     = useState(false);

  function handleFilterChange(partial: Partial<TaskListParams>) {
    setFilters((prev) => ({ ...prev, ...partial }));
    if (partial.page !== undefined) {
      setPage(partial.page);
    } else {
      setPage(1);
    }
  }

  function handleSortChange(newSort: string, newDirection: 'asc' | 'desc') {
    setSort(newSort);
    setDirection(newDirection);
    setPage(1);
  }

  function openEdit(task: Task) {
    setEditTask(task);
    setFormOpen(true);
  }

  function openNew() {
    setEditTask(undefined);
    setFormOpen(true);
  }

  const viewButtons: { mode: ViewMode; icon: React.ReactNode; label: string }[] = [
    { mode: 'table',       icon: <LayoutList className="h-4 w-4" />, label: 'Table' },
    { mode: 'cards',       icon: <LayoutGrid className="h-4 w-4" />, label: 'Cards' },
    { mode: 'kanban',      icon: <Kanban className="h-4 w-4" />,     label: 'Board' },
    // By-employee is a team-management view — admins and managers only.
    ...(user?.role !== 'user'
      ? [{ mode: 'by-employee' as const, icon: <Users className="h-4 w-4" />, label: 'By Employee' }]
      : []),
  ];

  return (
    <Layout title="Tasks">
      <div className="space-y-4">
        {/* Header — filters get full width; view controls stay on the right */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1">
            <TaskFilters filters={filters} onChange={handleFilterChange} />
          </div>

          <div className="flex shrink-0 items-center gap-2 self-end lg:self-start">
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
        </div>

        {/* Views */}
        {viewMode === 'table' && (
          <TasksTable
            filters={filters}
            page={page}
            perPage={perPage}
            sort={sort}
            direction={direction}
            onPageChange={setPage}
            onPerPageChange={(pp) => { setPerPage(pp); setPage(1); }}
            onSortChange={handleSortChange}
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
        {viewMode === 'by-employee' && (
          <TasksByEmployee filters={filters} onViewDetail={setSelectedTaskId} />
        )}
      </div>

      <TaskDetail
        taskId={selectedTaskId}
        onClose={closeDetail}
        initialTab={selectedTaskId === deepLinkedTaskId ? deepLinkedTab : null}
        highlightCommentId={selectedTaskId === deepLinkedTaskId ? deepLinkedComment : null}
      />

      <TaskForm
        open={formOpen}
        onOpenChange={setFormOpen}
        task={editTask}
      />
    </Layout>
  );
}

/** Admin/manager route (`/admin/tasks`) — full admin sidebar. */
export default function TasksPage() {
  return <TasksPageBase Layout={AdminLayout} />;
}

/** Engineer route (`/tasks`) — same page, trimmed engineer sidebar. */
export function UserTasksPage() {
  return <TasksPageBase Layout={UserLayout} />;
}
