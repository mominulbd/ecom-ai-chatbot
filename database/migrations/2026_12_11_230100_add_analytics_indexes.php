<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Analytics (additive): time-range indexes for the live report queries and the daily rollup.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('CREATE INDEX IF NOT EXISTS analytics_conv_ws_created_idx ON conversations (workspace_id, created_at)');
        DB::statement('CREATE INDEX IF NOT EXISTS analytics_msg_ws_sent_idx ON messages (workspace_id, sent_at)');
        DB::statement('CREATE INDEX IF NOT EXISTS analytics_orders_ws_created_idx ON orders (workspace_id, created_at)');
        DB::statement('CREATE INDEX IF NOT EXISTS analytics_comments_ws_commented_idx ON comments (workspace_id, commented_at)');
    }

    public function down(): void
    {
        DB::statement('DROP INDEX IF EXISTS analytics_conv_ws_created_idx');
        DB::statement('DROP INDEX IF EXISTS analytics_msg_ws_sent_idx');
        DB::statement('DROP INDEX IF EXISTS analytics_orders_ws_created_idx');
        DB::statement('DROP INDEX IF EXISTS analytics_comments_ws_commented_idx');
    }
};
