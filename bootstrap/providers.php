<?php

use App\Providers\AdminAccessServiceProvider;
use App\Providers\AiServiceProvider;
use App\Providers\AppServiceProvider;
use App\Providers\BillingServiceProvider;
use App\Providers\CouriersServiceProvider;
use App\Providers\FortifyServiceProvider;
use App\Providers\HorizonServiceProvider;

return [
    AppServiceProvider::class,
    FortifyServiceProvider::class,
    HorizonServiceProvider::class,
    BillingServiceProvider::class,
    AiServiceProvider::class,
    CouriersServiceProvider::class,
    AdminAccessServiceProvider::class,
];
