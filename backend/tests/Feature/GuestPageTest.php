<?php

use App\Models\GuestPage;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->admin = User::factory()->admin()->create();
});

test('public guest page returns empty singleton payload without auth', function () {
    $this->getJson('/api/v1/public/guest-page')
        ->assertOk()
        ->assertJsonPath('success', true)
        ->assertJsonPath('data.title_ar', null)
        ->assertJsonPath('data.description_ar', null)
        ->assertJsonPath('data.image_url', null);
});

test('admin can update guest page text fields', function () {
    $this->actingAs($this->admin, 'sanctum');

    $this->putJson('/api/v1/admin/guest-page', [
        'title_ar'       => 'مرحباً بالضيف',
        'description_ar' => 'وصف قصير للصفحة',
    ])->assertOk()
        ->assertJsonPath('data.title_ar', 'مرحباً بالضيف')
        ->assertJsonPath('data.description_ar', 'وصف قصير للصفحة');

    expect(GuestPage::current()->title_ar)->toBe('مرحباً بالضيف');
});

test('admin can upload and remove guest page image', function () {
    Storage::fake('public');
    $this->actingAs($this->admin, 'sanctum');

    $this->post('/api/v1/admin/guest-page', [
        '_method'        => 'PUT',
        'title_ar'       => 'عنوان',
        'description_ar' => 'وصف',
        'image'          => UploadedFile::fake()->image('hero.png'),
    ])->assertOk();

    $page = GuestPage::current();
    expect($page->image_path)->not->toBeNull();
    Storage::disk('public')->assertExists($page->image_path);

    $url = $this->getJson('/api/v1/public/guest-page')->assertOk()->json('data.image_url');
    expect($url)->not->toBeNull();

    $this->post('/api/v1/admin/guest-page', [
        '_method'      => 'PUT',
        'title_ar'     => 'عنوان',
        'remove_image' => '1',
    ])->assertOk()
        ->assertJsonPath('data.image_url', null);

    Storage::disk('public')->assertMissing($page->image_path);
});

test('guest page admin endpoints require admin role', function () {
    $this->getJson('/api/v1/admin/guest-page')->assertUnauthorized();

    $this->actingAs(User::factory()->teacher()->create(), 'sanctum');
    $this->getJson('/api/v1/admin/guest-page')->assertForbidden();
    $this->putJson('/api/v1/admin/guest-page', ['title_ar' => 'x'])->assertForbidden();
});
