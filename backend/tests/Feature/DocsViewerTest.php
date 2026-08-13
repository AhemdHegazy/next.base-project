<?php

use App\Models\Doc;
use App\Models\DocSearchLog;
use App\Models\DocSection;
use App\Models\DocTag;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->section = DocSection::factory()->create(['title_ar' => 'البداية']);

    $this->publicDoc = Doc::factory()->forPublic()->create([
        'section_id' => $this->section->id,
        'title_ar' => 'ما هي المنصة',
        'search_text' => 'ما هي المنصة رحلة المعرفة',
    ]);
    $this->studentDoc = Doc::factory()->forStudents()->create([
        'section_id' => $this->section->id,
        'title_ar' => 'خريطة الرحلة',
        'search_text' => 'خريطة الرحلة والمحطات',
    ]);
    $this->teacherDoc = Doc::factory()->forTeachers()->create(['title_ar' => 'اعتماد الأنشطة']);
    $this->managerDoc = Doc::factory()->forManagers()->create(['title_ar' => 'إدارة المدارس']);
    $this->hiddenDoc = Doc::factory()->forPublic()->forStudents()->unpublished()->create([
        'title_ar' => 'مسودة غير منشورة',
    ]);
});

/** Every doc title the response exposes, across all sections. */
function docTitles(array $payload): array
{
    return collect($payload['sections'] ?? [])
        ->flatMap(fn ($section) => collect($section['docs'] ?? [])->pluck('title_ar'))
        ->all();
}

test('guests see only published public docs', function () {
    $titles = docTitles(
        $this->getJson('/api/v1/public/docs')->assertOk()->json('data')
    );

    expect($titles)->toContain('ما هي المنصة');
    expect($titles)->not->toContain('خريطة الرحلة');
    expect($titles)->not->toContain('اعتماد الأنشطة');
    expect($titles)->not->toContain('مسودة غير منشورة');
});

test('each role sees only its own docs', function (string $role, string $expected, array $forbidden) {
    $this->actingAs(User::factory()->{$role}()->create(), 'sanctum');

    $titles = docTitles($this->getJson('/api/v1/docs')->assertOk()->json('data'));

    expect($titles)->toContain($expected);
    foreach ($forbidden as $title) {
        expect($titles)->not->toContain($title);
    }
})->with([
    'student' => ['student', 'خريطة الرحلة', ['اعتماد الأنشطة', 'إدارة المدارس', 'مسودة غير منشورة']],
    'teacher' => ['teacher', 'اعتماد الأنشطة', ['خريطة الرحلة', 'إدارة المدارس']],
    'manager' => ['manager', 'إدارة المدارس', ['خريطة الرحلة', 'اعتماد الأنشطة']],
]);

test('an admin previewing the centre sees every doc', function () {
    $this->actingAs(User::factory()->admin()->create(), 'sanctum');

    $titles = docTitles($this->getJson('/api/v1/docs')->assertOk()->json('data'));

    expect($titles)->toContain('خريطة الرحلة', 'اعتماد الأنشطة', 'إدارة المدارس');
});

test('a doc cannot be read by an audience it is not published to', function () {
    $this->getJson("/api/v1/public/docs/{$this->publicDoc->slug}")
        ->assertOk()
        ->assertJsonPath('data.title_ar', 'ما هي المنصة');

    $this->getJson("/api/v1/public/docs/{$this->studentDoc->slug}")->assertNotFound();

    $this->actingAs(User::factory()->student()->create(), 'sanctum');
    $this->getJson("/api/v1/docs/{$this->studentDoc->slug}")->assertOk();
    $this->getJson("/api/v1/docs/{$this->teacherDoc->slug}")->assertNotFound();
});

test('search matches document content and respects the audience', function () {
    $this->actingAs(User::factory()->student()->create(), 'sanctum');

    $titles = collect($this->getJson('/api/v1/docs/search?q=المحطات')->assertOk()->json('data'))
        ->pluck('title_ar')->all();

    expect($titles)->toBe(['خريطة الرحلة']);

    // The public doc matches the term but is not published to students.
    expect(collect($this->getJson('/api/v1/docs/search?q=المنصة')->assertOk()->json('data')))
        ->toBeEmpty();
});

test('search can be narrowed by tag', function () {
    $tag = DocTag::factory()->create(['name_ar' => 'الرحلة']);
    $this->studentDoc->tags()->attach($tag->id);
    $other = Doc::factory()->forStudents()->create(['title_ar' => 'الرسائل', 'search_text' => 'الرسائل']);

    $this->actingAs(User::factory()->student()->create(), 'sanctum');

    $titles = collect($this->getJson("/api/v1/docs/search?tags[]={$tag->id}")->assertOk()->json('data'))
        ->pluck('title_ar')->all();

    expect($titles)->toContain('خريطة الرحلة');
    expect($titles)->not->toContain($other->title_ar);
});

test('a signed-in reader accumulates and can clear their search history', function () {
    $student = User::factory()->student()->create();
    $this->actingAs($student, 'sanctum');

    $this->getJson('/api/v1/docs/search?q=الرحلة')->assertOk();
    $this->getJson('/api/v1/docs/search?q=الجواز')->assertOk();
    $this->getJson('/api/v1/docs/search?q=الرحلة')->assertOk();

    $history = $this->getJson('/api/v1/docs/search-history')->assertOk()->json('data');

    // Most recent first, and repeated terms appear once.
    expect($history)->toBe(['الرحلة', 'الجواز']);

    $this->deleteJson('/api/v1/docs/search-history')->assertOk();
    expect($this->getJson('/api/v1/docs/search-history')->assertOk()->json('data'))->toBeEmpty();
});

test('one reader never sees another reader history', function () {
    $this->actingAs(User::factory()->student()->create(), 'sanctum');
    $this->getJson('/api/v1/docs/search?q=سري')->assertOk();

    $this->actingAs(User::factory()->student()->create(), 'sanctum');
    expect($this->getJson('/api/v1/docs/search-history')->assertOk()->json('data'))->toBeEmpty();
});

test('guest searches are not logged', function () {
    $this->getJson('/api/v1/public/docs/search?q=المنصة')->assertOk();

    expect(DocSearchLog::count())->toBe(0);
});

test('the docs centre requires a signed-in user for the role-aware endpoints', function () {
    $this->getJson('/api/v1/docs')->assertUnauthorized();
    $this->getJson('/api/v1/docs/search-history')->assertUnauthorized();
});
