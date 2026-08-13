<?php

use App\Models\SupportingResource;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

function makeResource(array $overrides = []): SupportingResource
{
    return SupportingResource::create(array_merge([
        'title_ar'             => 'مادة تجريبية',
        'type'                 => 'link',
        'url'                  => 'https://example.com',
        'is_published'         => true,
        'visible_to_students'  => true,
        'visible_to_teachers'  => false,
        'order'                => 0,
    ], $overrides));
}

test('student list includes student-visible published items and both', function () {
    $studentOnly = makeResource(['title_ar' => 'طلاب فقط', 'visible_to_students' => true, 'visible_to_teachers' => false]);
    $teacherOnly = makeResource(['title_ar' => 'ميسرون فقط', 'visible_to_students' => false, 'visible_to_teachers' => true]);
    $both = makeResource(['title_ar' => 'كلاهما', 'visible_to_students' => true, 'visible_to_teachers' => true]);
    makeResource(['title_ar' => 'مسودة', 'is_published' => false, 'visible_to_students' => true, 'visible_to_teachers' => true]);

    $student = User::factory()->student()->create();

    $ids = $this->actingAs($student, 'sanctum')
        ->getJson('/api/v1/student/supporting-resources')
        ->assertOk()
        ->json('data.data');

    $titles = collect($ids)->pluck('title_ar')->all();

    expect($titles)->toContain('طلاب فقط', 'كلاهما')
        ->and($titles)->not->toContain('ميسرون فقط', 'مسودة');
});

test('teacher list includes teacher-visible published items and both', function () {
    makeResource(['title_ar' => 'طلاب فقط', 'visible_to_students' => true, 'visible_to_teachers' => false]);
    makeResource(['title_ar' => 'ميسرون فقط', 'visible_to_students' => false, 'visible_to_teachers' => true]);
    makeResource(['title_ar' => 'كلاهما', 'visible_to_students' => true, 'visible_to_teachers' => true]);
    makeResource(['title_ar' => 'مسودة', 'is_published' => false, 'visible_to_students' => true, 'visible_to_teachers' => true]);

    $teacher = User::factory()->teacher()->create();

    $titles = collect(
        $this->actingAs($teacher, 'sanctum')
            ->getJson('/api/v1/teacher/supporting-resources')
            ->assertOk()
            ->json('data.data')
    )->pluck('title_ar')->all();

    expect($titles)->toContain('ميسرون فقط', 'كلاهما')
        ->and($titles)->not->toContain('طلاب فقط', 'مسودة');
});

/**
 * The resource type must never decide what a ميسّر sees — `visible_to_teachers`
 * is the only gate (under `is_published`). journey_workshop is called out
 * because it reads like journey-only content and had been treated that way.
 */
test('teacher list shows every type flagged for teachers, journey_workshop included', function (string $type) {
    $visible = makeResource(['type' => $type, 'title_ar' => "مرئي {$type}", 'visible_to_teachers' => true]);
    makeResource(['type' => $type, 'title_ar' => "مخفي {$type}", 'visible_to_teachers' => false]);

    $teacher = User::factory()->teacher()->create();

    $titles = collect(
        $this->actingAs($teacher, 'sanctum')
            ->getJson('/api/v1/teacher/supporting-resources')
            ->assertOk()
            ->json('data.data')
    )->pluck('title_ar')->all();

    expect($titles)->toContain($visible->title_ar)
        ->and($titles)->not->toContain("مخفي {$type}");
})->with([
    'video_youtube',
    'podcast',
    'image',
    'pdf',
    'article',
    'study',
    'link',
    'journey_workshop',
]);

test('the teacher type filter accepts journey_workshop', function () {
    $workshop = makeResource(['type' => 'journey_workshop', 'title_ar' => 'ورشة الرحلة', 'visible_to_teachers' => true]);
    makeResource(['type' => 'podcast', 'title_ar' => 'بودكاست', 'visible_to_teachers' => true]);

    $teacher = User::factory()->teacher()->create();

    $titles = collect(
        $this->actingAs($teacher, 'sanctum')
            ->getJson('/api/v1/teacher/supporting-resources?type=journey_workshop')
            ->assertOk()
            ->json('data.data')
    )->pluck('title_ar')->all();

    expect($titles)->toContain($workshop->title_ar)
        ->and($titles)->not->toContain('بودكاست');
});

test('the teacher resource list rejects other roles', function () {
    $this->getJson('/api/v1/teacher/supporting-resources')->assertUnauthorized();

    $this->actingAs(User::factory()->student()->create(), 'sanctum');
    $this->getJson('/api/v1/teacher/supporting-resources')->assertForbidden();
});

test('admin can store audience flags', function () {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin, 'sanctum')
        ->postJson('/api/v1/admin/supporting-resources', [
            'title_ar'            => 'ورشة للميسرين',
            'type'                => 'link',
            'url'                 => 'https://example.com/t',
            'is_published'        => true,
            'visible_to_students' => false,
            'visible_to_teachers' => true,
            'order'               => 1,
        ])
        ->assertCreated()
        ->assertJsonPath('data.visible_to_students', false)
        ->assertJsonPath('data.visible_to_teachers', true);

    $this->assertDatabaseHas('supporting_resources', [
        'title_ar'            => 'ورشة للميسرين',
        'visible_to_students' => 0,
        'visible_to_teachers' => 1,
    ]);
});

test('student cannot mint file-url for teacher-only resource', function () {
    Storage::fake('public');
    $path = 'supporting-resources/files/hidden.pdf';
    Storage::disk('public')->put($path, '%PDF-1.4 secret');

    $resource = makeResource([
        'type'                 => 'pdf',
        'url'                  => null,
        'file_path'            => $path,
        'visible_to_students'  => false,
        'visible_to_teachers'  => true,
    ]);

    $student = User::factory()->student()->create();

    $this->actingAs($student, 'sanctum')
        ->getJson("/api/v1/student/supporting-resources/{$resource->id}/file-url")
        ->assertNotFound();
});

test('teacher can mint file-url for teacher-visible resource', function () {
    Storage::fake('public');
    $path = 'supporting-resources/files/ok.pdf';
    $bytes = '%PDF-1.4 ok';
    Storage::disk('public')->put($path, $bytes);

    $resource = makeResource([
        'type'                 => 'pdf',
        'url'                  => null,
        'file_path'            => $path,
        'visible_to_students'  => false,
        'visible_to_teachers'  => true,
    ]);

    $teacher = User::factory()->teacher()->create();

    $this->actingAs($teacher, 'sanctum')
        ->getJson("/api/v1/teacher/supporting-resources/{$resource->id}/file-url")
        ->assertOk()
        ->assertJsonPath('data.base64', base64_encode($bytes));
});
