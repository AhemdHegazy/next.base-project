<?php

namespace App\Http\Controllers\Api\Manager;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $paginator = $user->notifications()->paginate(min((int) ($request->per_page ?? 20), 100));

        $items = collect($paginator->items())->map(fn ($n) => [
            'id'         => $n->id,
            'title'      => $n->data['title'] ?? '',
            'body'       => $n->data['description'] ?? '',
            'link'       => $n->data['link'] ?? null,
            'read'       => $n->read_at !== null,
            'created_at' => $n->created_at?->toISOString(),
        ]);

        return response()->json(['success' => true, 'data' => [
            'data' => $items,
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'per_page'     => $paginator->perPage(),
                'total'        => $paginator->total(),
                'last_page'    => $paginator->lastPage(),
                'unread'       => $user->unreadNotifications()->count(),
            ],
        ]]);
    }

    public function unreadCount(Request $request): JsonResponse
    {
        return $this->successResponse(['count' => $request->user()->unreadNotifications()->count()]);
    }

    public function markRead(Request $request, string $id): JsonResponse
    {
        $request->user()->notifications()->where('id', $id)->first()?->markAsRead();

        return $this->successResponse(null, 'تم التحديد كمقروء');
    }

    public function markAllRead(Request $request): JsonResponse
    {
        $request->user()->unreadNotifications->markAsRead();

        return $this->successResponse(null, 'تم تحديد الكل كمقروء');
    }
}
