# Research 11: TikTok API feasibility for Ecom AI Chat (Bangladesh only)

> Research date: 2026-12-10. Primary sources are the official TikTok API for Business docs (business-api.tiktok.com, rendered in a browser because the portal is client-side JS), TikTok for Developers (developers.tiktok.com), TikTok Shop Partner Center and the TikTok Ads help center. Third-party vendor docs (Chatwoot, Infobip, ManyChat, respond.io and others) are used only as corroboration and are marked as such. AIPraktor was checked through public pages only, with no login.
>
> Legend: **[C]** confirmed in an official TikTok source · **[V]** vendor or third-party source · **[I]** inferred · **[U]** unknown

## 0. TL;DR

- **TikTok DMs: feasible in Bangladesh through an official API, but approval is gated.** The **Business Messaging API** (part of TikTok API for Business) lets an approved third-party app receive DMs by webhook and reply. It is blocked only for accounts registered in the EEA, Switzerland and the UK, and the US needs an extra review. Bangladesh falls under "Rest of World", which needs **only the Data Security & Privacy Review (DSPR)**. [C] Constraints:
  - The seller's TikTok account must have **Advanced Access or be a Verified Business Account**.
  - The **user must message first**.
  - There is a **48-hour window**: 10 messages after a first inbound message, unlimited while the user keeps replying, then 3 more.
  - There is no broadcast.
- **TikTok comments: feasible today, and the easiest TikTok win.** The **Accounts API** (Organic API) can list comments on the seller's own videos, reply, hide or unhide, and like, and it sends a `comment.update` webhook "within five minutes". [C] It **cannot delete other people's comments** (they can only be hidden). [C] Since 2026-03-20, an **Accounts API Access Application Form** is mandatory before getting the "TikTok Accounts" scope. [C]
- **Comment-to-DM: NOT possible in Bangladesh.** TikTok's official Comment-to-Message feature is limited to the **US, Vietnam, Indonesia and Thailand**. [C]
- **Ad comments:** there is a separate Marketing API path (`/comment/list/`, `/comment/post/`, `/comment/status/update/`) under an advertiser's ad account. Phase 2+.
- **TikTok Shop: not available in Bangladesh.** It is not one of the 24 Partner Center markets. [C] TikTok Shop messages are also a separate system that the Business Messaging API cannot access. [C] This is irrelevant for BD COD sellers.
- **Login Kit (developers.tiktok.com) is the wrong product.** It has no scopes for comments or DMs. [C] Use TikTok API for Business "TikTok account holder authorization" instead.
- **Competitors:** AIPraktor publicly claims **TikTok comment replies only; "TikTok messages coming soon"** (help FAQ and privacy page). This matches the official API reality: Accounts API is approved, and Business Messaging is likely still waiting on DSPR. [I] ManyChat, respond.io, WATI, SleekFlow and Chatwoot all use the official Business Messaging API. [V]
- **Recommendation:** start the TikTok developer app, the Accounts API form and the DSPR **now**, because approval takes weeks and runs in parallel with development. Ship **TikTok comments in the MVP or MVP+1** (low risk and matches AIPraktor). Ship **TikTok DMs in Phase 2**, as soon as DSPR passes. Never build unofficial or scraping integrations.

---

## 1. Feasibility matrix

