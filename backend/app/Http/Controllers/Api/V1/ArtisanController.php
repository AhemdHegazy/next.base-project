<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\ArtisanRouteService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ArtisanController extends Controller
{
    public function __construct(
        private readonly ArtisanRouteService $artisanRouteService
    ) {}

    public function execute(Request $request): JsonResponse
    {
        if ($this->isTruthy($request->query('list'))) {
            return $this->success([
                'allowed_query_keys' => $this->artisanRouteService->allowedQueryKeys(),
                'usage' => 'GET /api/v1/artisan?migrate=true&token=YOUR_TOKEN',
            ]);
        }

        try {
            $payload = $this->artisanRouteService->executeFromRequest($request);
        } catch (\InvalidArgumentException $e) {
            return $this->error(
                'NO_COMMAND_REQUESTED',
                $e->getMessage(),
                [
                    'allowed_query_keys' => $this->artisanRouteService->allowedQueryKeys(),
                ],
                422
            );
        }

        $hasFailure = collect($payload['results'])
            ->contains(fn (array $result) => $result['exit_code'] !== 0);

        if ($hasFailure) {
            return $this->error(
                'ARTISAN_COMMAND_FAILED',
                'One or more artisan commands failed.',
                $payload,
                500
            );
        }

        return $this->success($payload, 'Artisan commands executed successfully.');
    }

    private function isTruthy(mixed $value): bool
    {
        if ($value === null) {
            return false;
        }

        $normalized = strtolower((string) $value);

        return in_array($normalized, ['1', 'true', 'yes', 'on'], true);
    }
}
