<?php

use App\Models\SupportingResource;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

function actingAdmin(): User
{
    $admin = User::factory()->admin()->create();
    test()->actingAs($admin, 'sanctum');

    return $admin;
}

test('admin can create a journey_workshop with an external link', function () {
    actingAdmin();

    $this->post('/api/v1/admin/supporting-resources', [
        'title_ar'       => 'ورشة رقمية',
        'type'           => 'journey_workshop',
        'podcast_source' => 'link',
        'url'            => 'https://example.com/workshop',
        'is_published'   => '1',
        'order'          => '0',
    ])->assertCreated()
        ->assertJsonPath('data.type', 'journey_workshop')
        ->assertJsonPath('data.url', 'https://example.com/workshop');

    expect(SupportingResource::where('type', 'journey_workshop')->first())
        ->file_path->toBeNull()
        ->url->toBe('https://example.com/workshop');
});

test('admin can create a journey_workshop with a PDF file', function () {
    Storage::fake('public');
    actingAdmin();

    $this->post('/api/v1/admin/supporting-resources', [
        'title_ar'       => 'ورشة PDF',
        'type'           => 'journey_workshop',
        'podcast_source' => 'file',
        'file'           => UploadedFile::fake()->create('workshop.pdf', 200, 'application/pdf'),
        'is_published'   => '1',
        'order'          => '0',
    ])->assertCreated()
        ->assertJsonPath('data.type', 'journey_workshop');

    $row = SupportingResource::where('type', 'journey_workshop')->first();
    expect($row)->not->toBeNull()
        ->and($row->url)->toBeNull()
        ->and($row->file_path)->not->toBeNull();
});

test('journey_workshop rejects missing both link and file', function () {
    actingAdmin();

    $this->post('/api/v1/admin/supporting-resources', [
        'title_ar'       => 'ناقص',
        'type'           => 'journey_workshop',
        'podcast_source' => 'link',
        'is_published'   => '1',
        'order'          => '0',
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['url']);
});

test('students see only published journey_workshop resources when filtered', function () {
    SupportingResource::create([
        'title_ar'     => 'منشورة',
        'type'         => 'journey_workshop',
        'url'          => 'https://example.com/a',
        'is_published' => true,
        'order'        => 1,
    ]);
    SupportingResource::create([
        'title_ar'     => 'مخفية',
        'type'         => 'journey_workshop',
        'url'          => 'https://example.com/b',
        'is_published' => false,
        'order'        => 2,
    ]);
    SupportingResource::create([
        'title_ar'     => 'رابط عادي',
        'type'         => 'link',
        'url'          => 'https://example.com/c',
        'is_published' => true,
        'order'        => 3,
    ]);

    $student = User::factory()->student()->create();
    $payload = $this->actingAs($student, 'sanctum')
        ->getJson('/api/v1/student/supporting-resources?type=journey_workshop')
        ->assertOk()
        ->json('data');

    // Controller wraps as { data: [...] } inside the success envelope.
    $items = $payload['data'] ?? $payload;
    expect(collect($items)->pluck('title_ar')->all())->toBe(['منشورة']);
});