| Feature | Feasible in BD? | API / permission | Constraints |
|---|---|---|---|
| Receive TikTok DMs in a unified inbox | **Yes (after approval)** | Business Messaging API; webhook `event_type=DIRECT_MESSAGE` (`im_receive_msg`, `im_send_msg`, `im_mark_read_msg`, `im_referral_msg`); app permission "Business Messaging" + "TikTok Accounts" [C] | Developer must pass the **DSPR**: TikTok starts the review within 10 working days of the intake form, the review is manual with no progress tracking, and ISO 27001, SOC 2 or a pentest report speeds it up [C]. The seller account must be **Advanced Access or VBA** [C]. The seller should set "accept DMs from everyone", or message requests must be accepted manually in the app before webhooks arrive [C]. |
| AI reply to TikTok DMs | **Yes (after approval)** | `POST /business/message/send/` with `conversation_id` [C] | **User-initiated only**: "prohibited from initiating a conversation" [C]. Limits for non-mutual-follow conversations: **10 messages in the 48h after the first inbound**, **unlimited for 48h after each user reply**, and **max 3 messages after 48h of silence** [C]. Types: text, image (market-dependent, check with `/business/message/capabilities/get/`), Q&A button card, Q&A text-link card, TikTok post, typing and seen actions [C]. |
| DM history / backfill | Partial | `/business/message/conversation/list/` (up to 100 conversations), `/business/message/content/list/` (**20 most recent messages**) [C] | No deep history import. Persist messages ourselves from webhooks. |
| Images in DMs | Partial | `/business/message/media/upload/` and `/media/download/` [C] | `media_id` is valid for 30 days. Image sharing is "not available in all markets" [C]. BD support is **[U]**, so it must be checked at runtime. |
| Welcome message, suggested questions, chat prompts, new-follower message | **Yes (after approval)** | Automatic-messages endpoints [C] | Configured per account and subject to TikTok's audit (`im_auto_message_audit_update` webhook) [C]. |
| Broadcast / outbound marketing DMs | **No** | (none) | Prohibited by policy [C]. |
| Click-to-DM links (`tiktok.me/{username}?ref=...&message=...`) | **Yes** | No API needed. `ref` is echoed via referral context [C] | Pre-filled message and `ref` work only in the mobile app, not TikTok Web [C]. |
| TikTok Direct-Messaging (Click-to-Message) ads into the inbox | Likely yes | `im_referral_msg` webhook carries `advertiser_id` and `ad_id` [C] | Requires the seller to run TikTok Messaging Ads. BD ad-objective availability is **[U]**. |
| Read comments on the seller's own videos | **Yes** | Accounts API `/business/comment/list/` and `/business/comment/reply/list/`; "TikTok Accounts" scope [C] | Owned **organic** videos only. Replies to a hidden comment were historically not retrievable (changelog 2022-10-31) [C]. |
| Comment webhooks (vs polling) | **Yes** | `/business/webhook/update/` with `event_type=COMMENT`, event `comment.update` [C] | Delivered "**within five minutes**", so not instant [C]. A June 2026 change added the comment text to the payload [V: search summary of the changelog]. Keep a polling fallback for reconciliation. |
| Public reply to a comment | **Yes** | `/business/comment/reply/create/` [C] | Rate limit is 40 QPM per account per endpoint [C]. Avoid spammy identical replies. |
| Hide / unhide a comment | **Yes** | `/business/comment/hide/` [C] | Fine for spam, competitor and abusive comments. |
| Delete a customer's comment | **No** | `/business/comment/delete/` deletes **only the account's own comments** [C] | "Comments made by other users cannot be deleted, and can only be hidden" [C]. |
| Like a comment | Yes | `/business/comment/like/` [C] | (none) |
| **Comment-to-DM** (private reply to a commenter) | **No (not in BD)** | `/business/message/direct_reply/update/` + `im_receive_high_intent_comment` webhook [C] | "Only available for TikTok accounts registered in the **US, Vietnam, Indonesia, and Thailand**". It also requires a VBA or Advanced Access account **with Messaging Ads history in the last 7 days**, and only fires on TikTok-classified "high-intent" comments [C]. Workaround for BD: reply publicly with "inbox করুন" plus the `tiktok.me` link. |
| Comments on **ads** (Spark/dark posts) | Yes, later | Marketing API: `/comment/list/` (Read Comments), `/comment/post/`, `/comment/status/update/` (hide) [C: endpoint index] | Requires ad-account authorization (a separate OAuth flow from organic). Sellers in Business Center may need comment-management permission [V]. Some tools report ad comments as read-only for BC-authorized accounts [V]. |
| Mentions (@brand in others' videos and comments) | Yes, low priority | Mentions API [C] | Not core to customer service. |
| TikTok Shop orders / messages | **No** | TikTok Shop Partner API | Shop is not available in BD [C], and "TikTok Shop Messages" are separate from Business Messaging [C]. |
| Login with TikTok (Login Kit) to connect a seller | **Wrong tool** | developers.tiktok.com Login Kit scopes: `user.info.*`, `video.*`, `portability.*`, `research.*` [C] | No comment or DM management scope exists there [C]. The `portability.directmessages.*` scopes are for one-off data export only. Use the Business API account-holder OAuth instead (§4). |

---

## 2. DMs: Business Messaging API in detail

**Official status.** TikTok describes the product as "a suite of interfaces enabling authorized TikTok accounts to exchange direct messages with TikTok users through API-integrated platforms." [C] TikTok marketing material describes it as Open Beta in APAC, LATAM, METAP and North America. [V: search snippet of ads.tiktok.com messaging-ads blog]

**Regions (the key Bangladesh question).** From *Access to Business Messaging API* [C]:
- **EEA, Switzerland, UK:** not available. Calls fail even if OAuth succeeds.
- **US:** needs the DSPR, the US Data Security review (USDS VAQ) and a USDS Addendum.
- **"All other regions (Rest of World)":** DSPR only. **Bangladesh is here.** The region is the TikTok account's **sign-up location**.
- TikTok's suggested marketing line: "TikTok Business Messaging features are available for all TikTok accounts except those signed up in the US, the European Economic Area, Switzerland and the UK."
- TikTok's FAQ advises leaving the US out of the application to approve faster. That suits us (BD-only).

**Approval path** [C]:
1. TikTok For Business account → register as a developer → create a developer app. TikTok suggests requesting the "Ad Account Management", "CTX Events Management" and "Measurement" scopes for a new app.
2. Submit the Business Messaging intake form. TikTok starts processing within 10 working days and emails a "TikTok/ByteDance Third-Party Due Diligence Questionnaire" (DSPR DDQ).
3. The review is manual and not trackable. Support tickets cannot be used to chase status. ISO 27001, SOC 2 or pentest evidence helps.
4. After approval, enable "Business Messaging" and "TikTok Accounts" on the app, upload an app logo (≤512×512, or authorization breaks), and set the account-holder redirect URL.

**Seller-side eligibility** [C]:
- The account must be **Advanced Access** or a **Verified Business Account**. General accounts are not eligible.
- Advanced Access comes from linking the TikTok account to a TikTok for Business account or an (unverified) Business Center. VBA requires business verification and has a trial or re-verification period. [C: ads.tiktok.com account-entitlements and business-verification help]
- For BD sellers, linking to Business Center or Ads Manager is realistic. Many already run TikTok ads. Formal business verification with BD documents is **[U]**.

**Message window and limits** [C, *Messaging limits for Business Messaging API*]:
- After the first user message, the business can send up to **10 messages within 48h**.
- After each user reply, the business can send **unlimited messages for 48h**.
- After 48h with no reply from the user, the business can send **at most 3 more messages** until the user replies again.
- These limits apply to **non-mutual-follow** conversations.
- **No business-initiated conversations.**
- Vendors (respond.io, Chatwoot) describe the same 48h model. [V]

**Practical implications for an AI agent:**
- **COD order confirmation flows work** as long as the customer keeps replying.
- **Shipping and "delivered" updates after 48h are capped at 3 messages.** Use SMS or WhatsApp for post-order notifications instead.
- **Plan for the 20-message history limit.** Store every webhook event and do not rely on fetching history.
- **Webhook signature check:** requests must be within a 5s timestamp tolerance. [V: Chatwoot]
- **Token lifetimes:** access tokens last about 24h and refresh tokens about 30 days. [V: Chatwoot] Build background refresh and a "re-authorize" alert.

---

## 3. Comments: Accounts API in detail

- **Endpoints** [C, *Manage comments on owned TikTok videos*]:
  - `/business/video/list/` returns video `item_id`s.
  - `/business/comment/list/` lists top-level comments, optionally with replies (`include_replies`) or specific comments (`comment_ids`).
  - `/business/comment/reply/list/` lists replies.
  - `/business/comment/create/` creates a new comment.
  - `/business/comment/reply/create/` replies to a comment.
  - `/business/comment/like/` likes or unlikes.
  - `/business/comment/hide/` hides or unhides.
  - `/business/comment/delete/` deletes the account's own comments only.
- **Webhook:** `comment.update` covers comments or replies created, deleted, or with changed visibility on any **public** video of the owned account. Delivery is "within five minutes". Subscribe with `/business/webhook/update/` and `event_type=COMMENT`. [C]
- **Identity linkage:** a commenter's `unique_identifier` is consistent between the comment endpoints and Business Messaging webhooks. [C] So we can merge a commenter and a DM sender into one customer profile.
- **Rate limits:** **40 QPM per authorized account per endpoint**. Across all Accounts API endpoints the app-wide cap is **600 QPM (Basic level)** or 1,000 QPM (Advanced and above). [C] For a multi-tenant SaaS this means webhook-first design. Polling 100+ tenants' videos would exhaust 600 QPM quickly. Request a higher rate-limit level as we scale.
- **Access gate (2026 change):** since **2026-03-20**, developers must complete the **Accounts API Access Application Form** before submitting a new app or scope increase that includes "TikTok Accounts". [C]
- **What is missing:** private replies (comment-to-DM) in BD; deleting customers' comments; real-time (<5 min) delivery; comments on ads (separate Marketing API).

---

## 4. Login / auth / app review

- **Do not use Login Kit** (developers.tiktok.com). Its scopes (`user.info.basic|profile|stats`, `video.list|upload|publish|manage`, `portability.*`, `research.*`, and others) include **nothing for comments or DMs**. [C: TikTok API Scopes reference]
- **Use TikTok API for Business "TikTok account holder authorization"** [C, *Business Messaging API Authorization*]:
  1. Share the app's account-holder authorization URL (`https://www.tiktok.com/v2/auth/authorize?...`). Add a `state` value for CSRF protection, and `&disable_auto_auth=1` to force re-consent.
  2. The seller grants these permissions: "Send messages or interactions… on your behalf", "Read messages in your inbox", "Read your TikTok account type", "Read and manage messages in your inbox".
  3. TikTok redirects with `code`, which we exchange at `/tt_user/oauth2/token/` for `access_token` and `open_id`. The `open_id` is used as `business_id` in every call.
  4. `/tt_user/token_info/get/` returns the granted scopes. Check it, because users can grant a subset.
  5. Webhooks are configured **once per app** and cover all tenants that authorize the app. [C]
- **Reviews needed:**
  - Developer-app approval.
  - The Accounts API Access Application Form (since March 2026).
  - The Business Messaging intake form and DSPR.
  - No US review, because we are BD-only.
- **Rate limits:** Accounts API limits are in §3. Business Messaging rate limits were not found on the pages reviewed **[U]**. Assume similar per-account QPM and design with queues.

---

## 5. TikTok Shop

- TikTok Shop Partner Center lists **24 markets**: the UK, the US, most EU markets, Southeast Asia (ID, MY, PH, SG, TH, VN), Japan, Mexico and Brazil. **Bangladesh is not one of them.** [C: Partner Center "seller-center-development-shops"]
- Third-party 2026 market lists also do not include Bangladesh or any South Asian market. [V: PhotonPay]
- The Business Messaging FAQ says TikTok Shop Messaging is a **separate system** that the Business Messaging API cannot manage. [C]
- **Implication:**
  - BD sellers use TikTok purely as a **content + DM + comment funnel**, and close orders as COD in chat. That is exactly our use case.
  - There is no product-catalog or order sync to build for TikTok.
  - The product catalog stays in our own system, shared across FB, IG and TikTok.
  - Revisit only if TikTok Shop launches in BD.

---

## 6. Competitors: official or unofficial?

| Product | TikTok claim | How | Source |
|---|---|---|---|
| **AIPraktor** (BD direct competitor) | **Comment replies only.** Help FAQ (Bangla): "TikTok-এ হ্যাঁ: আপনার TikTok ভিডিওর কমেন্টের উত্তর সে দেয়… TikTok মেসেজ শিগগিরই আসছে" ("Yes on TikTok: it replies to comments on your TikTok videos… TikTok messages coming soon"). Setup is Channels → "চ্যানেল যোগ করুন" (Add channel) → টিকটক (TikTok). The privacy page lists TikTok as a sub-processor: "comments on its videos come to AiPraktor and the replies go back through TikTok, under TikTok's terms." | Almost certainly the **official Accounts API** (OAuth "connect" flow, comments only). DMs are "coming soon", which fits a pending Business Messaging / DSPR approval. [I] The homepage does not mention TikTok at all. For contrast, its WhatsApp channel is **unofficial** (WaSenderAPI, per the same privacy page). | https://www.aipraktor.com/help , https://www.aipraktor.com/privacy |
| **ManyChat** | TikTok DM automation (keyword triggers, live chat, links and buttons). **No comment-to-DM on TikTok.** | Official: "TikTok Marketing Partner", using the Business Messaging API. Business accounts only. | [V] manychat.com blog and community product update |
| respond.io, WATI, SleekFlow, Infobip, Chatwoot, Qiscus | TikTok DM inbox. WATI also does organic comment management and automation. | Official Business Messaging API with the same region exclusions and 48h window. Chatwoot documents the exact app-approval steps. | [V] vendor docs listed below |
| Sprout, Sprinklr, Agorapulse, NapoleonCat, Statusbrew | Comment moderation (reply, hide, but no delete of fans' comments); ad comments with limits | Official Accounts API + Marketing API | [V] |

No reputable vendor found uses unofficial TikTok DM automation (browser bots or private APIs). Those exist in grey-market tools, but they break TikTok's terms and risk the seller's account.

---

## 7. What is NOT possible, and risks

**Not possible (officially) for Bangladesh accounts:**
1. Comment-to-DM / private reply to a commenter. This is US, VN, ID and TH only. [C]
2. Starting a DM with a user who has not messaged first, or bulk broadcasts. [C]
3. Unlimited follow-ups after 48h of user silence. The cap is 3. [C]
4. Deleting customers' comments. Hide only. [C]
5. DMs for personal or "General" TikTok accounts. The seller needs Advanced Access or VBA. [C]
6. Full DM history import. Only the 20 most recent messages per conversation. [C]
7. TikTok Shop orders and messages. Not in BD, and a separate API. [C]
8. Real-time comment events. Up to about 5 minutes of latency. [C]

**Risks:**
- **Approval risk and timeline (high):**
  - The DSPR is a manual ByteDance due-diligence process with no SLA beyond "initiate within 10 working days".
  - A small BD startup without ISO 27001 or SOC 2 may face follow-up questions or delay.
  - **Mitigation:** apply early, prepare a security pack (data-flow diagram, encryption at rest, access control, pentest or vulnerability scan, privacy policy, data-deletion endpoint).
- **Beta / policy churn (medium):** Business Messaging is still labelled beta in places. Features (images, Comment-to-Message) vary by market and change often. Wrap TikTok behind a channel adapter and feature-flag capabilities per account (`/business/message/capabilities/get/`).
- **Seller onboarding friction (medium):**
  - Sellers must upgrade to Advanced Access (link to Business Center or Ads Manager) and set DMs to "everyone".
  - **Mitigation:** build a guided checklist, and check `has_advanced_access` via `/business/get/`.
- **Sign-up region edge cases (low):** the region is decided by sign-up location. A BD seller whose account was created abroad (for example, a UK SIM) may be blocked. Detect this on connect and show a clear error.
- **Rate limits at scale (medium):** 600 QPM app-wide at Basic level. Go webhook-first, use per-tenant queues, and request a higher level.
- **Platform/regulatory (low–medium):** TikTok operates in Bangladesh today [I]. Political or regulatory blocks are a background risk, so keep TikTok as an add-on channel, not a dependency.
- **Unofficial integrations (avoid):** scraping or private-API DM bots risk account bans for sellers and app revocation for us.

---

## 8. Recommendation and phasing

| Phase | Scope | Why |
|---|---|---|
| **Now (week 0, in parallel with MVP build)** | Create the TikTok For Business developer app. Submit the **Accounts API Access Application Form** and the **Business Messaging intake form (Rest of World only, exclude US)**. Prepare the DSPR security pack. | Approval lead time is the critical path and costs nothing to start. |
| **MVP (Meta-first)** | Launch on Messenger, IG DM and FB/IG comments (see docs 03 and 04). Show TikTok as **"comments: beta"** if Accounts API approval lands in time, otherwise "coming soon". | Meta is where most BD f-commerce volume is. TikTok comments are low-risk and reach parity with AIPraktor. |
| **MVP+1 (≈ 4–8 weeks)** | **TikTok comments:** OAuth connect, `comment.update` webhook + reconcile poll, AI public replies in Bangla/Banglish, hide spam and abuse, a "reply publicly + `tiktok.me` DM link" CTA to move buyers into DMs. Merge comment and DM identities via `unique_identifier`. | Official, approved, no BD restriction. Works around the lack of comment-to-DM. |
| **Phase 2 (once DSPR passes)** | **TikTok DMs** in the unified inbox: AI agent, order capture (COD), human handoff, welcome message, suggested questions, Q&A cards. A 48h-window tracker in the UI ("can send unlimited / N left / 3 left") and a fallback to SMS/WhatsApp for post-order updates. | This would beat AIPraktor ("coming soon"), and matches what the founder means by "TikTok is important". |
| **Phase 3** | Ad comments (Marketing API), Click-to-Message ad attribution (`im_referral_msg`), Mentions API. Comment-to-DM only if TikTok extends it to BD. | Depends on seller ad usage and TikTok rollout. |

**Bottom line for the founder:**
- TikTok is **technically feasible and official for Bangladesh**.
- **Comments are available now.**
- **DMs are available after a TikTok security review** that we should start immediately.
- Unlike Facebook and Instagram, **comment-to-DM auto-messages are not possible in BD.** So the TikTok funnel is "AI replies publicly, and the buyer taps the DM link."

---

## 9. Sources

**Official TikTok:**
- Business Messaging overview: https://business-api.tiktok.com/portal/docs/business-messaging-api-overview/v1.3
- Access to Business Messaging API (regions, DSPR, FAQ, VBA, Shop messages): https://business-api.tiktok.com/portal/docs/access-to-business-messaging-api/v1.3 (id=1832184145137922)
- Authorization: https://business-api.tiktok.com/portal/docs/authorization/v1.3 (id=1832184159540418)
- Manage direct messages: https://business-api.tiktok.com/portal/docs/manage-direct-messages-for-a-business-account/v1.3 (id=1832184236919810)
- Messaging limits: https://business-api.tiktok.com/portal/docs/messaging-limits-for-business-messaging-api/v1.3
- Webhooks for Business Messaging (event schemas incl. `im_receive_high_intent_comment`): https://business-api.tiktok.com/portal/docs/subscribe-to-business-messaging-webhook-events-via-webhooks-api/v1.3
- Comment-to-Message endpoint (US/VN/ID/TH only): https://business-api.tiktok.com/portal/docs/enable-or-disable-comment-to-message-for-a-business-account/v1.3
- Business Messaging API reference index: https://business-api.tiktok.com/portal/docs/business-messaging/v1.3
- Unlock conversations (tiktok.me links, DM ads): https://business-api.tiktok.com/portal/docs/unlock-conversations/v1.3
- Accounts API get started (2026-03-20 application form): https://business-api.tiktok.com/portal/docs/get-started/v1.3
- Accounts API rate limits: https://business-api.tiktok.com/portal/docs/accounts-api-rate-limits/v1.3
- Manage comments on owned videos: https://business-api.tiktok.com/portal/docs/manage-comments-on-owned-tiktok-videos/v1.3
- Delete comment (own comments only): https://business-api.tiktok.com/portal/docs/delete-an-existing-comment-on-an-owned-video/v1.3
- What's New / changelog: https://business-api.tiktok.com/portal/docs/whats-new/v1.3
- Marketing API ad comment endpoints (index): https://business-api.tiktok.com/portal/docs/api-reference/v1.3 , https://business-api.tiktok.com/portal/docs/reply-to-a-comment/v1.3
- Ads Manager comment management: https://ads.tiktok.com/help/article/how-to-view-and-manage-comments-in-tiktok-ads-manager
- Account entitlements: https://ads.tiktok.com/resources/help/article/about-tiktok-account-entitlements
- Business verification: https://ads.tiktok.com/resources/help/article/about-business-registration
- Login Kit and scopes: https://developers.tiktok.com/doc/login-kit-overview , https://developers.tiktok.com/doc/tiktok-api-scopes
- TikTok Shop Partner Center markets: https://partner.tiktokshop.com/docv2/page/seller-center-development-shops
- TikTok Shop Europe expansion (May 2026): https://newsroom.tiktok.com/tiktok-shop-expands-across-europe?lang=en-150

**Third-party (corroboration only):**
- Chatwoot TikTok setup: https://developers.chatwoot.com/self-hosted/configuration/features/integrations/tiktok
- Infobip TikTok: https://www.infobip.com/docs/tiktok
- respond.io TikTok overview: https://respond.io/help/tiktok/tiktok-overview
- WATI TikTok DMs and comments: https://support.wati.io/en/articles/15701340-how-to-connect-and-manage-tiktok-messages-dms-in-wati , https://support.wati.io/en/articles/18681966-how-to-manage-tiktok-comments-and-set-up-comment-automation-in-wati
- SleekFlow: https://help.sleekflow.io/tiktok-business-messaging/tiktok-business-messaging-channel-overview
- ManyChat x TikTok: https://manychat.com/blog/manychat-x-tiktok-the-future-of-creator-conversations/ , https://community.manychat.com/product-updates/manychat-is-now-on-tiktok-4826
- Chatfuel (no comment-to-DM): https://chatfuel.com/docs/tiktok/can-i-send-dm-after-tiktok-comment
- Sprinklr TikTok capabilities: https://www.sprinklr.com/help/articles/channel-limitations-distributed/tiktok-business-api-capabilities-and-limitations-in-sprinklr-distributed/67efa7b879ba2163f6c3a209
- PhotonPay TikTok Shop countries 2026: https://www.photonpay.com/hk/blog/article/tiktok-shop-available-countries
- AIPraktor (public): https://www.aipraktor.com/help , https://www.aipraktor.com/privacy
