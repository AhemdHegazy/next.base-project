<?php

namespace Tests\Feature\Seeders;

use App\Models\PublicHoliday;
use Database\Seeders\PublicHolidaySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PublicHolidaySeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_running_twice_is_idempotent(): void
    {
        $this->seed(PublicHolidaySeeder::class);
        $first = PublicHoliday::query()->count();
        $this->assertGreaterThan(0, $first);

        $this->seed(PublicHolidaySeeder::class);

        $this->assertSame($first, PublicHoliday::query()->count());
    }

    public function test_admin_edited_row_survives_a_reseed(): void
    {
        $this->seed(PublicHolidaySeeder::class);

        $row = PublicHoliday::query()->whereDate('date', '2026-01-07')->firstOrFail();
        $row->update([
            'name' => 'Admin-corrected Christmas',
            'notes' => 'Confirmed by Gazette.',
        ]);

        $this->seed(PublicHolidaySeeder::class);

        $row->refresh();
        $this->assertSame('Admin-corrected Christmas', $row->name);
        $this->assertSame('Confirmed by Gazette.', $row->notes);
        $this->assertSame(1, PublicHoliday::query()->whereDate('date', '2026-01-07')->count());
    }

    public function test_same_date_collision_merges_into_one_row_within_128_chars(): void
    {
        $seeder = new PublicHolidaySeeder;
        $map = [];
        $seeder->put($map, '2026-01-07', [
            'name' => 'Coptic Christmas',
            'name_ar' => 'عيد الميلاد المجيد',
            'notes' => null,
        ]);
        $seeder->put($map, '2026-01-07', [
            'name' => str_repeat('Eid Festival Name ', 12),
            'name_ar' => str_repeat('عيد طويل الاسم ', 12),
            'notes' => 'Date is an estimate pending official confirmation (moon-sighting / Gazette decree).',
        ]);

        $this->assertCount(1, $map);
        $merged = $map['2026-01-07'];
        $this->assertLessThanOrEqual(128, mb_strlen($merged['name']));
        $this->assertLessThanOrEqual(128, mb_strlen($merged['name_ar']));
        $this->assertStringContainsString('Coptic Christmas', $merged['name']);
        $this->assertStringContainsString('Eid Festival', $merged['name']);
        $this->assertStringContainsString('عيد الميلاد', $merged['name_ar']);
    }

    public function test_movable_rows_carry_the_estimate_note(): void
    {
        $this->seed(PublicHolidaySeeder::class);

        $eid = PublicHoliday::query()->whereDate('date', '2026-03-20')->firstOrFail();
        $this->assertSame('Eid al-Fitr', $eid->name);
        $this->assertStringContainsString('estimate', strtolower((string) $eid->notes));

        $christmas = PublicHoliday::query()->whereDate('date', '2026-01-07')->firstOrFail();
        $this->assertNull($christmas->notes);
    }
}
