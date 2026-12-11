<?php

declare(strict_types=1);

namespace App\Services\Channels;

use App\Enums\ChannelType;
use App\Enums\SenderType;
use App\Models\Conversation;
use App\Models\Workspace;
use Carbon\CarbonInterface;

/**
 * Meta messaging-window policy, checked right before an outbound send (legacy domain/window.ts):
 *  - inside 24 h of the customer's last message: anything goes (RESPONSE)
 *  - WhatsApp outside: approved templates only (CHANNEL_WINDOW_CLOSED, use a template)
 *  - Messenger / Instagram outside: a human agent may answer with the HUMAN_AGENT tag up to 7 days after the
 *    customer's last message, only when the workspace enabled it (`workspaces.settings.human_agent_tag_enabled`,
 *    default false: the tag needs Meta's Human Agent permission). AI and system messages never use the tag.
 */
final class WindowPolicy
{
    public const int WINDOW_HOURS = 24;

    public const int HUMAN_AGENT_DAYS = 7;

    public const string SETTING = 'human_agent_tag_enabled';

    /**
     * @return array{allowed: bool, tag: bool, reason: ?string}
     */
    public static function evaluate(Conversation $c, SenderType $sender, bool $isTemplate, ?Workspace $workspace = null, ?CarbonInterface $now = null): array
    {
        $now ??= now();
        $last = $c->last_customer_message_at;

        if ($c->channel_type === ChannelType::Whatsapp && $isTemplate) {
            return ['allowed' => true, 'tag' => false, 'reason' => null];
        }
        if ($last !== null && $last->copy()->addHours(self::WINDOW_HOURS)->gt($now)) {
            return ['allowed' => true, 'tag' => false, 'reason' => null];
        }
        if ($c->channel_type === ChannelType::Whatsapp) {
            return ['allowed' => false, 'tag' => false, 'reason' => 'whatsapp_template_required'];
        }

        $enabled = (bool) (((array) ($workspace->settings ?? []))[self::SETTING] ?? false);
        if ($sender === SenderType::Agent && $enabled && $last !== null && $last->copy()->addDays(self::HUMAN_AGENT_DAYS)->gt($now)) {
            return ['allowed' => true, 'tag' => true, 'reason' => null];
        }

        return ['allowed' => false, 'tag' => false, 'reason' => 'window_closed'];
    }
}
