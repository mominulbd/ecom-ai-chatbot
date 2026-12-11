<?php

declare(strict_types=1);

namespace App\Services\Meta\Adapters;

use App\Enums\ChannelType;
use App\Services\Meta\Data\ChannelCredentials;

/**
 * Messenger (Facebook Page) via the Send API with a Page access token: POST /{page-id}/messages.
 */
class MessengerAdapter extends SendApiAdapter
{
    public function type(): ChannelType
    {
        return ChannelType::Messenger;
    }

    protected function supportsButtonTemplate(): bool
    {
        return true;
    }

    protected function post(ChannelCredentials $cred, array $body): array
    {
        return $this->graph->post('/'.$cred->externalId.'/messages', ['token' => $cred->accessToken, 'json' => $body]);
    }

    /** User Profile API: name + picture for a PSID. */
    public function fetchProfile(ChannelCredentials $cred, string $userId): ?array
    {
        $p = $this->graph->get('/'.$userId, ['token' => $cred->accessToken, 'query' => ['fields' => 'first_name,last_name,profile_pic']]);
        $name = $p['name'] ?? trim(($p['first_name'] ?? '').' '.($p['last_name'] ?? ''));

        return ['name' => $name !== '' ? $name : null, 'username' => null, 'picture_url' => $p['profile_pic'] ?? null, 'extra' => []];
    }
}
