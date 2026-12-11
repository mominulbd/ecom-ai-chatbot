<?php

declare(strict_types=1);

namespace App\Services\Meta;

use App\Enums\WaTemplateCategory;
use App\Enums\WaTemplateStatus;

/**
 * WhatsApp message templates: our authoring shape <-> Graph API, validation and rendering (legacy
 * contracts/whatsapp-templates.ts + channels/templates.ts). Pure functions, no I/O.
 *
 * Components shape (stored in whatsapp_templates.components, snake_case):
 *   header:  null | {format: TEXT, text, example} | {format: IMAGE|VIDEO|DOCUMENT, example_media_id, example_url}
 *   body:    {text, examples: string[]}           ({{1}} -> examples[0])
 *   footer:  null | {text}
 *   buttons: [{type: QUICK_REPLY, text} | {type: URL, text, url, example} | {type: PHONE_NUMBER, text, phone_number}
 *             | {type: COPY_CODE, text, example} | {type: OTP, text, otp_type}]
 *   unsupported: string[]   (parts of a synced template we can't render or send)
 *
 * Send parameters: {header: [v], body: [v1..vn], buttons: [{index, value}]}.
 */
final class WhatsappTemplates
{
    public const array LIMITS = [
        'name' => 512, 'header_text' => 60, 'body' => 1024, 'footer' => 60, 'buttons' => 10, 'quick_replies' => 10,
        'url_buttons' => 2, 'phone_buttons' => 1, 'button_text' => 25, 'url' => 2000, 'variable_value' => 1024,
    ];

    /** Header media sample limits (bytes). */
    public const array HEADER_MEDIA_MAX = ['IMAGE' => 5 * 1024 * 1024, 'VIDEO' => 16 * 1024 * 1024, 'DOCUMENT' => 100 * 1024 * 1024];

    public const array LANGUAGES = ['bn', 'en', 'en_US', 'en_GB', 'hi', 'ur', 'ar'];

    private const string VARIABLE_RE = '/\{\{\s*([^{}]*?)\s*\}\}/';

    /** Statuses whose Meta reason is worth keeping. */
    public const array REASON_STATUSES = ['REJECTED', 'PAUSED', 'DISABLED', 'FLAGGED', 'LIMIT_EXCEEDED'];

    /**
     * Positional variable numbers in order of appearance; non-numeric names are null.
     *
     * @return list<int|null>
     */
    public static function variables(string $text): array
    {
        preg_match_all(self::VARIABLE_RE, $text, $m);

        return array_map(static fn ($n) => ctype_digit($n) ? (int) $n : null, $m[1]);
    }

    /**
     * @return array{count: int, error: ?string}
     */
    public static function checkVariables(string $text): array
    {
        $vars = self::variables($text);
        if (in_array(null, $vars, true)) {
            return ['count' => 0, 'error' => 'variables_must_be_numbers'];
        }
        $distinct = array_values(array_unique($vars));
        sort($distinct);
        foreach ($distinct as $i => $n) {
            if ($n !== $i + 1) {
                return ['count' => count($distinct), 'error' => 'variables_not_sequential'];
            }
        }
        $stripped = (string) preg_replace(self::VARIABLE_RE, '', $text);
        if (str_contains($stripped, '{{') || str_contains($stripped, '}}')) {
            return ['count' => count($distinct), 'error' => 'variables_malformed'];
        }

        return ['count' => count($distinct), 'error' => null];
    }

    public static function isDynamicUrl(string $url): bool
    {
        return (bool) preg_match('/\{\{\s*1\s*\}\}$/', $url);
    }

