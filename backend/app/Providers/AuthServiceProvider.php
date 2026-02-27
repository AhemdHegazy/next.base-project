<?php

namespace App\Providers;

use App\Models\Booking;
use App\Models\Listing;
use App\Models\Provider;
use App\Models\Redemption;
use App\Models\Review;
use App\Models\Target;
use App\Models\User;
use App\Policies\BookingPolicy;
use App\Policies\ListingPolicy;
use App\Policies\ProviderPolicy;
use App\Policies\RedemptionPolicy;
use App\Policies\ReviewPolicy;
use App\Policies\TargetPolicy;
use App\Policies\UserPolicy;
use Illuminate\Foundation\Support\Providers\AuthServiceProvider as ServiceProvider;

class AuthServiceProvider extends ServiceProvider
{
    /**
     * The policy mappings for the application.
     *
     * @var array<class-string, class-string>
     */
    protected $policies = [
        Listing::class => ListingPolicy::class,
        Provider::class => ProviderPolicy::class,
        Booking::class => BookingPolicy::class,
        Review::class => ReviewPolicy::class,
        User::class => UserPolicy::class,
        Redemption::class => RedemptionPolicy::class,
        Target::class => TargetPolicy::class,
    ];

    /**
     * Register any authentication / authorization services.
     */
    public function boot(): void
    {
        //
    }
}

