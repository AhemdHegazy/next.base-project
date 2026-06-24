<?php

namespace Tests\Feature\Reporting;

use App\Enums\InvoiceStatus;
use App\Enums\TimesheetStatus;
use App\Models\Client;
use App\Models\Currency;
use App\Models\Employee;
use App\Models\FeatureFlag;
use App\Models\Invoice;
use App\Models\Project;
use App\Models\ProjectPayment;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class InvoicingReportTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $engineer;
    private User $manager;
    private User $accountant;
    private Currency $egp;
    private Project $alpha;
    private Project $beta;
    private Client $acme;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(FeatureFlagSeeder::class);

        $this->admin = $this->makeUser('admin');
        $this->engineer = $this->makeUser('user');
        $this->manager = $this->makeUser('manager');
        $this->accountant = $this->makeUser('accountant');

        $this->egp = Currency::create([
            'code' => 'EGP',
            'name' => 'Egyptian Pound',
            'symbol' => 'E£',
            'decimals' => 2,
            'is_default' => true,
            'is_active' => true,
        ]);

        $this->acme = Client::factory()->create(['name_en' => 'Acme Corp']);

        // Alpha: contract 1,000,000 piasters, margin 600,000. We log
        // hours costing 700,000 → over margin, under contract.
        $this->alpha = Project::factory()->create([
            'code' => '26-ALPHA',
            'name' => 'Alpha Project',
            'client_id' => $this->acme->id,
            'contract_price_piasters' => 1_000_000,
            'margin_price_piasters' => 600_000,
            // FEAT-011 — accountant is assigned to alpha only.
            'accountant_id' => $this->accountant->id,
        ]);

        // Beta: contract 500,000, margin 400,000. We log hours costing
        // 600,000 → over both margin and contract.
        $this->beta = Project::factory()->create([
            'code' => '26-BETA',
            'name' => 'Beta Project',
            'client_id' => $this->acme->id,
            'contract_price_piasters' => 500_000,
            'margin_price_piasters' => 400_000,
        ]);

        // Approved hours feeding the cost calc. Employee rate × hours
        // is what the service uses; we drive cost numbers by picking
        // explicit rates and round counts.
        $emp = Employee::factory()->create(['hourly_rate_piasters' => 10_000]);

        // 70h on alpha → 700,000 piasters (over margin 600k, under contract 1M)
        $this->approvedTimesheet($emp, '2026-04-05', [
            ['project' => $this->alpha, 'date' => '2026-04-06', 'hours' => 70.0, 'overtime' => 0.0],
        ]);
        // 60h on beta → 600,000 piasters (over both)
        $this->approvedTimesheet($emp, '2026-04-12', [
            ['project' => $this->beta, 'date' => '2026-04-13', 'hours' => 60.0, 'overtime' => 0.0],
        ]);

        // Payments — alpha collected 300k, beta collected 100k drafted 50k.
        ProjectPayment::create([
            'project_id' => $this->alpha->id,
            'amount_piasters' => 300_000,
            'paid_on' => '2026-04-15',
            'collected' => true,
        ]);
        ProjectPayment::create([
            'project_id' => $this->beta->id,
            'amount_piasters' => 100_000,
            'paid_on' => '2026-04-20',
            'collected' => true,
        ]);
        ProjectPayment::create([
            'project_id' => $this->beta->id,
            'amount_piasters' => 50_000,
            'paid_on' => '2026-04-22',
            'collected' => false,
        ]);

        // Invoices — alpha has one paid (300k) + one draft (200k).
        Invoice::create([
            'project_id' => $this->alpha->id,
            'client_id' => $this->acme->id,
            'currency_id' => $this->egp->id,
            'invoice_number' => 'INV-001',
            'subject' => 'Phase 1',
            'invoice_date' => '2026-04-15',
            'subtotal_minor_units' => 300_000,
            'vat_minor_units' => 0,
            'total_minor_units' => 300_000,
            'status' => InvoiceStatus::Paid->value,
            'paid_at' => '2026-04-15 12:00:00',
        ]);
        Invoice::create([
            'project_id' => $this->alpha->id,
            'client_id' => $this->acme->id,
            'currency_id' => $this->egp->id,
            'invoice_number' => 'INV-002',
            'subject' => 'Phase 2',
            'invoice_date' => '2026-04-25',
            'subtotal_minor_units' => 200_000,
            'vat_minor_units' => 0,
            'total_minor_units' => 200_000,
            'status' => InvoiceStatus::Draft->value,
        ]);
    }

    public function test_admin_gets_aggregated_invoicing_report(): void
    {
        $response = $this->getReport($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
        ]);

        $response->assertStatus(200);
        $response->assertJsonStructure([
            'data' => [
                'range' => ['from', 'to'],
                'currency' => ['id', 'code', 'symbol', 'decimals'],
                'kpis' => [
                    'projects_value_total',
                    'wip_projects_count',
                    'wip_clients_count',
                    'total_collected',
                    'total_remaining',
                    'total_not_collected_drafts',
                    'total_invoicing',
                ],
                'exceeds_margin',
                'exceeds_contract',
            ],
        ]);

        $kpis = $response->json('data.kpis');
        // Projects value: 1,000,000 + 500,000 = 1,500,000.
        $this->assertEquals(1_500_000, $kpis['projects_value_total']);
        $this->assertEquals(2, $kpis['wip_projects_count']);
        $this->assertEquals(1, $kpis['wip_clients_count']);
        // Collected within window: 300,000 + 100,000 = 400,000.
        $this->assertEquals(400_000, $kpis['total_collected']);
        // Remaining (lifetime): max(0, 1M - 300k) + max(0, 500k - 100k) = 700k + 400k.
        $this->assertEquals(1_100_000, $kpis['total_remaining']);
        // Draft invoices: 200,000 (the alpha INV-002).
        $this->assertEquals(200_000, $kpis['total_not_collected_drafts']);
        // Total invoicing: 300k paid + 200k draft = 500,000.
        $this->assertEquals(500_000, $kpis['total_invoicing']);

        // Exceedance lists.
        $exceedsMargin = collect($response->json('data.exceeds_margin'));
        $exceedsContract = collect($response->json('data.exceeds_contract'));
        $this->assertCount(2, $exceedsMargin);   // both alpha (700/600=117%) and beta (600/400=150%)
        $this->assertCount(1, $exceedsContract); // beta only (600/500=120%)
        $this->assertEquals('26-BETA', $exceedsContract->first()['code']);
    }

    public function test_engineer_role_is_forbidden(): void
    {
        $response = $this->getReport($this->engineer, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
        ]);

        $response->assertStatus(403);
        $response->assertJson(['success' => false, 'error' => ['code' => 'UNAUTHORIZED']]);
    }

    public function test_manager_role_is_forbidden(): void
    {
        // FEAT-007 — invoicing reporting is admin-only now; managers (who lost
        // the sidebar entry) must also be blocked at the API.
        $response = $this->getReport($this->manager, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
        ]);

        $response->assertStatus(403);
    }

    public function test_accountant_sees_only_their_assigned_projects(): void
    {
        // FEAT-011 — accountant owns alpha (1,000,000) only, not beta (500,000).
        $response = $this->getReport($this->accountant, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
        ]);

        $response->assertStatus(200);
        $kpis = $response->json('data.kpis');
        $this->assertEquals(1_000_000, $kpis['projects_value_total']); // alpha only
        $this->assertEquals(1, $kpis['wip_projects_count']);
        // alpha is over margin (700k/600k) but under contract (1M); beta excluded.
        $this->assertCount(1, $response->json('data.exceeds_margin'));
        $this->assertCount(0, $response->json('data.exceeds_contract'));
    }

    public function test_zero_project_accountant_gets_empty_report(): void
    {
        $response = $this->getReport($this->makeUser('accountant'), [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
        ]);

        $response->assertStatus(200);
        $kpis = $response->json('data.kpis');
        $this->assertEquals(0, $kpis['projects_value_total']);
        $this->assertEquals(0, $kpis['wip_projects_count']);
        $this->assertCount(0, $response->json('data.exceeds_margin'));
    }

    public function test_validation_fails_without_date_range(): void
    {
        $response = $this->getReport($this->admin, []);
        $response->assertStatus(422);
    }

    public function test_returns_503_when_reports_flag_is_off(): void
    {
        FeatureFlag::where('key', 'reports')->update(['is_enabled' => false]);
        cache()->flush();

        $response = $this->getReport($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
        ]);

        $response->assertStatus(503);
        $response->assertJson(['error' => ['code' => 'FEATURE_DISABLED']]);
    }

    public function test_filter_by_client_narrows_results(): void
    {
        $other = Client::factory()->create(['name_en' => 'Other']);
        $orphan = Project::factory()->create([
            'client_id' => $other->id,
            'contract_price_piasters' => 99_999_999,
        ]);

        // Filter to just Acme — orphan project should not contribute.
        $response = $this->getReport($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'client_ids' => [$this->acme->id],
        ]);

        $response->assertStatus(200);
        $kpis = $response->json('data.kpis');
        $this->assertEquals(1_500_000, $kpis['projects_value_total']);
    }

    // -----------------------------------------------------------------
    // Helpers
    // -----------------------------------------------------------------

    private function makeUser(string $role): User
    {
        return User::create([
            'name' => ucfirst($role).' User',
            'email' => $role.'-'.uniqid().'@example.com',
            'password' => Hash::make('password'),
            'role' => $role,
        ]);
    }

    private function approvedTimesheet(Employee $employee, string $weekStart, array $entries): Timesheet
    {
        $weekStartCarbon = \Carbon\Carbon::parse($weekStart);

        $timesheet = Timesheet::create([
            'employee_id' => $employee->id,
            'week_start_date' => $weekStartCarbon->toDateString(),
            'week_end_date' => $weekStartCarbon->copy()->addDays(6)->toDateString(),
            'month' => (int) $weekStartCarbon->format('n'),
            'year' => (int) $weekStartCarbon->format('Y'),
            'status' => TimesheetStatus::Approved->value,
            'total_hours' => array_sum(array_column($entries, 'hours')),
            'total_overtime' => array_sum(array_column($entries, 'overtime')),
            'submitted_at' => now(),
            'approved_at' => now(),
        ]);

        foreach ($entries as $row) {
            TimesheetEntry::create([
                'timesheet_id' => $timesheet->id,
                'project_id' => $row['project']->id,
                'work_date' => $row['date'],
                'hours' => $row['hours'],
                'overtime_hours' => $row['overtime'],
                'is_billable' => true,
            ]);
        }

        return $timesheet;
    }

    private function getReport(User $user, array $params)
    {
        $token = JWTAuth::fromUser($user);

        return $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson('/api/v1/reports/invoicing?'.http_build_query($params));
    }
}
