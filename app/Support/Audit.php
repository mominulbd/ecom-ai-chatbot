<?php

declare(strict_types=1);

namespace App\Support;

use App\Enums\ActorType;
use App\Models\AuditLog;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Database\Eloquent\Model;

/**
 * Append-only audit trail (`audit_logs`).
 *
 *     Audit::record('channel.connected', $channel, ['type' => 'messenger']);
 *     Audit::record('member.role_changed', $membership, ['from' => 'agent', 'to' => 'admin'], reason: 'Promoted');
 *     Audit::record('admin.workspace_suspended', $workspace, actor: ActorType::PlatformAdmin, workspaceId: $workspace->id);
 *
 * Secrets in `meta` (token, secret, password, access_token ...) are redacted.
 */
final class Audit
{
    private const array REDACT = ['password', 'token', 'access_token', 'secret', 'push_token', 'api_key', 'refresh_token'];

    /**
     * @param  array<string, mixed>  $meta
     */
    public static function record(
        string $action,
        Model|string|null $subject = null,
        array $meta = [],
        ?string $reason = null,
        ?ActorType $actor = null,
        ?string $workspaceId = null,
    ): AuditLog {
        $request = app()->runningInConsole() && ! app()->runningUnitTests() ? null : request();
        $user = $request?->user();

        $actor ??= match (true) {
            $user === null => ActorType::System,
            CurrentWorkspace::isBypassed() && $user->is_platform_admin => ActorType::PlatformAdmin,
            default => ActorType::User,
        };

        [$targetType, $targetId] = match (true) {
            $subject instanceof Model => [$subject->getMorphClass(), (string) $subject->getKey()],
            is_string($subject) => [$subject, null],
            default => [null, null],
        };

        if ($workspaceId === null && $subject instanceof Model && $subject->getAttribute('workspace_id') !== null) {
            $workspaceId = (string) $subject->getAttribute('workspace_id');
        }

        return AuditLog::query()->create([
            'workspace_id' => $workspaceId ?? CurrentWorkspace::id(),
            'actor_type' => $actor,
            'actor_user_id' => $user?->getKey(),
            'impersonation_id' => $request?->hasSession() ? $request->session()->get('impersonation_id') : null,
            'action' => $action,
            'target_type' => $targetType,
            'target_id' => $targetId,
            'reason' => $reason,
            'diff' => self::redact($meta) ?: null,
            'ip' => $request?->ip(),
            'user_agent' => $request?->userAgent(),
            'request_id' => $request?->header('X-Request-Id'),
        ]);
    }

    /**
     * @param  array<mixed>  $data
     * @return array<mixed>
     */
    private static function redact(array $data): array
    {
        foreach ($data as $key => $value) {
            if (is_array($value)) {
                $data[$key] = self::redact($value);
            } elseif (is_string($key) && in_array(strtolower($key), self::REDACT, true)) {
                $data[$key] = '[redacted]';
            }
        }

        return $data;
    }
}
