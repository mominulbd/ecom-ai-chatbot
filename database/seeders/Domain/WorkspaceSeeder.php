<?php

declare(strict_types=1);

namespace Database\Seeders\Domain;

use Illuminate\Database\Seeder;

/**
 * Workspace feature demo data. Runs every Database\Seeders\Domain\Workspace\*Seeder (alphabetical) in the
 * demo workspace context (DatabaseSeeder wraps this in CurrentWorkspace::runAs; standalone runs set it up
 * themselves through WorkspaceSeedContext).
 *
 *     php artisan db:seed --class='Database\Seeders\Domain\WorkspaceSeeder'
 */
class WorkspaceSeeder extends Seeder
{
    public function run(): void
    {
        $files = glob(__DIR__.'/Workspace/*Seeder.php') ?: [];
        sort($files);

        Workspace\WorkspaceSeedContext::run(function () use ($files): void {
            foreach ($files as $file) {
                $class = __NAMESPACE__.'\\Workspace\\'.basename($file, '.php');

                if (class_exists($class)) {
                    $this->call($class);
                }
            }
        });
    }
}
