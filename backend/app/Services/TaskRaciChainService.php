<?php

namespace App\Services;

use App\Enums\TaskRaciRole;
use App\Models\Task;
use App\Models\TaskAssignment;
use App\Models\TaskStatus;
use App\Models\User;
use App\Notifications\TaskAssignedNotification;
use App\Notifications\TaskChainCompletedNotification;
use App\Notifications\TaskHandedOffNotification;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;

/**
 * The RACI chain: a task is worked sequentially, Responsible -> Accountable ->
 * Consulted -> Informed, skipping any role nobody is assigned to. Only the
 * holders of the *currently active* role are asked to act; when all of them
 * have finished, the task resets to the default ("To Do") status and moves to
 * the next populated role, who are notified. When the chain runs out, the task
 * genuinely completes and the admins plus the reporter are told.
 *
 * Two invariants worth stating up front:
 *
 *  - Completion is tracked per ASSIGNMENT, not per role. That is the only way
 *    to express "1 of the 2 Responsibles is done", which is the rule the
 *    customer asked for.
 *
 *  - `tasks.current_raci_role` is a cache, not the truth. Assignments are
 *    written in places that know nothing about the chain (DemoTasksSeeder,
 *    every test's `$task->assignments()->create(...)`, rows that predate the
 *    backfill), so `activeRole()` lazily falls back to `firstRole()` rather
 *    than trusting a null column. Read the chain through `activeRole()`,
 *    never off the column directly.
 *
 * Every read works on the already-loaded `assignments` collection so the list
 * endpoint does not go N+1 across 100 kanban cards; every mutation is meant to
 * run inside TaskService's DB::transaction, and every notification it sends is
 * deferred to DB::afterCommit so a rollback cannot leave orphaned bell rows.
 */
class TaskRaciChainService
{
    /** Resolved once per request - TaskResource asks for these on every row. */
    private ?TaskStatus $handoffStatus = null;

    private ?TaskStatus $terminalStatus = null;

    private bool $statusesResolved = false;

    /** Set false by reconcileQuietly() so seeders and backfills stay silent. */
    private bool $notificationsEnabled = true;

    // ----------------------------------------------------------------- reads

    /**
     * Roles with at least one assignment, in chain order.
     *
     * @return list<TaskRaciRole>
     */
    public function populatedRoles(Task $task): array
    {
        $assignments = $this->assignments($task);

        return array_values(array_filter(
            TaskRaciRole::chain(),
            fn (TaskRaciRole $role) => $assignments->contains(
                fn (TaskAssignment $a) => $a->raci_role === $role,
            ),
        ));
    }

    public function firstRole(Task $task): ?TaskRaciRole
    {
        return $this->populatedRoles($task)[0] ?? null;
    }

    public function lastRole(Task $task): ?TaskRaciRole
    {
        $roles = $this->populatedRoles($task);

        return $roles === [] ? null : $roles[count($roles) - 1];
    }

    /** The next populated role after `$after`, skipping empty ones. */
    public function nextRole(Task $task, ?TaskRaciRole $after): ?TaskRaciRole
    {
        if ($after === null) {
            return $this->firstRole($task);
        }

        foreach ($this->populatedRoles($task) as $role) {
            if ($role->chainIndex() > $after->chainIndex()) {
                return $role;
            }
        }

        return null;
    }

    /**
     * THE accessor. Null means the chain is inert (no assignments) or finished
     * - `Task::chainIsFinished()` tells those two apart.
     */
    public function activeRole(Task $task): ?TaskRaciRole
    {
        if ($task->chainIsFinished()) {
            return null;
        }

        $stored = $task->current_raci_role;

        // Trust the column only while it still points at a populated role; an
        // assignment edit can leave it dangling.
        if ($stored !== null && in_array($stored, $this->populatedRoles($task), true)) {
            return $stored;
        }

        return $this->firstRole($task);
    }

    /** The chain has already moved past `$role` on this task. */
    public function rolePassed(Task $task, TaskRaciRole $role): bool
    {
        if ($task->chainIsFinished()) {
            return true;
        }

        $active = $this->activeRole($task);

        return $active !== null && $role->chainIndex() < $active->chainIndex();
    }

