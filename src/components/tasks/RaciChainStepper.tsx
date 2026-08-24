import { Check, ChevronRight, Minus } from 'lucide-react';
import type { Task, TaskRaciRole } from '@/types/task';
import { RACI_ROLE_LABELS } from '@/types/task';
import { employeeDisplayName } from './raci';

const CHAIN: TaskRaciRole[] = ['responsible', 'accountable', 'consulted', 'informed'];

interface RaciChainStepperProps {
  task: Task;
}

/**
 * The task's journey through its RACI roles, left to right.
 *
 * Roles nobody holds are drawn struck through — they are genuinely skipped, so
 * an RAI task visibly jumps Consulted rather than looking broken. The active
 * stage is highlighted, stages behind it are ticked, and each individual
 * holder carries their own tick because a stage does not hand off until every
 * one of them has signed off.
 */
export function RaciChainStepper({ task }: RaciChainStepperProps) {
  const active = task.current_raci_role ?? null;
  const finished = Boolean(task.chain_completed_at);
  const assignments = task.assignments ?? [];

  const activeIndex = active ? CHAIN.indexOf(active) : -1;

  function holdersOf(role: TaskRaciRole) {
    return assignments.filter((a) => a.raci_role === role);
  }

  function stateOf(role: TaskRaciRole): 'empty' | 'done' | 'active' | 'upcoming' {
    if (holdersOf(role).length === 0) return 'empty';
    if (finished) return 'done';
    if (active === role) return 'active';
    return CHAIN.indexOf(role) < activeIndex ? 'done' : 'upcoming';
  }

  const populated = CHAIN.filter((role) => holdersOf(role).length > 0);

  if (populated.length === 0) {
    return (
      <p className="text-sm text-muted-foreground italic">
        No RACI assignments — this task does not follow a hand-off chain.
      </p>
    );
  }

  const progress = task.stage_progress;

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-1 overflow-x-auto pb-1">
        {CHAIN.map((role, i) => {
          const state = stateOf(role);
          const holders = holdersOf(role);

          return (
            <div key={role} className="flex items-start gap-1 flex-shrink-0">
              {i > 0 && (
                <ChevronRight
                  className="h-4 w-4 mt-1.5 text-muted-foreground/50 flex-shrink-0"
                  aria-hidden="true"
                />
              )}

              <div
                className={[
                  'rounded-md border px-2.5 py-1.5 min-w-[7.5rem]',
                  state === 'active'  ? 'border-primary bg-primary/5' : '',
                  state === 'done'    ? 'border-emerald-600/40 bg-emerald-600/5' : '',
                  state === 'empty'   ? 'border-dashed opacity-50' : '',
                  state === 'upcoming' ? 'border-border' : '',
                ].join(' ')}
              >
                <div className="flex items-center gap-1">
                  {state === 'done' && (
                    <Check className="h-3 w-3 text-emerald-600 flex-shrink-0" aria-hidden="true" />
                  )}
                  {state === 'empty' && (
                    <Minus className="h-3 w-3 text-muted-foreground flex-shrink-0" aria-hidden="true" />
                  )}
                  <span
                    className={[
                      'text-xs font-medium',
                      state === 'empty' ? 'line-through text-muted-foreground' : '',
                      state === 'active' ? 'text-primary' : '',
                    ].join(' ')}
                  >
                    {RACI_ROLE_LABELS[role]}
                  </span>
                </div>

                {state === 'empty' ? (
                  <p className="text-[11px] text-muted-foreground mt-0.5">Skipped</p>
                ) : (
                  <ul className="mt-1 space-y-0.5">
                    {holders.map((a) => (
                      <li key={a.id} className="flex items-center gap-1 text-[11px] text-muted-foreground">
                        {a.completed_at ? (
                          <Check className="h-2.5 w-2.5 text-emerald-600 flex-shrink-0" aria-hidden="true" />
                        ) : (
                          <span className="h-2.5 w-2.5 rounded-full border border-muted-foreground/40 flex-shrink-0" />
                        )}
                        <span className="truncate max-w-[6.5rem]">
                          {employeeDisplayName(a.employee)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {finished ? (
        <p className="text-xs text-emerald-700 dark:text-emerald-500">
          Every role has signed off — this task is complete.
        </p>
      ) : progress && progress.total > 1 ? (
        <p className="text-xs text-muted-foreground">
          {progress.completed} of {progress.total} complete on the current stage — the task
          moves on once everyone has finished.
        </p>
      ) : null}
    </div>
  );
}
