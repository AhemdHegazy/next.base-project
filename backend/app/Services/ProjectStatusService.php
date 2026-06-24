<?php

namespace App\Services;

use App\Models\Project;
use App\Models\ProjectStatus;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

class ProjectStatusService
{
    public function list(): Collection
    {
        return ProjectStatus::orderBy('order')->get();
    }

    public function create(array $data): ProjectStatus
    {
        return DB::transaction(function () use ($data): ProjectStatus {
            if (!empty($data['is_default'])) {
                ProjectStatus::where('is_default', true)->update(['is_default' => false]);
            }

            if (!isset($data['order'])) {
                $data['order'] = (ProjectStatus::max('order') ?? 0) + 1;
            }

            return ProjectStatus::create($data);
        });
    }

    public function update(ProjectStatus $status, array $data): ProjectStatus
    {
        return DB::transaction(function () use ($status, $data): ProjectStatus {
            if (!empty($data['is_default'])) {
                ProjectStatus::where('is_default', true)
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
                ProjectStatus::where('id', $id)->update(['order' => $position + 1]);
            }
        });
    }

    public function delete(ProjectStatus $status): void
    {
        if (Project::where('project_status_id', $status->id)->exists()) {
            throw new \RuntimeException('Cannot delete a status that is used by existing projects.');
        }

        $status->delete();
    }
}