    /**
     * Normalizes request input into the stored shape (defaults filled in).
     *
     * @param  array<string, mixed>  $c
     * @return array<string, mixed>
     */
    public static function normalize(array $c): array
    {
        $header = $c['header'] ?? null;
        if (is_array($header) && ($header['format'] ?? null) !== null) {
            $header = ($header['format'] === 'TEXT')
                ? ['format' => 'TEXT', 'text' => trim((string) ($header['text'] ?? '')), 'example' => self::nullIfBlank($header['example'] ?? null)]
                : ['format' => (string) $header['format'], 'example_media_id' => $header['example_media_id'] ?? null, 'example_url' => $header['example_url'] ?? null];
        } else {
            $header = null;
        }
        $footer = is_array($c['footer'] ?? null) && trim((string) ($c['footer']['text'] ?? '')) !== '' ? ['text' => trim((string) $c['footer']['text'])] : null;
        $buttons = [];
        foreach ((array) ($c['buttons'] ?? []) as $b) {
            $type = (string) ($b['type'] ?? '');
            $text = trim((string) ($b['text'] ?? ''));
            $buttons[] = match ($type) {
                'URL' => ['type' => 'URL', 'text' => $text, 'url' => trim((string) ($b['url'] ?? '')), 'example' => self::nullIfBlank($b['example'] ?? null)],
                'PHONE_NUMBER' => ['type' => 'PHONE_NUMBER', 'text' => $text, 'phone_number' => trim((string) ($b['phone_number'] ?? ''))],
                'COPY_CODE' => ['type' => 'COPY_CODE', 'text' => $text !== '' ? $text : 'Copy code', 'example' => self::nullIfBlank($b['example'] ?? null)],
                'OTP' => ['type' => 'OTP', 'text' => $text !== '' ? $text : 'Copy code', 'otp_type' => (string) ($b['otp_type'] ?? 'COPY_CODE')],
                default => ['type' => 'QUICK_REPLY', 'text' => $text],
            };
        }

        return [
            'header' => $header,
            'body' => [
                'text' => trim((string) ($c['body']['text'] ?? '')),
                'examples' => array_values(array_map(static fn ($e) => trim((string) $e), (array) ($c['body']['examples'] ?? []))),
            ],
            'footer' => $footer,
            'buttons' => $buttons,
            'unsupported' => array_values((array) ($c['unsupported'] ?? [])),
        ];
    }

    /**
     * Authoring rules Meta enforces at review time. Returns `components.<path>` => error code.
     *
     * @param  array<string, mixed>  $c  normalized components
     * @return array<string, string>
     */
    public static function validate(array $c, ?string $category = null): array
    {
        $issues = [];
        $header = $c['header'] ?? null;
        if (($header['format'] ?? null) === 'TEXT') {
            $v = self::checkVariables((string) $header['text']);
            if ($v['error']) {
                $issues['components.header.text'] = $v['error'];
            } elseif ($v['count'] > 1) {
                $issues['components.header.text'] = 'header_one_variable';
            } elseif ($v['count'] === 1 && empty($header['example'])) {
                $issues['components.header.example'] = 'example_required';
            }
        } elseif ($header !== null && empty($header['example_media_id']) && empty($header['example_url'])) {
            $issues['components.header.example_media_id'] = 'example_required';
        }

        $text = trim((string) ($c['body']['text'] ?? ''));
        $body = self::checkVariables($text);
        if ($body['error']) {
            $issues['components.body.text'] = $body['error'];
        } else {
            if (count($c['body']['examples'] ?? []) !== $body['count']) {
                $issues['components.body.examples'] = 'examples_count_mismatch';
            }
            if ($body['count'] > 0 && (preg_match('/^\{\{\s*\d+\s*\}\}/', $text) || preg_match('/\{\{\s*\d+\s*\}\}$/', $text))) {
                $issues['components.body.text'] = 'variable_at_edge';
            } elseif (preg_match('/\{\{\s*\d+\s*\}\}\s*\{\{\s*\d+\s*\}\}/', $text)) {
                $issues['components.body.text'] = 'adjacent_variables';
            } else {
                $words = count(array_filter(preg_split('/\s+/u', (string) preg_replace(self::VARIABLE_RE, ' ', $text)) ?: []));
                if ($body['count'] > 0 && $words < $body['count'] * 2) {
                    $issues['components.body.text'] = 'too_many_variables';
                }
            }
        }

        if (($c['footer'] ?? null) !== null && self::variables((string) $c['footer']['text']) !== []) {
            $issues['components.footer.text'] = 'footer_no_variables';
        }

        $buttons = (array) ($c['buttons'] ?? []);
        $count = static fn (string $t) => count(array_filter($buttons, static fn ($b) => $b['type'] === $t));
        if ($count('QUICK_REPLY') > self::LIMITS['quick_replies']) {
            $issues['components.buttons'] = 'too_many_quick_replies';
        }
        if ($count('URL') > self::LIMITS['url_buttons']) {
            $issues['components.buttons'] = 'too_many_url_buttons';
        }
        if ($count('PHONE_NUMBER') > self::LIMITS['phone_buttons']) {
            $issues['components.buttons'] = 'too_many_phone_buttons';
        }
        $kinds = (string) preg_replace('/(.)\1+/', '$1', implode('', array_map(static fn ($b) => $b['type'] === 'QUICK_REPLY' ? 'q' : 'c', $buttons)));
        if (strlen($kinds) > 2) {
            $issues['components.buttons'] = 'quick_replies_not_grouped';
        }
        $texts = array_map(static fn ($b) => mb_strtolower(trim((string) $b['text'])), $buttons);
        if (count(array_unique($texts)) !== count($texts)) {
            $issues['components.buttons'] = 'duplicate_button_text';
        }
        foreach ($buttons as $i => $b) {
            if ($b['type'] !== 'URL') {
                continue;
            }
            $url = (string) $b['url'];
            if (! preg_match('#^https?://[^\s/$.?\#].[^\s]*$#i', (string) preg_replace('/\{\{\s*1\s*\}\}$/', 'x', $url))) {
                $issues["components.buttons.{$i}.url"] = 'invalid_url';
            }
            $vars = self::variables($url);
            if (count($vars) > 1 || (count($vars) === 1 && ! self::isDynamicUrl($url))) {
                $issues["components.buttons.{$i}.url"] = 'url_variable_at_end';
            }
            if (self::isDynamicUrl($url) && empty($b['example'])) {
                $issues["components.buttons.{$i}.example"] = 'example_required';
            }
        }

        if ($category === WaTemplateCategory::Authentication->value) {
            $issues['category'] = 'authentication_not_supported';
        }
        if (! empty($c['unsupported'])) {
            $issues['components.unsupported'] = 'unsupported_components';
        }

        return $issues;
    }

