<?php

namespace Tests\Feature\Accountant;

use App\Models\Client;
use App\Models\Currency;
use App\Models\Employee;
use App\Models\FeatureFlag;
use App\Models\Invoice;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\ProjectPayment;
use App\Models\Service;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\User;
use App\Models\WorkRule;
use App\Enums\TimesheetStatus;
use App\Enums\AccessPermission;
use Carbon\Carbon;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Exercises GET /api/v1/accountant/analytics:
 *   - every figure is scoped to the calling accountant's projects;
 *   - totals / over-budget / next-payment aggregates are correct;
 *   - invoice money is grouped by currency (never cross-summed);
 *   - non-accountants are denied, admins are allowed (and see nothing);
 *   - the aggregation is bounded (no per-project N+1).
 */
class AccountantAnalyticsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $accountant;
    private User $otherAccountant;
    private User $engineerUser;
    private Client $client;
    private Service $service;
    private ProjectKind $kind;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(FeatureFlagSeeder::class);

        // Shared reference rows created with explicit values so projects
        // never spawn faker-`unique()` reference rows (ServiceFactory's
        // 5-value pool exhausts when many projects are created in one
        // PHPUnit process).
        $this->service = Service::create([
            'name_en' => 'Steel Design', 'name_ar' => null, 'is_active' => true, 'sort_order' => 1,
        ]);
        $this->kind = ProjectKind::create([
            'code' => 'STL', 'name' => 'Steel', 'is_active' => true, 'sort_order' => 1,
        ]);
        $this->client = Client::create([
            'name_en' => 'Acme Engineering', 'name_ar' => null, 'type' => 'Owner', 'status' => 'active',
        ]);
        FeatureFlag::whereIn('key', ['projects', 'accounting', 'invoicing', 'time_tracking'])
            ->update(['is_enabled' => true]);

        WorkRule::create([
            'standard_hours_per_day' => 8,
            'standard_working_days_per_month' => 22,
            'overtime_multiplier' => 1.5,
            'weekend_days' => [5, 6],
        ]);
        Cache::flush();

        $this->admin = User::create([
            'name' => 'Admin', 'email' => 'admin@regd.test',
            'password' => Hash::make('password'), 'role' => 'admin',
        ]);
        $this->accountant = User::create([
            'name' => 'Accountant A', 'email' => 'acc-a@regd.test',
            'password' => Hash::make('password'), 'role' => 'accountant',
        ]);
        $this->otherAccountant = User::create([
            'name' => 'Accountant B', 'email' => 'acc-b@regd.test',
            'password' => Hash::make('password'), 'role' => 'accountant',
        ]);
        $this->engineerUser = User::create([
            'name' => 'Engineer', 'email' => 'eng@regd.test',
            'password' => Hash::make('password'), 'role' => 'user',
        ]);
    }

    private function tokenFor(User $user): string
    {
        return 'Bearer '.JWTAuth::fromUser($user);
    }

    /** Create a project on the shared reference rows. */
    private function makeProject(array $attrs): Project
    {
        return Project::factory()->create(array_merge([
            'client_id' => $this->client->id,
            'service_id' => $this->service->id,
            'project_kind_id' => $this->kind->id,
        ], $attrs));
    }

    private function payment(Project $project, int $amount, bool $collected, ?string $paidOn = null): void
    {
        ProjectPayment::create([
            'project_id' => $project->id,
            'amount_piasters' => $amount,
            'paid_on' => $paidOn ?? today()->toDateString(),
            'collected' => $collected,
            'created_by_user_id' => $this->admin->id,
        ]);
    }

    private function invoice(Project $project, Client $client, Currency $currency, string $status, int $total, string $number): void
    {
        Invoice::create([
            'project_id' => $project->id,
            'client_id' => $client->id,
            'currency_id' => $currency->id,
            'invoice_number' => $number,
            'subject' => 'Test invoice',
            'invoice_date' => today()->toDateString(),
            'total_minor_units' => $total,
            'subtotal_minor_units' => $total,
            'status' => $status,
        ]);
    }

    /**
     * Build the full fixture for accountant A (3 projects) plus one
     * project owned by accountant B that must never appear in A's view.
     *
     * @return array{p1: Project, p2: Project, p3: Project, pb: Project}
     */
    private function seedFixture(): array
    {
        $client = $this->client;
        $egp = Currency::create(['code' => 'EGP', 'name' => 'Egyptian Pound', 'symbol' => 'E£', 'decimals' => 2, 'is_default' => true, 'is_active' => true]);
        $usd = Currency::create(['code' => 'USD', 'name' => 'US Dollar', 'symbol' => '$', 'decimals' => 2, 'is_default' => false, 'is_active' => true]);

        // P1 — under contract, has collected + draft payment, upcoming payment, no roster.
        $p1 = $this->makeProject([
            'accountant_id' => $this->accountant->id,
            'contract_price_piasters' => 1_000_000,
            'estimated_hours_admin' => 100,
            'next_payment_date' => today()->addDays(7)->toDateString(),
            'next_payment_value_piasters' => 250_000,
        ]);
        $this->payment($p1, 600_000, true);
        $this->payment($p1, 100_000, false);
        $this->invoice($p1, $client, $egp, 'draft', 100_000, 'INV-1');
        $this->invoice($p1, $client, $egp, 'paid', 200_000, 'INV-2');

        // P2 — overpaid (over contract), overdue next payment, USD invoice.
        $p2 = $this->makeProject([
            'accountant_id' => $this->accountant->id,
            'contract_price_piasters' => 500_000,
            'estimated_hours_admin' => null,
            'next_payment_date' => today()->subDays(3)->toDateString(),
            'next_payment_value_piasters' => 200_000,
        ]);
        $this->payment($p2, 800_000, true);
        $this->invoice($p2, $client, $usd, 'sent', 50_000, 'INV-3');

        // P3 — actual cost over estimated price (roster + approved timesheet).
        $p3 = $this->makeProject([
            'accountant_id' => $this->accountant->id,
            'contract_price_piasters' => 2_000_000,
            'estimated_hours_admin' => 10, // est price = 4000 × 10 = 40,000
        ]);
        $engineer = Employee::factory()->create([
            'user_id' => $this->engineerUser->id,
            'hourly_rate_piasters' => 4_000,
        ]);
        $p3->employees()->attach([
            $engineer->id => ['role' => 'member', 'assigned_at' => now()->toDateString()],
        ]);
        $weekStart = Carbon::parse('2026-04-05');
        $ts = Timesheet::create([
            'employee_id' => $engineer->id,
            'week_start_date' => $weekStart->toDateString(),
            'week_end_date' => $weekStart->copy()->addDays(6)->toDateString(),
            'month' => 4, 'year' => 2026,
            'status' => TimesheetStatus::Approved->value,
            'total_hours' => 20, 'total_overtime' => 0,
        ]);
        TimesheetEntry::create([
            'timesheet_id' => $ts->id,
            'project_id' => $p3->id,
            'work_date' => $weekStart->copy()->addDay()->toDateString(),
            'hours' => 20, 'overtime_hours' => 0, 'is_billable' => true,
        ]); // cost = 4000 × 20 = 80,000 > 40,000

        // PB — belongs to the OTHER accountant; must be excluded everywhere.
        $pb = $this->makeProject([
            'accountant_id' => $this->otherAccountant->id,
            'contract_price_piasters' => 9_999_999,
            'next_payment_date' => today()->toDateString(),
            'next_payment_value_piasters' => 1_000_000,
        ]);
        $this->payment($pb, 5_000_000, true);
        $this->invoice($pb, $client, $egp, 'paid', 7_777_777, 'INV-B');

        return compact('p1', 'p2', 'p3', 'pb');
    }

    public function test_totals_are_scoped_and_correct(): void
    {
        $this->seedFixture();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->getJson('/api/v1/accountant/analytics');

        $response->assertStatus(200)
            ->assertJsonPath('data.totals.project_count', 3)
            ->assertJsonPath('data.totals.contract_value_piasters', 3_500_000)
            ->assertJsonPath('data.totals.total_paid_piasters', 1_400_000)
            ->assertJsonPath('data.totals.total_drafted_piasters', 100_000)
            ->assertJsonPath('data.totals.remaining_piasters', 2_100_000)
            ->assertJsonPath('data.totals.percent_paid', 40)
            ->assertJsonPath('data.totals.payment_count', 3)
            ->assertJsonPath('data.totals.collected_count', 2)
            ->assertJsonPath('data.totals.draft_count', 1);
    }

    public function test_over_contract_and_over_estimated_lists(): void
    {
        $this->grantAccess($this->accountant, AccessPermission::ProjectsViewActualCost);
        $fixture = $this->seedFixture();

        $data = $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->getJson('/api/v1/accountant/analytics')
            ->assertStatus(200)
            ->json('data');

        // Over contract: only P2 (paid 800k > contract 500k).
        $this->assertCount(1, $data['over_contract_price']);
        $this->assertSame($fixture['p2']->id, $data['over_contract_price'][0]['project_id']);
        $this->assertSame(300_000, $data['over_contract_price'][0]['over_by_piasters']);

        // Over estimated price: only P3 (cost 80k > est price 40k).
        $this->assertCount(1, $data['over_estimated_price']);
        $this->assertSame($fixture['p3']->id, $data['over_estimated_price'][0]['project_id']);
        $this->assertSame(40_000, $data['over_estimated_price'][0]['estimated_price_piasters']);
        $this->assertSame(80_000, $data['over_estimated_price'][0]['actual_price_piasters']);
        $this->assertSame(40_000, $data['over_estimated_price'][0]['over_by_piasters']);
    }

    public function test_over_estimated_price_hidden_without_actual_cost_grant(): void
    {
        $this->seedFixture();

        $data = $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->getJson('/api/v1/accountant/analytics')
            ->assertStatus(200)
            ->json('data');

        $this->assertCount(0, $data['over_estimated_price']);
        $this->assertCount(1, $data['over_contract_price']);
    }

    public function test_next_payment_alerts_order_and_sign(): void
    {
        $fixture = $this->seedFixture();

        $alerts = $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->getJson('/api/v1/accountant/analytics')
            ->assertStatus(200)
            ->json('data.next_payment_alerts');

        // P1 (+7) and P2 (-3) have dates; P3 doesn't. Overdue sorts first.
        $this->assertCount(2, $alerts);
        $this->assertSame($fixture['p2']->id, $alerts[0]['project_id']);
        $this->assertSame(-3, $alerts[0]['days_until']);
        $this->assertSame($fixture['p1']->id, $alerts[1]['project_id']);
        $this->assertSame(7, $alerts[1]['days_until']);
    }

    public function test_invoices_grouped_by_status_and_currency(): void
    {
        $this->seedFixture();

        $data = $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->getJson('/api/v1/accountant/analytics')
            ->assertStatus(200)
            ->json('data');

        $byStatus = collect($data['invoices_by_status'])->keyBy('status');
        $this->assertSame(1, $byStatus['draft']['count']);
        $this->assertSame(1, $byStatus['sent']['count']);
        $this->assertSame(1, $byStatus['paid']['count']);
        $this->assertSame(0, $byStatus['cancelled']['count']);

        // Currency totals never cross-summed: EGP = 100k+200k over 2 invoices, USD = 50k over 1.
        $byCurrency = collect($data['invoices_total_by_currency'])->keyBy('currency_code');
        $this->assertSame(300_000, $byCurrency['EGP']['total_minor_units']);
        $this->assertSame(2, $byCurrency['EGP']['count']);
        $this->assertSame(50_000, $byCurrency['USD']['total_minor_units']);
        $this->assertSame(1, $byCurrency['USD']['count']);
    }

    public function test_payments_over_time_counts_collected_only(): void
    {
        $this->seedFixture();

        $series = $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->getJson('/api/v1/accountant/analytics')
            ->assertStatus(200)
            ->json('data.payments_over_time');

        $this->assertCount(6, $series);
        // Collected payments (600k + 800k) landed this month; drafts excluded.
        $current = today()->format('Y-m');
        $thisMonth = collect($series)->firstWhere('month', $current);
        $this->assertNotNull($thisMonth);
        $this->assertSame(1_400_000, $thisMonth['collected_piasters']);
    }

    public function test_other_accountant_sees_only_their_own_data(): void
    {
        $this->seedFixture();

        $data = $this->withHeaders(['Authorization' => $this->tokenFor($this->otherAccountant)])
            ->getJson('/api/v1/accountant/analytics')
            ->assertStatus(200)
            ->json('data');

        $this->assertSame(1, $data['totals']['project_count']);
        $this->assertSame(9_999_999, $data['totals']['contract_value_piasters']);
        $this->assertSame(5_000_000, $data['totals']['total_paid_piasters']);
    }

    public function test_pivot_membership_without_mirror_fk_is_enough(): void
    {
        $project = $this->makeProject([
            'accountant_id' => $this->otherAccountant->id,
            'contract_price_piasters' => 100_000,
        ]);
        $project->accountants()->syncWithoutDetaching([$this->accountant->id]);

        $data = $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->getJson('/api/v1/accountant/analytics')
            ->assertStatus(200)
            ->json('data');

        $this->assertSame(1, $data['totals']['project_count']);
        $this->assertSame(100_000, $data['totals']['contract_value_piasters']);
    }

    public function test_engineer_is_forbidden(): void
    {
        $this->withHeaders(['Authorization' => $this->tokenFor($this->engineerUser)])
            ->getJson('/api/v1/accountant/analytics')
            ->assertStatus(403);
    }

    public function test_admin_is_allowed_but_scoped_to_own_assignments(): void
    {
        $this->seedFixture();

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson('/api/v1/accountant/analytics')
            ->assertStatus(200)
            ->assertJsonPath('data.totals.project_count', 0);
    }

    public function test_accounting_flag_off_hides_payment_sections(): void
    {
        $this->seedFixture();
        FeatureFlag::where('key', 'accounting')->update(['is_enabled' => false]);
        Cache::flush();

        $data = $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->getJson('/api/v1/accountant/analytics')
            ->assertStatus(200)
            ->json('data');

        // Projects + contract value still surface; payment-derived figures zero out.
        $this->assertSame(3, $data['totals']['project_count']);
        $this->assertSame(3_500_000, $data['totals']['contract_value_piasters']);
        $this->assertSame(0, $data['totals']['total_paid_piasters']);
        $this->assertSame([], $data['next_payment_alerts']);
        $this->assertSame([], $data['over_contract_price']);
    }

    public function test_aggregation_is_bounded_no_n_plus_1(): void
    {
        // A dozen projects, each with a couple of payments. The N+1 shape
        // (per-project finance summary) would scale with this count. All
        // share the setUp reference rows (no per-project faker reference).
        for ($i = 0; $i < 12; $i++) {
            $project = $this->makeProject([
                'accountant_id' => $this->accountant->id,
                'contract_price_piasters' => 1_000_000,
            ]);
            $this->payment($project, 100_000, true);
            $this->payment($project, 50_000, false);
        }

        // Warm the feature-flag cache so its lookup isn't counted as variable.
        $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->getJson('/api/v1/accountant/analytics')->assertStatus(200);

        DB::enableQueryLog();
        $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->getJson('/api/v1/accountant/analytics')->assertStatus(200);
        $queryCount = count(DB::getQueryLog());
        DB::disableQueryLog();

        // Auth + a handful of grouped aggregates — nowhere near 12×.
        $this->assertLessThan(20, $queryCount, "Expected bounded query count, got {$queryCount}");
    }
}
