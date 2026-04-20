<?php

namespace App\Http\Traits;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Shared bulk-reorder behaviour for reference-table controllers.
 *
 * Used by ServiceController, ProjectKindController, DepartmentController,
 * PositionController, and EmployeeTypeController. Each of them accepts
 * a POST `/<resource>/reorder` payload like:
 *
 *   {
 *     "items": [
 *       { "id": "uuid-1", "sort_order": 0 },
 *       { "id": "uuid-2", "sort_order": 1 },
 *       ...
 *     ]
 *   }
 *
 * and persists every row's `sort_order` inside a single transaction.
 *
 * Authorization: the caller must already have `update` on the model
 * class — the per-controller wrapper is responsible for firing
 * `$this->authorize('update', $model)` before delegating here.
 */
trait HandlesReorder
{
    /**
     * Persist a bulk reorder against the given model class.
     *
     * @param  class-string<Model>  $modelClass
     */
    protected function handleReorder(Request $request, string $modelClass): JsonResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*.id' => ['required', 'uuid'],
            'items.*.sort_order' => ['required', 'integer', 'min:0', 'max:65535'],
        ]);

        DB::transaction(function () use ($data, $modelClass): void {
            foreach ($data['items'] as $item) {
                $modelClass::query()
                    ->where('id', $item['id'])
                    ->update(['sort_order' => $item['sort_order']]);
            }
        });

        return $this->success(
            data: null,
            message: 'Order updated successfully.',
        );
    }
}
