<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Exceptions\DomainException;
use App\Models\Conversation;
use Throwable;

/**
 * Composer "AI suggest": delegates to App\Actions\Ai\SuggestReply (AI domain). Nothing is sent or stored.
 */
final class SuggestReplyForConversation
{
    public function handle(Conversation $c): string
    {
        $action = 'App\\Actions\\Ai\\SuggestReply';
        if (! class_exists($action)) {
            throw DomainException::make('AI_UNAVAILABLE', __('inbox.errors.ai_unavailable'), 503);
        }

        try {
            return (string) app($action)->handle($c);
        } catch (DomainException $e) {
            throw $e;
        } catch (Throwable $e) {
            report($e);
            throw DomainException::make('AI_UNAVAILABLE', __('inbox.errors.ai_unavailable'), 503);
        }
    }
}
