<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Merges the per-assessment category copies into one global set of skill
 * domains, and backfills everything that used to derive its assessment from
 * `categories.assessment_id`.
 *
 * ONE-WAY. down() cannot recreate the deleted rows with their original ids,
 * so restore from a dump if this needs undoing. `category_merge_audit` records
 * what moved, for forensics only.
 *
 * DML only — no schema changes — so the whole thing runs in a real transaction.
 * On a fresh database (migrate:fresh, RefreshDatabase) `categories` is still
 * empty at this point and the whole migration is a no-op; the seeders create
 * the global set directly.
 *
 * Deliberately NOT remapped: activity_log.properties. It is an immutable audit
 * trail of what happened at the time; rewriting it would falsify history.
 */
return new class extends Migration
{
    /** Tables carrying a plain category_id FK that must follow the merge. */
    private const CHILD_TABLES = [
        'questions',
        'options',
        'recommendations',
        'attempt_category_scores',   // UNIQUE(attempt_id, category_id)  — guarded below
        'passport_designs',          // UNIQUE(journey_id, category_id)  — guarded below
        'group_posts',
        'plan_works',
        'passport_records',
        'career_paths',
        'levels',                    // no FK at all — silently keeps orphans unless remapped
    ];

    public function up(): void
    {
        if (DB::table('categories')->count() === 0) {
            return;   // fresh database — nothing to merge
        }

        DB::transaction(function () {
            $map = $this->buildMergeMap();

            // Steps 1-3 read categories.assessment_id, which the merge then destroys.
            $this->backfillQuestionAssessmentIds();
            $this->backfillCategoryScopedAssessmentIds('options');
            $this->backfillCategoryScopedAssessmentIds('recommendations');

            $this->backfillPivot($map);

            if ($map === []) {
                return;   // already global; the backfills above are idempotent
            }

            $this->guardUniqueCollisions($map);
            $this->remapChildTables($map);
            $this->remapJsonBlobs($map);
            $this->dedupeCategoryRecommendations($map);

            $this->audit('categories', 'delete', array_keys($map), $map);
            DB::table('categories')->whereIn('id', array_keys($map))->delete();
        });
    }

    /**
     * Reversing the merge is impossible — the duplicate rows and their original
     * ids are gone. Clearing the pivot and the backfilled columns is all that is
     * mechanically undoable, and it leaves the data WRONG (every question keeps
     * the merged category_id). Restore from a dump instead.
     */
    public function down(): void
    {
        DB::table('assessment_category')->delete();
        DB::table('questions')->update(['assessment_id' => null]);
    }

    /**
     * old category id => surviving (canonical) category id.
     *
     * Canonical = the LOWEST id per name_ar. On the production shape that keeps
     * ids 1-4 (the ids the passport UI and career_paths already depend on) and
     * still works if assessment 1 was deleted, unlike hardcoding 6->1.
     */
    private function buildMergeMap(): array
    {
        $byName = DB::table('categories')
            ->orderBy('id')
            ->get(['id', 'name_ar', 'weight', 'order', 'description_ar', 'description_en'])
            ->groupBy('name_ar');

        $map = [];

        foreach ($byName as $name => $rows) {
            $canonical = $rows->first();

            foreach ($rows->slice(1) as $duplicate) {
                // A duplicate that was edited away from its twin would lose those
                // edits silently. Refuse rather than guess which one is intended.
                foreach (['weight', 'description_ar', 'description_en'] as $field) {
                    if ($duplicate->{$field} !== $canonical->{$field}) {
                        throw new RuntimeException(
                            "Category {$duplicate->id} differs from canonical {$canonical->id} "
                            ."on '{$field}' (name: {$name}). Merging would discard that difference. "
                            .'Reconcile the rows by hand, then re-run.'
                        );
                    }
                }

                $map[$duplicate->id] = $canonical->id;
            }
        }

        return $map;
    }

    /** Every question inherits the assessment its category used to belong to. */
    private function backfillQuestionAssessmentIds(): void
    {
        DB::statement('
            UPDATE questions q
            JOIN categories c ON c.id = q.category_id
            SET q.assessment_id = c.assessment_id
            WHERE q.assessment_id IS NULL
        ');
    }

    /**
     * Category-scoped options/recommendations were implicitly per-assessment
     * because their category was. Once the category is shared, they must say so
     * themselves or they leak across every assessment in that domain.
     */
    private function backfillCategoryScopedAssessmentIds(string $table): void
    {
        DB::statement("
            UPDATE {$table} t
            JOIN categories c ON c.id = t.category_id
            SET t.assessment_id = c.assessment_id
            WHERE t.category_id IS NOT NULL AND t.assessment_id IS NULL
        ");
    }

    /** Records which assessments use which domains, mapped onto the survivors. */
    private function backfillPivot(array $map): void
    {
        $rows = DB::table('categories')
            ->whereNotNull('assessment_id')
            ->get(['id', 'assessment_id'])
            ->map(fn ($c) => [
                'assessment_id' => $c->assessment_id,
                'category_id'   => $map[$c->id] ?? $c->id,
            ])
            ->unique(fn ($r) => $r['assessment_id'].':'.$r['category_id'])
            ->values()
            ->all();

        if ($rows !== []) {
            DB::table('assessment_category')->insertOrIgnore($rows);
        }
    }

    /**
     * Both tables are UNIQUE on (owner, category_id), so a row can only collide
     * if one owner somehow holds BOTH a duplicate and its canonical twin. That
     * should be impossible (an attempt belongs to one assessment, and only that
     * assessment's categories are ever scored) — so if it happens, a scoring
     * invariant was already violated and a human should look, not this migration.
     */
    private function guardUniqueCollisions(array $map): void
    {
        $checks = [
            'attempt_category_scores' => 'attempt_id',
            'passport_designs'        => 'journey_id',
        ];

        foreach ($checks as $table => $owner) {
            foreach ($map as $old => $new) {
                $collisions = DB::table("{$table} as dup")
                    ->join("{$table} as canon", function ($join) use ($owner, $new) {
                        $join->on("canon.{$owner}", '=', "dup.{$owner}")
                            ->where('canon.category_id', '=', $new);
                    })
                    ->where('dup.category_id', $old)
                    ->pluck("dup.{$owner}")
                    ->all();

                if ($collisions !== []) {
                    throw new RuntimeException(
                        "{$table}: {$owner} ".implode(',', $collisions)
                        ." holds both category {$old} and its merge target {$new}. "
                        .'Remapping would violate the unique key. Resolve by hand, then re-run.'
                    );
                }
            }
        }
    }

    private function remapChildTables(array $map): void
    {
        foreach (self::CHILD_TABLES as $table) {
            if (! Schema::hasTable($table)) {
                continue;
            }

            foreach ($map as $old => $new) {
                $ids = DB::table($table)->where('category_id', $old)->pluck('id')->all();

                if ($ids === []) {
                    continue;
                }

                $this->audit($table, 'remap', $ids, array_fill_keys($ids, $new), $old);
                DB::table($table)->whereIn('id', $ids)->update(['category_id' => $new]);
            }
        }
    }

    /**
     * Raw category ids also live inside JSON: guided-reading prompts on the step
     * definition, and the student's own submitted answers.
     */
    private function remapJsonBlobs(array $map): void
    {
        foreach (DB::table('activities')->whereNotNull('config_json')->get(['id', 'config_json']) as $activity) {
            $config = json_decode((string) $activity->config_json, true);

            if (! is_array($config) || ! isset($config['prompts']) || ! is_array($config['prompts'])) {
                continue;
            }

            $changed = false;

            foreach ($config['prompts'] as $i => $prompt) {
                $id = (int) ($prompt['category_id'] ?? 0);

                if ($id && isset($map[$id])) {
                    $config['prompts'][$i]['category_id'] = $map[$id];
                    $changed = true;
                }
            }

            if ($changed) {
                DB::table('activities')->where('id', $activity->id)
                    ->update(['config_json' => json_encode($config, JSON_UNESCAPED_UNICODE)]);
            }
        }

        foreach (DB::table('step_submissions')->whereNotNull('content_json')->get(['id', 'content_json']) as $submission) {
            $content = json_decode((string) $submission->content_json, true);

            if (! is_array($content)) {
                continue;
            }

            $changed = false;

            foreach (['chosen_category_id', 'top_category_id'] as $key) {
                $id = (int) ($content[$key] ?? 0);

                if ($id && isset($map[$id])) {
                    $content[$key] = $map[$id];
                    $changed = true;
                }
            }

            if (isset($content['responses']) && is_array($content['responses'])) {
                foreach ($content['responses'] as $i => $response) {
                    $id = (int) (((array) $response)['category_id'] ?? 0);

                    if ($id && isset($map[$id])) {
                        $content['responses'][$i]['category_id'] = $map[$id];
                        $changed = true;
                    }
                }
            }

            if ($changed) {
                DB::table('step_submissions')->where('id', $submission->id)
                    ->update(['content_json' => json_encode($content, JSON_UNESCAPED_UNICODE)]);
            }
        }
    }

    /**
     * DuplicateAssessment cloned category recommendations twice, each copy with
     * one field wrong: once keeping the source's assessment_id (right category,
     * wrong assessment) and once keeping the source's category_id (right
     * assessment, wrong category). The two collapse onto the same (assessment,
     * category) here, so the merge would show students every recommendation
     * twice. Keep the lowest id of each identical set.
     */
    private function dedupeCategoryRecommendations(array $map): void
    {
        $targets = array_values(array_unique($map));

        $groups = DB::table('recommendations')
            ->whereIn('category_id', $targets)
            ->orderBy('id')
            ->get()
            ->groupBy(fn ($r) => implode('|', [
                $r->assessment_id, $r->category_id, $r->skill_id, $r->level_id,
                $r->title_ar, $r->body_ar, $r->min_score, $r->max_score, $r->type,
            ]));

        foreach ($groups as $rows) {
            if ($rows->count() < 2) {
                continue;
            }

            $redundant = $rows->slice(1)->pluck('id')->all();
            $keep      = $rows->first();

            $this->audit('recommendations', 'delete', $redundant, [], (int) $keep->category_id, [
                'reason'  => 'exact duplicate after category merge',
                'kept_id' => $keep->id,
            ]);

            DB::table('recommendations')->whereIn('id', $redundant)->delete();
        }
    }

    /**
     * @param  int[]  $ids
     * @param  array<int,int>  $newByRow
     */
    private function audit(string $table, string $action, array $ids, array $newByRow, ?int $oldCategoryId = null, array $context = []): void
    {
        if ($ids === []) {
            return;
        }

        DB::table('category_merge_audit')->insert(array_map(fn ($id) => [
            'table_name'      => $table,
            'action'          => $action,
            'row_id'          => $id,
            'old_category_id' => $oldCategoryId ?? $id,
            'new_category_id' => $newByRow[$id] ?? null,
            'context'         => $context ? json_encode($context, JSON_UNESCAPED_UNICODE) : null,
            'created_at'      => now(),
        ], $ids));
    }
};
