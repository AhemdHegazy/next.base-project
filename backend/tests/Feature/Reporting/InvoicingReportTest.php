<?php

namespace Tests\Feature\Reporting;

use App\Enums\InvoiceStatus;
use App\Enums\TimesheetStatus;
use App\Enums\AccessPermission;
use App\Models\Client;
use App\Models\Currency;
use App\Models\Employee;
use App\Models\FeatureFlag;
use App\Models\Invoice;
use App\Models\Project;
use App\Models\ProjectPayment;
use App\Models\Service;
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

        // Date range does not change Projects value — it is the sum of
        // contract_price_piasters on the filtered project set, not a
        // period total.
        $otherWindow = $this->getReport($this->admin, [
            'from' => '2025-01-01',
            'to' => '2025-01-31',
        ]);
        $otherWindow->assertStatus(200);
        $this->assertEquals(1_500_000, $otherWindow->json('data.kpis.projects_value_total'));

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
        // FEAT-007 made invoicing reporting admin + accountant only
        // (routes/api.php: `role:admin,accountant`) — managers are
        // excluded, same as engineers. This used to pass at 200 under the
        // (now-revoked) admin-equivalence grant.
        $response = $this->getReport($this->manager, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
        ]);

        $response->assertStatus(403);
        $response->assertJson(['success' => false, 'error' => ['code' => 'UNAUTHORIZED']]);
    }

    public function test_accountant_sees_only_their_assigned_projects(): void
    {
        $this->grantAccess($this->accountant, AccessPermission::ProjectsViewActualCost);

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

    public function test_accountant_exceedance_lists_are_empty_without_actual_cost_grant(): void
    {
        $response = $this->getReport($this->accountant, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
        ]);

        $response->assertStatus(200);
        $this->assertEquals(1_000_000, $response->json('data.kpis.projects_value_total'));
        $this->assertCount(0, $response->json('data.exceeds_margin'));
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

    public function test_unknown_details_metric_returns_422(): void
    {
        $response = $this->getDetails($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'metric' => 'raw_total',
        ]);

        $response->assertStatus(422);
    }

    public function test_draft_details_match_summary_total(): void
    {
        $report = $this->getReport($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
        ]);
        $expected = $report->json('data.kpis.total_not_collected_drafts');

        $details = $this->getDetails($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'metric' => 'drafts_not_collected',
        ]);

        $details->assertStatus(200);
        $details->assertJsonPath('data.summary.total_amount', $expected);
        $details->assertJsonPath('data.records.0.invoice.number', 'INV-002');
        $details->assertJsonPath('data.records.0.invoice.subject', 'Phase 2');
        $details->assertJsonPath('data.records.0.client.name', 'Acme Corp');
        $details->assertJsonPath('data.records.0.project.name', 'Alpha Project');
    }

    public function test_total_invoicing_details_match_summary_total(): void
    {
        $report = $this->getReport($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
        ]);

        $details = $this->getDetails($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'metric' => 'total_invoicing',
            'per_page' => 10,
        ]);

        $details->assertStatus(200);
        $details->assertJsonPath('data.summary.total_amount', $report->json('data.kpis.total_invoicing'));
        $this->assertEquals(2, $details->json('data.pagination.total'));

        $paid = collect($details->json('data.records'))->firstWhere('invoice.number', 'INV-001');
        $this->assertNotNull($paid);
        $this->assertEquals(300_000, $paid['amounts']['collected_amount']);
        $this->assertEquals(0, $paid['amounts']['remaining_amount']);
    }

    public function test_paid_invoice_without_payment_counts_toward_collected_and_remaining(): void
    {
        $project = Project::factory()->create([
            'code' => '26-PAID-ONLY',
            'name' => 'Paid Without Payment',
            'client_id' => $this->acme->id,
            'contract_price_piasters' => 800_000,
        ]);
        Invoice::create([
            'project_id' => $project->id,
            'client_id' => $this->acme->id,
            'currency_id' => $this->egp->id,
            'invoice_number' => 'INV-PAID-ONLY',
            'subject' => 'Marked paid, no payment row',
            'invoice_date' => '2026-04-18',
            'subtotal_minor_units' => 200_000,
            'vat_minor_units' => 0,
            'total_minor_units' => 200_000,
            'status' => InvoiceStatus::Paid->value,
            'paid_at' => '2026-04-18 12:00:00',
        ]);

        $report = $this->getReport($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'project_ids' => [$project->id],
        ]);

        $report->assertStatus(200);
        $this->assertEquals(800_000, $report->json('data.kpis.projects_value_total'));
        $this->assertEquals(200_000, $report->json('data.kpis.total_collected'));
        $this->assertEquals(600_000, $report->json('data.kpis.total_remaining'));
        $this->assertEquals(200_000, $report->json('data.kpis.total_invoicing'));

        $invoicing = $this->getDetails($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'project_ids' => [$project->id],
            'metric' => 'total_invoicing',
        ]);
        $invoicing->assertStatus(200);
        $this->assertEquals(200_000, $invoicing->json('data.records.0.amounts.collected_amount'));
        $this->assertEquals(0, $invoicing->json('data.records.0.amounts.remaining_amount'));

        $collected = $this->getDetails($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'project_ids' => [$project->id],
            'metric' => 'total_collected',
        ]);
        $collected->assertStatus(200);
        $this->assertEquals(1, $collected->json('data.pagination.total'));
        $this->assertEquals(200_000, $collected->json('data.records.0.financials.total_collected'));
        $this->assertEquals(600_000, $collected->json('data.records.0.financials.total_remaining'));
    }

    public function test_total_collected_details_match_summary_total(): void
    {
        $report = $this->getReport($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
        ]);

        $details = $this->getDetails($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'metric' => 'total_collected',
        ]);

        $details->assertStatus(200);
        $details->assertJsonPath('data.summary.total_amount', $report->json('data.kpis.total_collected'));
        $this->assertEquals(2, $details->json('data.pagination.total'));
    }

    public function test_remaining_details_are_one_row_per_project_with_lifetime_financials(): void
    {
        Invoice::create([
            'project_id' => $this->alpha->id,
            'client_id' => $this->acme->id,
            'currency_id' => $this->egp->id,
            'invoice_number' => 'INV-003',
            'subject' => 'Phase 3',
            'invoice_date' => '2026-03-01',
            'subtotal_minor_units' => 50_000,
            'vat_minor_units' => 0,
            'total_minor_units' => 50_000,
            'status' => InvoiceStatus::Sent->value,
        ]);
        ProjectPayment::create([
            'project_id' => $this->alpha->id,
            'amount_piasters' => 40_000,
            'paid_on' => '2026-03-15',
            'collected' => true,
        ]);
        $settled = Project::factory()->create([
            'code' => '26-SETTLED',
            'name' => 'Settled Project',
            'client_id' => $this->acme->id,
            'contract_price_piasters' => 80_000,
        ]);
        ProjectPayment::create([
            'project_id' => $settled->id,
            'amount_piasters' => 80_000,
            'paid_on' => '2026-04-10',
            'collected' => true,
        ]);

        $details = $this->getDetails($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'project_ids' => [$this->alpha->id, $settled->id],
            'metric' => 'total_remaining',
        ]);

        $details->assertStatus(200);
        $this->assertEquals(1, $details->json('data.pagination.total'));
        $row = $details->json('data.records.0');
        $this->assertEquals($this->alpha->id, $row['project']['id']);
        $this->assertEquals(1_000_000, $row['financials']['contract_value']);
        $this->assertEquals(550_000, $row['financials']['total_invoiced']);
        $this->assertEquals(340_000, $row['financials']['total_collected']);
        $this->assertEquals(660_000, $row['financials']['total_remaining']);
    }

    public function test_collected_details_only_include_projects_with_period_collections(): void
    {
        $quiet = Project::factory()->create([
            'code' => '26-QUIET',
            'name' => 'Quiet Project',
            'client_id' => $this->acme->id,
            'contract_price_piasters' => 200_000,
        ]);

        $details = $this->getDetails($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'project_ids' => [$this->alpha->id, $quiet->id],
            'metric' => 'total_collected',
        ]);

        $details->assertStatus(200);
        $this->assertEquals(1, $details->json('data.pagination.total'));
        $this->assertEquals($this->alpha->id, $details->json('data.records.0.project.id'));
        $this->assertEquals(300_000, $details->json('data.records.0.financials.total_collected'));
    }

    public function test_engineer_role_is_forbidden_from_details(): void
    {
        $response = $this->getDetails($this->engineer, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'metric' => 'drafts_not_collected',
        ]);

        $response->assertStatus(403);
    }

    public function test_project_with_no_invoices_contributes_project_financials(): void
    {
        $client = Client::factory()->create(['name_en' => 'No Invoice Client']);
        $project = Project::factory()->create([
            'code' => '26-NOINV',
            'name' => 'No Invoice Project',
            'client_id' => $client->id,
            'contract_price_piasters' => 6_000_000,
        ]);

        $response = $this->getReport($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'project_ids' => [$project->id],
        ]);

        $response->assertStatus(200);
        $kpis = $response->json('data.kpis');
        $this->assertEquals(6_000_000, $kpis['projects_value_total']);
        $this->assertEquals(0, $kpis['total_collected']);
        $this->assertEquals(6_000_000, $kpis['total_remaining']);
        $this->assertEquals(0, $kpis['total_invoicing']);
        $this->assertEquals(0, $kpis['total_not_collected_drafts']);
        $this->assertEquals(1, $kpis['wip_projects_count']);
        $this->assertEquals(1, $kpis['wip_clients_count']);
    }

    public function test_project_based_details_include_no_invoice_project(): void
    {
        $client = Client::factory()->create(['name_en' => 'No Invoice Details Client']);
        $project = Project::factory()->create([
            'code' => '26-NOINV-DETAIL',
            'name' => 'No Invoice Details Project',
            'client_id' => $client->id,
            'contract_price_piasters' => 6_000_000,
        ]);

        $details = $this->getDetails($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'project_ids' => [$project->id],
            'metric' => 'projects_value',
        ]);

        $details->assertStatus(200);
        $details->assertJsonPath('data.summary.total_amount', 6_000_000);
        $details->assertJsonPath('data.records.0.invoice_state', 'no_invoices');
        $details->assertJsonPath('data.records.0.financials.contract_value', 6_000_000);
        $details->assertJsonPath('data.records.0.financials.total_invoiced', 0);
        $details->assertJsonPath('data.records.0.financials.total_collected', 0);
        $details->assertJsonPath('data.records.0.financials.total_remaining', 6_000_000);
        $details->assertJsonPath('data.records.0.financials.invoice_count', 0);
    }

    public function test_projects_value_details_sort_by_contract_value_desc(): void
    {
        $details = $this->getDetails($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'metric' => 'projects_value',
            'sort_by' => 'contract_value',
            'sort_direction' => 'desc',
        ]);

        $details->assertStatus(200);
        $records = collect($details->json('data.records'));
        $this->assertGreaterThanOrEqual(2, $records->count());
        $this->assertEquals(1_000_000, $records->first()['financials']['contract_value']);
        $this->assertEquals('26-ALPHA', $records->first()['project']['code']);
    }

    public function test_invoice_based_details_do_not_fabricate_no_invoice_rows(): void
    {
        $project = Project::factory()->create([
            'contract_price_piasters' => 6_000_000,
        ]);

        $details = $this->getDetails($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'project_ids' => [$project->id],
            'metric' => 'drafts_not_collected',
        ]);

        $details->assertStatus(200);
        $details->assertJsonPath('data.summary.total_amount', 0);
        $details->assertJsonPath('data.pagination.total', 0);
        $this->assertSame([], $details->json('data.records'));
    }

    public function test_service_filter_includes_no_invoice_project_once(): void
    {
        $service = Service::factory()->create();
        $project = Project::factory()->create([
            'service_id' => null,
            'contract_price_piasters' => 6_000_000,
        ]);
        $project->services()->attach($service->id);

        $response = $this->getReport($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'service_ids' => [$service->id],
        ]);

        $response->assertStatus(200);
        $this->assertEquals(6_000_000, $response->json('data.kpis.projects_value_total'));
        $this->assertEquals(1, $response->json('data.kpis.wip_projects_count'));
    }

    // -----------------------------------------------------------------
    // WIP clients drill-down (project grain)
    // -----------------------------------------------------------------

    public function test_wip_clients_details_return_one_row_per_project_with_populated_fields(): void
    {
        // Acme owns alpha + beta, both WIP → two project rows, one client.
        $details = $this->getDetails($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'metric' => 'wip_clients',
            'sort_by' => 'project_name',
            'sort_direction' => 'asc',
        ]);

        $details->assertStatus(200);

        // Summary keeps the DISTINCT client count (the card value) …
        $details->assertJsonPath('data.summary.total_amount', 1);
        $details->assertJsonPath('data.summary.unique_clients', 1);
        // … while the detail grain is projects.
        $details->assertJsonPath('data.summary.project_records', 2);
        $details->assertJsonPath('data.pagination.total', 2);

        $records = collect($details->json('data.records'));
        $this->assertCount(2, $records);

        // A client with multiple WIP projects appears once per project.
        $this->assertSame(['Acme Corp'], $records->pluck('client.name')->unique()->values()->all());

        // Project name, code and sector are populated — no NULL project cells.
        $alpha = $records->firstWhere('project.code', '26-ALPHA');
        $this->assertNotNull($alpha, 'Alpha WIP project row is present');
        $this->assertSame('project', $alpha['record_type']);
        $this->assertSame('Alpha Project', $alpha['project']['name']);
        $this->assertSame('26-ALPHA', $alpha['project']['code']);
        $this->assertNotNull($alpha['project']['uuid']);
        $this->assertNotNull($alpha['sector']);
        $this->assertNotNull($alpha['sector']['name']);
    }

    public function test_wip_clients_details_include_no_invoice_project_with_zero_financials(): void
    {
        $client = Client::factory()->create(['name_en' => 'Zeta Client']);
        $project = Project::factory()->create([
            'code' => '26-ZETA',
            'name' => 'Zeta Project',
            'client_id' => $client->id,
            'contract_price_piasters' => 6_000_000,
        ]);

        $details = $this->getDetails($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'metric' => 'wip_clients',
            'project_ids' => [$project->id],
        ]);

        $details->assertStatus(200);
        $details->assertJsonPath('data.summary.total_amount', 1);
        $details->assertJsonPath('data.pagination.total', 1);
        $details->assertJsonPath('data.records.0.project.code', '26-ZETA');
        $details->assertJsonPath('data.records.0.project.name', 'Zeta Project');
        $details->assertJsonPath('data.records.0.client.name', 'Zeta Client');
        $details->assertJsonPath('data.records.0.invoice_state', 'no_invoices');
        $details->assertJsonPath('data.records.0.financials.contract_value', 6_000_000);
        $details->assertJsonPath('data.records.0.financials.total_invoiced', 0);
        $details->assertJsonPath('data.records.0.financials.total_collected', 0);
        $details->assertJsonPath('data.records.0.financials.total_remaining', 6_000_000);
        $details->assertJsonPath('data.records.0.financials.invoice_count', 0);
    }

    public function test_wip_clients_details_exclude_projects_without_a_client(): void
    {
        Project::factory()->create([
            'code' => '26-ORPHAN',
            'client_id' => null,
            'contract_price_piasters' => 9_000_000,
        ]);

        // A client-less WIP project is not a "WIP client" → excluded here …
        $wipClients = $this->getDetails($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'metric' => 'wip_clients',
        ]);
        $wipClients->assertStatus(200);
        $this->assertFalse(
            collect($wipClients->json('data.records'))->pluck('project.code')->contains('26-ORPHAN'),
            'client-less project must not appear in WIP clients drill-down',
        );

        // … but it is still a WIP project.
        $wipProjects = $this->getDetails($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'metric' => 'wip_projects',
        ]);
        $this->assertTrue(
            collect($wipProjects->json('data.records'))->pluck('project.code')->contains('26-ORPHAN'),
            'client-less project still counts as a WIP project',
        );
    }

    public function test_wip_clients_details_search_by_project_code(): void
    {
        $details = $this->getDetails($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'metric' => 'wip_clients',
            'search' => '26-BETA',
        ]);

        $details->assertStatus(200);
        $details->assertJsonPath('data.pagination.total', 1);
        $details->assertJsonPath('data.records.0.project.code', '26-BETA');
    }

    public function test_wip_clients_details_summary_matches_report_card(): void
    {
        $report = $this->getReport($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
        ]);

        $details = $this->getDetails($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'metric' => 'wip_clients',
        ]);

        $details->assertStatus(200);
        // Detail summary's distinct-client total equals the KPI card value.
        $this->assertEquals(
            $report->json('data.kpis.wip_clients_count'),
            $details->json('data.summary.total_amount'),
        );
        // And it equals the number of DISTINCT clients across the project rows.
        $distinctClients = collect($details->json('data.records'))
            ->pluck('client.id')->unique()->count();
        $this->assertEquals($distinctClients, $details->json('data.summary.total_amount'));
    }

    // -----------------------------------------------------------------
    // Helpers
    // -----------------------------------------------------------------

    private function makeUser(string $role): User
    {
        $user = User::create([
            'name' => ucfirst($role).' User',
            'email' => $role.'-'.uniqid().'@example.com',
            'password' => Hash::make('password'),
            'role' => $role,
        ]);
        if ($role === 'accountant') {
            $this->grantAccess($user, \App\Enums\AccessPermission::InvoicingReportingView);
        }

        return $user;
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

    private function getDetails(User $user, array $params)
    {
        $token = JWTAuth::fromUser($user);

        return $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson('/api/v1/reports/invoicing/details?'.http_build_query($params));
    }
}
