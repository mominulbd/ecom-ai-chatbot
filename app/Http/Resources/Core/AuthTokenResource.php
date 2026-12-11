<?php

declare(strict_types=1);

namespace App\Http\Resources\Core;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Login/register response: `{token, token_type, user}`.
 *
 * @mixin User
 */
class AuthTokenResource extends JsonResource
{
    public static $wrap = null;

    public function __construct(private readonly User $user, private readonly string $token)
    {
        parent::__construct($user);
    }

    /**
     * @return array{token: string, token_type: string, user: UserResource}
     */
    public function toArray(Request $request): array
    {
        $this->user->loadMissing('workspaces');

        return [
            'token' => $this->token,
            'token_type' => 'Bearer',
            'user' => UserResource::make($this->user),
        ];
    }
}