    /**
     * Graph `components` for POST /{waba-id}/message_templates.
     *
     * @param  array<string, mixed>  $c
     * @return list<array<string, mixed>>
     */
    public static function toCreateComponents(array $c, ?string $headerHandle = null): array
    {
        $out = [];
        $header = $c['header'] ?? null;
        if ($header !== null) {
            if ($header['format'] === 'TEXT') {
                $h = ['type' => 'HEADER', 'format' => 'TEXT', 'text' => $header['text']];
                if (self::variables((string) $header['text']) !== [] && ! empty($header['example'])) {
                    $h['example'] = ['header_text' => [$header['example']]];
                }
                $out[] = $h;
            } else {
                $out[] = ['type' => 'HEADER', 'format' => $header['format'], ...($headerHandle ? ['example' => ['header_handle' => [$headerHandle]]] : [])];
            }
        }
        $body = ['type' => 'BODY', 'text' => $c['body']['text']];
        if (! empty($c['body']['examples'])) {
            $body['example'] = ['body_text' => [array_values($c['body']['examples'])]];
        }
        $out[] = $body;
        if (! empty($c['footer'])) {
            $out[] = ['type' => 'FOOTER', 'text' => $c['footer']['text']];
        }
        if (! empty($c['buttons'])) {
            $out[] = ['type' => 'BUTTONS', 'buttons' => array_map(static fn ($b) => match ($b['type']) {
                'URL' => ['type' => 'URL', 'text' => $b['text'], 'url' => $b['url'], ...(self::isDynamicUrl($b['url']) ? ['example' => [self::exampleUrl($b['url'], $b['example'] ?? null)]] : [])],
                'PHONE_NUMBER' => ['type' => 'PHONE_NUMBER', 'text' => $b['text'], 'phone_number' => str_starts_with($b['phone_number'], '+') ? $b['phone_number'] : '+'.$b['phone_number']],
                'COPY_CODE' => ['type' => 'COPY_CODE', 'example' => $b['example'] ?? ''],
                'OTP' => ['type' => 'OTP', 'otp_type' => $b['otp_type'], 'text' => $b['text']],
                default => ['type' => 'QUICK_REPLY', 'text' => $b['text']],
            }, $c['buttons'])];
        }

        return $out;
    }

