<?php

namespace App\Domain\SiteConfig\Actions;

use App\Domain\SiteConfig\Services\SiteConfigService;
use App\Models\LandingStat;
use Illuminate\Support\Facades\DB;

class UpdateLandingStats
{
    /**
     * Bulk-updates the fixed set of stat cards. Rows are matched by id and
     * anything not listed is left untouched.
     *
     * @param  array<int, array<string, mixed>>  $stats
     * @return \Illuminate\Database\Eloquent\Collection<int, LandingStat>
     */
    public function execute(array $stats)
    {
        DB::transaction(function () use ($stats) {
            foreach ($stats as $row) {
                $stat = LandingStat::find($row['id']);

                if (! $stat) {
                    continue;
                }

                $stat->update(collect($row)->except('id')->all());
            }
        });

        SiteConfigService::flush();

        return LandingStat::orderBy('order')->orderBy('id')->get();
    }
}
