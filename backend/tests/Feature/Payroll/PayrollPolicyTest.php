<?php

namespace Tests\Feature\Payroll;

use App\Models\PayrollPeriod;
use App\Models\User;
use App\Policies\PayrollPolicy;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

/**
 * Pins `PayrollPolicy` directly, independent of route middleware. Every
 * payroll route already sits behind `role:admin,accountant` or `role:admin`
 * (routes/api.php), so a manager is denied before the policy is ever
 * consulted — but the policy itself must agree, or loosening a route group
 * in the future would silently reopen payroll to managers. Payroll is
 * exactly where that must not happen (AdminEquivalenceRevokedTest pins the
 * same matrix at the route layer).
 */
class PayrollPolicyTest extends TestCase
{
    use RefreshDatabase;

    private PayrollPolicy $policy;

    protected function setUp(): void
    {
        parent::setUp();

        $this->policy = app(PayrollPolicy::class);
    }

    private function makeUser(string $role): User
    {
        return User::create([
            'name' => ucfirst($role).' User',
            'email' => $role.'@regd.test',
            'password' => Hash::make('password'),
            'role' => $role,
        ]);
    }

    private function period(): PayrollPeriod
    {
        return PayrollPeriod::create([
            'period_start' => '2026-04-01',
            'period_end' => '2026-04-30',
            'payday' => 1,
        ]);
    }

    public function test_manager_is_denied_by_viewAny(): void
    {
        $this->assertFalse($this->policy->viewAny($this->makeUser('manager')));
    }

    public function test_manager_is_denied_by_view(): void
    {
        $this->assertFalse($this->policy->view($this->makeUser('manager'), $this->period()));
    }

    public function test_admin_is_allowed(): void
    {
        $admin = $this->makeUser('admin');

        $this->assertTrue($admin->is_primary);
        $this->assertTrue($this->policy->viewAny($admin));
        $this->assertTrue($this->policy->view($admin, $this->period()));
        $this->assertTrue($this->policy->generate($admin));
    }

    public function test_non_primary_admin_is_denied_without_grant(): void
    {
        $this->makeUser('admin');
        $other = User::create([
            'name' => 'Other Admin',
            'email' => 'other-admin@regd.test',
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);

        $this->assertFalse($other->fresh()->is_primary);
        $this->assertFalse($this->policy->viewAny($other));
        $this->assertFalse($this->policy->generate($other));
    }

    public function test_accountant_is_denied_without_grant(): void
    {
        $accountant = $this->makeUser('accountant');

        $this->assertFalse($this->policy->viewAny($accountant));
        $this->assertFalse($this->policy->view($accountant, $this->period()));
    }

    public function test_accountant_is_allowed_with_grant(): void
    {
        $accountant = $this->makeUser('accountant');
        $this->grantAccess($accountant, \App\Enums\AccessPermission::PayrollView);

        $this->assertTrue($this->policy->viewAny($accountant));
        $this->assertTrue($this->policy->view($accountant, $this->period()));
        $this->assertFalse($this->policy->generate($accountant));
    }
}
