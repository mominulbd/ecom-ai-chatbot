# TikTok integration

TikTok API for Business (account-holder authorization) gives us **video comments** now and **DMs** later
(Business Messaging, behind the `tiktok_dm` flag). Comment-to-DM is **not available in Bangladesh** and Ads
comments need a separate TikTok Ads connection (not built).

> **Status (2026-12-11): built against TikTok's published docs. Nothing has been verified against live TikTok,
> because no app keys exist yet.** See "Verified vs unverified" below.

## Founder setup (one time)

1. **TikTok For Business account**: create one at <https://business-api.tiktok.com/> (log in with the company email).
2. **Developer app**: *My Apps → Create app*.
   - App name "Ecom AI Chat", a logo of 512×512 px or smaller, a description and the privacy/terms URLs.
   - **Redirect URL**: `https://<domain>/tiktok/callback/`. It must be https with no port and **end with `/`**
     (TikTok rule, max 10 per app). Set the same value in `TIKTOK_REDIRECT_URI`.
   - Scopes ("TikTok Accounts"): `user.info.basic`, `user.info.username`, `user.info.profile`, `user.account.type`,
     `video.list`, `comment.list`, `comment.list.manage`. For DMs, also `message.list.read`, `message.list.send` and
     `message.list.manage`.
3. **Accounts API access**: submit the *Accounts API Access Application Form* (comments). While it is pending,
   keep `TIKTOK_ACCOUNTS_API_STATUS=pending`; the UI then says "awaiting approval" and never claims comments are live.
4. **Business Messaging (DMs)**: submit the Business Messaging intake form and the **DSPR** (data security review).
   Pick *Rest of World* and exclude the US. This usually takes 2–4 weeks. After approval:
   `TIKTOK_BUSINESS_MESSAGING_STATUS=approved`, then turn on the `tiktok_dm` flag in Admin → Feature flags.
5. **Env** (see `.env.example`): `TIKTOK_APP_ID`, `TIKTOK_APP_SECRET`, `TIKTOK_REDIRECT_URI`,
   `TIKTOK_ACCOUNTS_API_STATUS`, `TIKTOK_BUSINESS_MESSAGING_STATUS`, `TIKTOK_MOBILE_RETURN_URL` (mobile deep link).
6. **Webhooks**: after the app is approved, run
   `php artisan tiktok:subscribe-webhooks` (COMMENT), and later `php artisan tiktok:subscribe-webhooks --dm`.
   Callback URL: `https://<domain>/webhooks/tiktok`.
7. **Scheduler** must run (`schedule:work` / cron): `RefreshTikTokTokens` runs hourly (access tokens last 24 h,
   refresh tokens 1 year) and `tiktok:sync-comments` every 30 minutes (reconciles missed or late webhooks).

## How it works

| Piece | Where |
|---|---|
| OAuth start / callback | `StartTikTokConnection` (state in cache 15 min) → `tiktok.com/v2/auth/authorize` → `GET /tiktok/callback` → `CompleteTikTokConnection` (`/tt_user/oauth2/token/`, `/business/get/`) |
| Tokens | `channels` row `type=tiktok`, `external_id` = open_id; `access_token` / `refresh_token` encrypted casts; `TikTokAccounts` refreshes on demand and on error 40102 (under a cache lock) |
| Webhook | `POST /webhooks/tiktok` → `TikTokWebhookController` (signature, dedupe into `webhook_events`) → `ProcessTikTokWebhook` |
| Comments | `IngestTikTokComment` (insert / hide / public / delete; enrich author via `/business/comment/list/`, video via `/business/video/list/`) |
| Reply / hide | `TikTokCommentActions` → `ReplyToTikTokComment` (`/business/comment/reply/create/`), `HideTikTokComment` (`/business/comment/hide/`) |
| AI | `comment_reply_mode`: `auto` (`AutoReplyTikTokComment` posts `SuggestCommentReply`), `draft` (agent clicks "AI suggestion"), `off` |
| DMs | `IngestTikTokMessage` (`im_receive_msg` / `im_send_msg`, only when `TikTokApproval::dmEnabled`) → contact + identity (`profile.tiktok_conversation_id`) + conversation; `SendTikTokMessage` → `/business/message/send/` |
| DM window | `TikTokDmWindow`: never initiate; 10 messages within 48 h of the customer's message; unlimited for 48 h after a customer *reply*; then 3 more; then `WINDOW_CLOSED`. 409 `TIKTOK_DM_LIMIT_REACHED` / `WINDOW_CLOSED` |
| UI | `/tiktok` page, `components/tiktok/tiktok-channel-card.tsx` (Channels overview slot), `tiktok-connect-dialog.tsx` (Figma 41:1731 / 41:1864) |
| Mobile API | `/api/v1/tiktok` (status), `POST /api/v1/tiktok/connect-url` (open in a browser; callback redirects to `TIKTOK_MOBILE_RETURN_URL?status=connected`), settings, sync, disconnect, videos, comments, reply/hide/suggest, `conversations/{id}/window` |

