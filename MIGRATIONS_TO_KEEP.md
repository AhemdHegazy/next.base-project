# Migrations Analysis

## Keep (Essential for Auth + Admin Template)

### 1. Laravel Default
- ✅ `0001_01_01_000000_create_users_table.php` - Base users table
- ✅ `0001_01_01_000001_create_cache_table.php` - Cache (optional but useful)
- ✅ `0001_01_01_000002_create_jobs_table.php` - Jobs (optional but useful)

### 2. Users Table Extensions
- ✅ `2026_01_08_182732_extend_users_table.php` - Add phone, avatar_url
- ✅ `2026_01_08_190619_add_roles_to_users_table.php` - Add role column
- ✅ `2026_01_09_135020_add_suspended_at_to_users_table.php` - Add suspension
- ✅ `2026_01_16_222308_add_otp_fields_to_users_table.php` - Add OTP fields

### 3. UUID Support
- ✅ `2026_01_08_200000_update_tables_to_uuid.php` - Convert users to UUID

### 4. Password Reset
- ✅ `2026_01_17_003000_create_password_reset_otps_table.php` - Password reset OTPs

### 5. Admin Features
- ✅ `2026_01_08_192546_create_admin_audit_logs_table.php` - Admin audit logs
- ✅ `2026_01_09_000000_update_admin_audit_logs_add_metadata.php` - Add metadata
- ✅ `2026_01_14_002516_update_admin_audit_logs_resource_id_to_string.php` - UUID support

### 6. Performance
- ✅ `2026_01_30_000001_add_performance_indexes.php` - Database indexes

**Total to Keep: 12 migrations**

---

## Delete (Not Needed for Template)

### Providers
- ❌ `2026_01_08_182735_create_providers_table.php`
- ❌ `2026_01_15_130000_add_elastic_inelastic_to_providers_table.php`
- ❌ `2026_01_15_171000_create_provider_risk_flags_table.php`
- ❌ `2026_01_25_000001_add_enrollments_count_to_providers_table.php`
- ❌ `2026_01_26_000000_create_provider_password_resets_table.php`
- ❌ `2026_01_28_000001_add_password_changed_to_providers_table.php`
- ❌ `2026_01_29_120000_add_notification_preferences_to_providers_table.php`

### Listings
- ❌ `2026_01_08_182739_create_listings_table.php`
- ❌ `2026_01_08_182742_create_listing_occurrences_table.php`
- ❌ `2026_01_14_121620_add_category_id_to_listings_table.php`
- ❌ `2026_01_14_142520_add_category_id_to_listings_table.php`
- ❌ `2026_01_14_142532_remove_type_from_listings_table.php`
- ❌ `2026_01_17_000008_add_location_id_and_is_active_to_listings_table.php`
- ❌ `2026_01_17_002810_add_featured_order_to_listings_table.php`
- ❌ `2026_01_18_000001_add_views_count_to_listings_table.php`
- ❌ `2026_01_18_000002_add_cancellation_policy_to_listings_table.php`
- ❌ `2026_01_19_145301_add_schedule_data_to_listings_table.php`
- ❌ `2026_01_19_185021_create_listing_slots_table.php`
- ❌ `2026_01_19_192446_add_soft_deletes_to_listing_slots_table.php`
- ❌ `2026_01_19_190958_add_capacity_check_constraint_to_listing_slots.php`
- ❌ `2026_01_28_201600_add_target_id_to_listings_table.php`

### Bookings
- ❌ `2026_01_08_182748_create_bookings_table.php`
- ❌ `2026_01_09_000001_update_bookings_for_pr3.php`
- ❌ `2026_01_19_190031_add_listing_slot_id_to_bookings_table.php`
- ❌ `2026_01_19_190444_add_redeemed_status_to_bookings_table.php`
- ❌ `2026_01_19_191025_enforce_slot_id_required_on_bookings.php`

### Reviews
- ❌ `2026_01_08_182751_create_reviews_table.php`
- ❌ `2026_01_08_234716_update_reviews_table_for_pr4.php`

### Saved Items
- ❌ `2026_01_08_182754_create_saved_items_table.php`
- ❌ `2026_01_17_002813_create_saved_filters_table.php`

