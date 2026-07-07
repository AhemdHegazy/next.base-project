<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Spatie\Activitylog\Models\Activity;

class LogController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $perPage = min((int) ($request->per_page ?? 25), 100);

        $query = Activity::with('causer', 'subject')
            ->latest();

        if ($request->event) {
            $query->where('event', $request->event);
        }

        if ($request->subject_type) {
            $query->where('subject_type', 'like', "%{$request->subject_type}%");
        }

        if ($request->causer_id) {
            $query->where('causer_id', $request->causer_id)
                  ->where('causer_type', \App\Models\User::class);
        }

        if ($request->date_from) {
            $query->whereDate('created_at', '>=', $request->date_from);
        }

        if ($request->date_to) {
            $query->whereDate('created_at', '<=', $request->date_to);
        }

        $logs = $query->paginate($perPage);

        $items = $logs->map(function (Activity $log) {
            $subjectClass = $log->subject_type
                ? class_basename($log->subject_type)
                : null;

            return [
                'id'           => $log->id,
                'event'        => $log->event,
                'description'  => $log->description,
                'subject_type' => $subjectClass,
                'subject_id'   => $log->subject_id,
                'subject'      => $log->subject ? [
                    'id'      => $log->subject->id,
                    'display' => $log->subject->name ?? $log->subject->name_ar ?? $log->subject_id,
                ] : null,
                'causer'       => $log->causer ? [
                    'id'   => $log->causer->id,
                    'name' => $log->causer->name,
                    'role' => $log->causer->role,
                ] : null,
                'properties'   => $log->properties,
                'created_at'   => $log->created_at,
            ];
        });

        return response()->json([
            'success' => true,
            'data'    => [
                'data' => $items,
                'meta' => [
                    'current_page' => $logs->currentPage(),
                    'per_page'     => $logs->perPage(),
                    'total'        => $logs->total(),
                    'last_page'    => $logs->lastPage(),
                ],
            ],
        ]);
    }

    public function bulkDestroy(Request $request): JsonResponse
    {
        $data = $request->validate([
            'ids'   => ['required', 'array', 'min:1'],
            'ids.*' => ['integer'],
        ]);

        $deleted = Activity::whereIn('id', $data['ids'])->delete();

        return $this->successResponse(['deleted' => $deleted], 'تم حذف السجلات المحددة');
    }
}
