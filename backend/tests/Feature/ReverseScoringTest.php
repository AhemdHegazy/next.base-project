<?php

use App\Domain\Assessments\Actions\SaveAnswer;
use App\Models\AssessmentAttempt;
use App\Models\Option;
use App\Models\Question;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Reverse-scoring for Likert assessments (assessment "القبلي", id 1).
 *
 * Runs on an isolated in-memory SQLite connection instead of RefreshDatabase:
 * the full migration set has a pre-existing ordering bug (group_posts FK-references
 * `categories` before it is created), which breaks migrate:fresh for the whole suite.
 * Here we build only the tables SaveAnswer touches and exercise the action directly.
 */
beforeEach(function () {
    config(['activitylog.enabled' => false]);
    config(['database.connections.sqlite_reverse' => [
        'driver'                  => 'sqlite',
        'database'                => ':memory:',
        'prefix'                  => '',
        'foreign_key_constraints' => false,
    ]]);
    config(['database.default' => 'sqlite_reverse']);
    \Illuminate\Support\Facades\DB::purge('sqlite_reverse');
    \Illuminate\Support\Facades\DB::setDefaultConnection('sqlite_reverse');

    Schema::create('assessments', function (Blueprint $t) {
        $t->id();
        $t->string('title_ar')->nullable();
        $t->timestamps();
    });
    // Domains are global — no assessment_id here; the link lives in the pivot.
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
        $t->text('text_en')->nullable();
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
        $t->string('text_en')->nullable();
        $t->integer('weight')->default(0);
        $t->string('type')->nullable();
        $t->integer('order')->default(0);
        $t->timestamps();
    });
    Schema::create('assessment_attempts', function (Blueprint $t) {
        $t->id();
        $t->unsignedBigInteger('student_id')->nullable();
        $t->unsignedBigInteger('assessment_id');
        $t->string('status')->default('in_progress');
        $t->timestamp('started_at')->nullable();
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
});

afterEach(function () {
    Schema::dropIfExists('student_answers');
    Schema::dropIfExists('assessment_attempts');
    Schema::dropIfExists('options');
    Schema::dropIfExists('questions');
    Schema::dropIfExists('assessment_category');
    Schema::dropIfExists('categories');
    Schema::dropIfExists('assessments');
});

function seedLikert(): array
{
    \Illuminate\Support\Facades\DB::table('assessments')->insert(['id' => 1, 'title_ar' => 'القبلي']);
    \Illuminate\Support\Facades\DB::table('categories')->insert([
        'id' => 1, 'name_ar' => 'المهارات الذهنية', 'weight' => 1, 'order' => 1,
    ]);
    \Illuminate\Support\Facades\DB::table('assessment_category')->insert([
        'assessment_id' => 1, 'category_id' => 1,
    ]);

    $reverseQ  = Question::create([
        'assessment_id' => 1, 'category_id' => 1, 'text_ar' => 'reverse item', 'text_en' => 'reverse item',
        'type' => 'single_choice', 'is_reverse' => true, 'points' => 1, 'order' => 1, 'is_active' => true,
    ]);
    $positiveQ = Question::create([
        'assessment_id' => 1, 'category_id' => 1, 'text_ar' => 'positive item', 'text_en' => 'positive item',
        'type' => 'single_choice', 'is_reverse' => false, 'points' => 1, 'order' => 2, 'is_active' => true,
    ]);

    // Assessment-level Likert options (question_id = null) on the positive 1..5 scale.
    $always = Option::create(['assessment_id' => 1, 'text_ar' => 'دائما',   'weight' => 5, 'type' => 'positive', 'order' => 1]);
    $never  = Option::create(['assessment_id' => 1, 'text_ar' => 'إطلاقًا', 'weight' => 1, 'type' => 'positive', 'order' => 5]);

    $attempt = AssessmentAttempt::create([
        'student_id' => 1, 'assessment_id' => 1, 'status' => 'in_progress', 'started_at' => now(),
    ]);

    return compact('reverseQ', 'positiveQ', 'always', 'never', 'attempt');
}

it('inverts the option weight for a reverse question', function () {
    ['reverseQ' => $reverseQ, 'always' => $always, 'never' => $never, 'attempt' => $attempt] = seedLikert();
    $action = new SaveAnswer();

    // "دائما" (weight 5) on a reverse item earns the LOWEST points: 6 - 5 = 1
    $answer = $action->execute($attempt, $reverseQ, $always);
    expect((int) $answer->points_earned)->toBe(1);

    // "إطلاقًا" (weight 1) on a reverse item earns the HIGHEST points: 6 - 1 = 5
    $answer = $action->execute($attempt, $reverseQ, $never);
    expect((int) $answer->points_earned)->toBe(5);
});

it('keeps the option weight unchanged for a positive question', function () {
    ['positiveQ' => $positiveQ, 'always' => $always, 'never' => $never, 'attempt' => $attempt] = seedLikert();
    $action = new SaveAnswer();

    // "دائما" (weight 5) on a positive item earns 5
    $answer = $action->execute($attempt, $positiveQ, $always);
    expect((int) $answer->points_earned)->toBe(5);

    // "إطلاقًا" (weight 1) on a positive item earns 1
    $answer = $action->execute($attempt, $positiveQ, $never);
    expect((int) $answer->points_earned)->toBe(1);
});
