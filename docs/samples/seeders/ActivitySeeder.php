<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\Activity;
use App\Models\Program;
use App\Models\ProgramStation;
use Illuminate\Database\Seeder;

class ActivitySeeder extends Seeder
{
    public function run(): void
    {
        // Load the program tree from the same JSON we ship in docs/seeds/.
        // Keeping the source of truth as JSON means the program shape is
        // editable without code changes and easy to diff in PRs.
        $tree = json_decode(
            (string) file_get_contents(database_path('seeders/data/program_sij_v1.json')),
            associative: true,
            flags: JSON_THROW_ON_ERROR,
        );

        $program = Program::firstOrCreate(
            ['code' => $tree['program']['code']],
            $tree['program'] + ['created_by' => 1]
        );

        foreach ($tree['stations'] as $st) {
            $activities = $st['activities'];
            unset($st['activities']);

            $station = ProgramStation::firstOrCreate(
                ['program_id' => $program->id, 'code' => $st['code']],
                array_merge($st, ['program_id' => $program->id])
            );

            foreach ($activities as $act) {
                Activity::firstOrCreate(
                    ['program_station_id' => $station->id, 'code' => $act['code']],
                    array_merge($act, ['program_station_id' => $station->id])
                );
            }
        }
    }
}
