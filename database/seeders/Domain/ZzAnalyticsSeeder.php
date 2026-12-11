<?php

declare(strict_types=1);

namespace Database\Seeders\Domain;

use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Analytics demo data. Named "Zz…" so DatabaseSeeder (alphabetical) runs it after every other domain seeder:
 * it reads their conversations/messages/orders. Adds CSAT ratings for closed demo conversations (idempotent),
 * then builds the daily rollups — the same as `php artisan analytics:rollup --days=30`.
 *
 *     php artisan db:seed --class='Database\Seeders\Domain\ZzAnalyticsSeeder'
 */
class ZzAnalyticsSeeder extends Seeder
{
    public function run(): void
    {
        $workspace = CurrentWorkspace::id() !== null
            ? CurrentWorkspace::get()
            : Workspace::query()->where('slug', DatabaseSeeder::DEMO_SLUG)->first();

        if ($workspace === null) {
            return;
        }

        $this->ratings($workspace);

        Artisan::call('analytics:rollup', ['--days' => 30, '--workspace' => $workspace->id]);
    }

    /** One 1–5 rating for up to 60 closed conversations that have none (skewed to 4–5, like real CSAT). */
    private function ratings(Workspace $workspace): void
    {
        $rows = DB::table('conversations as c')
            ->leftJoin('analytics_csat_ratings as r', 'r.conversation_id', '=', 'c.id')
            ->where('c.workspace_id', $workspace->id)
            ->where('c.status', 'closed')
            ->whereNull('r.id')
            ->orderBy('c.id')
            ->limit(60)
            ->get(['c.id', 'c.assignee_user_id', 'c.handoff_at', 'c.closed_at', 'c.updated_at']);

        $scale = [5, 5, 5, 4, 4, 5, 3, 4, 5, 2];
        $comments = [5 => 'খুব দ্রুত উত্তর পেয়েছি, ধন্যবাদ!', 4 => 'ভালো সার্ভিস', 3 => null, 2 => 'সাইজ চার্ট বুঝিয়ে বলেনি'];

        $insert = $rows->values()->map(function (object $c, int $i) use ($workspace, $scale, $comments): array {
            $rating = $scale[$i % count($scale)];

            return [
                'id' => (string) Str::uuid7(),
                'workspace_id' => $workspace->id,
                'conversation_id' => $c->id,
                'user_id' => $c->handoff_at !== null ? $c->assignee_user_id : null,
                'rating' => $rating,
                'comment' => $comments[$rating] ?? null,
                'created_at' => $c->closed_at ?? $c->updated_at,
            ];
        })->all();

        if ($insert !== []) {
            DB::table('analytics_csat_ratings')->insert($insert);
        }
    }
}
