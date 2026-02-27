<?php

namespace Tests\Feature;

use App\Models\AdminAuditLog;
use App\Models\Booking;
use App\Models\Listing;
use App\Models\ListingOccurrence;
use App\Models\Provider;
use App\Models\Review;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class AdminTest extends TestCase
{
    use RefreshDatabase;

    protected User $adminUser;
    protected User $regularUser;
    protected User $providerUser;
    protected Provider $provider;
    protected Listing $listing;
    protected Booking $booking;
    protected Review $review;

    protected function setUp(): void
    {
        parent::setUp();

        // Create admin user
        $this->adminUser = User::create([
            'name' => 'Admin User',
            'email' => 'admin@example.com',
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);

        // Create regular user (non-admin)
        $this->regularUser = User::create([
            'name' => 'Regular User',
            'email' => 'user@example.com',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);

        // Create provider user
        $this->providerUser = User::create([
            'name' => 'Provider User',
            'email' => 'provider@example.com',
            'password' => Hash::make('password'),
            'role' => 'provider',
        ]);

        $this->provider = Provider::create([
            'user_id' => $this->providerUser->id,
            'display_name' => 'Test Provider',
            'verification_status' => Provider::STATUS_PENDING,
            'is_active' => false,
            'is_verified' => false,
        ]);

        // Create a listing
        $this->listing = Listing::create([
            'provider_id' => $this->provider->id,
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

        // Create an occurrence for booking
        $occurrence = ListingOccurrence::create([
            'listing_id' => $this->listing->id,
            'occurrence_date' => now()->addDays(7),
            'start_time' => '10:00',
            'end_time' => '14:00',
            'max_capacity' => 50,
            'current_bookings' => 1,
            'is_available' => true,
        ]);

        // Create a booking
        $this->booking = Booking::create([
            'user_id' => $this->regularUser->id,
            'listing_id' => $this->listing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $occurrence->id,
            'status' => 'confirmed',
            'booking_date' => now()->addDays(7),
            'booking_time' => '10:00',
            'checkin_code' => '123456',
            'booked_at' => now(),
            'amount_paid' => 500,
            'payment_status' => 'paid',
            'payment_method' => 'card',
            'attendee_count' => 1,
        ]);

        // Create a review
        $this->review = Review::create([
            'booking_id' => $this->booking->id,
            'user_id' => $this->regularUser->id,
            'listing_id' => $this->listing->id,
            'provider_id' => $this->provider->id,
            'rating' => 5,
            'comment' => 'Great experience!',
        ]);
    }

    /**
     * Test: Non-admin cannot access admin routes.
     */
    public function test_non_admin_cannot_access_admin_routes(): void
    {
        // Test with regular user
        $token = JWTAuth::fromUser($this->regularUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/admin/providers');

        $response->assertStatus(403);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'UNAUTHORIZED',
            ],
        ]);

        // Test with provider user
        $providerToken = JWTAuth::fromUser($this->providerUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$providerToken}",
        ])->getJson('/api/v1/admin/providers');

        $response->assertStatus(403);
    }

    /**
     * Test: Unauthenticated user cannot access admin routes.
     */
    public function test_unauthenticated_user_cannot_access_admin_routes(): void
    {
        $response = $this->getJson('/api/v1/admin/providers');

        $response->assertStatus(401);
    }

    /**
     * Test: Admin can approve provider.
     */
    public function test_admin_can_approve_provider(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);

        $oldStatus = $this->provider->verification_status;
        $oldIsActive = $this->provider->is_active;

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/providers/{$this->provider->id}/approve");

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'message' => 'Provider approved successfully',
        ]);

        // Assert database state
        $this->provider->refresh();
        $this->assertEquals(Provider::STATUS_VERIFIED, $this->provider->verification_status);
        $this->assertTrue($this->provider->is_active);
        $this->assertTrue($this->provider->is_verified);

        // Assert audit log was created
        $this->assertDatabaseHas('admin_audit_logs', [
            'admin_id' => $this->adminUser->id,
            'action' => 'provider.approve',
            'resource_type' => 'Provider',
            'resource_id' => $this->provider->id,
        ]);

        $auditLog = AdminAuditLog::where('action', 'provider.approve')
            ->where('resource_id', $this->provider->id)
            ->first();

        $this->assertNotNull($auditLog);
        $this->assertEquals($oldStatus, $auditLog->old_values['verification_status']);
        $this->assertEquals($oldIsActive, $auditLog->old_values['is_active']);
        $this->assertEquals(Provider::STATUS_VERIFIED, $auditLog->new_values['verification_status']);
        $this->assertTrue($auditLog->new_values['is_active']);
        $this->assertTrue($auditLog->new_values['is_verified']);
        $this->assertNotNull($auditLog->description);
        $this->assertNotNull($auditLog->metadata);
        $this->assertArrayHasKey('old_values', $auditLog->metadata);
        $this->assertArrayHasKey('new_values', $auditLog->metadata);
    }

    /**
     * Test: Admin can suspend provider.
     */
    public function test_admin_can_suspend_provider(): void
    {
        // First approve the provider so it can be suspended
        $this->provider->update([
            'verification_status' => Provider::STATUS_VERIFIED,
            'is_active' => true,
            'is_verified' => true,
        ]);

        $token = JWTAuth::fromUser($this->adminUser);
        $oldIsActive = $this->provider->is_active;
        $reason = 'Violation of terms';

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/providers/{$this->provider->id}/suspend", [
            'reason' => $reason,
        ]);

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'message' => 'Provider suspended successfully',
        ]);

        // Assert database state
        $this->provider->refresh();
        $this->assertFalse($this->provider->is_active);
        $this->assertEquals(Provider::STATUS_VERIFIED, $this->provider->verification_status);

        // Assert audit log was created
        $this->assertDatabaseHas('admin_audit_logs', [
            'admin_id' => $this->adminUser->id,
            'action' => 'provider.suspend',
            'resource_type' => 'Provider',
            'resource_id' => $this->provider->id,
        ]);

        $auditLog = AdminAuditLog::where('action', 'provider.suspend')
            ->where('resource_id', $this->provider->id)
            ->first();

        $this->assertNotNull($auditLog);
        $this->assertTrue($auditLog->old_values['is_active']);
        $this->assertFalse($auditLog->new_values['is_active']);
        $this->assertEquals($reason, $auditLog->new_values['suspension_reason']);
        $this->assertStringContainsString($reason, $auditLog->description);
    }

    /**
     * Test: Admin can archive listing.
     */
    public function test_admin_can_archive_listing(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);
        $oldStatus = $this->listing->status;
        $oldFeatured = $this->listing->is_featured;

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/listings/{$this->listing->id}/archive");

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'message' => 'Listing archived successfully',
        ]);

        // Assert database state
        $this->listing->refresh();
        $this->assertEquals(Listing::STATUS_ARCHIVED, $this->listing->status);
        $this->assertFalse($this->listing->is_featured);
        $this->assertNotNull($this->listing->deleted_at); // Soft deleted

        // Assert audit log was created
        $this->assertDatabaseHas('admin_audit_logs', [
            'admin_id' => $this->adminUser->id,
            'action' => 'listing.archive',
            'resource_type' => 'Listing',
            'resource_id' => $this->listing->id,
        ]);

        $auditLog = AdminAuditLog::where('action', 'listing.archive')
            ->where('resource_id', $this->listing->id)
            ->first();

        $this->assertNotNull($auditLog);
        $this->assertEquals($oldStatus, $auditLog->old_values['status']);
        $this->assertEquals($oldFeatured, $auditLog->old_values['is_featured']);
        $this->assertEquals(Listing::STATUS_ARCHIVED, $auditLog->new_values['status']);
        $this->assertFalse($auditLog->new_values['is_featured']);
        $this->assertNotNull($auditLog->new_values['deleted_at']);
    }

    /**
     * Test: Admin can force-cancel booking.
     */
    public function test_admin_can_force_cancel_booking(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);
        $oldStatus = $this->booking->status;
        $reason = 'Customer requested cancellation';

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/bookings/{$this->booking->id}/force-cancel", [
            'reason' => $reason,
        ]);

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'message' => 'Booking force cancelled successfully',
        ]);

        // Assert database state
        $this->booking->refresh();
        $this->assertEquals('cancelled', $this->booking->status);
        $this->assertNotNull($this->booking->cancelled_at);

        // Assert audit log was created
        $this->assertDatabaseHas('admin_audit_logs', [
            'admin_id' => $this->adminUser->id,
            'action' => 'booking.force_cancel',
            'resource_type' => 'Booking',
            'resource_id' => $this->booking->id,
        ]);

        $auditLog = AdminAuditLog::where('action', 'booking.force_cancel')
            ->where('resource_id', $this->booking->id)
            ->first();

        $this->assertNotNull($auditLog);
        $this->assertEquals($oldStatus, $auditLog->old_values['status']);
        $this->assertEquals('cancelled', $auditLog->new_values['status']);
        $this->assertEquals($reason, $auditLog->new_values['reason']);
        $this->assertStringContainsString($reason, $auditLog->description);
    }

    /**
     * Test: Admin can delete review.
     */
    public function test_admin_can_delete_review(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);
        $reviewId = $this->review->id;
        $reviewData = [
            'id' => $this->review->id,
            'rating' => $this->review->rating,
            'comment' => $this->review->comment,
        ];
        $reason = 'Inappropriate content';

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->deleteJson("/api/v1/admin/reviews/{$reviewId}", [
            'reason' => $reason,
        ]);

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'message' => 'Review deleted successfully',
        ]);

        // Assert database state (soft deleted)
        $this->assertSoftDeleted('reviews', [
            'id' => $reviewId,
        ]);

        // Verify review is soft-deleted but still exists
        $deletedReview = Review::withTrashed()->find($reviewId);
        $this->assertNotNull($deletedReview);
        $this->assertNotNull($deletedReview->deleted_at);

        // Assert audit log was created
        $this->assertDatabaseHas('admin_audit_logs', [
            'admin_id' => $this->adminUser->id,
            'action' => 'review.delete',
            'resource_type' => 'Review',
            'resource_id' => $reviewId,
        ]);

        $auditLog = AdminAuditLog::where('action', 'review.delete')
            ->where('resource_id', $reviewId)
            ->first();

        $this->assertNotNull($auditLog);
        $this->assertEquals($reviewData['id'], $auditLog->old_values['id']);
        $this->assertEquals($reviewData['rating'], $auditLog->old_values['rating']);
        $this->assertEquals($reviewData['comment'], $auditLog->old_values['comment']);
        $this->assertEquals($reason, $auditLog->new_values['reason']);
        $this->assertNotNull($auditLog->new_values['deleted_at']);
        $this->assertStringContainsString($reason, $auditLog->description);
    }

    /**
     * Test: Audit logs created for every admin action.
     */
    public function test_audit_logs_created_for_every_action(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);
        $initialAuditLogCount = AdminAuditLog::count();

        // Approve provider
        $this->provider->update(['verification_status' => Provider::STATUS_PENDING]);
        $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/providers/{$this->provider->id}/approve");

        $this->assertEquals($initialAuditLogCount + 1, AdminAuditLog::count());
        $this->assertDatabaseHas('admin_audit_logs', [
            'admin_id' => $this->adminUser->id,
            'action' => 'provider.approve',
            'resource_type' => 'Provider',
            'resource_id' => $this->provider->id,
        ]);

        // Archive listing
        $this->listing->update(['status' => Listing::STATUS_PUBLISHED]);
        $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/listings/{$this->listing->id}/archive");

        $this->assertEquals($initialAuditLogCount + 2, AdminAuditLog::count());
        $this->assertDatabaseHas('admin_audit_logs', [
            'admin_id' => $this->adminUser->id,
            'action' => 'listing.archive',
            'resource_type' => 'Listing',
            'resource_id' => $this->listing->id,
        ]);

        // Force cancel booking
        $this->booking->update(['status' => 'confirmed']);
        $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/bookings/{$this->booking->id}/force-cancel", [
            'reason' => 'Test cancellation',
        ]);

        $this->assertEquals($initialAuditLogCount + 3, AdminAuditLog::count());
        $this->assertDatabaseHas('admin_audit_logs', [
            'admin_id' => $this->adminUser->id,
            'action' => 'booking.force_cancel',
            'resource_type' => 'Booking',
            'resource_id' => $this->booking->id,
        ]);

        // Delete review
        $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->deleteJson("/api/v1/admin/reviews/{$this->review->id}", [
            'reason' => 'Test deletion',
        ]);

        $this->assertEquals($initialAuditLogCount + 4, AdminAuditLog::count());
        $this->assertDatabaseHas('admin_audit_logs', [
            'admin_id' => $this->adminUser->id,
            'action' => 'review.delete',
            'resource_type' => 'Review',
            'resource_id' => $this->review->id,
        ]);

        // Verify all audit logs have required fields
        $auditLogs = AdminAuditLog::where('admin_id', $this->adminUser->id)
            ->whereIn('action', ['provider.approve', 'listing.archive', 'booking.force_cancel', 'review.delete'])
            ->get();

        foreach ($auditLogs as $log) {
            $this->assertNotNull($log->admin_id);
            $this->assertNotNull($log->action);
            $this->assertNotNull($log->resource_type);
            $this->assertNotNull($log->resource_id);
            $this->assertNotNull($log->description);
            $this->assertNotNull($log->metadata);
            $this->assertArrayHasKey('old_values', $log->metadata);
            $this->assertArrayHasKey('new_values', $log->metadata);
        }
    }

    /**
     * Test: Admin can approve provider with status transition validation.
     */
    public function test_admin_cannot_approve_non_pending_provider(): void
    {
        // Set provider to verified status
        $this->provider->update([
            'verification_status' => Provider::STATUS_VERIFIED,
            'is_active' => true,
        ]);

        $token = JWTAuth::fromUser($this->adminUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/providers/{$this->provider->id}/approve");

        $response->assertStatus(400);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'INVALID_STATUS_TRANSITION',
            ],
        ]);
    }

    /**
     * Test: Admin cannot suspend non_verified provider.
     */
    public function test_admin_cannot_suspend_non_verified_provider(): void
    {
        // Keep provider as pending
        $this->provider->update([
            'verification_status' => Provider::STATUS_PENDING,
            'is_active' => false,
        ]);

        $token = JWTAuth::fromUser($this->adminUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/providers/{$this->provider->id}/suspend", [
            'reason' => 'Test',
        ]);

        $response->assertStatus(400);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'INVALID_STATUS_TRANSITION',
            ],
        ]);
    }

    /**
     * Test: Admin cannot archive already archived listing.
     */
    public function test_admin_cannot_archive_already_archived_listing(): void
    {
        // Archive the listing first
        $this->listing->update([
            'status' => Listing::STATUS_ARCHIVED,
        ]);
        $this->listing->delete(); // Soft delete

        $token = JWTAuth::fromUser($this->adminUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/listings/{$this->listing->id}/archive");

        $response->assertStatus(400);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'ALREADY_ARCHIVED',
            ],
        ]);
    }

    /**
     * Test: Force cancel requires reason.
     */
    public function test_force_cancel_requires_reason(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/bookings/{$this->booking->id}/force-cancel", []);

        $response->assertStatus(422);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'VALIDATION_ERROR',
            ],
        ]);

        // Assert validation error details
        $response->assertJsonValidationErrors(['reason']);
    }

    /**
     * Test: Delete review requires reason.
     */
    public function test_delete_review_requires_reason(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->deleteJson("/api/v1/admin/reviews/{$this->review->id}", []);

        $response->assertStatus(422);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'VALIDATION_ERROR',
            ],
        ]);

        // Assert validation error details
        $response->assertJsonValidationErrors(['reason']);
    }

    /**
     * Test: Audit log captures admin_id correctly.
     */
    public function test_audit_log_captures_admin_id(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);

        $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/providers/{$this->provider->id}/approve");

        $auditLog = AdminAuditLog::where('action', 'provider.approve')
            ->where('resource_id', $this->provider->id)
            ->first();

        $this->assertNotNull($auditLog);
        $this->assertEquals($this->adminUser->id, $auditLog->admin_id);
        $this->assertEquals($this->adminUser->id, $auditLog->admin->id);
    }

    /**
     * Test: Audit log captures IP address and user agent.
     */
    public function test_audit_log_captures_request_metadata(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);

        $this->withHeaders([
            'Authorization' => "Bearer {$token}",
            'User-Agent' => 'Test-Agent/1.0',
        ])->postJson("/api/v1/admin/providers/{$this->provider->id}/approve");

        $auditLog = AdminAuditLog::where('action', 'provider.approve')
            ->where('resource_id', $this->provider->id)
            ->first();

        $this->assertNotNull($auditLog);
        $this->assertNotNull($auditLog->ip_address);
        $this->assertEquals('Test-Agent/1.0', $auditLog->user_agent);
    }
}

