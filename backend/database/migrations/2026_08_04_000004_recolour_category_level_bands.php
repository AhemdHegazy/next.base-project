<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Recolour the seeded domain bands to the أحمر/أزرق/أخضر palette from the
 * scoring key.
 *
 * Their ranges (10–23 / 24–37 / 38–50) already match and are left alone — only
 * the colours were off. This cannot be left to GenerateDefaultLevels because
 * every domain already has bands, so the generate path never fires for them.
 *
 * Matched on name_ar rather than id so a database whose level ids drifted from
 * AssessmentLevelsSeeder is still corrected.
 */
return new class extends Migration
{
    private const PALETTE = [
        'منخفض' => '#cc1e1e',
        'متوسط' => '#00c0f0',
        'مرتفع' => '#299900',
    ];

    /** The palette these rows carried before, so a rollback is not lossy. */
    private const PREVIOUS = [
        'منخفض' => '#c705a3',
        'متوسط' => '#00bdb0',
        'مرتفع' => '#bbdb48',
    ];

    public function up(): void
    {
        $this->apply(self::PALETTE);
    }

    public function down(): void
    {
        $this->apply(self::PREVIOUS);
    }

    /** @param array<string, string> $palette */
    private function apply(array $palette): void
    {
        foreach ($palette as $name => $color) {
            DB::table('levels')
                ->where('type', 'category')
                ->where('name_ar', $name)
                ->update(['color' => $color]);
        }
    }
};
