<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Enums\WorkspaceStatus;
use App\Models\Workspace;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Workspace>
 */
class WorkspaceFactory extends Factory
{
    public function definition(): array
    {
        $name = fake()->company();

        return [
            'name' => $name,
            'slug' => Str::slug($name).'-'.Str::lower(Str::random(6)),
            'timezone' => 'Asia/Dhaka',
            'default_locale' => 'bn',
            'status' => WorkspaceStatus::Active,
            'plan' => 'pilot',
            'business_type' => 'fashion',
        ];
    }

    public function suspended(): static
    {
        return $this->state(fn () => ['status' => WorkspaceStatus::Suspended, 'suspended_reason' => 'Testing']);
    }
}
