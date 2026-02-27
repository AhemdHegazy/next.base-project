<?php

namespace Database\Seeders;

use App\Models\Setting;
use Illuminate\Database\Seeder;

class SettingSeeder extends Seeder
{
    /**
     * Seed the application's settings.
     */
    public function run(): void
    {
        $defaults = [
            [
                'key' => 'security.two_factor_required',
                'type' => 'boolean',
                'label' => 'Two-Factor Authentication',
                'group' => 'security',
                'description' => 'Require 2FA for all admin accounts.',
                'value' => false,
            ],
            [
                'key' => 'security.session_timeout_minutes',
                'type' => 'integer',
                'label' => 'Session Timeout (minutes)',
                'group' => 'security',
                'description' => 'Auto logout after inactivity.',
                'value' => 30,
            ],
            [
                'key' => 'notifications.new_provider_alerts',
                'type' => 'boolean',
                'label' => 'New Provider Alerts',
                'group' => 'notifications',
                'description' => 'Alert when new providers register.',
                'value' => true,
            ],
            [
                'key' => 'notifications.booking_alerts',
                'type' => 'boolean',
                'label' => 'Booking Alerts',
                'group' => 'notifications',
                'description' => 'Alert for new bookings.',
                'value' => false,
            ],
            [
                'key' => 'notifications.review_alerts',
                'type' => 'boolean',
                'label' => 'Review Alerts',
                'group' => 'notifications',
                'description' => 'Alert for flagged reviews.',
                'value' => true,
            ],
        ];

        foreach ($defaults as $setting) {
            Setting::updateOrCreate(
                ['key' => $setting['key']],
                [
                    'type' => $setting['type'],
                    'label' => $setting['label'],
                    'group' => $setting['group'],
                    'description' => $setting['description'],
                    'value' => $setting['value'],
                ]
            );
        }
    }
}

