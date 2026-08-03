<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * A skill now belongs to a skill domain directly.
 *
 * Until now the skill -> domain link only existed indirectly, through
 * questions (which carry both category_id and skill_id). That derivation is
 * lossy: StepController::loadTopSkills had to `->unique('skill_id')` and
 * silently dropped a domain whenever the same skill was used by questions in
 * more than one. Making the link explicit lets the admin UI set it, lets the
 * question form filter skills by domain, and lets every read path resolve a
 * skill's domain without a join.
 *
 * The column is left nullable and enforced as `required` in the form requests
 * instead — the same convention questions.skill_id already uses. The backfill
 * below assigns every existing skill, so nothing is NULL in practice.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('skills', 'category_id')) {
            return;
        }

        Schema::table('skills', function (Blueprint $table) {
            $table->foreignId('category_id')->nullable()->after('id')
                ->constrained('categories')->nullOnDelete();
        });

        $this->backfill();
    }

    public function down(): void
    {
        if (! Schema::hasColumn('skills', 'category_id')) {
            return;
        }

        Schema::table('skills', function (Blueprint $table) {
            $table->dropForeign(['category_id']);
            $table->dropColumn('category_id');
        });
    }

    /**
     * Give each existing skill the domain most of its questions sit in.
     * Skills with no questions yet fall back to the lowest-`order` domain.
     */
    private function backfill(): void
    {
        $fallback = DB::table('categories')->orderBy('order')->orderBy('id')->value('id');

        if ($fallback === null) {
            // Fresh install: the seeders create categories and skills together,
            // with category_id already set. Nothing to backfill.
            return;
        }

        // One row per (skill, domain) pair with its question count; ordering by
        // count means the last write per skill wins the majority.
        $tallies = DB::table('questions')
            ->select('skill_id', 'category_id', DB::raw('COUNT(*) as total'))
            ->whereNotNull('skill_id')
            ->groupBy('skill_id', 'category_id')
            ->orderBy('total')
            ->get();

        $winner = [];
        foreach ($tallies as $row) {
            $winner[$row->skill_id] = $row->category_id;
        }

        foreach ($winner as $skillId => $categoryId) {
            DB::table('skills')->where('id', $skillId)->update(['category_id' => $categoryId]);
        }

        DB::table('skills')->whereNull('category_id')->update(['category_id' => $fallback]);
    }
};