    /** @return Collection<int, TaskAssignment> */
    public function holdersOf(Task $task, TaskRaciRole $role): Collection
    {
        return $this->assignments($task)
            ->filter(fn (TaskAssignment $a) => $a->raci_role === $role)
            ->values();
    }

    /**
     * Holders who can actually act: they have a linked, non-suspended user
     * account. A stage nobody can log in to would deadlock the chain, so these
     * are the only holders the chain ever waits on.
     *
     * @return Collection<int, TaskAssignment>
     */
    public function notifiableHoldersOf(Task $task, TaskRaciRole $role): Collection
    {
        return $this->holdersOf($task, $role)
            ->filter(function (TaskAssignment $a): bool {
                $user = $a->employee?->user;

                return $user !== null && ! $user->isSuspended();
            })
            ->values();
    }

    public function isActiveHolder(Task $task, ?string $employeeId): bool
    {
        $active = $this->activeRole($task);

        if ($active === null || $employeeId === null) {
            return false;
        }

        return $this->holdersOf($task, $active)
            ->contains(fn (TaskAssignment $a) => $a->employee_id === $employeeId);
    }

    /** Every holder of the active stage who can act has finished. */
    public function stageComplete(Task $task): bool
    {
        $active = $this->activeRole($task);

        if ($active === null) {
            return false;
        }

        $waitingOn = $this->notifiableHoldersOf($task, $active);

        // A stage whose only holders have no login cannot be waited on.
        if ($waitingOn->isEmpty()) {
            return true;
        }

        return $waitingOn->every(fn (TaskAssignment $a) => $a->isComplete());
    }

    /**
     * "1 of 2 complete" for the active stage, or null when there is no chain.
     *
     * @return array{completed: int, total: int}|null
     */
    public function stageProgress(Task $task): ?array
    {
        $active = $this->activeRole($task);

        if ($active === null) {
            return null;
        }

        $holders = $this->notifiableHoldersOf($task, $active);

        return [
            'completed' => $holders->filter(fn (TaskAssignment $a) => $a->isComplete())->count(),
            'total'     => $holders->count(),
        ];
    }

    /**
     * Where a given viewer sits relative to the active stage. Null means they
     * hold no RACI role on this task (an admin, the PM, a bare reporter).
     *
     * The dual-role case falls out correctly: someone who is both Responsible
     * and Consulted reads 'pending' while Accountable is active, because their
     * Consulted stage is still ahead of the task.
     */
    public function stageStateFor(Task $task, ?string $employeeId): ?string
    {
        $roles = $this->heldRoles($task, $employeeId);

        if ($roles === []) {
            return null;
        }

        if ($task->chainIsFinished()) {
            return 'completed';
        }

        $active = $this->activeRole($task);

        if ($active === null) {
            return 'pending';
        }

        // Do they still have a stage ahead of the live one? Someone holding
        // both Responsible and Consulted is not "done" the moment Responsible
        // clears — their Consulted turn is still coming.
        $hasWorkAhead = array_filter(
            $roles,
            fn (TaskRaciRole $r) => $r->chainIndex() > $active->chainIndex(),
        ) !== [];

        if (in_array($active, $roles, true)) {
            $mine = $this->assignments($task)->filter(
                fn (TaskAssignment $a) => $a->employee_id === $employeeId && $a->raci_role === $active,
            );

            // Still my move.
            if (! $mine->every(fn (TaskAssignment $a) => $a->isComplete())) {
                return 'active';
            }

            // My part of the live stage is signed off but the stage itself is
            // still open, waiting on a co-holder. From here the task reads as
            // Completed to me even though it has not moved on yet — which is
            // exactly what stops the board snapping my card back into To Do.
        }

        return $hasWorkAhead ? 'pending' : 'completed';
    }

    /**
     * The viewer's RACI roles on this task, in chain order.
     *
     * @return list<string>
     */
    public function rolesFor(Task $task, ?string $employeeId): array
    {
        return array_map(
            fn (TaskRaciRole $r) => $r->value,
            $this->heldRoles($task, $employeeId),
        );
    }

    /**
     * The status to show a given viewer. Differs from the task's real status
     * in exactly one case: a viewer whose own stage is done sees "Completed"
     * while the task is really sitting in the next holder's To Do. That single
     * branch is the whole "Completed for the Responsible, To Do for the
     * Accountable" requirement.
     */
    public function viewerStatusFor(Task $task, ?string $employeeId): ?TaskStatus
    {
        if (! $task->chainIsFinished() && $this->stageStateFor($task, $employeeId) === 'completed') {
            return $this->terminalStatus() ?? $task->status;
        }

        return $task->status;
    }

