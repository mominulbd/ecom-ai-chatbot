<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Tutorials;

use App\Models\Tutorial;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Save how far a user watched a tutorial (`tutorial_progress`). Progress only moves forward; `completed`
 * marks it watched (or `completed: false` resets it).
 */
final class RecordTutorialProgress
{
    /**
     * @return array{position_sec: int, completed: bool, completed_at: string|null}
     */
    public function handle(User $user, Tutorial $tutorial, int $positionSec, ?bool $completed = null): array
    {
        $positionSec = max(0, min($positionSec, $tutorial->duration_sec));

        $row = DB::table('tutorial_progress')->where('user_id', $user->id)->where('tutorial_id', $tutorial->id)->first();

        $position = $row !== null && $completed !== false ? max((int) $row->position_sec, $positionSec) : $positionSec;
        $completedAt = match (true) {
            $completed === true => $row->completed_at ?? now(),
            $completed === false => null,
            default => $row->completed_at ?? ($position >= (int) floor($tutorial->duration_sec * 0.9) && $tutorial->duration_sec > 0 ? now() : null),
        };

        if ($completed === true) {
            $position = $tutorial->duration_sec;
        }

        DB::table('tutorial_progress')->upsert([[
            'id' => $row->id ?? (string) str()->uuid7(),
            'user_id' => $user->id,
            'tutorial_id' => $tutorial->id,
            'position_sec' => $position,
            'completed_at' => $completedAt,
            'created_at' => $row->created_at ?? now(),
            'updated_at' => now(),
        ]], ['user_id', 'tutorial_id'], ['position_sec', 'completed_at', 'updated_at']);

        return [
            'position_sec' => $position,
            'completed' => $completedAt !== null,
            'completed_at' => $completedAt === null ? null : Carbon::parse($completedAt)->toIso8601String(),
        ];
    }
}
