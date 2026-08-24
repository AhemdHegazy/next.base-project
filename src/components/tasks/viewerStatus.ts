import type { Task, TaskStatus } from '@/types/task';

/**
 * Per-viewer status accessors.
 *
 * A task has one real status (`task_status_id`) and, for a viewer who holds a
 * RACI role on it, a *viewer* status. The two differ in exactly one case: once
 * your own stage is signed off the task reads as Completed to you, while it
 * really sits in the next holder's To Do. That is the whole "Completed for the
 * Responsible, To Do for the Accountable" behaviour.
 *
 * Both helpers fall back to the real status, so a cached payload from before
 * this shipped renders exactly as it used to — no flash of wrong data.
 *
 * Use these ONLY for rendering inside the tasks module. Filtering, dashboards,
 * reports and the status-requirement checks all stay on the real status: making
 * "status" mean two things everywhere is how this feature would get unusable.
 */
export function viewerStatusId(task: Pick<Task, 'viewer_status_id' | 'task_status_id'>): string {
  return task.viewer_status_id ?? task.task_status_id;
}

export function viewerStatus(
  task: Pick<Task, 'viewer_status' | 'status'>,
): TaskStatus | null | undefined {
  return task.viewer_status ?? task.status;
}

/** Short chip copy for the viewer's position in the chain, or null. */
export function stageChipLabel(task: Pick<Task, 'my_stage_state' | 'current_raci_role'>): string | null {
  switch (task.my_stage_state) {
    case 'active':
      return 'Your turn';
    case 'completed':
      return "You're done";
    case 'pending':
      return 'Upcoming';
    default:
      return null;
  }
}

/**
 * "Waiting on N other assignee(s)" when the viewer has signed off but the
 * stage has not cleared yet. Null when there is nothing to wait on.
 */
export function waitingOnOthers(
  task: Pick<Task, 'stage_progress' | 'my_stage_state'>,
): number | null {
  const progress = task.stage_progress;
  if (!progress || task.my_stage_state !== 'completed') return null;

  const remaining = progress.total - progress.completed;
  return remaining > 0 ? remaining : null;
}
