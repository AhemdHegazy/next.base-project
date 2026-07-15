<?php

use App\Models\ReportLink;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->admin = User::factory()->admin()->create();
    $this->actingAs($this->admin, 'sanctum');
});

// ─── Index ────────────────────────────────────────────────────────────────────

test('admin can list report links', function () {
    ReportLink::factory()->count(3)->create();

    $this->getJson('/api/v1/admin/report-links')
        ->assertOk()
        ->assertJsonStructure(['success', 'data' => [['id', 'title', 'link', 'description', 'is_active', 'created_at']]])
        ->assertJsonCount(3, 'data');
});

test('admin can search report links by title', function () {
    ReportLink::factory()->create(['title' => 'تقرير الحضور']);
    ReportLink::factory()->create(['title' => 'لوحة الأداء']);

    $this->getJson('/api/v1/admin/report-links?search=الحضور')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.title', 'تقرير الحضور');
});

// ─── Store ────────────────────────────────────────────────────────────────────

test('admin can create a report link', function () {
    $this->postJson('/api/v1/admin/report-links', [
        'title'       => 'تقرير الحضور',
        'link'        => 'https://example.com/attendance',
        'description' => 'تقرير حضور الطلاب الشهري',
    ])
        ->assertCreated()
        ->assertJsonPath('data.title', 'تقرير الحضور')
        ->assertJsonPath('data.is_active', true);

    $this->assertDatabaseHas('report_links', [
        'title' => 'تقرير الحضور',
        'link'  => 'https://example.com/attendance',
    ]);
});

test('creating a report link without a title fails validation', function () {
    $this->postJson('/api/v1/admin/report-links', ['link' => 'https://example.com'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('title');
});

test('creating a report link with an invalid link fails validation', function () {
    $this->postJson('/api/v1/admin/report-links', [
        'title' => 'تقرير',
        'link'  => 'not-a-url',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('link');
});

// ─── Show ─────────────────────────────────────────────────────────────────────

test('admin can show a report link', function () {
    $reportLink = ReportLink::factory()->create(['title' => 'تقرير الحضور']);

    $this->getJson("/api/v1/admin/report-links/{$reportLink->id}")
        ->assertOk()
        ->assertJsonPath('data.id', $reportLink->id)
        ->assertJsonPath('data.title', 'تقرير الحضور');
});

// ─── Update ───────────────────────────────────────────────────────────────────

test('admin can update a report link', function () {
    $reportLink = ReportLink::factory()->create(['title' => 'قديم']);

    $this->putJson("/api/v1/admin/report-links/{$reportLink->id}", [
        'title'     => 'جديد',
        'is_active' => false,
    ])
        ->assertOk()
        ->assertJsonPath('data.title', 'جديد')
        ->assertJsonPath('data.is_active', false);

    $this->assertDatabaseHas('report_links', [
        'id'        => $reportLink->id,
        'title'     => 'جديد',
        'is_active' => false,
    ]);
});

test('updating a report link with an invalid link fails validation', function () {
    $reportLink = ReportLink::factory()->create();

    $this->putJson("/api/v1/admin/report-links/{$reportLink->id}", ['link' => 'not-a-url'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('link');
});

// ─── Destroy ──────────────────────────────────────────────────────────────────

test('admin can delete a report link', function () {
    $reportLink = ReportLink::factory()->create();

    $this->deleteJson("/api/v1/admin/report-links/{$reportLink->id}")->assertOk();

    $this->assertDatabaseMissing('report_links', ['id' => $reportLink->id]);
});

// ─── Authorization ────────────────────────────────────────────────────────────

test('non-admin cannot list report links', function () {
    $this->actingAs(User::factory()->teacher()->create(), 'sanctum');

    $this->getJson('/api/v1/admin/report-links')->assertForbidden();
});

test('non-admin cannot create a report link', function () {
    $this->actingAs(User::factory()->teacher()->create(), 'sanctum');

    $this->postJson('/api/v1/admin/report-links', [
        'title' => 'تقرير',
        'link'  => 'https://example.com',
    ])->assertForbidden();
});
