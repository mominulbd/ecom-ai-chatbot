<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Tutorials;

use App\Enums\TutorialStatus;
use App\Models\Tutorial;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Published tutorials with the user's progress (`progress_position_sec`, `progress_completed_at` columns),
 * optionally filtered by category and a search term (bn/en title + description).
 */
final class ListTutorials
{
    public const array CATEGORIES = ['getting_started', 'channels', 'ai_assistant', 'products', 'orders_delivery', 'team_inbox', 'automations', 'billing', 'troubleshooting'];

    /**
     * @return Builder<Tutorial>
     */
    public function query(User $user, ?string $category = null, ?string $search = null): Builder
    {
        $progress = DB::table('tutorial_progress')->where('user_id', $user->id);

        return Tutorial::query()
            ->select('tutorials.*')
            ->leftJoinSub($progress, 'tp', 'tp.tutorial_id', '=', 'tutorials.id')
            ->addSelect(['tp.position_sec as progress_position_sec', 'tp.completed_at as progress_completed_at', 'tp.updated_at as progress_updated_at'])
            ->where('tutorials.status', TutorialStatus::Published)
            ->when(filled($category), fn (Builder $q) => $q->where('tutorials.category', $category))
            ->when(filled($search), function (Builder $q) use ($search): void {
                $term = '%'.str_replace(['%', '_'], ['\%', '\_'], mb_strtolower(trim((string) $search))).'%';
                $q->where(fn (Builder $w) => $w
                    ->whereRaw('lower(tutorials.title_bn) like ?', [$term])
                    ->orWhereRaw('lower(tutorials.title_en) like ?', [$term])
                    ->orWhereRaw('lower(tutorials.description_bn) like ?', [$term])
                    ->orWhereRaw('lower(tutorials.description_en) like ?', [$term]));
            })
            ->orderBy('tutorials.position')
            ->orderBy('tutorials.id');
    }
}