`TIKTOK_USE_CHANNELS_RECORDER=true` routes inbound comments and DMs through CHANNELS' `RecordInboundComment` /
`RecordInboundMessage`. Keep it **off** until (a) `MetaChannels::adapter()` maps `ChannelType::Tiktok` to
`App\Services\TikTok\TikTokAdapter` and (b) `RunPlaybooksForComment` stops treating TikTok comments as `fb_comments`.
Otherwise a TikTok comment could fire the Facebook comment-to-DM playbook.

## Verified vs unverified

**Verified by reading the official docs (rendered 2026-12-11) and covered by `Http::fake` tests:**
- Webhook signature: `TikTok-Signature: t=<unix>,s=<hex HMAC-SHA256(secret, "t.body")>`.
  <https://business-api.tiktok.com/portal/docs/webhook-verification/v1.3>. Chatwoot's implementation matches.
- `comment.update` envelope and content fields (`comment_action` insert / delete / set_to_hidden / set_to_friends_only / set_to_public).
  <https://business-api.tiktok.com/portal/docs/comment-update-event/v1.3>
- OAuth endpoints and lifetimes: token / refresh_token / revoke; access token 24 h, refresh token 1 year, auth_code 10 min single use.
- Comment list / reply / hide, video list, `/business/get/`, `/business/webhook/update/`, return codes
  (40102 expired, 401xx auth, 40001 permission, 40016/40100/40132/40133 rate limit).
  <https://business-api.tiktok.com/portal/docs/return-codes-appendix/v1.3>

**Not verified (no keys, no live calls):**
- Real responses, in particular `scope` formatting, `fields` encoding on `/business/get/` and `/business/video/list/`,
  and whether `comment.update` ever includes `display_name` (we enrich via the list API).
- `/business/message/send/` request shape. It comes from Chatwoot's open-source integration, not the public docs
  (the Business Messaging docs need approval to read).
- The exact 10 / unlimited / 3 message rules (from our research notes; TikTok enforces them server-side anyway).
- Webhook delivery delay (~5 min per TikTok) and retry behaviour; the 30-minute reconcile poll covers gaps.
- The authorize URL for Business accounts (`https://www.tiktok.com/v2/auth/authorize/`, configurable via `services.tiktok.authorize_url`).

## Tests

`DB_DATABASE=ecom_test_tiktok php artisan test --filter=TikTok`: OAuth and callback, refresh and needs_reauth,
webhook signature (valid / forged / stale / duplicate), comment ingest and visibility, reply / hide (success and
failure), cross-tenant 404, role denial, DM window (none / 10 / unlimited / 3 / closed) and the send guards.

Demo data: `php artisan db:seed --class='Database\Seeders\Domain\TikTokSeeder'` (placeholder tokens; they won't work against TikTok).
