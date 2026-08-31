<?php

namespace Database\Factories;

use App\Models\Client;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\ProjectStatus;
use App\Models\Service;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Project>
 */
class ProjectFactory extends Factory
{
    protected $model = Project::class;

    /**
     * Monotonic per-process suffix guaranteeing every factory-generated
     * `code` is unique, without touching Faker's shared random stream (see
     * `definition()` for why that matters).
     */
    private static int $codeSequence = 0;

    public function definition(): array
    {
        // Match the customer's existing code convention: YY-LET+## — e.g.
        // 25-BLD7, 24-R12, 23-M03 — with a `-N` sequence suffix appended
        // for uniqueness (below). The old range (5 prefixes × 99 numbers =
        // 495 possible codes, no uniqueness guard) let a full test-suite
        // run comfortably exceed 495 plain `Project::factory()->create()`
        // calls with no `code` override, causing intermittent,
        // test-order-dependent `UniqueConstraintViolationException`s on
        // `projects.projects_code_unique` that had nothing to do with any
        // single test's own logic.
        //
        // The suffix comes from a plain static counter, NOT
        // `fake()->unique()`: `unique()` shares Faker's global random
        // stream, and consuming it here (even just changing the argument
        // range) shifts every *other* random value the rest of the test
        // suite draws afterward — which was observed to occasionally
        // relocate an unrelated pre-existing bug (an unbounded
        // Faker-generated project `name` long enough to overflow the
        // `code` column when `ProjectCodeGenerator` regenerates it on
        // update) onto a different, unsuspecting test. A static counter
        // guarantees uniqueness with the exact same Faker call footprint
        // as before, so it doesn't reshuffle anything else.
        $year = (int) date('y');
        $prefix = fake()->randomElement(['BLD', 'R', 'M', 'ST', 'CW']);
        $num = fake()->numberBetween(1, 99);

        return [
            'code' => sprintf('%02d-%s%d-%d', $year, $prefix, $num, ++self::$codeSequence),
            'name' => fake()->company().' — '.fake()->catchPhrase(),
            // The factory creates related rows on demand — callers can
            // override any of these with `->for($client, 'client')` etc.
            'client_id' => Client::factory(),
            'service_id' => Service::factory(),
            'project_kind_id' => ProjectKind::factory(),
            // Defaults to the (non-terminal) "Active" status — the new FK
            // equivalent of the old `status = 'active'`.
            'project_status_id' => fn () => ProjectStatus::firstOrCreate(
                ['name' => 'Active'],
                ['color' => '#2563eb', 'order' => 1, 'is_default' => true, 'is_terminal' => false],
            )->id,
        ];
    }

    /** A project on the terminal "Archived" status (old `status = 'archived'`). */
    public function archived(): static
    {
        return $this->state(fn () => [
            'project_status_id' => ProjectStatus::firstOrCreate(
                ['name' => 'Archived'],
                ['color' => '#6b7280', 'order' => 4, 'is_default' => false, 'is_terminal' => true],
            )->id,
        ]);
    }

    /**
     * Mirror `accountant_id` onto the `project_accountant` pivot so tests
     * that only set the legacy FK still pass once scoping reads the pivot.
     */
    public function configure(): static
    {
        return $this->afterCreating(function (Project $project): void {
            if ($project->accountant_id) {
                $project->accountants()->syncWithoutDetaching([$project->accountant_id]);
            }
        });
    }
}
