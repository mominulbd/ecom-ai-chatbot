<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use Inertia\Response;

/**
 * Admin console modules drawn in Figma 19 but outside the L1 build (support tickets, WhatsApp slots,
 * system health, AI quality, eval sets, announcements, video CMS, compliance, admin users, platform
 * settings): a non-functional "coming soon" page so the sidebar never 404s.
 */
class ComingSoonController extends AdminController
{
    public const array MODULES = [
        'tickets' => 'Support tickets',
        'whatsapp' => 'WhatsApp slots',
        'system' => 'System health',
        'ai-quality' => 'AI quality review',
        'evals' => 'Eval sets',
        'announcements' => 'Announcements',
        'tutorials' => 'Video tutorials',
        'compliance' => 'Compliance',
        'admins' => 'Admin users & roles',
        'settings' => 'Platform settings',
    ];

    public function __invoke(string $module): Response
    {
        abort_unless(array_key_exists($module, self::MODULES), 404);

        return $this->render('admin/coming-soon', ['module' => $module, 'title' => self::MODULES[$module]]);
    }
}
