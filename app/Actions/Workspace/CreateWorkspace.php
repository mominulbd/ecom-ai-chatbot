<?php

declare(strict_types=1);

namespace App\Actions\Workspace;

use App\Enums\MemberRole;
use App\Enums\WorkspaceStatus;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Audit;
use App\Support\Phone;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Creates a workspace owned by the actor (onboarding step "business" and POST /api/v1/workspaces) and makes
 * it the actor's current workspace.
 *
 * $data: name, business_type?, phone?, district?, website?, default_locale?, logo? (UploadedFile),
 *        order_keywords? (list), product_categories? (list), team_size?, monthly_orders?
 */
final class CreateWorkspace
{
    /** Keys stored in `workspaces.settings.business`. */
    public const array BUSINESS_KEYS = ['district', 'website', 'order_keywords', 'product_categories', 'team_size', 'monthly_orders'];

    public function __construct(private readonly StoreWorkspaceLogo $logos) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function handle(User $actor, array $data): Workspace
    {
        $workspace = DB::transaction(function () use ($actor, $data): Workspace {
            $workspace = Workspace::query()->create([
                'name' => $data['name'],
                'slug' => self::uniqueSlug((string) $data['name']),
                'business_type' => $data['business_type'] ?? null,
                'phone' => isset($data['phone']) && $data['phone'] !== '' ? Phone::normalizeBd((string) $data['phone']) : null,
                'timezone' => 'Asia/Dhaka',
                'default_locale' => $data['default_locale'] ?? ($actor->locale->value ?? 'bn'),
                'status' => WorkspaceStatus::Active,
                'owner_id' => $actor->getKey(),
                'settings' => ['business' => array_filter(
                    Arr::only($data, self::BUSINESS_KEYS),
                    fn ($v): bool => $v !== null && $v !== '' && $v !== [],
                )],
            ]);

            $workspace->addMember($actor, MemberRole::Owner);
            $actor->forceFill(['current_workspace_id' => $workspace->getKey()])->save();

            return $workspace;
        });

        if (($data['logo'] ?? null) instanceof UploadedFile) {
            $workspace->forceFill(['logo_url' => $this->logos->handle($workspace, $data['logo'])])->save();
        }

        CurrentWorkspace::runAs($workspace, fn () => Audit::record('workspace.created', $workspace, ['name' => $workspace->name], workspaceId: $workspace->getKey()));

        return $workspace;
    }

    public static function uniqueSlug(string $name): string
    {
        $base = Str::slug(Str::ascii($name)) ?: 'workspace';
        $base = Str::limit($base, 48, '');
        $slug = $base;

        while (Workspace::withTrashed()->where('slug', $slug)->exists()) {
            $slug = $base.'-'.Str::lower(Str::random(5));
        }

        return $slug;
    }
}
