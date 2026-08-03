<?php

use App\Domain\Assessments\Services\AssessmentScoringService;
use App\Models\AssessmentAttempt;
use App\Models\AttemptCategoryScore;
use App\Models\Level;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
 * Scoring resolves levels from RAW EARNED POINTS.
 *
 * Isolated in-memory SQLite rather than RefreshDatabase — the migration set has
 * a pre-existing ordering bug that breaks migrate:fresh for the whole suite.
 * See ReverseScoringTest for the same pattern.
 */
beforeEach(function () {
    config(['activitylog.enabled' => false]);
    config(['database.connections.sqlite_scoring' => [
        'driver'                  => 'sqlite',
        'database'                => ':memory:',
        'prefix'                  => '',
        'foreign_key_constraints' => false,
    ]]);
    config(['database.default' => 'sqlite_scoring']);
    DB::purge('sqlite_scoring');
    DB::setDefaultConnection('sqlite_scoring');

    Schema::create('assessments', function (Blueprint $t) {
        $t->id();
        $t->string('title_ar')->nullable();
        $t->integer('pass_score')->default(60);
        $t->timestamps();
    });
    Schema::create('categories', function (Blueprint $t) {
        $t->id();
        $t->string('name_ar')->nullable();
        $t->integer('weight')->default(1);
        $t->integer('order')->default(0);
        $t->timestamps();
    });
    Schema::create('assessment_category', function (Blueprint $t) {
        $t->unsignedBigInteger('assessment_id');
        $t->unsignedBigInteger('category_id');
        $t->primary(['assessment_id', 'category_id']);
    });
    Schema::create('questions', function (Blueprint $t) {
        $t->id();
        $t->unsignedBigInteger('assessment_id');
        $t->unsignedBigInteger('category_id');
        $t->unsignedBigInteger('skill_id')->nullable();
        $t->unsignedBigInteger('level_id')->nullable();
        $t->text('text_ar')->nullable();
        $t->string('type')->default('single_choice');
        $t->boolean('is_reverse')->default(false);
        $t->integer('points')->default(1);
        $t->integer('order')->default(0);
        $t->boolean('is_active')->default(true);
        $t->timestamps();
    });
    Schema::create('options', function (Blueprint $t) {
        $t->id();
        $t->unsignedBigInteger('assessment_id')->nullable();
        $t->unsignedBigInteger('category_id')->nullable();
        $t->unsignedBigInteger('question_id')->nullable();
        $t->string('text_ar')->nullable();
        $t->integer('weight')->default(0);
        $t->string('type')->nullable();
        $t->integer('order')->default(0);
        $t->timestamps();
    });
    Schema::create('assessment_attempts', function (Blueprint $t) {
        $t->id();
        $t->unsignedBigInteger('student_id')->nullable();
        $t->unsignedBigInteger('assessment_id');
        $t->unsignedBigInteger('level_id')->nullable();
        $t->integer('total_score_percentage')->nullable();
        $t->boolean('passed')->nullable();
        $t->string('status')->default('in_progress');
        $t->timestamp('started_at')->nullable();
        $t->timestamp('completed_at')->nullable();
        $t->timestamps();
    });
    Schema::create('student_answers', function (Blueprint $t) {
        $t->id();
        $t->unsignedBigInteger('attempt_id');
        $t->unsignedBigInteger('question_id');
        $t->unsignedBigInteger('option_id')->nullable();
        $t->boolean('is_correct')->default(false);
        $t->integer('points_earned')->default(0);
        $t->timestamps();
    });
    Schema::create('attempt_category_scores', function (Blueprint $t) {
        $t->id();
        $t->unsignedBigInteger('attempt_id');
        $t->unsignedBigInteger('category_id');
        $t->unsignedBigInteger('level_id')->nullable();
        $t->integer('total_points')->default(0);
        $t->integer('earned_points')->default(0);
        $t->integer('score_percentage')->default(0);
        $t->timestamps();
    });
    Schema::create('attempt_skill_scores', function (Blueprint $t) {
        $t->id();
        $t->unsignedBigInteger('attempt_id');
        $t->unsignedBigInteger('skill_id');
        $t->unsignedBigInteger('level_id')->nullable();
        $t->integer('total_points')->default(0);
        $t->integer('earned_points')->default(0);
        $t->integer('score_percentage')->default(0);
        $t->timestamps();
    });
    Schema::create('levels', function (Blueprint $t) {
        $t->id();
        $t->string('name_ar')->nullable();
        $t->string('name_en')->nullable();
        $t->text('description_ar')->nullable();
        $t->text('description_en')->nullable();
        $t->integer('min_score')->default(0);
        $t->integer('max_score')->default(100);
        $t->string('color')->nullable();
        $t->integer('order')->default(0);
        $t->unsignedBigInteger('assessment_id')->nullable();
        $t->unsignedBigInteger('category_id')->nullable();
        $t->unsignedBigInteger('skill_id')->nullable();
        $t->string('type')->default('assessment');
        $t->timestamps();
    });
});

afterEach(function () {
    foreach ([
        'levels', 'attempt_skill_scores', 'attempt_category_scores', 'student_answers',
        'assessment_attempts', 'options', 'questions', 'assessment_category',
        'categories', 'assessments',
    ] as $table) {
        Schema::dropIfExists($table);
    }
});

