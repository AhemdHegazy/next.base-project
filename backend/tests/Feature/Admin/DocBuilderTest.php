<?php

use App\Models\Doc;
use App\Models\DocSection;
use App\Models\DocTag;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->admin = User::factory()->admin()->create();
});

test('admin can create a doc section', function () {
    $this->actingAs($this->admin, 'sanctum');

    $this->postJson('/api/v1/admin/doc-sections', [
        'title_ar' => 'البداية',
        'icon' => 'Rocket',
    ])->assertCreated()
        ->assertJsonPath('data.title_ar', 'البداية')
        ->assertJsonPath('data.icon', 'Rocket');

    $this->assertDatabaseHas('doc_sections', ['title_ar' => 'البداية']);
});

test('an arabic-only section title still gets a usable slug', function () {
    $this->actingAs($this->admin, 'sanctum');

    // Str::slug() strips Arabic to an empty string, so the fallback prefix has
    // to kick in — otherwise two Arabic titles would collide on slug ''.
    $first = $this->postJson('/api/v1/admin/doc-sections', ['title_ar' => 'دليل الطالب'])
        ->assertCreated()->json('data.slug');
    $second = $this->postJson('/api/v1/admin/doc-sections', ['title_ar' => 'دليل الميسّر'])
        ->assertCreated()->json('data.slug');

    expect($first)->not->toBeEmpty();
    expect($second)->not->toBeEmpty();
    expect($first)->not->toBe($second);
});

test('admin can create a doc with blocks and tags', function () {
    $this->actingAs($this->admin, 'sanctum');
    $section = DocSection::factory()->create();
    $tag = DocTag::factory()->create();

    $response = $this->postJson('/api/v1/admin/docs', [
        'section_id' => $section->id,
        'title_ar' => 'كيف أبدأ رحلتي',
        'summary_ar' => 'خطوات البداية',
        'is_published' => true,
        'visible_to_students' => true,
        'tag_ids' => [$tag->id],
        'blocks' => [
            ['id' => 'b1', 'type' => 'rich_text', 'markdown' => "أهلاً بك\n\n- **الخطوة الأولى**\n- [الرحلة](/journey)"],
            ['id' => 'b2', 'type' => 'image', 'url' => '/docs-media/student/home.png', 'alt' => 'الرئيسية', 'size' => 'full'],
            ['id' => 'b3', 'type' => 'video', 'url' => 'https://youtu.be/dQw4w9WgXcQ'],
            ['id' => 'b4', 'type' => 'callout', 'variant' => 'tip', 'markdown' => 'نصيحة مفيدة'],
        ],
    ])->assertCreated();

    $response->assertJsonPath('data.title_ar', 'كيف أبدأ رحلتي')
        ->assertJsonPath('data.blocks.0.type', 'rich_text')
        ->assertJsonPath('data.blocks.2.provider', 'youtube')
        ->assertJsonPath('data.blocks.2.embed_id', 'dQw4w9WgXcQ')
        ->assertJsonPath('data.tags.0.id', $tag->id);

    $doc = Doc::first();
    expect($doc->blocks_json)->toHaveCount(4);
    // Search text must hold the readable words and none of the markdown syntax.
    expect($doc->search_text)->toContain('الخطوة الأولى');
    expect($doc->search_text)->not->toContain('**');
    expect($doc->search_text)->not->toContain('/journey');
});

