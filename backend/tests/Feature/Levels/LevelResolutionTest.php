<?php

use App\Models\Level;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
 * Level band resolution on RAW POINTS.
 *
 * Runs on an isolated in-memory SQLite connection instead of RefreshDatabase:
 * the full migration set has a pre-existing ordering bug (group_posts
 * FK-references `categories` before it is created), which breaks migrate:fresh
 * for the whole suite. Only the `levels` table is needed here.
 */
beforeEach(function () {
    config(['activitylog.enabled' => false]);
    config(['database.connections.sqlite_levels' => [
        'driver'                  => 'sqlite',
        'database'                => ':memory:',
        'prefix'                  => '',
        'foreign_key_constraints' => false,
    ]]);
    config(['database.default' => 'sqlite_levels']);
    DB::purge('sqlite_levels');
    DB::setDefaultConnection('sqlite_levels');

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
    Schema::dropIfExists('levels');
});

/** The three assessment bands on assessment 1, plus the three domain bands on domain 1. */
function seedBands(): void
{
    foreach ([[40, 93, 'منخفض'], [94, 147, 'متوسط'], [148, 200, 'مرتفع']] as $i => [$min, $max, $name]) {
        Level::create([
            'name_ar' => $name, 'name_en' => 'A'.$i, 'min_score' => $min, 'max_score' => $max,
            'order' => $i + 1, 'type' => 'assessment', 'assessment_id' => 1,
        ]);
    }

    foreach ([[10, 23, 'منخفض'], [24, 37, 'متوسط'], [38, 50, 'مرتفع']] as $i => [$min, $max, $name]) {
        Level::create([
            'name_ar' => $name, 'name_en' => 'C'.$i, 'min_score' => $min, 'max_score' => $max,
            'order' => $i + 1, 'type' => 'category', 'category_id' => 1,
        ]);
    }
}

it('resolves an assessment score to the covering band', function () {
    seedBands();

    expect(Level::forAssessment(1, 40)->name_ar)->toBe('منخفض');
    expect(Level::forAssessment(1, 93)->name_ar)->toBe('منخفض');
    expect(Level::forAssessment(1, 94)->name_ar)->toBe('متوسط');
    expect(Level::forAssessment(1, 132)->name_ar)->toBe('متوسط');
    expect(Level::forAssessment(1, 148)->name_ar)->toBe('مرتفع');
    expect(Level::forAssessment(1, 200)->name_ar)->toBe('مرتفع');
});

it('resolves a domain score to the covering band', function () {
    seedBands();

    expect(Level::forCategory(1, 10)->name_ar)->toBe('منخفض');
    expect(Level::forCategory(1, 30)->name_ar)->toBe('متوسط');
    // The bug this replaces: full marks used to resolve to متوسط via the
    // assessment's 94–147 band, because 100 was a percentage.
    expect(Level::forCategory(1, 50)->name_ar)->toBe('مرتفع');
});

it('never leaves a scope that has bands of its own', function () {
    seedBands();

    // 0 points (every question skipped) is below every assessment band. It must
    // clamp to the assessment's lowest band, NOT borrow the domain's 10–23.
    $level = Level::forAssessment(1, 0);
    expect($level->name_ar)->toBe('منخفض')
        ->and($level->type)->toBe('assessment');

    // Above the ceiling clamps to the highest band of the same scope.
    $level = Level::forCategory(1, 500);
    expect($level->name_ar)->toBe('مرتفع')
        ->and($level->type)->toBe('category');
});

it('falls back to unowned bands of the same type', function () {
    Level::create([
        'name_ar' => 'عام', 'name_en' => 'Shared', 'min_score' => 0, 'max_score' => 999,
        'order' => 1, 'type' => 'assessment', 'assessment_id' => null,
    ]);

    // Assessment 42 has no bands of its own, so the unowned set applies.
    expect(Level::forAssessment(42, 55)->name_ar)->toBe('عام');
});

it('returns null rather than borrowing another type\'s bands', function () {
    seedBands();

    // Skills have no bands. The old resolver's last tier would have matched the
    // domain's 38–50 band here; resolution must never cross type.
    expect(Level::forSkill(1, 45))->toBeNull();
    expect(Level::forSkill(null, 45))->toBeNull();
});

it('no longer exposes the scope-blind lookup', function () {
    expect(method_exists(Level::class, 'forScore'))->toBeFalse();
});
