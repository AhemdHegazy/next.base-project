<?php

use App\Domain\Levels\Actions\GenerateDefaultLevels;
use App\Domain\Levels\LevelBandsAlreadyExist;
use App\Models\Level;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
 * Isolated in-memory SQLite rather than RefreshDatabase — see LevelResolutionTest.
 */
beforeEach(function () {
    config(['activitylog.enabled' => false]);
    config(['database.connections.sqlite_generate' => [
        'driver'                  => 'sqlite',
        'database'                => ':memory:',
        'prefix'                  => '',
        'foreign_key_constraints' => false,
    ]]);
    config(['database.default' => 'sqlite_generate']);
    DB::purge('sqlite_generate');
    DB::setDefaultConnection('sqlite_generate');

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

    // Needed by the Assessment::levels() relation test below.
    Schema::create('assessments', function (Blueprint $t) {
        $t->id();
        $t->string('title_ar')->nullable();
        $t->string('title_en')->nullable();
        $t->string('slug')->nullable();
        $t->timestamps();
    });
});

afterEach(function () {
    Schema::dropIfExists('assessments');
    Schema::dropIfExists('levels');
});

it('writes the three assessment bands', function () {
    $bands = (new GenerateDefaultLevels())->execute('assessment', 9);

    expect($bands)->toHaveCount(3);
    expect($bands->pluck('name_ar')->all())->toBe(['منخفض', 'متوسط', 'مرتفع']);
    expect($bands->pluck('min_score')->all())->toBe([40, 94, 148]);
    expect($bands->pluck('max_score')->all())->toBe([93, 147, 200]);
    expect($bands->pluck('assessment_id')->unique()->all())->toBe([9]);
    expect(Level::where('type', 'assessment')->count())->toBe(3);
});

it('writes the three domain bands', function () {
    $bands = (new GenerateDefaultLevels())->execute('category', 4);

    expect($bands->pluck('min_score')->all())->toBe([10, 24, 38]);
    expect($bands->pluck('category_id')->unique()->all())->toBe([4]);
    expect($bands->pluck('color')->all())->toBe(['#cc1e1e', '#00c0f0', '#299900']);
});

it('refuses a scope that already has bands', function () {
    $action = new GenerateDefaultLevels();
    $action->execute('assessment', 9);

    expect($action->existsFor('assessment', 9))->toBeTrue();

    $action->execute('assessment', 9);
})->throws(LevelBandsAlreadyExist::class);

it('treats each owner as its own scope', function () {
    $action = new GenerateDefaultLevels();
    $action->execute('assessment', 1);
    $action->execute('assessment', 2);

    expect(Level::where('type', 'assessment')->count())->toBe(6);
    expect($action->existsFor('assessment', 3))->toBeFalse();
});

it('does not confuse an assessment scope with a domain scope', function () {
    $action = new GenerateDefaultLevels();
    $action->execute('assessment', 1);

    // Same owner id, different type — must still be generatable.
    expect($action->existsFor('category', 1))->toBeFalse();

    $action->execute('category', 1);

    expect(Level::count())->toBe(6);
});

it('scopes the assessment levels relation to assessment bands', function () {
    $assessment = App\Models\Assessment::create([
        'title_ar' => 'القبلي', 'title_en' => 'Pre', 'slug' => 'pre',
    ]);

    // A domain band carrying an assessment_id, exactly as the seeder writes it.
    Level::create([
        'name_ar' => 'منخفض', 'min_score' => 10, 'max_score' => 23,
        'order' => 1, 'type' => 'category', 'assessment_id' => $assessment->id, 'category_id' => 1,
    ]);
    Level::create([
        'name_ar' => 'منخفض', 'min_score' => 40, 'max_score' => 93,
        'order' => 1, 'type' => 'assessment', 'assessment_id' => $assessment->id,
    ]);

    $levels = $assessment->levels()->get();

    // The domain band must NOT come through, or duplicating clones it onto the copy.
    expect($levels)->toHaveCount(1);
    expect($levels->first()->type)->toBe('assessment');
});
