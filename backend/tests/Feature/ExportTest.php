<?php

namespace Tests\Feature;

use App\Models\Listing;
use App\Models\Provider;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class ExportTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_export_users_csv(): void
    {
        $admin = User::create([
            'name' => 'Admin User',
            'email' => 'admin@example.com',
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);

        User::create([
            'name' => 'Regular User',
            'email' => 'user@example.com',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);

        $token = JWTAuth::fromUser($admin);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->get('/api/v1/admin/exports/users');

        $response->assertStatus(200);
        $response->assertHeader('Content-Type', 'text/csv; charset=utf-8');
    }

    public function test_admin_can_export_listings_csv(): void
    {
        $admin = User::create([
            'name' => 'Admin User',
            'email' => 'admin@example.com',
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);

        $providerUser = User::create([
            'name' => 'Provider User',
            'email' => 'provider@example.com',
            'password' => Hash::make('password'),
            'role' => 'provider',
        ]);

        $provider = Provider::create([
            'user_id' => $providerUser->id,
            'display_name' => 'Test Provider',
            'verification_status' => Provider::STATUS_VERIFIED,
            'is_active' => true,
            'is_verified' => true,
        ]);

        Listing::create([
            'provider_id' => $provider->id,
            'type' => 'event',
            'status' => Listing::STATUS_PUBLISHED,
            'title' => 'Test Listing',
            'category' => 'career',
            'format' => 'in_person',
            'price' => 500,
            'currency' => 'EGP',
            'max_capacity' => 50,
            'current_bookings' => 0,
        ]);

        $token = JWTAuth::fromUser($admin);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->get('/api/v1/admin/exports/listings');

        $response->assertStatus(200);
        $response->assertHeader('Content-Type', 'text/csv; charset=utf-8');
    }
}

