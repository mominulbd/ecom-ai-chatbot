<?php

declare(strict_types=1);

namespace Database\Seeders\Domain\Workspace;

use App\Enums\InvitationStatus;
use App\Enums\MemberRole;
use App\Models\Invitation;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Database\Seeder;

/**
 * Team demo data: a pending invitation (and an expired one) in the demo workspace, plus a second
 * workspace owned by owner@demo.test so the workspace switcher has something to switch to. Idempotent.
 *
 *     php artisan db:seed --class='Database\Seeders\Domain\Workspace\TeamSeeder'
 */
class TeamSeeder extends Seeder
{
    public const string SECOND_SLUG = 'demo-gadget-corner';

    public function run(): void
    {
        WorkspaceSeedContext::run(function (): void {
            $demo = WorkspaceSeedContext::demo();
            $owner = WorkspaceSeedContext::owner();

            foreach ([
                ['email' => 'rafi.pending@demo.test', 'role' => MemberRole::Agent, 'expires' => now()->addDays(5)],
                ['email' => 'tania.expired@demo.test', 'role' => MemberRole::Admin, 'expires' => now()->subDay()],
            ] as $row) {
                Invitation::query()->updateOrCreate(
                    ['workspace_id' => $demo->id, 'email' => $row['email']],
                    [
                        'role' => $row['role'],
                        // Seeded tokens are unusable on purpose (no plain token exists); resend issues a fresh one.
                        'token' => hash('sha256', 'seed-'.$row['email']),
                        'status' => InvitationStatus::Pending,
                        'expires_at' => $row['expires'],
                        'inviter_id' => $owner->id,
                    ],
                );
            }

            CurrentWorkspace::bypass(function () use ($owner, $demo): void {
                $second = Workspace::query()->updateOrCreate(['slug' => self::SECOND_SLUG], [
                    'name' => 'Gadget Corner (Demo)',
                    'business_type' => 'electronics',
                    'phone' => '+8801819000222',
                    'timezone' => 'Asia/Dhaka',
                    'default_locale' => 'bn',
                    'plan' => $demo->plan,
                    'owner_id' => $owner->id,
                    'onboarded_at' => now()->subDays(3),
                ]);
                $second->addMember($owner, MemberRole::Owner);

                if ($agent = WorkspaceSeedContext::agent()) {
                    $second->addMember($agent, MemberRole::Admin);
                }
            });
        });
    }
}
