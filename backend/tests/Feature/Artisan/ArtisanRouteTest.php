<?php

namespace Tests\Feature\Artisan;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Tests\TestCase;

class ArtisanRouteTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'artisan_route.enabled' => true,
            'artisan_route.token' => 'test-artisan-token',
        ]);
    }

    public function test_returns_404_when_route_disabled(): void
    {
        config(['artisan_route.enabled' => false]);

        $this->getJson('/api/v1/artisan?migrate=true&token=test-artisan-token')
            ->assertStatus(404);
    }

    public function test_rejects_missing_token(): void
    {
        $this->getJson('/api/v1/artisan?migrate=true')
            ->assertStatus(401)
            ->assertJsonPath('error.code', 'UNAUTHORIZED');
    }

    public function test_lists_allowed_commands(): void
    {
        $this->getJson('/api/v1/artisan?list=true&token=test-artisan-token')
            ->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonStructure([
                'data' => [
                    'allowed_query_keys',
                    'usage',
                ],
            ]);
    }

    public function test_runs_migrate_command(): void
    {
        Artisan::shouldReceive('call')
            ->once()
            ->with('migrate', ['--force' => true])
            ->andReturn(0);

        Artisan::shouldReceive('output')
            ->once()
            ->andReturn('Migration table created successfully.');

        $this->getJson('/api/v1/artisan?migrate=true&token=test-artisan-token')
            ->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.results.0.key', 'migrate')
            ->assertJsonPath('data.results.0.exit_code', 0);
    }

    public function test_rejects_unknown_query_keys(): void
    {
        $this->getJson('/api/v1/artisan?inspire=true&token=test-artisan-token')
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'NO_COMMAND_REQUESTED');
    }
}