    public static function exampleUrl(string $url, ?string $suffix): string
    {
        return (string) preg_replace('/\{\{\s*1\s*\}\}$/', $suffix ?? '', $url);
    }

    /**
     * Converts one item of GET /{waba-id}/message_templates. Null when id/name/language are missing.
     *
     * @param  array<string, mixed>  $raw
     * @return array{meta_template_id: string, name: string, language: string, category: string, status: string, rejected_reason: ?string, quality_rating: string, components: array<string, mixed>}|null
     */
    public static function fromMeta(array $raw): ?array
    {
        $id = isset($raw['id']) ? (string) $raw['id'] : null;
        $name = isset($raw['name']) ? (string) $raw['name'] : null;
        $language = isset($raw['language']) ? (string) $raw['language'] : null;
        if (! $id || ! $name || ! $language) {
            return null;
        }

        $unsupported = [];
        if (strtoupper((string) ($raw['parameter_format'] ?? 'POSITIONAL')) === 'NAMED') {
            $unsupported[] = 'named_parameters';
        }
        $header = null;
        $body = ['text' => '', 'examples' => []];
        $footer = null;
        $buttons = [];

        foreach ((array) ($raw['components'] ?? []) as $comp) {
            if (! is_array($comp)) {
                continue;
            }
            $type = strtoupper((string) ($comp['type'] ?? ''));
            $example = is_array($comp['example'] ?? null) ? $comp['example'] : [];
            if ($type === 'HEADER') {
                $format = strtoupper((string) ($comp['format'] ?? 'TEXT'));
                if ($format === 'TEXT') {
                    $header = ['format' => 'TEXT', 'text' => (string) ($comp['text'] ?? ''), 'example' => $example['header_text'][0] ?? null];
                } elseif (in_array($format, ['IMAGE', 'VIDEO', 'DOCUMENT'], true)) {
                    $header = ['format' => $format, 'example_media_id' => null, 'example_url' => $example['header_handle'][0] ?? null];
                } else {
                    $unsupported[] = 'header:'.strtolower($format);
                }
            } elseif ($type === 'BODY') {
                $body = ['text' => (string) ($comp['text'] ?? ''), 'examples' => array_values(array_map('strval', (array) ($example['body_text'][0] ?? [])))];
            } elseif ($type === 'FOOTER') {
                if (! empty($comp['text'])) {
                    $footer = ['text' => (string) $comp['text']];
                }
            } elseif ($type === 'BUTTONS') {
                foreach ((array) ($comp['buttons'] ?? []) as $b) {
                    $bt = strtoupper((string) ($b['type'] ?? ''));
                    $text = (string) ($b['text'] ?? '');
                    switch ($bt) {
                        case 'QUICK_REPLY':
                            $buttons[] = ['type' => 'QUICK_REPLY', 'text' => $text];
                            break;
                        case 'URL':
                            $url = (string) ($b['url'] ?? '');
                            $ex = isset($b['example'][0]) ? (string) $b['example'][0] : null;
                            $prefix = (string) preg_replace('/\{\{\s*1\s*\}\}$/', '', $url);
                            $suffix = self::isDynamicUrl($url) && $ex ? (str_starts_with($ex, $prefix) ? substr($ex, strlen($prefix)) : $ex) : null;
                            $buttons[] = ['type' => 'URL', 'text' => $text, 'url' => $url, 'example' => $suffix];
                            break;
                        case 'PHONE_NUMBER':
                            $buttons[] = ['type' => 'PHONE_NUMBER', 'text' => $text, 'phone_number' => (string) ($b['phone_number'] ?? '')];
                            break;
                        case 'OTP':
                            $buttons[] = ['type' => 'OTP', 'text' => $text !== '' ? $text : 'Copy code', 'otp_type' => (string) ($b['otp_type'] ?? 'COPY_CODE')];
                            break;
                        case 'COPY_CODE':
                            $ex = $b['example'] ?? null;
                            $buttons[] = ['type' => 'COPY_CODE', 'text' => $text !== '' ? $text : 'Copy code', 'example' => is_array($ex) ? ($ex[0] ?? null) : $ex];
                            break;
                        default:
                            $unsupported[] = 'button:'.(strtolower($bt) ?: 'unknown');
                    }
                }
            } else {
                $unsupported[] = strtolower($type) ?: 'unknown';
            }
        }

        $quality = is_array($raw['quality_score'] ?? null) ? ($raw['quality_score']['score'] ?? null) : ($raw['quality_score'] ?? null);

        return [
            'meta_template_id' => $id,
            'name' => $name,
            'language' => $language,
            'category' => self::normalizeCategory($raw['category'] ?? null),
            'status' => self::normalizeStatus($raw['status'] ?? null) ?? WaTemplateStatus::Pending->value,
            'rejected_reason' => self::normalizeReason($raw['rejected_reason'] ?? null),
            'quality_rating' => strtoupper((string) ($quality ?? 'UNKNOWN')),
            'components' => ['header' => $header, 'body' => $body, 'footer' => $footer, 'buttons' => $buttons, 'unsupported' => $unsupported],
        ];
    }