    // ------------------------------------------------------------- mutations

    /**
     * Point a brand-new task at the first populated role and tell those
     * holders. A task with no RACI at all stays chain-inert and behaves
     * exactly as it did before this feature existed.
     */
    public function start(Task $task, ?User $actor = null): void
    {
        $first = $this->firstRole($task);

        $task->forceFill([
            'current_raci_role'  => $first,
            'chain_completed_at' => null,
        ])->save();

        if ($first === null) {
            return;
        }

        $this->notifyHolders(
            $this->notifiableHoldersOf($task, $first),
            new TaskAssignedNotification($task, $first),
            $actor,
        );
    }

    /**
     * A holder moved the task to a terminal status: "my part is done".
     *
     * Only advances once EVERY notifiable holder of the active stage has said
     * so - a partial completion deliberately leaves `task_status_id` untouched
     * so the co-holders still see the task in their To Do.
     */
    public function completeStage(Task $task, TaskStatus $target, User $actor): void
    {
        $active = $this->activeRole($task);

        if ($active === null) {
            return;
        }

        $employeeId = $actor->employee?->id;
        $own        = $this->holdersOf($task, $active)
            ->filter(fn (TaskAssignment $a) => $a->employee_id === $employeeId);

        // A holder stamps only their own rows, and only the ones for the role
        // that is actually active - someone holding both R and C must not
        // close their Consulted stage while Responsible is the live one.
        // An admin or PM who holds nothing here force-closes the whole stage
        // instead of having to impersonate each holder in turn.
        $this->stamp($own->isNotEmpty() ? $own : $this->holdersOf($task, $active), $actor);

        if (! $this->stageComplete($task)) {
            return;
        }

        $this->advance($task, $target, $actor);
    }

    /**
     * A non-terminal status was chosen: nobody is finishing anything, so undo
     * the relevant completion stamps.
     *
     * The chain is never rewound to an EARLIER role - reopening at the stage
     * you are already on is the only supported direction in v1.
     */
    public function reopenStage(Task $task, User $actor): void
    {
        if ($task->chainIsFinished()) {
            $last = $this->lastRole($task);

            $task->forceFill([
                'current_raci_role'  => $last,
                'chain_completed_at' => null,
            ])->save();

            if ($last !== null) {
                $this->unstamp($this->holdersOf($task, $last));
            }

            return;
        }

        $active = $this->activeRole($task);

        if ($active === null) {
            return;
        }

        $employeeId = $actor->employee?->id;
        $own        = $this->holdersOf($task, $active)
            ->filter(fn (TaskAssignment $a) => $a->employee_id === $employeeId);

        $this->unstamp($own->isNotEmpty() ? $own : $this->holdersOf($task, $active));
    }

    /**
     * Re-derive chain state after the RACI assignments changed, and notify
     * anyone newly dropped into the active stage.
     *
     * @param  array{added?: list<TaskAssignment>, removed?: list<TaskAssignment>}  $diff
     */
    public function reconcile(Task $task, array $diff, ?User $actor = null): void
    {
        $task->load('assignments.employee.user');

        $populated = $this->populatedRoles($task);

        // All RACI removed - the task falls back to chain-inert.
        if ($populated === []) {
            $task->forceFill(['current_raci_role' => null])->save();

            return;
        }

        // First assignments this task has ever had: start the chain properly.
        if ($task->current_raci_role === null && ! $task->chainIsFinished()) {
            $this->start($task, $actor);

            return;
        }

        if ($task->chainIsFinished()) {
            return;
        }

        $stored = $task->current_raci_role;

        // The stored role lost all of its holders. Slide forward to the next
        // populated role; failing that, fall back to the last populated role
        // that still has work outstanding. Never leave the task in limbo.
        if ($stored !== null && ! in_array($stored, $populated, true)) {
            $resolved = $this->nextRole($task, $stored) ?? $this->lastIncompleteRole($task);

            if ($resolved === null) {
                $this->finishChain($task, null, $actor);

                return;
            }

            $task->forceFill(['current_raci_role' => $resolved])->save();

            $this->notifyHolders(
                $this->notifiableHoldersOf($task, $resolved),
                new TaskHandedOffNotification($task, $resolved, $stored),
                $actor,
            );

            return;
        }

        $active = $this->activeRole($task);

        if ($active === null) {
            return;
        }

        // Removing the last outstanding holder of the active stage completes
        // it by omission - advance rather than stalling forever.
        if ($this->stageComplete($task)) {
            $this->advance($task, null, $actor);

            return;
        }

        // Newly added holders of the ACTIVE role must act now, so tell them.
        // Additions to a later role stay silent: they get the hand-off
        // notification when the task actually reaches them. Additions to an
        // already-passed role were born complete - see TaskService::syncAssignments.
        $addedIds = collect($diff['added'] ?? [])
            ->filter(fn (TaskAssignment $a) => $a->raci_role === $active)
            ->pluck('id')
            ->all();

        if ($addedIds === []) {
            return;
        }

        $this->notifyHolders(
            $this->notifiableHoldersOf($task, $active)
                ->filter(fn (TaskAssignment $a) => in_array($a->id, $addedIds, true)),
            new TaskAssignedNotification($task, $active),
            $actor,
        );
    }

