<?php

declare(strict_types=1);

namespace Tests\Fixtures;

use App\Jobs\Concerns\InteractsWithWorkspace;
use App\Models\Contact;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

final class CountContactsJob implements ShouldQueue
{
    use InteractsWithWorkspace, Queueable;

    public static ?int $seen = null;

    public static ?string $workspace = null;

    public function handle(): void
    {
        self::$seen = Contact::query()->count();
        self::$workspace = CurrentWorkspace::id();
    }
}
