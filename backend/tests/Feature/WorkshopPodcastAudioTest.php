<?php

use App\Http\Controllers\Api\Admin\SupportingResourceController as AdminResources;
use App\Models\SupportingResource;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

const TMP_DIR   = AdminResources::AUDIO_TMP_DIR;
const AUDIO_DIR = AdminResources::AUDIO_DIR;

function actingAsAdmin(): User
{
    $admin = User::factory()->admin()->create();
    test()->actingAs($admin, 'sanctum');

    return $admin;
}

/** An mp3 the mimetypes rule will accept — fake() infers the mime from the extension. */
function fakeMp3(string $name = 'episode.mp3', int $kb = 512): UploadedFile
{
    return UploadedFile::fake()->create($name, $kb, 'audio/mpeg');
}

/** Put a file in the tmp directory as though it had just been uploaded. */
function stageTmpAudio(string $name = 'staged.mp3'): string
{
    Storage::disk('public')->put(TMP_DIR."/{$name}", 'audio-bytes');

    return TMP_DIR."/{$name}";
}

// ─── upload-audio endpoint ───────────────────────────────────────────────────

test('admin can upload a podcast audio file to the tmp directory', function () {
    Storage::fake('public');
    actingAsAdmin();

    $response = $this->postJson('/api/v1/admin/supporting-resources/upload-audio', [
        'file' => fakeMp3(),
    ])->assertOk();

    $path = $response->json('data.path');

    expect($path)->toStartWith(TMP_DIR.'/');
    expect($response->json('data.name'))->toBe('episode.mp3');
    Storage::disk('public')->assertExists($path);
});

test('upload-audio rejects a file over 50 MB', function () {
    Storage::fake('public');
    actingAsAdmin();

    $this->postJson('/api/v1/admin/supporting-resources/upload-audio', [
        'file' => fakeMp3('huge.mp3', 51201),
    ])->assertUnprocessable()->assertJsonValidationErrors(['file']);
});

test('upload-audio rejects a non-audio file', function () {
    Storage::fake('public');
    actingAsAdmin();

    $this->postJson('/api/v1/admin/supporting-resources/upload-audio', [
        'file' => UploadedFile::fake()->create('payload.pdf', 10, 'application/pdf'),
    ])->assertUnprocessable()->assertJsonValidationErrors(['file']);
});

test('non-admin cannot upload podcast audio', function () {
    Storage::fake('public');
    $this->actingAs(User::factory()->teacher()->create(), 'sanctum');

    $this->postJson('/api/v1/admin/supporting-resources/upload-audio', [
        'file' => fakeMp3(),
    ])->assertForbidden();
});

// ─── saving a podcast ────────────────────────────────────────────────────────

test('file-sourced podcast moves the upload out of tmp and stores no url', function () {
    Storage::fake('public');
    actingAsAdmin();

    $tmp = stageTmpAudio();

    $response = $this->postJson('/api/v1/admin/supporting-resources', [
        'title_ar'       => 'بودكاست مرفوع',
        'type'           => 'podcast',
        'podcast_source' => 'file',
        'audio_path'     => $tmp,
    ])->assertCreated();

    $resource = SupportingResource::firstOrFail();

    expect($resource->url)->toBeNull();
    expect($resource->file_path)->toStartWith(AUDIO_DIR.'/');
    expect($resource->file_path)->not->toStartWith(TMP_DIR.'/');
    Storage::disk('public')->assertMissing($tmp);
    Storage::disk('public')->assertExists($resource->file_path);

    expect($response->json('data.podcast_kind'))->toBe('file');
    expect($response->json('data.is_podcast_external'))->toBeFalse();
});

test('file-sourced podcast does not require a url', function () {
    Storage::fake('public');
    actingAsAdmin();

    $this->postJson('/api/v1/admin/supporting-resources', [
        'title_ar'       => 'بدون رابط',
        'type'           => 'podcast',
        'podcast_source' => 'file',
        'audio_path'     => stageTmpAudio(),
    ])->assertCreated();
});

test('link-sourced podcast still requires a url', function () {
    Storage::fake('public');
    actingAsAdmin();

    $this->postJson('/api/v1/admin/supporting-resources', [
        'title_ar'       => 'بدون رابط',
        'type'           => 'podcast',
        'podcast_source' => 'link',
    ])->assertUnprocessable()->assertJsonValidationErrors(['url']);
});

