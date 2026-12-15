<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    // Google sign-in: Socialite (web) + ID-token verification (mobile).
    'google' => [
        'client_id' => env('GOOGLE_CLIENT_ID'),
        'client_secret' => env('GOOGLE_CLIENT_SECRET'),
        'redirect' => env('GOOGLE_REDIRECT_URI', '/auth/google/callback'),
        // Extra OAuth client ids accepted as ID-token audience (iOS, Android), comma separated.
        'allowed_client_ids' => array_values(array_filter(explode(',', (string) env('GOOGLE_ALLOWED_CLIENT_IDS', '')))),
    ],

    // WhatsApp onboarding slots: Meta's Embedded Signup cap per rolling 7 days (10, or 200 after Access
    // Verification). Admin → Platform settings key `whatsapp.onboarding_cap` overrides it.
    'whatsapp' => [
        'onboarding_cap' => (int) env('WHATSAPP_ONBOARDING_CAP', 10),
    ],

    // Meta platform (Messenger, Facebook comments, Instagram Login, WhatsApp Cloud API). Channels domain.
    'meta' => [
        'app_id' => env('META_APP_ID'),
        'app_secret' => env('META_APP_SECRET'),
        // Accepted during app-secret rotation (webhook signature + signed_request checks only).
        'app_secret_previous' => env('META_APP_SECRET_PREVIOUS'),
        'graph_version' => env('META_GRAPH_VERSION', 'v23.0'),
        'webhook_verify_token' => env('META_WEBHOOK_VERIFY_TOKEN'),
        // Facebook Login for Business configuration id (Pages) and WhatsApp Embedded Signup configuration id.
        'flb_config_id' => env('META_FLB_CONFIG_ID'),
        'wa_es_config_id' => env('META_WA_ES_CONFIG_ID'),
        'instagram_app_id' => env('INSTAGRAM_APP_ID'),
        'instagram_app_secret' => env('INSTAGRAM_APP_SECRET'),
        'timeout' => (int) env('META_HTTP_TIMEOUT', 15),
    ],

    // TikTok API for Business (Accounts API comments + Business Messaging DMs). TikTok domain, see docs/dev/TIKTOK.md.
    'tiktok' => [
        // Developer app "App ID" and "Secret" (My Apps > App Detail > Basic Information). The secret also signs webhooks.
        'app_id' => env('TIKTOK_APP_ID'),
        'app_secret' => env('TIKTOK_APP_SECRET'),
        'api_base' => env('TIKTOK_API_BASE', 'https://business-api.tiktok.com/open_api'),
        'api_version' => env('TIKTOK_API_VERSION', 'v1.3'),
        'authorize_url' => env('TIKTOK_AUTHORIZE_URL', 'https://www.tiktok.com/v2/auth/authorize/'),
        // Must match a "TikTok account holder redirect URL" exactly: absolute https, no port, ending with "/".
        'redirect_uri' => env('TIKTOK_REDIRECT_URI'),
        // Scopes requested on the account-holder authorization URL (comma separated).
        'scopes' => env('TIKTOK_SCOPES', 'user.info.basic,user.info.username,user.info.profile,user.account.type,video.list,comment.list,comment.list.manage,message.list.read,message.list.send,message.list.manage'),
        // Webhook timestamp tolerance in seconds (TikTok's sample uses 5).
        'webhook_tolerance' => (int) env('TIKTOK_WEBHOOK_TOLERANCE', 300),
        // Approval state of our developer app, shown honestly in the UI:
        // accounts_api: not_applied | pending | approved (Accounts API Access Application Form, comments)
        // business_messaging: not_applied | pending | approved (Business Messaging intake + DSPR, DMs)
        'accounts_api_status' => env('TIKTOK_ACCOUNTS_API_STATUS', 'pending'),
        'business_messaging_status' => env('TIKTOK_BUSINESS_MESSAGING_STATUS', 'pending'),
        // Where the OAuth callback sends a mobile-started connection (deep link), e.g. ecomaichat://channels/tiktok.
        'mobile_return_url' => env('TIKTOK_MOBILE_RETURN_URL'),
        'timeout' => (int) env('TIKTOK_HTTP_TIMEOUT', 15),
        // Route inbound TikTok comments/DMs through CHANNELS' RecordInbound* actions. Off until MetaChannels::adapter()
        // knows ChannelType::Tiktok and RunPlaybooksForComment stops treating TikTok as fb_comments (docs/dev/TIKTOK.md).
        'use_channels_recorder' => (bool) env('TIKTOK_USE_CHANNELS_RECORDER', false),
    ],

];