### Categories
- ❌ `2026_01_14_142502_create_categories_table.php`
- ❌ `2026_01_17_000007_update_categories_table_for_explore.php`
- ❌ `2026_01_18_000000_add_button_text_to_categories_table.php`
- ❌ `2026_01_19_145300_add_scheduling_modes_to_categories_table.php`
- ❌ `2026_01_26_000001_add_listing_type_to_categories_table.php`
- ❌ `2026_01_26_000002_add_icon_to_categories_table.php`
- ❌ `2026_01_27_000001_add_description_to_categories_table.php`

### Onboarding
- ❌ `2026_01_14_150000_create_onboardings_table.php`
- ❌ `2026_01_17_000000_create_user_interests_table.php`
- ❌ `2026_01_17_000001_create_universities_table.php`
- ❌ `2026_01_17_000002_add_stage_and_university_id_to_users_table.php`
- ❌ `2026_01_17_000003_create_fields_table.php`
- ❌ `2026_01_17_000004_add_field_id_to_users_table.php`
- ❌ `2026_01_17_000005_create_locations_table.php`
- ❌ `2026_01_17_000006_add_location_id_to_users_table.php`
- ❌ `2026_01_25_000002_add_coordinates_to_locations_table.php`
- ❌ `2026_01_25_000003_add_unique_constraint_to_locations_table.php`
- ❌ `2026_01_25_000004_add_fields_to_universities_table.php`
- ❌ `2026_01_25_000005_add_description_to_fields_table.php`
- ❌ `2026_01_26_000001_update_locations_unique_constraint.php`
- ❌ `2026_01_26_000002_add_icon_to_fields_table.php`
- ❌ `2026_01_29_000001_convert_fresh_graduate_to_graduate.php`

### Other Features
- ❌ `2026_01_08_182745_create_consultation_slots_table.php`
- ❌ `2026_01_08_191244_create_idempotency_keys_table.php`
- ❌ `2026_01_09_000002_update_idempotency_keys_for_pr3.php`
- ❌ `2026_01_08_192020_create_checkin_audit_logs_table.php`
- ❌ `2026_01_08_194359_add_version_columns_for_sync.php`
- ❌ `2026_01_08_194413_create_sync_cursors_table.php`
- ❌ `2026_01_09_024427_create_changes_table_for_sync.php`
- ❌ `2026_01_14_160100_create_settings_table.php`
- ❌ `2026_01_14_170000_create_interests_table.php`
- ❌ `2026_01_15_000000_create_verifications_table.php`
- ❌ `2026_01_15_120000_create_outcomes_table.php`
- ❌ `2026_01_15_140000_create_pricing_experiments_table.php`
- ❌ `2026_01_15_141000_add_pricing_experiment_id_to_outcomes_table.php`
- ❌ `2026_01_15_150000_create_billing_statements_table.php`
- ❌ `2026_01_15_151000_create_billing_statement_items_table.php`
- ❌ `2026_01_15_160000_create_youth_feedback_table.php`
- ❌ `2026_01_15_161000_create_quality_scores_table.php`
- ❌ `2026_01_15_162000_create_quality_alerts_table.php`
- ❌ `2026_01_15_163000_create_discount_thresholds_table.php`
- ❌ `2026_01_15_170000_create_manual_overrides_table.php`
- ❌ `2026_01_15_172000_create_rule_enforcement_logs_table.php`
- ❌ `2026_01_18_070748_create_notifications_table.php`
- ❌ `2026_01_18_162838_create_youth_verifications_table.php`
- ❌ `2026_01_18_170130_create_redemptions_table.php`
- ❌ `2026_01_19_192448_change_foreign_keys_to_restrict_for_soft_deletes.php`
- ❌ `2026_01_19_194014_remove_all_cascade_deletes_global_soft_delete_enforcement.php`
- ❌ `2026_01_19_194200_add_soft_deletes_to_targets_table.php`
- ❌ `2026_01_19_231219_create_support_tickets_table.php`
- ❌ `2026_01_19_231226_create_support_ticket_messages_table.php`
- ❌ `2026_01_25_000006_create_faqs_table.php`
- ❌ `2026_01_25_000007_create_policies_table.php`
- ❌ `2026_01_26_000003_add_soft_deletes_to_faqs_table.php`
- ❌ `2026_01_26_000004_add_version_unique_constraint_to_policies.php`
- ❌ `2026_01_28_201500_create_targets_table.php`

**Total to Delete: 87 migrations**
