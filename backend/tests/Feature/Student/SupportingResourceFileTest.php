<?php

use App\Models\SupportingResource;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;

uses(RefreshDatabase::class);

test('student receives inline base64 for a small published PDF', function () {
    Storage::fake('public');

    $path = 'supporting-resources/files/sample.pdf';
    $bytes = '%PDF-1.4 fake content';
    Storage::disk('public')->put($path, $bytes);

    $resource = SupportingResource::create([
        'title_ar'     => 'ملف تجريبي',
        'type'         => 'pdf',
        'file_path'    => $path,
        'is_published' => true,
        'order'        => 0,
    ]);

    $student = User::factory()->student()->create();

    $this->actingAs($student, 'sanctum')
        ->getJson("/api/v1/student/supporting-resources/{$resource->id}/file-url")
        ->assertOk()
        ->assertJsonPath('success', true)
        ->assertJsonPath('data.base64', base64_encode($bytes))
        ->assertJsonPath('data.url', null);
});

test('signed URL streams the PDF inline for embedding', function () {
    Storage::fake('public');

    $path = 'supporting-resources/files/sample.pdf';
    Storage::disk('public')->put($path, '%PDF-1.4 fake content');

    $resource = SupportingResource::create([
        'title_ar'     => 'ملف تجريبي',
        'type'         => 'pdf',
        'file_path'    => $path,
        'is_published' => true,
        'order'        => 0,
    ]);

    $url = URL::temporarySignedRoute(
        'student.supporting-resource.file',
        now()->addMinutes(5),
        ['supportingResource' => $resource->id],
    );

    $response = $this->get($url);

    $response->assertOk();
    expect($response->headers->get('content-type'))->toContain('pdf');
    expect($response->headers->get('content-disposition'))->toStartWith('inline');
    // Filename must not end in .pdf — IDM browser integration intercepts those.
    expect($response->headers->get('content-disposition'))->not->toContain('.pdf');
    expect($response->streamedContent())->toBe('%PDF-1.4 fake content');
});

test('unsigned file URL is rejected', function () {
    Storage::fake('public');

    $path = 'supporting-resources/files/sample.pdf';
    Storage::disk('public')->put($path, '%PDF-1.4 fake content');

    $resource = SupportingResource::create([
        'title_ar'     => 'ملف تجريبي',
        'type'         => 'pdf',
        'file_path'    => $path,
        'is_published' => true,
        'order'        => 0,
    ]);

    $this->get("/api/v1/student/supporting-resources/{$resource->id}/file")
        ->assertForbidden();
});

test('student cannot mint a URL for an unpublished resource', function () {
    Storage::fake('public');

    $path = 'supporting-resources/files/hidden.pdf';
    Storage::disk('public')->put($path, '%PDF-1.4 secret');

    $resource = SupportingResource::create([
        'title_ar'     => 'مخفي',
        'type'         => 'pdf',
        'file_path'    => $path,
        'is_published' => false,
        'order'        => 0,
    ]);

    $student = User::factory()->student()->create();

    $this->actingAs($student, 'sanctum')
        ->getJson("/api/v1/student/supporting-resources/{$resource->id}/file-url")
        ->assertNotFound();
});
