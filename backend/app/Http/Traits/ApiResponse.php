<?php

namespace App\Http\Traits;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\JsonResponse;

/**
 * Standard response envelope for the Cycle Craft ERP API.
 *
 * Every controller in the project uses this trait via the base
 * `Controller` class. The shape is intentionally simple so the React
 * client can unwrap it in one place:
 *
 *   Success:    { "success": true,  "data": ..., "error": null,    "meta"?: {...} }
 *   Error:      { "success": false, "data": null, "error": { code, message, details? } }
 *   Paginated:  { "success": true,  "data": [...], "error": null, "meta": { page, per_page, total, last_page } }
 */
trait ApiResponse
{
    protected function success(
        mixed $data = null,
        ?string $message = null,
        int $status = 200,
        array $meta = []
    ): JsonResponse {
        $payload = [
            'success' => true,
            'data' => $data,
            'error' => null,
        ];

        if ($message !== null) {
            $payload['message'] = $message;
        }

        if (! empty($meta)) {
            $payload['meta'] = $meta;
        }

        return response()->json($payload, $status);
    }

    protected function created(mixed $data = null, ?string $message = null): JsonResponse
    {
        return $this->success($data, $message, 201);
    }

    protected function noContent(): JsonResponse
    {
        return response()->json(null, 204);
    }

    /**
     * @param  string  $code     Stable machine-readable code (e.g. NOT_FOUND, FORBIDDEN, VALIDATION_FAILED).
     * @param  string  $message  Human-readable message — safe to show to the user.
     * @param  array   $details  Optional structured details (per-field validation errors, etc).
     */
    protected function error(
        string $code,
        string $message,
        array $details = [],
        int $status = 400
    ): JsonResponse {
        $error = [
            'code' => $code,
            'message' => $message,
        ];

        if (! empty($details)) {
            $error['details'] = $details;
        }

        return response()->json([
            'success' => false,
            'data' => null,
            'error' => $error,
        ], $status);
    }

    /**
     * Paginated response with the standard meta block.
     *
     * Pass a LengthAwarePaginator straight from `->paginate()` and an
     * optional Resource class so the items get shaped consistently.
     *
     * `$extraMeta` is merged into the meta block alongside the standard
     * pagination keys — use it for list-wide aggregates (e.g. filtered
     * column totals) that the client needs even though only one page of
     * rows is returned.
     *
     * @param  array<string, mixed>  $extraMeta
     */
    protected function paginated(
        LengthAwarePaginator $paginator,
        ?string $resourceClass = null,
        array $extraMeta = []
    ): JsonResponse {
        $items = $paginator->items();

        if ($resourceClass !== null) {
            $items = $resourceClass::collection(collect($items));
        }

        return $this->success(
            data: $items,
            meta: array_merge([
                'page' => $paginator->currentPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'last_page' => $paginator->lastPage(),
            ], $extraMeta),
        );
    }

}
