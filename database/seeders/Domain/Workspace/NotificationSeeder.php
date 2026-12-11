<?php

declare(strict_types=1);

namespace Database\Seeders\Domain\Workspace;

use App\Models\Channel;
use App\Models\Conversation;
use App\Models\Membership;
use App\Models\Order;
use App\Models\User;
use App\Notifications\ChannelNeedsReauthNotification;
use App\Notifications\Channels\WorkspaceDatabaseChannel;
use App\Notifications\InvitationAcceptedNotification;
use App\Notifications\NewHandoffNotification;
use App\Notifications\NewOrderNotification;
use App\Notifications\WorkspaceNotification;
use Illuminate\Database\Seeder;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Support\Str;

/**
 * Sample in-app notifications for the demo owner and agent (handoffs, orders, channel re-auth, invite
 * accepted), spread over the last three days with some already read. Replaces earlier seeded rows.
 *
 *     php artisan db:seed --class='Database\Seeders\Domain\Workspace\NotificationSeeder'
 */
class NotificationSeeder extends Seeder
{
    public function run(): void
    {
        WorkspaceSeedContext::run(function (): void {
            $demo = WorkspaceSeedContext::demo();
            $recipients = array_filter([WorkspaceSeedContext::owner(), WorkspaceSeedContext::agent()]);

            /** @var list<WorkspaceNotification> $items */
            $items = [];

            foreach (Conversation::query()->latest('last_message_at')->limit(3)->get() as $conversation) {
                $items[] = new NewHandoffNotification($conversation);
            }
            foreach (Order::query()->latest()->limit(3)->get() as $order) {
                $items[] = new NewOrderNotification($order);
            }
            if ($channel = Channel::query()->first()) {
                $items[] = new ChannelNeedsReauthNotification($channel);
            }
            $membership = Membership::query()->where('workspace_id', $demo->id)->where('role', '!=', 'owner')->first();
            if ($membership) {
                $items[] = new InvitationAcceptedNotification($membership);
            }

            $channel = new WorkspaceDatabaseChannel;

            foreach ($recipients as $user) {
                /** @var User $user */
                DatabaseNotification::query()->where('notifiable_id', $user->id)->where('workspace_id', $demo->id)->delete();

                foreach ($items as $i => $notification) {
                    $notification->id = (string) Str::uuid();
                    $channel->send($user, $notification);
                    $at = now()->subMinutes(7 + $i * 340);
                    DatabaseNotification::query()->whereKey($notification->id)->update([
                        'created_at' => $at,
                        'updated_at' => $at,
                        'read_at' => $i > 3 ? $at->copy()->addMinutes(20) : null,
                    ]);
                }
            }
        });
    }
}
