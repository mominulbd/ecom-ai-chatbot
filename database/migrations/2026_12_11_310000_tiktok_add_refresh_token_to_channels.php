<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * TikTok (additive): TikTok account access tokens live for 24 h and are renewed with a refresh token that is
 * valid for one year (TikTok API for Business, Accounts API Authentication). The refresh token is stored on
 * the channel row with the `encrypted` cast, next to `access_token`. Other channel types leave it null.
 *
 * `channels.type` is a varchar(16) without a check constraint, so the new `tiktok` value needs no schema change.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('channels', function (Blueprint $table): void {
            if (! Schema::hasColumn('channels', 'refresh_token')) {
                $table->text('refresh_token')->nullable(); // encrypted cast
            }
            if (! Schema::hasColumn('channels', 'refresh_token_expires_at')) {
                $table->timestampTz('refresh_token_expires_at')->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('channels', function (Blueprint $table): void {
            $table->dropColumn(['refresh_token', 'refresh_token_expires_at']);
        });
    }
};