test('audio_path outside the tmp directory is rejected', function () {
    Storage::fake('public');
    actingAsAdmin();

    Storage::disk('public')->put('supporting-resources/files/private.pdf', 'secret');

    $this->postJson('/api/v1/admin/supporting-resources', [
        'title_ar'       => 'مسار مزوّر',
        'type'           => 'podcast',
        'podcast_source' => 'file',
        'audio_path'     => 'supporting-resources/files/private.pdf',
    ])->assertUnprocessable()->assertJsonValidationErrors(['audio_path']);

    Storage::disk('public')->assertExists('supporting-resources/files/private.pdf');
});

test('audio_path traversal out of the tmp directory is rejected', function () {
    Storage::fake('public');
    actingAsAdmin();

    $this->postJson('/api/v1/admin/supporting-resources', [
        'title_ar'       => 'تجاوز المسار',
        'type'           => 'podcast',
        'podcast_source' => 'file',
        'audio_path'     => TMP_DIR.'/../../../.env',
    ])->assertUnprocessable()->assertJsonValidationErrors(['audio_path']);
});

test('audio_path pointing at a file that is gone is rejected', function () {
    Storage::fake('public');
    actingAsAdmin();

    $this->postJson('/api/v1/admin/supporting-resources', [
        'title_ar'       => 'ملف مفقود',
        'type'           => 'podcast',
        'podcast_source' => 'file',
        'audio_path'     => TMP_DIR.'/never-uploaded.mp3',
    ])->assertUnprocessable()->assertJsonValidationErrors(['audio_path']);
});

// ─── switching source on edit ────────────────────────────────────────────────

test('switching a podcast from file to link deletes the audio file', function () {
    Storage::fake('public');
    actingAsAdmin();

    $resource = SupportingResource::create([
        'title_ar'  => 'بودكاست',
        'type'      => 'podcast',
        'file_path' => AUDIO_DIR.'/old.mp3',
    ]);
    Storage::disk('public')->put(AUDIO_DIR.'/old.mp3', 'audio-bytes');

    $this->putJson("/api/v1/admin/supporting-resources/{$resource->id}", [
        'title_ar'       => 'بودكاست',
        'type'           => 'podcast',
        'podcast_source' => 'link',
        'url'            => 'https://open.spotify.com/episode/abc123',
    ])->assertOk();

    $resource->refresh();

    expect($resource->file_path)->toBeNull();
    expect($resource->url)->toBe('https://open.spotify.com/episode/abc123');
    Storage::disk('public')->assertMissing(AUDIO_DIR.'/old.mp3');
});

test('switching a podcast from link to file clears the url', function () {
    Storage::fake('public');
    actingAsAdmin();

    $resource = SupportingResource::create([
        'title_ar' => 'بودكاست',
        'type'     => 'podcast',
        'url'      => 'https://open.spotify.com/episode/abc123',
    ]);

    $this->putJson("/api/v1/admin/supporting-resources/{$resource->id}", [
        'title_ar'       => 'بودكاست',
        'type'           => 'podcast',
        'podcast_source' => 'file',
        'audio_path'     => stageTmpAudio('switched.mp3'),
    ])->assertOk();

    $resource->refresh();

    expect($resource->url)->toBeNull();
    expect($resource->file_path)->toBe(AUDIO_DIR.'/switched.mp3');
});

test('replacing a podcast audio file deletes the previous one', function () {
    Storage::fake('public');
    actingAsAdmin();

    $resource = SupportingResource::create([
        'title_ar'  => 'بودكاست',
        'type'      => 'podcast',
        'file_path' => AUDIO_DIR.'/first.mp3',
    ]);
    Storage::disk('public')->put(AUDIO_DIR.'/first.mp3', 'audio-bytes');

    $this->putJson("/api/v1/admin/supporting-resources/{$resource->id}", [
        'title_ar'       => 'بودكاست',
        'type'           => 'podcast',
        'podcast_source' => 'file',
        'audio_path'     => stageTmpAudio('second.mp3'),
    ])->assertOk();

    Storage::disk('public')->assertMissing(AUDIO_DIR.'/first.mp3');
    Storage::disk('public')->assertExists(AUDIO_DIR.'/second.mp3');
});

