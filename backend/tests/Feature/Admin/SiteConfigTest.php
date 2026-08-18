<?php

use App\Models\Area;
use App\Models\LandingStat;
use App\Models\Partner;
use App\Models\School;
use App\Models\SiteSetting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->admin = User::factory()->admin()->create();
});

// ── Public endpoint ──────────────────────────────────────────────────────────

test('public site config exposes stats, partners, contact and social', function () {
    $this->getJson('/api/v1/public/site-config')
        ->assertOk()
        ->assertJsonStructure([
            'data' => [
                'stats'      => [['key', 'label_ar', 'value', 'icon_key', 'color']],
                'partners'   => [['id', 'name_ar', 'logo_url']],
                'categories',
                'contact',
                'social',
            ],
        ]);
});

test('public site config includes category names with skill tags', function () {
    $cat = \App\Models\Category::create([
        'name_ar' => 'المهارات الذهنية',
        'name_en' => 'Cognitive',
        'color'   => '#1F6B4C',
        'weight'  => 1,
        'order'   => 1,
    ]);
    \App\Models\Skill::create([
        'category_id' => $cat->id,
        'name_ar'     => 'الإبداع والابتكار',
        'name_en'     => 'Creativity',
        'slug'        => 'creativity-landing',
    ]);
    \App\Models\Skill::create([
        'category_id' => $cat->id,
        'name_ar'     => 'حل المشكلات',
        'name_en'     => 'Problem solving',
        'slug'        => 'problem-solving-landing',
    ]);

    \App\Domain\SiteConfig\Services\SiteConfigService::flush();

    $categories = $this->getJson('/api/v1/public/site-config')
        ->assertOk()
        ->json('data.categories');

    expect($categories)->toHaveCount(1)
        ->and($categories[0]['name_ar'])->toBe('المهارات الذهنية')
        ->and(collect($categories[0]['skills'])->pluck('name_ar')->all())
        ->toBe(['الإبداع والابتكار', 'حل المشكلات']);
});

test('hidden contact rows never reach the public payload', function () {
    SiteSetting::current()->update([
        'contact_email'            => 'hidden@example.com',
        'contact_email_visible'    => false,
        'contact_phone'            => '+966110000000',
        'contact_phone_visible'    => true,
        'contact_whatsapp'         => '966500000000',
        'contact_whatsapp_visible' => false,
    ]);

    $contact = $this->getJson('/api/v1/public/site-config')->assertOk()->json('data.contact');

    expect($contact)->not->toHaveKey('email')
        ->and($contact)->not->toHaveKey('whatsapp')
        ->and($contact['phone'])->toBe('+966110000000');
});

test('the location map link rides along in the public payload', function () {
    SiteSetting::current()->update([
        'contact_location_ar'      => 'الرياض',
        'contact_location_url'     => 'https://maps.google.com/?q=riyadh',
        'contact_location_visible' => true,
    ]);

    expect($this->getJson('/api/v1/public/site-config')->assertOk()->json('data.contact.location'))
        ->toMatchArray(['ar' => 'الرياض', 'url' => 'https://maps.google.com/?q=riyadh']);
});

test('a social link stays hidden when toggled off or left empty', function () {
    SiteSetting::current()->update([
        'social_x_url'             => 'https://x.com/futureskills',
        'social_x_visible'         => true,
        'social_youtube_url'       => 'https://youtube.com/@futureskills',
        'social_youtube_visible'   => false,
        // Visible but blank — nothing to link to.
        'social_instagram_visible' => true,
    ]);

    $social = $this->getJson('/api/v1/public/site-config')->assertOk()->json('data.social');

    expect($social)->toBe(['x' => 'https://x.com/futureskills']);
});

test('inactive partners are excluded from the public payload', function () {
    Partner::query()->update(['is_active' => false]);
    Partner::create(['name_ar' => 'شريك ظاهر', 'logo_path' => 'landing/partners/a.png', 'order' => 1]);

    $partners = $this->getJson('/api/v1/public/site-config')->assertOk()->json('data.partners');

    expect($partners)->toHaveCount(1)
        ->and($partners[0]['name_ar'])->toBe('شريك ظاهر');
});

