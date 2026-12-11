<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Enums\AiProvider;
use App\Exceptions\DomainException;
use App\Services\Ai\Engine\AgentEngine;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

/**
 * Test Lab: chat with the workspace's AI as a customer using the real engine (tools, verifier, escalation), but
 * nothing is sent to a channel, stored as a message or turned into an order. Sessions live 24 h in the cache.
 * Each AI turn carries the inspector data: provider/model, tool calls, sources, verifier result (and the blocked
 * draft), handoff decision, language, tokens and cost. A provider override pins one provider (no fallback).
 */
final class TestLab
{
    public const CHANNELS = ['messenger', 'instagram', 'whatsapp', 'fb_comments'];

    private const TTL_SECONDS = 86400;

    public function __construct(private readonly AgentEngine $engine, private readonly EnsureAiSettings $settings) {}

    /**
     * @return array<string, mixed>
     */
    public function create(string $channel = 'messenger', ?string $provider = null, ?string $customerName = null): array
    {
        $session = [
            'id' => (string) Str::uuid7(),
            'channel' => in_array($channel, self::CHANNELS, true) ? $channel : 'messenger',
            'provider' => AiProvider::tryFrom((string) $provider)?->value,
            'customer_name' => filled($customerName) ? (string) $customerName : null,
            'turns' => [],
            'created_at' => now()->toIso8601String(),
        ];
        $this->put($session);

        return $session;
    }

    /**
     * @return array<string, mixed>
     */
    public function find(string $id): array
    {
        $session = Cache::get($this->key($id));
        if (! is_array($session)) {
            throw DomainException::make('TEST_SESSION_NOT_FOUND', __('ai.test_lab.errors.session_expired'), 404);
        }

        return $session;
    }

    /**
     * @param  array{channel?: string, provider?: string|null, customer_name?: string|null}  $data
     * @return array<string, mixed>
     */
    public function update(string $id, array $data): array
    {
        $session = $this->find($id);
        if (isset($data['channel']) && in_array($data['channel'], self::CHANNELS, true)) {
            $session['channel'] = $data['channel'];
        }
        if (array_key_exists('provider', $data)) {
            $session['provider'] = AiProvider::tryFrom((string) $data['provider'])?->value;
        }
        if (array_key_exists('customer_name', $data)) {
            $session['customer_name'] = $data['customer_name'];
        }
        $this->put($session);

        return $session;
    }

    /**
     * @return array<string, mixed>
     */
    public function reset(string $id): array
    {
        $session = $this->find($id);
        $session['turns'] = [];
        $this->put($session);

        return $session;
    }

    /**
     * Sends a customer message and runs one AI turn. Returns the new turns (customer + AI or system).
     *
     * @return array{session: array<string, mixed>, turns: list<array<string, mixed>>}
     */
    public function send(string $id, string $text): array
    {
        $session = $this->find($id);
        $customer = ['id' => (string) Str::uuid7(), 'role' => 'customer', 'text' => trim($text), 'created_at' => now()->toIso8601String()];
        $session['turns'][] = $customer;

        $history = [];
        $aiReplied = false;
        foreach ($session['turns'] as $t) {
            $aiReplied = $aiReplied || $t['role'] === 'ai';
            if (in_array($t['role'], ['customer', 'ai'], true) && trim((string) $t['text']) !== '') {
                $history[] = ['role' => $t['role'], 'text' => (string) $t['text'], 'failed' => (bool) ($t['failed'] ?? false)];
            }
        }

        $result = $this->engine->run($this->settings->handle(), [
            'history' => $history,
            'channel' => $session['channel'],
            'contact' => $session['customer_name'] ? ['name' => $session['customer_name']] : null,
            'is_first_ai_reply' => ! $aiReplied,
            'mode' => 'test_lab',
            'provider' => AiProvider::tryFrom((string) $session['provider']),
        ]);

        $new = [$customer];
        if ($result['reply'] !== null) {
            $new[] = [
                'id' => (string) Str::uuid7(),
                'role' => 'ai',
                'text' => $result['reply']['text'],
                'quick_replies' => $result['reply']['quick_replies'],
                'products' => $result['reply']['products'],
                'order_draft' => $result['order_draft'],
                'status' => $result['status'],
                'handoff' => $result['handoff'],
                'disclosure_included' => $result['disclosure_included'],
                'failed' => (bool) ($result['meta']['low_confidence'] ?? false) || ! ($result['meta']['verifier']['passed'] ?? true),
                'debug' => $result['debug'],
                'created_at' => now()->toIso8601String(),
            ];
        } else {
            $new[] = [
                'id' => (string) Str::uuid7(),
                'role' => 'system',
                'text' => __('ai.test_lab.skipped', ['reason' => (string) $result['skip_reason']]),
                'status' => 'skipped',
                'debug' => $result['debug'],
                'created_at' => now()->toIso8601String(),
            ];
        }

        $session['turns'] = [...array_slice($session['turns'], 0, -1), ...$new];
        $session['turns'] = array_slice($session['turns'], -60);
        $this->put($session);

        return ['session' => $session, 'turns' => $new];
    }

    /**
     * @param  array<string, mixed>  $session
     */
    private function put(array $session): void
    {
        Cache::put($this->key((string) $session['id']), $session, self::TTL_SECONDS);
    }

    private function key(string $id): string
    {
        return 'ai:test-lab:'.CurrentWorkspace::id().':'.$id;
    }
}