    /** reconcile() with every notification suppressed - for seeders and backfills. */
    public function reconcileQuietly(Task $task): void
    {
        $this->notificationsEnabled = false;

        try {
            $this->reconcile($task, ['added' => [], 'removed' => []]);
        } finally {
            $this->notificationsEnabled = true;
        }
    }

    // ------------------------------------------------------------- internals

    /**
     * Hand the task to the next populated role, or finish the chain.
     *
     * `$target` is the terminal status the actor picked, when there was one;
     * it becomes the task's real status at chain end so a shop with several
     * terminal statuses ("Done", "Cancelled") keeps the one that was chosen.
     */
    private function advance(Task $task, ?TaskStatus $target, ?User $actor): void
    {
        $from = $this->activeRole($task);
        $next = $this->nextRole($task, $from);

        // Walk past any stage whose holders cannot log in - waiting on them
        // would deadlock the task. Bounded by the chain length, so no loop.
        while ($next !== null && $this->notifiableHoldersOf($task, $next)->isEmpty()) {
            $this->stamp($this->holdersOf($task, $next), null);
            $next = $this->nextRole($task, $next);
        }

        if ($next === null) {
            $this->finishChain($task, $target, $actor, $from);

            return;
        }

        // The hand-off status is set server-side, deliberately bypassing
        // TaskStatusRequirementValidator: "To Do" is the least-demanding
        // status by construction, so it cannot fail a requirement the task
        // already satisfied. Don't "fix" this into a validated write.
        $handoff = $this->handoffStatus();

        $task->forceFill([
            'current_raci_role' => $next,
            'task_status_id'    => $handoff?->id ?? $task->task_status_id,
        ])->save();

        $this->notifyHolders(
            $this->notifiableHoldersOf($task, $next),
            new TaskHandedOffNotification($task, $next, $from),
            null,
        );
    }

    /**
     * Every populated role has signed off. Close the task for real and tell
     * the admins plus the reporter. Admins are informed only - they never
     * become holders.
     */
    private function finishChain(
        Task $task,
        ?TaskStatus $target,
        ?User $actor,
        ?TaskRaciRole $lastRole = null,
    ): void {
        // De-dup guard: the "task completed" notification fires exactly once
        // per completion, however many times we land here.
        if ($task->chainIsFinished()) {
            return;
        }

        $lastRole ??= $this->lastRole($task);

        $status = ($target !== null && $target->is_terminal) ? $target : $this->terminalStatus();

        $task->forceFill([
            'current_raci_role'  => null,
            'chain_completed_at' => now(),
            // Never allow task_status_id to go null, even in a shop with no
            // terminal status configured at all.
            'task_status_id'     => $status?->id ?? $task->task_status_id,
        ])->save();

        if ($actor === null) {
            return;
        }

        $recipients = User::query()
            ->where('role', 'admin')
            ->whereNull('suspended_at')
            ->get();

        if ($task->reporter !== null && ! $task->reporter->isSuspended()) {
            $recipients->push($task->reporter);
        }

        $recipients = $recipients
            ->unique('id')
            ->reject(fn (User $u) => $u->id === $actor->id)
            ->values();

        $this->dispatch($recipients, new TaskChainCompletedNotification($task, $actor, $lastRole));
    }

