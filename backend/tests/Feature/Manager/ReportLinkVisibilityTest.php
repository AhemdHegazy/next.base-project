<?php

use App\Models\ReportLink;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

test('manager sees only active report links', function () {
    $active   = ReportLink::factory()->create(['title' => 'تقرير مُفعّل']);
    $inactive = ReportLink::factory()->inactive()->create(['title' => 'تقرير معطّل']);

    $this->actingAs(User::factory()->manager()->create(), 'sanctum');

    $this->getJson('/api/v1/manager/report-links')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $active->id)
        ->assertJsonMissing(['id' => $inactive->id]);
});

test('non-manager cannot list manager report links', function () {
    $this->actingAs(User::factory()->teacher()->create(), 'sanctum');

    $this->getJson('/api/v1/manager/report-links')->assertForbidden();
});