/**
 * One assessment, 4 domains × 10 questions (the real shape: 40 items, 200 pts).
 * Every question in domain $d is answered with $pointsPerAnswer[$d] points.
 *
 * @param  array<int, int>  $pointsPerAnswer  domain id => points earned per question (0–5)
 */
function seedAttempt(array $pointsPerAnswer): AssessmentAttempt
{
    DB::table('assessments')->insert(['id' => 1, 'title_ar' => 'القبلي', 'pass_score' => 60]);

    foreach ([1, 2, 3, 4] as $categoryId) {
        DB::table('categories')->insert([
            'id' => $categoryId, 'name_ar' => 'مجال '.$categoryId, 'weight' => 1, 'order' => $categoryId,
        ]);
        DB::table('assessment_category')->insert(['assessment_id' => 1, 'category_id' => $categoryId]);
    }

    // Assessment bands (40–200) and domain bands (10–50) on every domain.
    foreach ([[40, 93, 'منخفض'], [94, 147, 'متوسط'], [148, 200, 'مرتفع']] as $i => [$min, $max, $name]) {
        Level::create([
            'name_ar' => $name, 'min_score' => $min, 'max_score' => $max,
            'order' => $i + 1, 'type' => 'assessment', 'assessment_id' => 1,
        ]);
    }
    foreach ([1, 2, 3, 4] as $categoryId) {
        foreach ([[10, 23, 'منخفض'], [24, 37, 'متوسط'], [38, 50, 'مرتفع']] as $i => [$min, $max, $name]) {
            Level::create([
                'name_ar' => $name, 'min_score' => $min, 'max_score' => $max,
                'order' => $i + 1, 'type' => 'category', 'category_id' => $categoryId,
            ]);
        }
    }

    $attempt = AssessmentAttempt::create([
        'student_id' => 1, 'assessment_id' => 1, 'status' => 'in_progress', 'started_at' => now(),
    ]);

    $questionId = 0;
    foreach ([1, 2, 3, 4] as $categoryId) {
        for ($n = 0; $n < 10; $n++) {
            $questionId++;
            DB::table('questions')->insert([
                'id' => $questionId, 'assessment_id' => 1, 'category_id' => $categoryId,
                'text_ar' => 'q'.$questionId, 'type' => 'single_choice', 'points' => 1,
                'order' => $n, 'is_active' => true,
            ]);
            DB::table('student_answers')->insert([
                'attempt_id' => $attempt->id, 'question_id' => $questionId,
                'points_earned' => $pointsPerAnswer[$categoryId], 'is_correct' => false,
            ]);
        }
    }

    return $attempt;
}

it('labels a domain at full marks مرتفع', function () {
    // 5 points × 10 questions = 50 raw points in every domain — the top band.
    $attempt = seedAttempt([1 => 5, 2 => 5, 3 => 5, 4 => 5]);

    (new AssessmentScoringService())->score($attempt);

    $score = AttemptCategoryScore::where('attempt_id', $attempt->id)->where('category_id', 1)->first();

    expect((int) $score->earned_points)->toBe(50);
    expect($score->level->name_ar)->toBe('مرتفع');
});

it('labels a mid-range domain from its points, not its percentage', function () {
    // 3 × 10 = 30 raw points → inside the domain's 24–37 band → متوسط.
    // The same score as a percentage is 60, which is past the 50 ceiling and
    // would clamp to مرتفع — so this case tells the two scales apart, where
    // full marks (100% and 50 pts both land on the top band) cannot.
    $attempt = seedAttempt([1 => 3, 2 => 3, 3 => 3, 4 => 3]);

    (new AssessmentScoringService())->score($attempt);

    $score = AttemptCategoryScore::where('attempt_id', $attempt->id)->where('category_id', 1)->first();

    expect((int) $score->earned_points)->toBe(30)
        ->and((int) $score->score_percentage)->toBe(60);
    expect($score->level->name_ar)->toBe('متوسط');
});

it('labels an assessment at 130 points متوسط', function () {
    // Per-question points by domain: 4, 4, 3, 2 over 10 questions each
    // → 40 + 40 + 30 + 20 = 130 raw points, inside the 94–147 band.
    $attempt = seedAttempt([1 => 4, 2 => 4, 3 => 3, 4 => 2]);

    (new AssessmentScoringService())->score($attempt);

    $attempt->refresh();

    expect($attempt->level->name_ar)->toBe('متوسط');
});

it('keeps the percentage and pass flag on the percentage scale', function () {
    $attempt = seedAttempt([1 => 5, 2 => 5, 3 => 5, 4 => 5]);

    (new AssessmentScoringService())->score($attempt);

    $attempt->refresh();

    // Full marks is still 100% and still a pass — the switch is level-only.
    expect((int) $attempt->total_score_percentage)->toBe(100)
        ->and((bool) $attempt->passed)->toBeTrue();
});

it('clamps an all-zero attempt to its own lowest band', function () {
    $attempt = seedAttempt([1 => 0, 2 => 0, 3 => 0, 4 => 0]);

    (new AssessmentScoringService())->score($attempt);

    $attempt->refresh();

    // 0 points is below the 40 floor. It must clamp to the assessment's own
    // منخفض, not borrow a domain band.
    expect($attempt->level->name_ar)->toBe('منخفض')
        ->and($attempt->level->type)->toBe('assessment');
});
