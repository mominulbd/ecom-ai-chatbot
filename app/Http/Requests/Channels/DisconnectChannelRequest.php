<?php

declare(strict_types=1);

namespace App\Http\Requests\Channels;

use App\Models\Channel;
use Closure;

/**
 * Disconnect confirmation: the user types the last 4 characters of the account (phone digits / page id).
 */
class DisconnectChannelRequest extends ChannelRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'confirm' => ['required', 'string', function (string $attr, mixed $value, Closure $fail): void {
                $channel = $this->route('channel');
                if ($channel instanceof Channel && trim((string) $value) !== self::confirmationFor($channel)) {
                    $fail(__('channels.disconnect.confirm_mismatch'));
                }
            }],
            'reason' => ['nullable', 'string', 'max:500'],
        ];
    }

    public static function confirmationFor(Channel $channel): string
    {
        $source = (string) ($channel->settings['display_phone_number'] ?? $channel->username ?? $channel->external_id);

        return substr((string) preg_replace('/\D/', '', $source) ?: (string) $channel->external_id, -4);
    }
}
