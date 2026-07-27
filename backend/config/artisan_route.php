<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Remote Artisan Route
    |--------------------------------------------------------------------------
    |
    | Allows triggering a small whitelist of Artisan commands over HTTP
    | (e.g. /api/v1/artisan?migrate=true&token=...). Disabled by default.
    | Set ARTISAN_ROUTE_ENABLED=true and a strong ARTISAN_ROUTE_TOKEN in .env.
    |
    */

    'enabled' => env('ARTISAN_ROUTE_ENABLED', false),

    'token' => env('ARTISAN_ROUTE_TOKEN'),

    /*
    | Query-param key => [artisan command name, default options].
    | Only keys listed here can be executed via ?key=true.
    */
    'commands' => [
        'migrate' => ['migrate', ['--force' => true]],
        'migrate:status' => ['migrate:status', []],
        'migrate:rollback' => ['migrate:rollback', ['--force' => true]],
        'migrate:fresh' => ['migrate:fresh', ['--force' => true]],
        'seed' => ['db:seed', ['--force' => true]],
        'cache:clear' => ['cache:clear', []],
        'config:clear' => ['config:clear', []],
        'config:cache' => ['config:cache', []],
        'route:clear' => ['route:clear', []],
        'route:cache' => ['route:cache', []],
        'view:clear' => ['view:clear', []],
        'optimize' => ['optimize', []],
        'optimize:clear' => ['optimize:clear', []],
        'storage:link' => ['storage:link', []],
        'queue:restart' => ['queue:restart', []],
    ],

];
