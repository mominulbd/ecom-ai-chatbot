<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace;

use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

/**
 * Public site (guests): landing, privacy policy, terms of service and data deletion instructions
 * (Figma 00 Public Site 31:87). Short copy comes from lang/<locale>/workspace/public.php through the frontend
 * catalog; long legal documents are loaded here from lang/<locale>/workspace/public/legal.php and sent as props,
 * so they stay out of the JS bundle.
 */
class PublicPageController extends Controller
{
    /** Bump when the legal text changes (shown as "Last updated"). */
    public const string LEGAL_LAST_UPDATED = '2026-12-01';

    public const string LEGAL_VERSION = 'v1.0';

    /** FOUNDER REVIEW: confirm the support / privacy mailbox on the production domain. */
    public const string SUPPORT_EMAIL = 'support@ecomaichat.com';

    public function landing(): Response
    {
        return Inertia::render('workspace/public/landing', [
            'can_register' => Route::has('register'),
            'support_email' => self::SUPPORT_EMAIL,
            'plans' => $this->plans(),
            'trial' => [
                'days' => (int) config('billing.trial_days', 14),
                'ai_replies' => (int) config('billing.trial_ai_replies', 500),
            ],
            'faq' => __('workspace.public.faq.items'),
            'proof' => config('app.show_pilot_proof') ? __('workspace.public.proof') : null,
        ]);
    }

    public function privacy(): Response
    {
        return $this->legal('privacy');
    }

    public function terms(): Response
    {
        return $this->legal('terms');
    }

    /**
     * Data deletion instructions (Meta App Review: "Data Deletion Instructions URL"). The Meta deletion callback
     * (CHANNELS) answers with `data-deletion/status?code=…`, rendered by workspace/public/data-deletion-status.
     */
    public function dataDeletion(): Response
    {
        $doc = $this->document('data_deletion');

        return Inertia::render('workspace/public/data-deletion', [
            'sections' => $doc['sections'],
            'support_email' => self::SUPPORT_EMAIL,
            'status_url' => Route::has('data-deletion.status') ? route('data-deletion.status', absolute: false) : '/data-deletion/status',
            'last_updated' => self::LEGAL_LAST_UPDATED,
        ]);
    }

    private function legal(string $doc): Response
    {
        $content = $this->document($doc);

        return Inertia::render('workspace/public/legal', [
            'doc' => $doc,
            'intro' => $content['intro'],
            'sections' => $content['sections'],
            'summary' => __("workspace.public.legal.summaries.{$doc}"),
            'support_email' => self::SUPPORT_EMAIL,
            'last_updated' => self::LEGAL_LAST_UPDATED,
            'version' => self::LEGAL_VERSION,
            'reading_minutes' => $this->readingMinutes($content),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function document(string $doc): array
    {
        $locale = app()->getLocale();
        $path = lang_path("{$locale}/workspace/public/legal.php");
        if (! is_file($path)) {
            $path = lang_path('bn/workspace/public/legal.php');
        }

        /** @var array<string, array<string, mixed>> $all */
        $all = require $path;

        return $all[$doc];
    }

    /**
     * @param  array<string, mixed>  $content
     */
    private function readingMinutes(array $content): int
    {
        $text = '';
        array_walk_recursive($content, function (mixed $v) use (&$text): void {
            $text .= ' '.(is_string($v) ? $v : '');
        });
        $words = count(preg_split('/\s+/u', trim($text)) ?: []);

        return max(1, (int) round($words / 200));
    }

    /**
     * Public plans for the pricing teaser, from BILLING's `plans` table (read-only). Empty when billing is not
     * installed yet, in which case the page hides the plan cards.
     *
     * @return list<array{key: string, name: string, price_minor: int, ai_replies: int, limits: array<string, int|null>}>
     */
    private function plans(): array
    {
        try {
            if (! Schema::hasTable('plans')) {
                return [];
            }

            return array_values(DB::table('plans')->where('is_active', true)->where('is_public', true)->orderBy('sort')
                ->get(['key', 'name', 'price_minor', 'ai_replies', 'limits'])
                ->map(fn (object $p): array => [
                    'key' => (string) $p->key,
                    'name' => (string) $p->name,
                    'price_minor' => (int) $p->price_minor,
                    'ai_replies' => (int) $p->ai_replies,
                    'limits' => array_map(
                        fn (mixed $v): ?int => is_numeric($v) ? (int) $v : null, // null = unlimited
                        array_intersect_key(
                            (array) json_decode((string) $p->limits, true),
                            array_flip(['seats', 'fb_pages', 'ig_accounts', 'wa_numbers']),
                        ),
                    ),
                ])->all());
        } catch (Throwable) {
            return [];
        }
    }
}
