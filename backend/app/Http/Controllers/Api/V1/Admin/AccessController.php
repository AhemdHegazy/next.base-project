<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Access\UpdateAccessGrantsRequest;
use App\Services\AccessService;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use InvalidArgumentException;

/**
 * Primary-admin Access settings. Lists the permission catalog and
 * replaces the grant list for one key at a time.
 */
class AccessController extends Controller
{
    public function __construct(
        private readonly AccessService $access,
    ) {
    }

    /**
     * GET /api/v1/admin/access
     */
    public function index(Request $request): JsonResponse
    {
        if (! $request->user()?->isPrimary()) {
            return $this->error(
                code: 'FORBIDDEN',
                message: 'Only the primary admin can manage access settings.',
                status: 403,
            );
        }

        return $this->success($this->access->catalog());
    }

    /**
     * PUT /api/v1/admin/access/{permission}
     */
    public function update(UpdateAccessGrantsRequest $request, string $permission): JsonResponse
    {
        try {
            $this->access->sync(
                $request->permission(),
                $request->validated('user_ids') ?? [],
            );
        } catch (InvalidArgumentException $e) {
            return $this->error(
                code: 'VALIDATION_FAILED',
                message: $e->getMessage(),
                status: 422,
            );
        } catch (DomainException $e) {
            return $this->error(
                code: 'VALIDATION_FAILED',
                message: $e->getMessage(),
                status: 422,
            );
        }

        return $this->success(
            $this->access->catalog(),
            'Access grants updated.',
        );
    }
}
