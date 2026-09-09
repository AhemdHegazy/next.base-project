<?php

namespace Tests\Feature\WorkRules;

use App\Models\PublicHoliday;
use App\Models\User;
use App\Models\WorkRule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class WorkingMonthsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        WorkRule::create([
            'standard_hours_per_day' => 8,
            'standard_working_days_per_month' => 22,
            'overtime_multiplier' => 1.5,
            'weekend_days' => [5, 6],
            'payday' => 1,
        ]);

        $this->admin = User::create([
            'name' => 'Admin',
            'email' => 'admin@regd.test',
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);
    }

    public function test_year_returns_twelve_months_each_with_a_holidays_list(): void
    {
        $response = $this->asAdmin()->getJson('/api/v1/work-rules/months?year=2026');

        $response->assertStatus(200);
        $months = $response->json('data');
        $this->assertCount(12, $months);

        foreach ($months as $index => $month) {
            $this->assertSame($index + 1, $month['month']);
            $this->assertSame(2026, $month['year']);
            $this->assertIsArray($month['holidays']);
            $this->assertArrayHasKey('public_holidays', $month);
        }
    }

    public function test_weekend_landing_holiday_is_listed_but_excluded_from_the_count(): void
    {
        // Friday 2 Jan 2026 is a configured weekend day; Wednesday 7 Jan is not.
        PublicHoliday::factory()->on('2026-01-02')->create([
            'name' => 'Weekend feast',
            'name_ar' => 'عيد نهاية الأسبوع',
        ]);
        PublicHoliday::factory()->on('2026-01-07')->create([
            'name' => 'Coptic Christmas',
            'name_ar' => 'عيد الميلاد المجيد',
        ]);

        $response = $this->asAdmin()->getJson('/api/v1/work-rules/months?year=2026');
        $response->assertStatus(200);

        $january = collect($response->json('data'))->firstWhere('month', 1);

        // January 2026 has 21 working days on a Fri/Sat weekend; Jan 7
        // (Wednesday) drops that to 20. Jan 2 (Friday) does not.
        $this->assertSame(1, $january['public_holidays']);
        $this->assertSame(20, $january['working_days']);
        $this->assertCount(2, $january['holidays']);

        $byDate = collect($january['holidays'])->keyBy('date');
        $this->assertTrue($byDate['2026-01-02']['on_weekend']);
        $this->assertFalse($byDate['2026-01-07']['on_weekend']);
        $this->assertSame('Weekend feast', $byDate['2026-01-02']['name']);
        $this->assertSame('Coptic Christmas', $byDate['2026-01-07']['name']);
    }

    public function test_year_outside_range_is_rejected(): void
    {
        $this->asAdmin()
            ->getJson('/api/v1/work-rules/months?year=1999')
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'VALIDATION_FAILED');
    }

    public function test_warm_year_issues_one_holiday_query_not_twenty_four(): void
    {
        PublicHoliday::factory()->on('2026-01-07')->create(['name' => 'Coptic Christmas']);
        PublicHoliday::factory()->on('2026-04-13')->create(['name' => 'Sham El-Nessim']);

        DB::flushQueryLog();
        DB::enableQueryLog();

        $this->asAdmin()->getJson('/api/v1/work-rules/months?year=2026')->assertStatus(200);

        $holidayQueries = collect(DB::getQueryLog())->filter(
            fn (array $query): bool => str_contains(strtolower($query['query']), 'public_holidays'),
        );

        $this->assertCount(1, $holidayQueries);
    }

    private function asAdmin(): self
    {
        $token = JWTAuth::fromUser($this->admin);

        return $this->withHeaders(['Authorization' => "Bearer {$token}"]);
    }
}
