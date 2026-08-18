<?php

namespace App\Domain\SiteConfig\Services;

use App\Http\Resources\PartnerResource;
use App\Models\Activity;
use App\Models\Area;
use App\Models\Category;
use App\Models\LandingStat;
use App\Models\Partner;
use App\Models\School;
use App\Models\SiteSetting;
use App\Models\User;
use Illuminate\Support\Facades\Cache;

class SiteConfigService
{
    public const CACHE_KEY = 'site-config.public';

    private const CACHE_TTL = 300;

    /**
     * Public landing payload. Hidden contact rows and social links are dropped
     * here rather than in the view, so an unpublished phone number never
     * reaches the browser at all.
     *
     * @return array<string, mixed>
     */
    public function publicConfig(): array
    {
        return Cache::remember(self::CACHE_KEY, self::CACHE_TTL, function () {
            $settings = SiteSetting::current();

            return [
                'english_fields_enabled' => $settings->english_fields_enabled,
                'registration'           => [
                    'teacher_auto_approve' => $settings->teacher_registration_auto_approve,
                    'manager_auto_approve' => $settings->manager_registration_auto_approve,
                ],
                'stats'                  => $this->stats(),
                'partners'               => $this->partners(),
                'categories'             => $this->categories(),
                'contact'                => $this->contact($settings),
                'social'                 => $this->social($settings),
            ];
        });
    }

    public static function flush(): void
    {
        Cache::forget(self::CACHE_KEY);
    }

    /** @return array<int, array<string, mixed>> */
    private function stats(): array
    {
        return LandingStat::query()
            ->where('is_active', true)
            ->orderBy('order')
            ->orderBy('id')
            ->get()
            ->map(fn (LandingStat $stat) => [
                'key'      => $stat->key,
                'label_ar' => $stat->label_ar,
                'label_en' => $stat->label_en,
                'value'    => $stat->auto_source
                    ? $this->liveCount($stat->auto_source)
                    : $stat->value,
                'icon_key' => $stat->icon_key,
                'color'    => $stat->color,
            ])
            ->all();
    }

    private function liveCount(string $source): int
    {
        return match ($source) {
            'students'   => User::where('role', 'student')->where('is_active', true)->count(),
            'teachers'   => User::where('role', 'teacher')->where('is_active', true)->count(),
            'schools'    => School::count(),
            'areas'      => Area::count(),
            'activities' => Activity::count(),
            default      => 0,
        };
    }

    /** @return array<int, array<string, mixed>> */
    private function partners(): array
    {
        return Partner::query()
            ->where('is_active', true)
            ->orderBy('order')
            ->orderBy('id')
            ->get()
            ->map(fn (Partner $partner) => [
                'id'       => $partner->id,
                'name_ar'  => $partner->name_ar,
                'name_en'  => $partner->name_en,
                'logo_url' => PartnerResource::logoUrl($partner->logo_path),
                'url'      => $partner->url,
            ])
            ->all();
    }

    /**
     * Global skill domains for the landing banner cards: category name + skill tags.
     *
     * @return array<int, array<string, mixed>>
     */
    private function categories(): array
    {
        return Category::query()
            ->with(['skills' => fn ($q) => $q->orderBy('name_ar')->select(['id', 'category_id', 'name_ar', 'name_en'])])
            ->orderBy('order')
            ->orderBy('id')
            ->get(['id', 'name_ar', 'name_en', 'color', 'order'])
            ->map(fn (Category $category) => [
                'id'      => $category->id,
                'name_ar' => $category->name_ar,
                'name_en' => $category->name_en,
                'color'   => $category->color,
                'order'   => $category->order,
                'skills'  => $category->skills->map(fn ($skill) => [
                    'id'      => $skill->id,
                    'name_ar' => $skill->name_ar,
                    'name_en' => $skill->name_en,
                ])->values()->all(),
            ])
            ->all();
    }

    /** @return array<string, mixed> */
    private function contact(SiteSetting $settings): array
    {
        return array_filter([
            'email'    => $settings->contact_email_visible && filled($settings->contact_email)
                ? $settings->contact_email
                : null,
            'location' => $settings->contact_location_visible && filled($settings->contact_location_ar)
                ? [
                    'ar'  => $settings->contact_location_ar,
                    'en'  => $settings->contact_location_en,
                    // null keeps the footer row as plain text instead of a link.
                    'url' => $settings->contact_location_url,
                ]
                : null,
            'phone'    => $settings->contact_phone_visible && filled($settings->contact_phone)
                ? $settings->contact_phone
                : null,
            'whatsapp' => $settings->contact_whatsapp_visible && filled($settings->contact_whatsapp)
                ? $settings->contact_whatsapp
                : null,
        ], fn ($value) => $value !== null);
    }

    /** @return array<string, string> */
    private function social(SiteSetting $settings): array
    {
        $links = [];

        foreach (SiteSetting::SOCIAL_PLATFORMS as $platform) {
            $url = $settings->{"social_{$platform}_url"};

            if ($settings->{"social_{$platform}_visible"} && filled($url)) {
                $links[$platform] = $url;
            }
        }

        return $links;
    }
}
