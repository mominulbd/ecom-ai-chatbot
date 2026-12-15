<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use Inertia\Response;

/**
 * Admin console modules drawn in Figma 19 but outside the L1 build (support tickets, AI quality,
 * announcements, video CMS, standalone credit adjustments): a non-functional "coming soon" page so the sidebar never 404s.
 */
class ComingSoonController extends AdminController
{
    public const array MODULES = [
        'tickets' => 'Support tickets',
        'ai-quality' => 'AI quality review',
        'announcements' => 'Announcements',
        'tutorials' => 'Video tutorials',
        // Sidebar "Credit adjustments": billing has no standalone credits page yet.
        'credits' => 'Credit adjustments',
    ];

    public function __invoke(string $module): Response
    {
        abort_unless(array_key_exists($module, self::MODULES), 404);

        return $this->render('admin/coming-soon', ['module' => $module, 'title' => self::MODULES[$module]]);
    }
}
