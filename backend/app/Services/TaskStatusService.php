<?php

namespace App\Services;

use App\Models\Task;
use App\Models\TaskStatus;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

class TaskStatusService
{
    public function list(): Collection
    {
        return TaskStatus::orderBy('order')->get();
    }

    public function create(array $data): TaskStatus
    {
        return DB::transaction(function () use ($data): TaskStatus {
            if (!empty($data['is_default'])) {
                TaskStatus::where('is_default', true)->update(['is_default' => false]);
            }

            if (!isset($data['order'])) {
                $data['order'] = (TaskStatus::max('order') ?? 0) + 1;
            }

            if (!array_key_exists('shows_overdue_badge', $data) || $data['shows_overdue_badge'] === null) {
                $data['shows_overdue_badge'] = true;
            }

            return TaskStatus::create($data);
        });
    }

    public function update(TaskStatus $status, array $data): TaskStatus
    {
        return DB::transaction(function () use ($status, $data): TaskStatus {
            if (!empty($data['is_default'])) {
                TaskStatus::where('is_default', true)
                    ->where('id', '!=', $status->id)
                    ->update(['is_default' => false]);
            }

            $status->update($data);

            return $status->fresh();
        });
    }

    public function reorder(array $orderedIds): void
    {
        DB::transaction(function () use ($orderedIds): void {
            foreach ($orderedIds as $position => $id) {
                TaskStatus::where('id', $id)->update(['order' => $position + 1]);
            }
        });
    }

    public function delete(TaskStatus $status): void
    {
        if (Task::where('task_status_id', $status->id)->exists()) {
            throw new \RuntimeException('Cannot delete a status that is used by existing tasks.');
        }

        $status->delete();
    }
}