    /** Meta status (incl. webhook-only values) -> our enum value; REINSTATED means approved again. */
    public static function normalizeStatus(mixed $value): ?string
    {
        $v = strtoupper(trim((string) $value));
        if ($v === 'REINSTATED') {
            return WaTemplateStatus::Approved->value;
        }

        return WaTemplateStatus::tryFrom($v)?->value;
    }

    public static function normalizeCategory(mixed $value): string
    {
        return WaTemplateCategory::tryFrom(strtoupper((string) $value))->value ?? WaTemplateCategory::Utility->value;
    }

    public static function normalizeReason(mixed $value): ?string
    {
        $v = is_scalar($value) ? trim((string) $value) : '';

        return $v !== '' && strtoupper($v) !== 'NONE' ? $v : null;
    }

    public static function normalizeQuality(mixed $value): string
    {
        $v = strtoupper((string) $value);

        return in_array($v, ['GREEN', 'YELLOW', 'RED'], true) ? $v : 'UNKNOWN';
    }

    /**
     * Values needed to send a template.
     *
     * @param  array<string, mixed>  $c
     * @return array{header: int, body: int, buttons: list<array{index: int, type: string}>}
     */
    public static function variableCounts(array $c): array
    {
        $header = ($c['header']['format'] ?? null) === 'TEXT' ? self::checkVariables((string) $c['header']['text'])['count'] : 0;
        $buttons = [];
        foreach ((array) ($c['buttons'] ?? []) as $i => $b) {
            if (($b['type'] === 'URL' && self::isDynamicUrl((string) $b['url'])) || in_array($b['type'], ['COPY_CODE', 'OTP'], true)) {
                $buttons[] = ['index' => (int) $i, 'type' => (string) $b['type']];
            }
        }

        return ['header' => $header, 'body' => self::checkVariables((string) ($c['body']['text'] ?? ''))['count'], 'buttons' => $buttons];
    }

    /**
     * Positional parameter values from a stored/posted list; non-scalar entries become '' (left unfilled).
     *
     * @return list<string>
     */
    private static function strings(mixed $values): array
    {
        return is_array($values) ? array_map(static fn ($v): string => is_scalar($v) ? (string) $v : '', array_values($values)) : [];
    }

    /**
     * @param  list<string>  $values
     */
    public static function fill(string $text, array $values): string
    {
        return (string) preg_replace_callback(self::VARIABLE_RE, static function ($m) use ($values) {
            $v = ctype_digit($m[1]) ? ($values[(int) $m[1] - 1] ?? null) : null;

            return $v !== null && $v !== '' ? $v : $m[0];
        }, $text);
    }

    /**
     * Plain-text rendering of a (filled) template.
     *
     * @param  array<string, mixed>  $c
     * @param  array<string, mixed>  $p
     */
    public static function renderText(array $c, array $p = []): string
    {
        $parts = [];
        if (($c['header']['format'] ?? null) === 'TEXT') {
            $parts[] = self::fill((string) $c['header']['text'], self::strings($p['header'] ?? []));
        }
        $parts[] = self::fill((string) ($c['body']['text'] ?? ''), self::strings($p['body'] ?? []));
        if (! empty($c['footer']['text'])) {
            $parts[] = (string) $c['footer']['text'];
        }

        return implode("\n", $parts);
    }

