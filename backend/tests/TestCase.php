<?php

namespace Tests;

use App\Enums\AccessPermission;
use App\Models\User;
use App\Services\AccessService;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    use CreatesApplication;

    /**
     * Grant named Access settings keys to a user (no-op for the primary admin).
     */
    protected function grantAccess(User $user, AccessPermission ...$permissions): void
    {
        app(AccessService::class)->grant($user, ...$permissions);
    }
}
