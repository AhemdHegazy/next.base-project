<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Give every pre-existing task a sane starting point on the RACI chain.
 *
 * Deliberately written against the query builder rather than the Eloquent
 * models: a data migration must keep producing the same result years from
 * now, even after Task/TaskAssignment have been refactored underneath it.
 *
 * Three rules that matter:
 *  - Soft-deleted tasks are included. One that gets restored later must not
 *    come back in a broken half-state.
 *  - A task already sitting in a terminal status is marked finished, not
 *    resurrected into somebody's ToDo.
 *  - `task_status_id` is never rewritten. A task parked in "In Progress"
 *    stays there; it only gains a chain pointer.
 *
 * No notifications are sent — this runs at deploy time and would otherwise
 * fan out hundreds of "you have a new task" rows.
 */
return new class extends Migration
{
    /** Canonical hand-off order. Kept literal so a later enum edit can't rewrite history. */
    private const CHAIN = ['responsible', 'accountable', 'consulted', 'informed'];

    public function up(): void
    {
        $terminalStatusIds = DB::table('task_statuses')
            ->where('is_terminal', true)
            ->pluck('id')
            ->all();

        DB::table('tasks')
            ->select('id', 'task_status_id', 'updated_at')
            ->orderBy('id')
            ->chunkById(200, function ($tasks) use ($terminalStatusIds): void {
                $taskIds = collect($tasks)->pluck('id')->all();

                $assignmentsByTask = DB::table('task_assignments')
                    ->whereIn('task_id', $taskIds)
                    ->get(['id', 'task_id', 'raci_role'])
                    ->groupBy('task_id');

                foreach ($tasks as $task) {
                    $assignments = $assignmentsByTask->get($task->id);

                    // No RACI at all: the task is chain-inert and keeps
                    // behaving exactly as it did before this feature.
                    if ($assignments === null || $assignments->isEmpty()) {
                        continue;
                    }

                    $populated = array_values(array_filter(
                        self::CHAIN,
                        fn (string $role) => $assignments->contains('raci_role', $role),
                    ));

                    if ($populated === []) {
                        continue;
                    }

                    $isDone = in_array($task->task_status_id, $terminalStatusIds, true);

                    if ($isDone) {
                        DB::table('task_assignments')
                            ->whereIn('id', $assignments->pluck('id')->all())
                            ->update(['completed_at' => $task->updated_at]);

                        DB::table('tasks')->where('id', $task->id)->update([
                            'current_raci_role'  => null,
                            'chain_completed_at' => $task->updated_at,
                        ]);

                        continue;
                    }

                    DB::table('tasks')->where('id', $task->id)->update([
                        'current_raci_role'  => $populated[0],
                        'chain_completed_at' => null,
                    ]);
                }
            });
    }

    public function down(): void
    {
        // No-op: the columns this migration populates are dropped wholesale
        // by the schema migrations that created them.
    }
};