    /**
     * Send-time value check. Returns `parameters.<part>` => error code.
     *
     * @param  array<string, mixed>  $c
     * @param  array<string, mixed>  $p
     * @return array<string, string>
     */
    public static function checkParameters(array $c, array $p): array
    {
        $counts = self::variableCounts($c);
        $errors = [];
        if (count((array) ($p['header'] ?? [])) !== $counts['header']) {
            $errors['parameters.header'] = 'count_mismatch';
        }
        if (count((array) ($p['body'] ?? [])) !== $counts['body']) {
            $errors['parameters.body'] = 'count_mismatch';
        }
        $needed = array_column($counts['buttons'], 'index');
        $given = array_map(static fn ($b) => (int) ($b['index'] ?? -1), (array) ($p['buttons'] ?? []));
        sort($needed);
        sort($given);
        if ($needed !== $given) {
            $errors['parameters.buttons'] = 'count_mismatch';
        }
        foreach ([...(array) ($p['header'] ?? []), ...(array) ($p['body'] ?? [])] as $v) {
            if (preg_match('/[\n\r\t]/', (string) $v) || preg_match('/ {5,}/', (string) $v)) {
                $errors['parameters.body'] = 'param_whitespace';
            }
        }

        return $errors;
    }

    /**
     * Graph `components` for a template send.
     *
     * @param  array<string, mixed>  $c
     * @param  array<string, mixed>  $p
     * @return list<array<string, mixed>>
     */
    public static function toSendComponents(array $c, array $p, ?string $headerMediaUrl = null, ?string $headerFileName = null): array
    {
        $out = [];
        $header = $c['header'] ?? null;
        if ($header !== null) {
            if ($header['format'] === 'TEXT') {
                if (! empty($p['header'])) {
                    $out[] = ['type' => 'header', 'parameters' => array_map(static fn ($t) => ['type' => 'text', 'text' => (string) $t], array_values($p['header']))];
                }
            } else {
                $url = $headerMediaUrl ?? ($header['example_url'] ?? null);
                if (! $url) {
                    throw new \InvalidArgumentException('template header media URL is missing');
                }
                $kind = strtolower((string) $header['format']);
                $media = ['link' => $url];
                if ($kind === 'document' && $headerFileName) {
                    $media['filename'] = $headerFileName;
                }
                $out[] = ['type' => 'header', 'parameters' => [['type' => $kind, $kind => $media]]];
            }
        }
        if (! empty($p['body'])) {
            $out[] = ['type' => 'body', 'parameters' => array_map(static fn ($t) => ['type' => 'text', 'text' => (string) $t], array_values($p['body']))];
        }
        foreach ((array) ($c['buttons'] ?? []) as $index => $b) {
            $value = null;
            foreach ((array) ($p['buttons'] ?? []) as $pb) {
                if ((int) ($pb['index'] ?? -1) === $index) {
                    $value = (string) $pb['value'];
                }
            }
            if ($b['type'] === 'URL' && self::isDynamicUrl((string) $b['url'])) {
                $out[] = ['type' => 'button', 'sub_type' => 'url', 'index' => (string) $index, 'parameters' => [['type' => 'text', 'text' => $value ?? '']]];
            } elseif ($b['type'] === 'COPY_CODE') {
                $out[] = ['type' => 'button', 'sub_type' => 'copy_code', 'index' => (string) $index, 'parameters' => [['type' => 'coupon_code', 'coupon_code' => $value ?? '']]];
            } elseif ($b['type'] === 'OTP') {
                $out[] = ['type' => 'button', 'sub_type' => 'url', 'index' => (string) $index, 'parameters' => [['type' => 'text', 'text' => $value ?? ($p['body'][0] ?? '')]]];
            }
        }

        return $out;
    }

    private static function nullIfBlank(mixed $v): ?string
    {
        $s = is_scalar($v) ? trim((string) $v) : '';

        return $s === '' ? null : $s;
    }
}