test('block validation rejects unsupported types and embedded html', function () {
    $this->actingAs($this->admin, 'sanctum');

    $this->postJson('/api/v1/admin/docs', [
        'title_ar' => 'مستند',
        'blocks' => [['id' => 'b1', 'type' => 'iframe', 'markdown' => 'x']],
    ])->assertStatus(422)->assertJsonValidationErrors('blocks.0.type');

    $this->postJson('/api/v1/admin/docs', [
        'title_ar' => 'مستند',
        'blocks' => [['id' => 'b1', 'type' => 'rich_text', 'markdown' => '<script>alert(1)</script>']],
    ])->assertStatus(422);

    $this->postJson('/api/v1/admin/docs', [
        'title_ar' => 'مستند',
        'blocks' => [['id' => 'b1', 'type' => 'video', 'url' => 'https://example.com/evil.mp4']],
    ])->assertStatus(422)->assertJsonValidationErrors('blocks.0.url');

    $this->postJson('/api/v1/admin/docs', [
        'title_ar' => 'مستند',
        'blocks' => [
            ['id' => 'same', 'type' => 'rich_text', 'markdown' => 'أ'],
            ['id' => 'same', 'type' => 'rich_text', 'markdown' => 'ب'],
        ],
    ])->assertStatus(422)->assertJsonValidationErrors('blocks.1.id');
});

test('updating a doc without a blocks key keeps its content', function () {
    $this->actingAs($this->admin, 'sanctum');
    $doc = Doc::factory()->create([
        'blocks_json' => [['id' => 'b1', 'type' => 'rich_text', 'markdown' => 'محتوى مهم']],
    ]);

    $this->putJson("/api/v1/admin/docs/{$doc->id}", ['is_published' => false])
        ->assertOk()
        ->assertJsonPath('data.is_published', false);

    expect($doc->fresh()->blocks_json)->toHaveCount(1);
    expect($doc->fresh()->blocks_json[0]['markdown'])->toBe('محتوى مهم');
});

test('admin can reorder docs', function () {
    $this->actingAs($this->admin, 'sanctum');
    $a = Doc::factory()->create(['order' => 1]);
    $b = Doc::factory()->create(['order' => 2]);
    $c = Doc::factory()->create(['order' => 3]);

    $this->postJson('/api/v1/admin/docs/reorder', ['ids' => [$c->id, $a->id, $b->id]])
        ->assertOk();

    expect($c->fresh()->order)->toBe(1);
    expect($a->fresh()->order)->toBe(2);
    expect($b->fresh()->order)->toBe(3);
});

test('admin can upload a block image', function () {
    Storage::fake('public');
    $this->actingAs($this->admin, 'sanctum');
    $doc = Doc::factory()->create();

    $url = $this->post("/api/v1/admin/docs/{$doc->id}/images", [
        'image' => UploadedFile::fake()->image('shot.png'),
    ])->assertOk()->json('data.url');

    expect($url)->not->toBeNull();
    expect(Storage::disk('public')->allFiles('docs/blocks'))->toHaveCount(1);
});

test('admin can manage doc tags', function () {
    $this->actingAs($this->admin, 'sanctum');

    $id = $this->postJson('/api/v1/admin/doc-tags', ['name_ar' => 'البوصلة', 'color' => '#38a093'])
        ->assertCreated()->json('data.id');

    $this->putJson("/api/v1/admin/doc-tags/{$id}", ['name_ar' => 'بوصلة المسارات'])->assertOk();
    $this->deleteJson("/api/v1/admin/doc-tags/{$id}")->assertOk();

    $this->assertDatabaseMissing('doc_tags', ['id' => $id]);
});

test('deleting a section leaves its docs in place', function () {
    $this->actingAs($this->admin, 'sanctum');
    $section = DocSection::factory()->create();
    $doc = Doc::factory()->create(['section_id' => $section->id]);

    $this->deleteJson("/api/v1/admin/doc-sections/{$section->id}")->assertOk();

    expect($doc->fresh())->not->toBeNull();
    expect($doc->fresh()->section_id)->toBeNull();
});

test('doc builder endpoints require an admin', function () {
    $this->getJson('/api/v1/admin/docs')->assertUnauthorized();

    $this->actingAs(User::factory()->teacher()->create(), 'sanctum');
    $this->getJson('/api/v1/admin/docs')->assertForbidden();
    $this->postJson('/api/v1/admin/docs', ['title_ar' => 'x'])->assertForbidden();
    $this->getJson('/api/v1/admin/doc-sections')->assertForbidden();
    $this->getJson('/api/v1/admin/doc-tags')->assertForbidden();
});