test('editing a file-sourced podcast without re-uploading keeps its audio', function () {
    Storage::fake('public');
    actingAsAdmin();

    $resource = SupportingResource::create([
        'title_ar'  => 'بودكاست',
        'type'      => 'podcast',
        'file_path' => AUDIO_DIR.'/keep.mp3',
    ]);
    Storage::disk('public')->put(AUDIO_DIR.'/keep.mp3', 'audio-bytes');

    $this->putJson("/api/v1/admin/supporting-resources/{$resource->id}", [
        'title_ar'       => 'عنوان جديد',
        'type'           => 'podcast',
        'podcast_source' => 'file',
    ])->assertOk();

    $resource->refresh();

    expect($resource->title_ar)->toBe('عنوان جديد');
    expect($resource->file_path)->toBe(AUDIO_DIR.'/keep.mp3');
    Storage::disk('public')->assertExists(AUDIO_DIR.'/keep.mp3');
});

// ─── podcast_kind / podcast_embed_url detection ──────────────────────────────

test('podcast source detection maps each url to the right renderer', function (string $url, string $kind, ?string $embed) {
    $resource = new SupportingResource(['type' => 'podcast', 'url' => $url]);

    expect($resource->podcast_kind)->toBe($kind);
    expect($resource->podcast_embed_url)->toBe($embed);
})->with([
    'direct mp3'    => ['https://cdn.example.com/ep/12.mp3', 'audio_url', null],
    'mp3 with query' => ['https://cdn.example.com/ep/12.mp3?token=x', 'audio_url', null],
    'm4a'           => ['https://cdn.example.com/ep/12.m4a', 'audio_url', null],
    'spotify'       => ['https://open.spotify.com/episode/abc123', 'embed', 'https://open.spotify.com/embed/episode/abc123'],
    'spotify show'  => ['https://open.spotify.com/show/xyz789', 'embed', 'https://open.spotify.com/embed/show/xyz789'],
    'soundcloud'    => ['https://soundcloud.com/user/track', 'embed', 'https://w.soundcloud.com/player/?url='.urlencode('https://soundcloud.com/user/track')],
    'apple'         => ['https://podcasts.apple.com/us/podcast/x/id1', 'embed', 'https://embed.podcasts.apple.com/us/podcast/x/id1'],
    'youtube'       => ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'embed', 'https://www.youtube.com/embed/dQw4w9WgXcQ'],
    'unframable'    => ['https://example.com/some/episode-page', 'link', null],
]);

test('an uploaded podcast reports the file kind regardless of any url', function () {
    $resource = new SupportingResource([
        'type'      => 'podcast',
        'file_path' => AUDIO_DIR.'/x.mp3',
    ]);

    expect($resource->podcast_kind)->toBe('file');
    expect($resource->podcast_embed_url)->toBeNull();
});

test('non-podcast resources have no podcast kind', function () {
    $resource = new SupportingResource([
        'type' => 'video_youtube',
        'url'  => 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    ]);

    expect($resource->podcast_kind)->toBeNull();
    expect($resource->podcast_embed_url)->toBeNull();
});

// ─── tmp cleanup command ─────────────────────────────────────────────────────

test('prune command deletes only stale files in the tmp directory', function () {
    Storage::fake('public');

    $disk = Storage::disk('public');
    $disk->put(TMP_DIR.'/stale.mp3', 'old');
    $disk->put(TMP_DIR.'/fresh.mp3', 'new');
    $disk->put(AUDIO_DIR.'/claimed.mp3', 'referenced');

    touch($disk->path(TMP_DIR.'/stale.mp3'), now()->subHours(48)->getTimestamp());

    $this->artisan('workshops:prune-audio-tmp', ['--hours' => 24])->assertSuccessful();

    $disk->assertMissing(TMP_DIR.'/stale.mp3');
    $disk->assertExists(TMP_DIR.'/fresh.mp3');
    $disk->assertExists(AUDIO_DIR.'/claimed.mp3');
});

test('prune command dry run deletes nothing', function () {
    Storage::fake('public');

    $disk = Storage::disk('public');
    $disk->put(TMP_DIR.'/stale.mp3', 'old');
    touch($disk->path(TMP_DIR.'/stale.mp3'), now()->subHours(48)->getTimestamp());

    $this->artisan('workshops:prune-audio-tmp', ['--hours' => 24, '--dry-run' => true])->assertSuccessful();

    $disk->assertExists(TMP_DIR.'/stale.mp3');
});
