<?php

use App\Domain\Levels\DefaultLevelBands;

/*
 * Pure value class — no database, so no schema scaffolding needed here.
 */

it('exposes only the types it can generate for', function () {
    expect(DefaultLevelBands::types())->toBe(['assessment', 'category']);
});

it('builds the assessment bands from the scoring key', function () {
    $rows = DefaultLevelBands::rowsFor('assessment', 7);

    expect($rows)->toHaveCount(3);

    expect(array_column($rows, 'name_ar'))->toBe(['منخفض', 'متوسط', 'مرتفع']);
    expect(array_column($rows, 'name_en'))->toBe(['Low', 'Medium', 'High']);
    expect(array_column($rows, 'min_score'))->toBe([40, 94, 148]);
    expect(array_column($rows, 'max_score'))->toBe([93, 147, 200]);
    expect(array_column($rows, 'color'))->toBe(['#cc1e1e', '#00c0f0', '#299900']);
    expect(array_column($rows, 'order'))->toBe([1, 2, 3]);
});

it('builds the category bands from the scoring key', function () {
    $rows = DefaultLevelBands::rowsFor('category', 3);

    expect(array_column($rows, 'min_score'))->toBe([10, 24, 38]);
    expect(array_column($rows, 'max_score'))->toBe([23, 37, 50]);
    // Same palette as the assessment bands — أحمر / أزرق / أخضر.
    expect(array_column($rows, 'color'))->toBe(['#cc1e1e', '#00c0f0', '#299900']);
});

it('sets only the owner column matching the type', function () {
    $row = DefaultLevelBands::rowsFor('assessment', 7)[0];

    expect($row['assessment_id'])->toBe(7)
        ->and($row['category_id'])->toBeNull()
        ->and($row['skill_id'])->toBeNull()
        ->and($row['type'])->toBe('assessment');

    $row = DefaultLevelBands::rowsFor('category', 3)[0];

    expect($row['category_id'])->toBe(3)
        ->and($row['assessment_id'])->toBeNull()
        ->and($row['skill_id'])->toBeNull()
        ->and($row['type'])->toBe('category');
});

it('refuses to invent bands for skills', function () {
    DefaultLevelBands::rowsFor('skill', 1);
})->throws(InvalidArgumentException::class);

it('allows a raw-point band above 100', function () {
    $rules = (new App\Http\Requests\Admin\StoreLevelRequest())->rules();

    // Points, not percent — the 148–200 band must pass validation.
    expect($rules['min_score'])->toContain('max:5000')
        ->and($rules['max_score'])->toContain('max:5000');
});

it('allows a raw-point band above 100 when updating', function () {
    $rules = (new App\Http\Requests\Admin\UpdateLevelRequest())->rules();

    expect($rules['min_score'])->toContain('max:5000')
        ->and($rules['max_score'])->toContain('max:5000');
});