test('a stat bound to auto_source reports the live count instead of its stored value', function () {
    School::factory()->count(3)->create();

    $stat = LandingStat::where('key', 'schools')->first();
    $stat->update(['value' => 999, 'auto_source' => 'schools']);

    $stats = $this->getJson('/api/v1/public/site-config')->assertOk()->json('data.stats');
    $schools = collect($stats)->firstWhere('key', 'schools');

    expect($schools['value'])->toBe(3);
});

test('a stat with no auto_source reports its stored value', function () {
    Area::factory()->count(7)->create();

    LandingStat::where('key', 'areas')->first()->update(['value' => 13, 'auto_source' => null]);

    $stats = $this->getJson('/api/v1/public/site-config')->assertOk()->json('data.stats');

    expect(collect($stats)->firstWhere('key', 'areas')['value'])->toBe(13);
});

// ── Authorisation ────────────────────────────────────────────────────────────

test('guests cannot reach the admin site config endpoints', function () {
    $this->getJson('/api/v1/admin/site-settings')->assertUnauthorized();
    $this->getJson('/api/v1/admin/landing-stats')->assertUnauthorized();
    $this->getJson('/api/v1/admin/partners')->assertUnauthorized();
});

test('non-admins cannot edit site config', function () {
    $this->actingAs(User::factory()->teacher()->create(), 'sanctum');

    $this->putJson('/api/v1/admin/site-settings', ['contact_email' => 'x@y.com'])->assertForbidden();
    $this->getJson('/api/v1/admin/partners')->assertForbidden();
});

// ── Landing stats ────────────────────────────────────────────────────────────

test('landing stats index nests stats, icons and sources under data', function () {
    $this->actingAs($this->admin, 'sanctum');

    // The frontend client returns `response.data` verbatim and discards every
    // sibling key, so anything the UI needs has to live inside `data`.
    $data = $this->getJson('/api/v1/admin/landing-stats')->assertOk()->json('data');

    expect($data)->toHaveKeys(['stats', 'icons', 'auto_sources'])
        ->and($data['stats'])->toHaveCount(4)
        ->and($data['icons'])->toContain('GraduationCap')
        ->and($data['auto_sources'])->toContain('students');
});

test('admin can update landing stats in bulk', function () {
    $this->actingAs($this->admin, 'sanctum');

    $stat = LandingStat::where('key', 'students')->first();

    $this->putJson('/api/v1/admin/landing-stats', [
        'stats' => [[
            'id'          => $stat->id,
            'label_ar'    => 'طالب مشارك',
            'label_en'    => 'Enrolled students',
            'value'       => 750,
            'auto_source' => null,
            'icon_key'    => 'Users',
            'color'       => '#123456',
            'is_active'   => true,
        ]],
    ])->assertOk();

    expect($stat->fresh())
        ->label_ar->toBe('طالب مشارك')
        ->value->toBe(750)
        ->icon_key->toBe('Users')
        ->color->toBe('#123456');
});

test('landing stats reject an unknown icon, a bad colour and an unknown auto source', function () {
    $this->actingAs($this->admin, 'sanctum');

    $id = LandingStat::first()->id;

    $this->putJson('/api/v1/admin/landing-stats', [
        'stats' => [[
            'id' => $id, 'label_ar' => 'x', 'value' => 1,
            'icon_key' => 'NotALucideIcon', 'color' => 'blue', 'auto_source' => 'unicorns',
        ]],
    ])->assertStatus(422)
        ->assertJsonValidationErrors(['stats.0.icon_key', 'stats.0.color', 'stats.0.auto_source']);
});

// ── Partners ─────────────────────────────────────────────────────────────────

test('admin can create a partner with a logo upload', function () {
    Storage::fake('public');
    $this->actingAs($this->admin, 'sanctum');

    $this->postJson('/api/v1/admin/partners', [
        'name_ar' => 'وزارة التعليم',
        'name_en' => 'Ministry of Education',
        'logo'    => UploadedFile::fake()->image('moe.png'),
        'url'     => 'https://moe.gov.sa',
    ])->assertCreated();

    $partner = Partner::where('name_ar', 'وزارة التعليم')->firstOrFail();

    expect($partner->url)->toBe('https://moe.gov.sa');
    Storage::disk('public')->assertExists($partner->logo_path);
});

