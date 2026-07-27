<?php

namespace Database\Seeders;

use App\Models\LeaveType;
use Illuminate\Database\Seeder;

/**
 * Default leave types. Idempotent — keyed on the stable `code` with
 * firstOrCreate so re-seeding never overwrites admin-edited config
 * (same convention as every other seeder here). Admins manage the full
 * catalog from the Leave settings screens afterwards.
 */
class LeaveTypeSeeder extends Seeder
{
    public function run(): void
    {
        $types = [
            [
                'code' => 'annual',
                'name_en' => 'Annual Leave',
                'name_ar' => 'إجازة سنوية',
                'description' => 'Yearly paid vacation entitlement.',
                'is_paid' => true,
                'requires_attachment' => false,
                'allow_half_day' => true,
                'allow_negative_balance' => false,
                'deduct_from_balance' => true,
                'default_days_per_year' => 21,
                'color' => '#2563eb',
                'sort_order' => 1,
            ],
            [
                'code' => 'sick',
                'name_en' => 'Sick Leave',
                'name_ar' => 'إجازة مرضية',
                'description' => 'Illness leave — a medical document is required.',
                'is_paid' => true,
                'requires_attachment' => true,
                'allow_half_day' => true,
                'allow_negative_balance' => false,
                'deduct_from_balance' => true,
                'default_days_per_year' => 7,
                'color' => '#dc2626',
                'sort_order' => 2,
            ],
            [
                'code' => 'emergency',
                'name_en' => 'Emergency Leave',
                'name_ar' => 'إجازة طارئة',
                'description' => 'Urgent personal circumstances; may go below zero balance.',
                'is_paid' => true,
                'requires_attachment' => false,
                'allow_half_day' => true,
                'allow_negative_balance' => true,
                'deduct_from_balance' => true,
                'default_days_per_year' => 7,
                'color' => '#d97706',
                'sort_order' => 3,
            ],
            [
                'code' => 'unpaid',
                'name_en' => 'Unpaid Leave',
                'name_ar' => 'إجازة بدون راتب',
                'description' => 'Leave without pay — does not consume any balance.',
                'is_paid' => false,
                'requires_attachment' => false,
                'allow_half_day' => false,
                'allow_negative_balance' => false,
                'deduct_from_balance' => false,
                'default_days_per_year' => null,
                'color' => '#64748b',
                'sort_order' => 4,
            ],
        ];

        foreach ($types as $type) {
            LeaveType::firstOrCreate(
                ['code' => $type['code']],
                $type + ['is_active' => true]
            );
        }
    }
}
