<?php

namespace Database\Seeders;

use App\Models\PublicHoliday;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

/**
 * Egyptian public holidays for 2025–2027.
 *
 * Fixed national days are generated per year. Movable (lunar / Coptic-Easter)
 * dates are a hand-checked table — they are estimates pending Official
 * Gazette confirmation each year, and every movable row carries a note
 * saying so. Idempotent via firstOrCreate on `date`, matching LeaveTypeSeeder:
 * a re-seed never overwrites an admin's correction.
 *
 * Two feasts colliding on one date merge into one row (`"A / B"`), capped
 * at 128 characters to fit the column. `date` is UNIQUE and single-day
 * by design; multi-day Eids expand to one row per date.
 */
class PublicHolidaySeeder extends Seeder
{
    /** @var list<int> */
    public const YEARS = [2025, 2026, 2027];

    /**
     * @var list<array{month: int, day: int, name: string, name_ar: string}>
     */
    public const FIXED = [
        ['month' => 1, 'day' => 7, 'name' => 'Coptic Christmas', 'name_ar' => 'عيد الميلاد المجيد'],
        ['month' => 1, 'day' => 25, 'name' => 'Revolution / Police Day', 'name_ar' => 'عيد ثورة 25 يناير'],
        ['month' => 4, 'day' => 25, 'name' => 'Sinai Liberation Day', 'name_ar' => 'عيد تحرير سيناء'],
        ['month' => 5, 'day' => 1, 'name' => 'Labour Day', 'name_ar' => 'عيد العمال'],
        ['month' => 6, 'day' => 30, 'name' => 'June 30 Revolution', 'name_ar' => 'ثورة 30 يونيو'],
        ['month' => 7, 'day' => 23, 'name' => 'July 23 Revolution', 'name_ar' => 'عيد ثورة 23 يوليو'],
        ['month' => 10, 'day' => 6, 'name' => 'Armed Forces Day', 'name_ar' => 'عيد القوات المسلحة'],
    ];

    /**
     * Movable holidays keyed Y-m-d. Eid al-Fitr is 3 days, Eid al-Adha 4.
     * Verify against the Egyptian Official Gazette before relying on a year.
     *
     * @var array<string, array{0: string, 1: string}>
     */
    public const MOVABLE = [
        // 2025
        '2025-03-31' => ['Eid al-Fitr', 'عيد الفطر'],
        '2025-04-01' => ['Eid al-Fitr', 'عيد الفطر'],
        '2025-04-02' => ['Eid al-Fitr', 'عيد الفطر'],
        '2025-04-21' => ['Sham El-Nessim', 'شم النسيم'],
        '2025-06-06' => ['Eid al-Adha', 'عيد الأضحى'],
        '2025-06-07' => ['Eid al-Adha', 'عيد الأضحى'],
        '2025-06-08' => ['Eid al-Adha', 'عيد الأضحى'],
        '2025-06-09' => ['Eid al-Adha', 'عيد الأضحى'],
        '2025-06-26' => ['Islamic New Year', 'رأس السنة الهجرية'],
        '2025-09-04' => ['Mawlid', 'المولد النبوي'],
        // 2026
        '2026-03-20' => ['Eid al-Fitr', 'عيد الفطر'],
        '2026-03-21' => ['Eid al-Fitr', 'عيد الفطر'],
        '2026-03-22' => ['Eid al-Fitr', 'عيد الفطر'],
        '2026-04-13' => ['Sham El-Nessim', 'شم النسيم'],
        '2026-05-27' => ['Eid al-Adha', 'عيد الأضحى'],
        '2026-05-28' => ['Eid al-Adha', 'عيد الأضحى'],
        '2026-05-29' => ['Eid al-Adha', 'عيد الأضحى'],
        '2026-05-30' => ['Eid al-Adha', 'عيد الأضحى'],
        '2026-06-17' => ['Islamic New Year', 'رأس السنة الهجرية'],
        '2026-08-26' => ['Mawlid', 'المولد النبوي'],
        // 2027
        '2027-03-09' => ['Eid al-Fitr', 'عيد الفطر'],
        '2027-03-10' => ['Eid al-Fitr', 'عيد الفطر'],
        '2027-03-11' => ['Eid al-Fitr', 'عيد الفطر'],
        '2027-05-03' => ['Sham El-Nessim', 'شم النسيم'],
        '2027-05-16' => ['Eid al-Adha', 'عيد الأضحى'],
        '2027-05-17' => ['Eid al-Adha', 'عيد الأضحى'],
        '2027-05-18' => ['Eid al-Adha', 'عيد الأضحى'],
        '2027-05-19' => ['Eid al-Adha', 'عيد الأضحى'],
        '2027-06-06' => ['Islamic New Year', 'رأس السنة الهجرية'],
        '2027-08-14' => ['Mawlid', 'المولد النبوي'],
    ];

    private const ESTIMATE_NOTE = 'Date is an estimate pending official confirmation (moon-sighting / Gazette decree).';

    public function run(): void
    {
        $map = $this->buildMap();

        foreach ($map as $date => $row) {
            PublicHoliday::firstOrCreate(
                ['date' => $date],
                [
                    'name' => $row['name'],
                    'name_ar' => $row['name_ar'],
                    'notes' => $row['notes'],
                ],
            );
        }
    }

    /**
     * @return array<string, array{name: string, name_ar: string, notes: string|null}>
     */
    public function buildMap(): array
    {
        $map = [];

        foreach (self::YEARS as $year) {
            foreach (self::FIXED as $fixed) {
                $date = sprintf('%04d-%02d-%02d', $year, $fixed['month'], $fixed['day']);
                $this->put($map, $date, [
                    'name' => $fixed['name'],
                    'name_ar' => $fixed['name_ar'],
                    'notes' => null,
                ]);
            }
        }

        foreach (self::MOVABLE as $date => [$name, $nameAr]) {
            $this->put($map, $date, [
                'name' => $name,
                'name_ar' => $nameAr,
                'notes' => self::ESTIMATE_NOTE,
            ]);
        }

        ksort($map);

        return $map;
    }

    /**
     * @param  array<string, array{name: string, name_ar: string, notes: string|null}>  $map
     * @param  array{name: string, name_ar: string, notes: string|null}  $row
     */
    public function put(array &$map, string $date, array $row): void
    {
        if (! isset($map[$date])) {
            $map[$date] = $row;

            return;
        }

        $existing = $map[$date];
        $map[$date] = [
            'name' => Str::limit($existing['name'].' / '.$row['name'], 128, ''),
            'name_ar' => Str::limit(
                trim($existing['name_ar'].' / '.$row['name_ar'], ' /'),
                128,
                '',
            ),
            'notes' => $this->mergeNotes($existing['notes'], $row['notes']),
        ];
    }

    private function mergeNotes(?string $a, ?string $b): ?string
    {
        $parts = array_values(array_filter([$a, $b], fn ($note) => is_string($note) && $note !== ''));

        if ($parts === []) {
            return null;
        }

        return implode("\n", array_unique($parts));
    }
}