    /** The last populated role that still has an outstanding holder. */
    private function lastIncompleteRole(Task $task): ?TaskRaciRole
    {
        foreach (array_reverse($this->populatedRoles($task)) as $role) {
            $holders = $this->notifiableHoldersOf($task, $role);

            if ($holders->isNotEmpty() && ! $holders->every(fn (TaskAssignment $a) => $a->isComplete())) {
                return $role;
            }
        }

        return null;
    }

    /**
     * The viewer's held roles as enum cases, in chain order.
     *
     * @return list<TaskRaciRole>
     */
    private function heldRoles(Task $task, ?string $employeeId): array
    {
        if ($employeeId === null) {
            return [];
        }

        $held = $this->assignments($task)
            ->filter(fn (TaskAssignment $a) => $a->employee_id === $employeeId)
            ->map(fn (TaskAssignment $a) => $a->raci_role);

        return array_values(array_filter(
            TaskRaciRole::chain(),
            fn (TaskRaciRole $r) => $held->contains($r),
        ));
    }

    /** @param  Collection<int, TaskAssignment>  $assignments */
    private function stamp(Collection $assignments, ?User $actor): void
    {
        foreach ($assignments as $assignment) {
            // Never overwrite an existing stamp - completing twice (a retried
            // PATCH, a dual-role holder) must be a no-op, not a rewrite.
            if ($assignment->isComplete()) {
                continue;
            }

            $assignment->forceFill([
                'completed_at'         => now(),
                'completed_by_user_id' => $actor?->id,
            ])->save();
        }
    }

    /** @param  Collection<int, TaskAssignment>  $assignments */
    private function unstamp(Collection $assignments): void
    {
        foreach ($assignments as $assignment) {
            if (! $assignment->isComplete()) {
                continue;
            }

            $assignment->forceFill([
                'completed_at'         => null,
                'completed_by_user_id' => null,
            ])->save();
        }
    }

    /**
     * Resolve holder assignments to notifiable users and dispatch, skipping
     * the actor - nobody wants a bell for a task they just handed to themselves.
     *
     * @param  Collection<int, TaskAssignment>  $holders
     */
    private function notifyHolders(
        Collection $holders,
        \Illuminate\Notifications\Notification $notification,
        ?User $actor,
    ): void {
        $recipients = $holders
            ->map(fn (TaskAssignment $a) => $a->employee?->user)
            ->filter()
            ->reject(fn (User $u) => $actor !== null && $u->id === $actor->id)
            ->unique('id')
            ->values();

        $this->dispatch($recipients, $notification);
    }

    /**
     * Deferred to after-commit: every caller runs inside TaskService's
     * transaction, and a rollback must not leave bell rows for a state that
     * never existed.
     *
     * @param  Collection<int, User>  $recipients
     */
    private function dispatch(Collection $recipients, \Illuminate\Notifications\Notification $notification): void
    {
        if (! $this->notificationsEnabled || $recipients->isEmpty()) {
            return;
        }

        DB::afterCommit(fn () => Notification::send($recipients, $notification));
    }

    /**
     * The status a task returns to when it lands on the next role. Guards the
     * misconfiguration where the default status is also terminal, which would
     * otherwise complete the chain instantly on every hand-off.
     */
    public function handoffStatus(): ?TaskStatus
    {
        $this->resolveStatuses();

        return $this->handoffStatus;
    }

    public function terminalStatus(): ?TaskStatus
    {
        $this->resolveStatuses();

        return $this->terminalStatus;
    }

    private function resolveStatuses(): void
    {
        if ($this->statusesResolved) {
            return;
        }

        $this->statusesResolved = true;

        $this->handoffStatus = TaskStatus::query()
            ->where('is_default', true)
            ->where('is_terminal', false)
            ->first()
            ?? TaskStatus::query()->where('is_terminal', false)->ordered()->first();

        $this->terminalStatus = TaskStatus::query()->where('is_terminal', true)->ordered()->first();
    }

    /** @return Collection<int, TaskAssignment> */
    private function assignments(Task $task): Collection
    {
        if (! $task->relationLoaded('assignments')) {
            $task->load('assignments.employee.user');
        }

        return $task->assignments;
    }
}
