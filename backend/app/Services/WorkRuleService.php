<?php

namespace App\Services;

use App\Models\User;
use App\Models\WorkRule;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Read + write API for the `work_rules` singleton row.
 *
 * `current()` is the hot path — it's read by the employee form helper,
 * the admin settings page, and (eventually) Phase 5 payroll. The row
 * is cached for 60 s to avoid hammering the DB on every render, and
 * flushed whenever `update()` runs so admin changes propagate fast.
 *
 * If the row doesn't exist yet (e.g. a fresh install without the
 * seeder having run), `current()` creates it with the spec defaults.
 * That keeps every other part of the system safe from a missing row.
 */
class WorkRuleService
{
    /** Cache TTL in seconds. Short enough that admin edits propagate quickly. */
    private const CACHE_TTL = 60;

    /** Single cache key — only one row ever, so no per-id keying. */
    private const CACHE_KEY = 'work_rules:current';

    /**
     * The one and only work rules row. Creates it with spec defaults
     * if missing so the rest of the app is never blocked on a seeder.
     */
    public function current(): WorkRule
    {
        return Cache::remember(self::CACHE_KEY, self::CACHE_TTL, function (): WorkRule {
            return WorkRule::query()->first() ?? WorkRule::create([
                'standard_hours_per_day' => 8,
                'standard_working_days_per_month' => 22,
                'overtime_multiplier' => 1.5,
                'weekend_days' => WorkRule::DEFAULT_WEEKEND_DAYS,
            ]);
        });
    }

    /**
     * @param array{
     *     standard_hours_per_day?: float,
     *     standard_working_days_per_month?: int,
     *     overtime_multiplier?: float,
     * } $data
     */
    public function update(array $data, User $admin): WorkRule
    {
        return DB::transaction(function () use ($data, $admin): WorkRule {
            $rule = $this->current();
            $rule->update([
                ...$data,
                'updated_by' => $admin->id,
            ]);

            $this->flush();

            return $rule->fresh();
        });
    }

    /** Clear the 60-second cache. Called automatically on update(). */
    public function flush(): void
    {
        Cache::forget(self::CACHE_KEY);
    }
}
