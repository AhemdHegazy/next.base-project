<?php

namespace Database\Seeders;

use App\Models\Policy;
use Illuminate\Database\Seeder;

class PolicySeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        // Create default Terms & Conditions (only if no published version exists)
        if (!Policy::where('type', Policy::TYPE_TERMS)->where('status', Policy::STATUS_PUBLISHED)->exists()) {
            Policy::create([
                'type' => Policy::TYPE_TERMS,
                'title' => 'Terms & Conditions',
                'content' => '<h2>Terms and Conditions</h2><p>Welcome to our platform. By accessing or using our services, you agree to be bound by these Terms and Conditions.</p><h3>1. Acceptance of Terms</h3><p>By using this platform, you accept and agree to be bound by these terms.</p><h3>2. User Responsibilities</h3><p>Users are responsible for maintaining the confidentiality of their account information.</p><h3>3. Service Modifications</h3><p>We reserve the right to modify or discontinue any service at any time.</p><h3>4. Limitation of Liability</h3><p>We shall not be liable for any indirect, incidental, or consequential damages.</p>',
                'version' => 'v1.0',
                'status' => Policy::STATUS_PUBLISHED,
                'published_at' => now(),
            ]);
            $this->command->info('Created default Terms & Conditions policy.');
        }

        // Create default Privacy Policy (only if no published version exists)
        if (!Policy::where('type', Policy::TYPE_PRIVACY)->where('status', Policy::STATUS_PUBLISHED)->exists()) {
            Policy::create([
                'type' => Policy::TYPE_PRIVACY,
                'title' => 'Privacy Policy',
                'content' => '<h2>Privacy Policy</h2><p>Your privacy is important to us. This Privacy Policy explains how we collect, use, and protect your personal information.</p><h3>1. Information We Collect</h3><p>We collect information that you provide directly to us, including name, email, and phone number.</p><h3>2. How We Use Your Information</h3><p>We use your information to provide, maintain, and improve our services.</p><h3>3. Data Protection</h3><p>We implement appropriate security measures to protect your personal information.</p><h3>4. Your Rights</h3><p>You have the right to access, update, or delete your personal information at any time.</p>',
                'version' => 'v1.0',
                'status' => Policy::STATUS_PUBLISHED,
                'published_at' => now(),
            ]);
            $this->command->info('Created default Privacy Policy.');
        }
    }
}