test('partner logo rejects svg and oversized files', function () {
    Storage::fake('public');
    $this->actingAs($this->admin, 'sanctum');

    $this->postJson('/api/v1/admin/partners', [
        'name_ar' => 'شريك',
        'logo'    => UploadedFile::fake()->create('logo.svg', 10, 'image/svg+xml'),
    ])->assertStatus(422)->assertJsonValidationErrors('logo');

    $this->postJson('/api/v1/admin/partners', [
        'name_ar' => 'شريك',
        'logo'    => UploadedFile::fake()->image('huge.png')->size(4096),
    ])->assertStatus(422)->assertJsonValidationErrors('logo');
});

test('replacing a logo deletes the previous upload', function () {
    Storage::fake('public');
    $this->actingAs($this->admin, 'sanctum');

    $this->postJson('/api/v1/admin/partners', [
        'name_ar' => 'شريك',
        'logo'    => UploadedFile::fake()->image('first.png'),
    ])->assertCreated();

    $partner = Partner::where('name_ar', 'شريك')->firstOrFail();
    $original = $partner->logo_path;

    $this->post("/api/v1/admin/partners/{$partner->id}", [
        '_method' => 'PUT',
        'name_ar' => 'شريك',
        'logo'    => UploadedFile::fake()->image('second.png'),
    ])->assertOk();

    Storage::disk('public')->assertMissing($original);
    Storage::disk('public')->assertExists($partner->fresh()->logo_path);
});

test('deleting a partner removes its uploaded logo but spares seeded static assets', function () {
    Storage::fake('public');
    $this->actingAs($this->admin, 'sanctum');

    $this->postJson('/api/v1/admin/partners', [
        'name_ar' => 'شريك',
        'logo'    => UploadedFile::fake()->image('logo.png'),
    ])->assertCreated();

    $uploaded = Partner::where('name_ar', 'شريك')->firstOrFail();
    $path = $uploaded->logo_path;

    $this->deleteJson("/api/v1/admin/partners/{$uploaded->id}")->assertOk();
    Storage::disk('public')->assertMissing($path);

    // A seeded row points at a frontend asset; deleting it must not try to
    // remove anything from the public disk.
    $seeded = Partner::where('logo_path', 'like', '/branding/%')->firstOrFail();
    $this->deleteJson("/api/v1/admin/partners/{$seeded->id}")->assertOk();

    expect(Partner::find($seeded->id))->toBeNull();
});

test('partner visibility can be toggled without resending the logo', function () {
    $this->actingAs($this->admin, 'sanctum');

    $partner = Partner::first();

    $this->putJson("/api/v1/admin/partners/{$partner->id}", ['is_active' => false])->assertOk();

    expect($partner->fresh()->is_active)->toBeFalse();
});

// ── Site settings ────────────────────────────────────────────────────────────

test('admin can update contact details and social links', function () {
    $this->actingAs($this->admin, 'sanctum');

    $this->putJson('/api/v1/admin/site-settings', [
        'contact_email'            => 'hello@futureskills.sa',
        'contact_email_visible'    => true,
        'contact_whatsapp'         => '966500000000',
        'contact_whatsapp_visible' => true,
        'social_linkedin_url'      => 'https://linkedin.com/company/futureskills',
        'social_linkedin_visible'  => true,
    ])->assertOk();

    expect(SiteSetting::current())
        ->contact_email->toBe('hello@futureskills.sa')
        ->contact_whatsapp->toBe('966500000000')
        ->social_linkedin_visible->toBeTrue();
});

test('site settings reject a malformed email, url and whatsapp number', function () {
    $this->actingAs($this->admin, 'sanctum');

    $this->putJson('/api/v1/admin/site-settings', [
        'contact_email'        => 'not-an-email',
        'contact_whatsapp'     => '+966 50 000 0000',
        'contact_location_url' => 'not-a-url',
        'social_x_url'         => 'javascript:alert(1)',
    ])->assertStatus(422)
        ->assertJsonValidationErrors(['contact_email', 'contact_whatsapp', 'contact_location_url', 'social_x_url']);
});

test('editing settings busts the cached public payload', function () {
    $this->getJson('/api/v1/public/site-config')->assertOk();

    $this->actingAs($this->admin, 'sanctum')
        ->putJson('/api/v1/admin/site-settings', [
            'contact_email'         => 'fresh@futureskills.sa',
            'contact_email_visible' => true,
        ])->assertOk();

    expect($this->getJson('/api/v1/public/site-config')->json('data.contact.email'))
        ->toBe('fresh@futureskills.sa');
});
