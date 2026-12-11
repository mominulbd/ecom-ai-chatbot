<?php

declare(strict_types=1);

namespace App\Services\Meta\Adapters;

use App\Enums\ChannelType;
use App\Services\Meta\Data\ChannelCredentials;
use App\Services\Meta\Data\SendResult;
use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\Meta\Exceptions\MetaErrorKind;
use App\Services\Meta\TextSplitter;

/**
 * Facebook Page comments with the Page token.
 *   Public reply:  POST /{comment-id}/comments {message}
 *   Private reply: POST /{page-id}/messages {recipient: {comment_id}}   (one per comment, within 7 days)
 *   Hide/unhide:   POST /{comment-id} {is_hidden}
 */
class FacebookCommentsAdapter extends BaseAdapter
{
    public function type(): ChannelType
    {
        return ChannelType::FbComments;
    }

    public function replyToComment(ChannelCredentials $cred, string $commentId, string $text): string
    {
        $message = TextSplitter::split($text, TextSplitter::limitFor(ChannelType::FbComments))[0] ?? null;
        if ($message === null) {
            self::invalid('Reply text is empty');
        }
        $r = $this->graph->post('/'.$commentId.'/comments', ['token' => $cred->accessToken, 'json' => ['message' => $message]]);
        if (empty($r['id'])) {
            throw MetaApiException::of(MetaErrorKind::Unknown, 'Facebook did not return a comment id');
        }

        return (string) $r['id'];
    }

    public function privateReply(ChannelCredentials $cred, string $commentId, string $text): SendResult
    {
        $message = TextSplitter::split($text, TextSplitter::limitFor(ChannelType::Messenger))[0] ?? null;
        if ($message === null) {
            self::invalid('Private reply text is empty');
        }
        $r = $this->graph->post('/'.$cred->externalId.'/messages', [
            'token' => $cred->accessToken,
            'json' => ['recipient' => ['comment_id' => $commentId], 'message' => ['text' => $message]],
        ]);

        return new SendResult(! empty($r['message_id']) ? [(string) $r['message_id']] : [], isset($r['recipient_id']) ? (string) $r['recipient_id'] : null);
    }

    public function hideComment(ChannelCredentials $cred, string $commentId, bool $hidden): void
    {
        $this->graph->post('/'.$commentId, ['token' => $cred->accessToken, 'json' => ['is_hidden' => $hidden]]);
    }

    /**
     * Post details for comment context.
     *
     * @return array{message: ?string, permalink: ?string, picture_url: ?string}
     */
    public function fetchPost(ChannelCredentials $cred, string $postId): array
    {
        $p = $this->graph->get('/'.$postId, ['token' => $cred->accessToken, 'query' => ['fields' => 'message,permalink_url,full_picture']]);

        return ['message' => $p['message'] ?? null, 'permalink' => $p['permalink_url'] ?? null, 'picture_url' => $p['full_picture'] ?? null];
    }
}
