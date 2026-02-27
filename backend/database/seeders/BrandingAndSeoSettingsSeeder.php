<?php

namespace Database\Seeders;

use App\Models\Setting;
use Illuminate\Database\Seeder;

class BrandingAndSeoSettingsSeeder extends Seeder
{
    /**
     * Seed branding and SEO settings.
     */
    public function run(): void
    {
        $settings = [
            // Branding
            [
                'key' => 'branding.site_title',
                'type' => 'string',
                'label' => 'Site Title',
                'group' => 'branding',
                'description' => 'The main title of the website shown in browser tabs and headers.',
                'value' => 'BaseProject',
            ],
            [
                'key' => 'branding.site_logo_url',
                'type' => 'string',
                'label' => 'Site Logo URL',
                'group' => 'branding',
                'description' => 'URL to the main site logo. Recommended: PNG or SVG, max 500KB.',
                'value' => null,
            ],
            [
                'key' => 'branding.site_favicon_url',
                'type' => 'string',
                'label' => 'Favicon URL',
                'group' => 'branding',
                'description' => 'URL to the site favicon. Recommended: ICO, PNG, or SVG, max 100KB.',
                'value' => null,
            ],
            
            // SEO - Meta Tags
            [
                'key' => 'seo.seo_meta_title',
                'type' => 'string',
                'label' => 'Meta Title',
                'group' => 'seo',
                'description' => 'SEO meta title (max 60 characters). Used in search engine results and browser tabs.',
                'value' => 'BaseProject - Admin Template',
            ],
            [
                'key' => 'seo.seo_meta_description',
                'type' => 'string',
                'label' => 'Meta Description',
                'group' => 'seo',
                'description' => 'SEO meta description (max 160 characters). Used in search engine results.',
                'value' => 'Discover events, consultations, and opportunities to boost your personal and professional growth.',
            ],
            [
                'key' => 'seo.seo_meta_keywords',
                'type' => 'string',
                'label' => 'Meta Keywords',
                'group' => 'seo',
                'description' => 'SEO meta keywords (comma-separated). Used for search engine optimization.',
                'value' => 'youth development, events, consultations, career growth, personal development',
            ],
            
            // SEO - Open Graph
            [
                'key' => 'seo.seo_og_title',
                'type' => 'string',
                'label' => 'Open Graph Title',
                'group' => 'seo',
                'description' => 'Title for social media sharing (Facebook, LinkedIn, etc.). Falls back to meta title if empty.',
                'value' => null,
            ],
            [
                'key' => 'seo.seo_og_description',
                'type' => 'string',
                'label' => 'Open Graph Description',
                'group' => 'seo',
                'description' => 'Description for social media sharing. Falls back to meta description if empty.',
                'value' => null,
            ],
            [
                'key' => 'seo.seo_og_image',
                'type' => 'string',
                'label' => 'Open Graph Image URL',
                'group' => 'seo',
                'description' => 'Image URL for social media sharing. Recommended: 1200x630px, JPG or PNG.',
                'value' => null,
            ],
            
            // SEO - Twitter Card
            [
                'key' => 'seo.seo_twitter_title',
                'type' => 'string',
                'label' => 'Twitter Card Title',
                'group' => 'seo',
                'description' => 'Title for Twitter sharing. Falls back to OG title or meta title if empty.',
                'value' => null,
            ],
            [
                'key' => 'seo.seo_twitter_description',
                'type' => 'string',
                'label' => 'Twitter Card Description',
                'group' => 'seo',
                'description' => 'Description for Twitter sharing. Falls back to OG description or meta description if empty.',
                'value' => null,
            ],
            [
                'key' => 'seo.seo_twitter_image',
                'type' => 'string',
                'label' => 'Twitter Card Image URL',
                'group' => 'seo',
                'description' => 'Image URL for Twitter sharing. Recommended: 1200x675px, JPG or PNG. Falls back to OG image if empty.',
                'value' => null,
            ],
        ];

        foreach ($settings as $setting) {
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