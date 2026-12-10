# 03 — Meta Messenger + Facebook Page Comments API: Feasibility Research

**Product:** Smart AI Chat (multi-tenant SaaS: AI chatbot + unified inbox for many businesses' Facebook Pages)
**Research date:** 2026-12-10
**Graph API version referenced:** **v27.0** (the Messenger Platform changelog gives v27.0 as the latest; code examples in the Private Replies, Comments/Mentions, Page Webhooks and Facebook Login for Business docs all use `v27.0`).
**Primary sources:** developers.facebook.com. Meta has moved Messenger docs from `/docs/messenger-platform/...` to `/documentation/business-messaging/messenger-platform/...`, and some old URLs now return 404 or an empty JS shell. An index of current pages is at `https://developers.facebook.com/documentation/business-messaging/messenger-platform/llms.txt`.
**Confidence legend:** **[V]** checked against an official Meta page in this session · **[S]** secondary source (news or vendor blog) · **[A]** assumption or memory from older docs, still to be verified.

---

## TL;DR

- **Feasible.** Smart AI Chat is a standard Messenger Platform **Tech Provider** use case. An AI bot that serves a business's own customers is allowed on Messenger. The WhatsApp ban on general-purpose AI assistants (effective 2026-01-15) applies only to the WhatsApp Business Solution. We found no equivalent rule for Messenger in the Developer Policies (last updated 2026-12-01) or the Platform Terms (last updated 2026-02-03).
- **Hard gates:** Business Verification, plus App Review for **Advanced Access** to `pages_messaging`, `pages_manage_metadata`, `pages_read_engagement`, `pages_show_list`, `business_management`, `pages_manage_engagement`, `pages_read_user_content`, the **Human Agent** feature and **Business Asset User Profile Access**. Meta retired **Access Verification** for Tech Providers on 2026-10-09, which removes one onboarding step.
- **Big 2026 changes:**
  - Since **2026-04-27**, the `CONFIRMED_EVENT_UPDATE`, `ACCOUNT_UPDATE` and `POST_PURCHASE_UPDATE` tags return **error 100**.
  - **Recurring Notifications** were discontinued on 2026-02-10, except in AU/EU/JP/KR/UK.
  - **Handover Protocol** is no longer supported on Messenger. It has been replaced by **Conversation Routing**, which is mostly backward compatible.
  - **Meta Business Agent**, Meta's own AI agent, launched in June 2026 and can own conversations. This makes it both a competitor and a routing factor.
- **Outside the 24-hour window**, the bot has only these paths:
  - the `HUMAN_AGENT` tag, which is for **humans only**, lasts 7 days, and needs App Review
  - Utility templates (no marketing)
  - Marketing Messages API (paid, opt-in, limited countries)
  - One-Time Notification (Beta)
  - Sponsored Messages (ads)
  - a single Private Reply to a comment within 7 days

---

## 1. Messenger Platform: permissions, tokens, login, review

### Permissions [V]

The Messenger overview lists the base set as **`pages_show_list`, `pages_manage_metadata`, `pages_messaging`, `pages_read_engagement`, `business_management`**. For Instagram, add `instagram_basic` and `instagram_manage_messages`. The doc notes that **`business_management` is a dependency of `pages_messaging`, `pages_show_list` and `instagram_manage_messages`**, and says to call this out in the App Review submission.

| Permission / feature | Purpose for us | Dependencies (per Permissions Reference) |
|---|---|---|
| `pages_messaging` | Send and receive Page DMs, private replies | `pages_manage_metadata`, `pages_show_list` |
| `pages_manage_metadata` | Subscribe Page webhooks (`subscribed_apps`), Page settings | `pages_show_list` |
| `pages_read_engagement` | Read Page posts, follower names, PSIDs, pictures, metadata | `pages_show_list` |
| `pages_show_list` | List the Pages the user manages (onboarding Page picker) | — |
| `business_management` | Business portfolio and asset access (required dependency) | `pages_read_engagement`, `pages_show_list` |
| `pages_manage_engagement` | Create, edit and delete comments; like or unlike | `pages_read_user_content`, `pages_show_list` |
| `pages_read_user_content` | Read user comments, posts and ratings on the Page; delete user comments | `pages_show_list` |
| `page_utility_messaging` | Utility templates (order, account or appointment updates) | — (the doc uses the singular `page_`) |
| **Human Agent** (feature) | `HUMAN_AGENT` tag, 7-day window | App Review + **Business Verification** |
| **Business Asset User Profile Access** (feature) | `name`, `first_name`, `last_name`, `profile_pic` | Advanced Access |
| `pages_user_locale` / `pages_user_timezone` / `pages_user_gender` | Optional profile fields | App Review |
| Page Public Content Access (feature) | Only needed to read Pages the tenant does *not* manage — **avoid** | App Review |

The user who generates the Page token must be able to perform the **MESSAGING** and **MODERATE** Page tasks [V]. Commenting with @mentions also needs **CREATE_CONTENT** and the "Page Mentioning" feature [V].

### Page access tokens and login [V]

**Facebook Login for Business (FLB)** is Meta's preferred auth for Tech Providers building messaging integrations.
- **Configuration:** you create a configuration in the App Dashboard and pass its `config_id` to the login dialog. FLB uses `config_id` instead of `scope`, and Meta recommends not combining the two.
- **Two token types:**
  - **User access token.** Short-lived, tied to the person's account. You exchange it for Page tokens (`/me/accounts`).
  - **Business Integration System User (BISU) token.** Tied to the client's business portfolio, **never expires by default**, and uses the auth-code grant only. It requires web-only login and an app linked to a portfolio you fully control. Clients revoke it under Business Settings > Connected apps. Granular per-client tokens are available through `/<CLIENT_BUSINESS_ID>/system_user_access_tokens`, optionally with a 60-day expiry.
- **Recommendation for Smart AI Chat:** use FLB with BISU tokens, so tokens survive admin password changes and staff churn. Then derive the Page token per Page.
- **App type:** new "Business" apps get FLB automatically. Switching an app from classic login is reversible within 30 days. Classic Facebook Login remains Meta's recommendation for consumer apps only.
- **Before go-live:** you need Advanced Access to `public_profile`. In FLB, every requested permission must be granted, or the user gets none.

### Access levels, App Review, Business Verification [V]
- **Standard Access** (default): data only for users who have a role on the app or Page. **Advanced Access**: everyone. It requires **App Review**, and Business Verification is required when people without an app role will use the app. App Review is not needed if you only message on your *own* Page. Serving businesses you don't own requires Advanced Access.
- The FAQ says one app can subscribe to many Pages **only after app review**.
- **Access Verification retired (blog post, 2026-10-09):** it is no longer part of Tech Provider onboarding. **Business Verification** is still required to access data owned by other businesses. **App Review** standards for advanced permissions are unchanged. Platform Terms, the Developer Policies, the annual **Data Use Checkup**, the Data Handling Questionnaire and the Data Protection Assessment still apply. Tech Provider status now comes from explicitly upgrading the app or from the advanced permissions it requests. "Direct Integrator" is the default.

### Typical App Review pitfalls [A/S] (practitioner experience; Meta gives the general rule in [V])
- The screencast must show the **end-to-end flow for each permission**: FLB login → Page selection → message arriving in our inbox → AI or agent reply shown in Messenger. A missing step is the most common reason for rejection.
- Requesting permissions you don't visibly use (for example `pages_manage_posts`, or Page Public Content Access) gets the submission rejected. Request the minimal set.
- Name `business_management` as a dependency and explain it (Meta says to do this explicitly).
- Provide a working test login, a test Page, and an English UI or captions. Reviewers fail apps they cannot log into.
- The privacy policy URL must be public, not geoblocked, and must explain deletion (see §7).
- **Human Agent:** describe it as a human escalation and show a human (not the bot) replying after 24 hours.
- Business Verification fails when the legal name, documents or domain don't match. Verify the domain in Business Settings first.

---

## 2. Messaging policy (what can be sent, when)

Sources: the Policy & Usage Guidelines (`/documentation/business-messaging/messenger-platform/policy.md`) [V], the Send Messages doc [V], the Developer Policies §5 (last updated 2026-12-01) [V], and the Marketing Messages FAQ [V].

| Mechanism | Status (Dec 2026) | Rules |
|---|---|---|
| **Standard messaging window** | Active | 24 hours after a user action. Up to **7 days** after a user's first message from a **Click-to-Messenger ad**; that thread-control window can be extended up to 30 days (changelog 2025-07-22). Promotional content is allowed. `messaging_type` must be `RESPONSE` or `UPDATE`. |
| **`HUMAN_AGENT` tag** | Active | A **human** replies within **7 days of the user's last message or in-thread action**. Needs App Review + Business Verification. Use it only for issues that can't be resolved within the standard window. **A bot must not use it for automated replies** (the feature is defined as manual human reply). |
| `CONFIRMED_EVENT_UPDATE`, `ACCOUNT_UPDATE`, `POST_PURCHASE_UPDATE` | **Dead.** Error 100 since **2026-04-27** (announced 2026-03-27) | Replaced by **Utility templates** or the **Marketing Messages API**. The FAQ had earlier given 2026-01-12, so dates varied; the changelog is authoritative. |
| `NON_PROMOTIONAL_SUBSCRIPTION` | Active, News Page Index Pages only | Not relevant to e-commerce. |
| **Utility messages** (templates) | Active (images since 2025-09; named parameters since 2026-03-06) | Order status, account status, appointment or event reminders. **No marketing.** Templates are approved within seconds. Needs `page_utility_messaging` and the `message_template_status_update` webhook. Pricing and regions were not stated on the page **[A: check billing]**. |
| **Marketing Messages API for Messenger** | Active (GA to tech providers since 2025-07-01) | **Paid** per delivered message, billed like ads. Needs an ad account, FLB, and Advanced Access. Opt-in comes from Click-to-Messenger ads, CRM uploads (email or phone, not PSID) or opt-in templates. Limit: **1 marketing message per user per Page per day**. Businesses must be in **20 listed countries** (US, BR, IN, ID, MX, AU, SG, TH, VN, PH, etc.). |
| **Recurring Notifications** | **Discontinued 2026-02-10** globally except **AU, EU, JP, KR, UK**. No new integrations since 2025-09-01 | Don't build on it. |
| **One-Time Notification** | Listed as **Beta**, Messenger only | The user explicitly asks for one follow-up (for example "back in stock"). One message per token. Tokens expire within 1 year. |
| **Sponsored Messages** | Active (an ads product) | Sent outside the window, labelled "Sponsored", must follow ad policies. This happens in Ads Manager, not our bot. |
| **Private Replies** | Active | **One** DM per comment or visitor post, within **7 days** (§5). |

**What a bot can and cannot send outside 24 hours:**
- **Can:**
  - Utility templates (no marketing)
  - Marketing Messages, but only if the business pays, has opt-in and is in an eligible country
  - An OTN follow-up the user asked for
  - One private reply to a comment within 7 days
- **Cannot:**
  - Send any free-form AI text
  - Use any promotional content in tags or utility messages
  - Use `HUMAN_AGENT` for automated replies
  - Use the removed tags
- **Inbox implication:** show a window countdown per thread. After 24 hours, lock the AI and offer "Human reply (7-day tag)" or "Send utility template".

Other policy points [V]:
- **Bot disclosure:** wherever law requires it, the bot must disclose that it is automated at the start of a thread, after a long gap, and when a chat moves from a human to the bot. Meta calls out **California and Germany**, and recommends disclosure everywhere.
- **Responsiveness:** a fully automated bot must answer *all* inputs within **30 seconds**. Hybrid or human Pages set this in Page Settings > Advanced Messaging.
- **Opt-in and opt-out:** honour opt-outs and blocks immediately.
- **Negative feedback:** too much of it can lead to rate-limiting or removal.
- **No sensitive data:** never ask users for card or bank numbers in chat.
- **Healthcare:** you may not facilitate direct conversations between people and healthcare providers.
- **Data:** you may not use Messenger user data beyond what the messaging functions need (see §7).

---

## 3. Webhooks [V]

- **Subscribe each tenant Page:** call `POST /{PAGE_ID}/subscribed_apps?subscribed_fields=messages,messaging_postbacks,...` with the **Page token**. This needs `pages_messaging` + `pages_manage_metadata`, and the token user must have the MODERATE task. Check the subscription with `GET` on the same edge. The app-level webhook URL is set once in the App Dashboard.
- **Messenger fields:**
  - `messages`
  - `messaging_postbacks`
  - `message_reads`
  - `message_deliveries`
  - `message_echoes` (messages the Page sent, from any app or human)
  - `message_edits`
  - `message_reactions`
  - `messaging_referrals`
  - `messaging_optins`
  - `messaging_handovers`
  - `standby`
  - `response_feedback`
  - `message_template_status_update` (utility templates)
- **Page fields:**
  - `feed`: posts, comments and reactions, with `item` and `verb` = add/edit/delete/hide/remove. It includes **comments on ad posts**, but not the ad posts themselves.
  - `mention`
  - `live_videos` (status only)
- **Verification:** Meta sends a GET with `hub.mode=subscribe`, `hub.verify_token` and `hub.challenge`. Echo `hub.challenge` with 200, or return 403.
- **Signature:** the **`X-Hub-Signature-256: sha256=<hex>`** header is an HMAC-SHA256 of the raw body with the App Secret. Compute it on the **raw bytes**; Meta escapes unicode, so re-serialized JSON won't match. Meta calls validation optional, but we must do it.
- **Response time:**
  - The webhooks doc says to return 200 **within 5 seconds**.
  - The FAQ says calls time out after 20 seconds.
  - Our approach: always ACK immediately and process asynchronously through a queue.
- **Retries:**
  - Meta retries failed deliveries immediately a few times, so we must deduplicate by `mid` or event id.
  - After **15 minutes** of failure, the developer gets an alert.
  - After **1 hour**, webhooks are **disabled and the app is unsubscribed from the Page**. We need an automated re-subscribe and health check per tenant.
- **Ordering and batching:** ordering is **not guaranteed**, so sort by `timestamp`. One POST can carry multiple `entry` items, each with multiple `messaging` events, across different Pages. Route each by `entry.id`, the Page id, to the right tenant.
- **Access level:** Standard Access delivers webhooks only for people with app roles. Customer messages need Advanced Access.

---

## 4. Conversation routing and human takeover; Business Suite coexistence [V]

- **Handover Protocol is no longer supported for Messenger.** All businesses have been migrated to **Conversation Routing**, which is "largely backward compatible". Instagram dropped Handover on 2025-10-23.
- **How routing works:**
  - The Page admin picks a **default app** in Page Settings > Conversation Routing or in Meta Business Suite > Settings > Conversation routing.
  - Apps can be given roles (sales, customer care, …).
  - A thread becomes **idle** after 24 hours with no user message, or when the owner releases it. Only the default app may message an idle thread.
- **APIs that still work:**
  - `pass_thread_control` (Page Inbox app id `263902037430900`)
  - `release_thread_control`
  - `take_thread_control` (only when the thread is idle or the app is the primary receiver)
  - `request_thread_control` (default app only)
  - `extend_thread_control` (up to 7 days)
  - `GET /{PAGE_ID}/thread_owner`
  - a Send API `thread_control: {control_type: pass|release}` object
  - `is_owner` in the Conversations API
- **Non-owner apps** receive events on the **`standby`** channel and must not reply.
- **Business Suite / Page Inbox coexistence:**
  - The Page Inbox is itself an app and can be the default.
  - The Inbox **takes control** when an agent replies in a thread it doesn't own, or moves the thread to the Main folder.
  - Human replies sent from Business Suite arrive at our app as **`message_echoes`**, with `app_id` identifying the sending app (Page Inbox vs ours). Use echoes to mirror human replies into our inbox and to **pause the AI** for that thread.
  - Human replies after 24 hours must follow the Human Agent tag policy.
- **Recommended design:**
  - Our app is the **default app**.
  - AI and our agents reply through our app.
  - Detect echoes from other app_ids and pause the AI for N hours.
  - Call `pass_thread_control` to the Page Inbox when the business prefers Meta's inbox.
  - Subscribe to `standby` + `messaging_handovers`.
- **Meta Business Agent** is Meta's own AI agent, announced June 2026. More than 1 million businesses use it on WhatsApp and Messenger, and paid tiers are coming.
  - When it owns a thread, third-party apps get messages on **standby** and must not respond until a `pass_thread_control` makes them the owner.
  - The Page setting "Take control of conversations with your Business Agent" is off by default.
  - If it is misconfigured, our untagged sends fail with **error 10 / subcode 2018300**.
  - Onboarding must detect this state and guide the tenant through it. Check `GET /me?fields=messaging_feature_status`.

---

## 5. Page comments

| Action | API | Permission(s) | Notes |
|---|---|---|---|
| Receive new, edited or deleted comments in real time | `feed` webhook (`item=comment`, `verb=add/edited/remove/hide`) | `pages_manage_metadata` (subscribe) + `pages_read_engagement`/`pages_read_user_content` | Includes **comments on ads** (and so on dark or unpublished ad posts). `from` has the commenter's id and name. [V] |
| Read comments | `GET /{post-id}/comments?fields=from,message,...`, `GET /{comment-id}` | `pages_read_engagement`, `pages_read_user_content` | Comments on a managed Page return name + PSID. Error 283 means a permission is missing. Comment fields include `can_reply_privately`, `private_reply_conversation`, `is_hidden`. [V] |
| Public reply | `POST /{comment-id}/comments` `message=...` (may @mention `@[PSID]`) | `pages_manage_engagement`, `pages_read_user_content`, `pages_show_list`; tasks MODERATE + CREATE_CONTENT | The Page can only mention people who commented on or created the post. [V] |
| Hide / unhide | `POST /{comment-id}` `is_hidden=true/false` | `pages_manage_engagement` (+ `pages_read_user_content`) | Only for comments on the Page's own objects. [V] |
| Delete | `DELETE /{comment-id}` | `pages_manage_engagement` / `pages_read_user_content` ("delete comments by Page users") | [V] |
| Like / unlike | `POST` / `DELETE /{object-id}/likes` | `pages_manage_engagement` ("like or unlike posts") | Liking comments through this edge is from older docs **[A]**. The current Comment reference documents only *reading* `likes`. Test it before promising it. |
| **Private Reply (DM to commenter)** | `POST /{PAGE_ID}/messages` with `recipient: {comment_id: ...}` (or `post_id` for visitor posts) | `pages_messaging`; token user with the MESSAGING task | **One message per comment**, within **7 days** of the comment. Any Send API message type is allowed. When the user replies, a normal 24-hour window opens. Cannot be sent to another Page. Works for group posts when `groups_feed` is subscribed and the group setting is on. [V] The legacy `/{comment-id}/private_replies` edge (`read_page_mailboxes`) is **removed (v3.2+)**; don't use it. |
| Ad comments | The `feed` webhook fires for comments on ad posts | same | Reply, hide and private-reply apply as for any comment on the Page's object **[A: confirm in test]**. |
| Live video comments | Poll `GET /{live-video-id}/comments` (or via the video object); the `live_videos` webhook gives only status changes | `pages_read_engagement`, `pages_read_user_content` | Whether `feed` fires for live comments is **not documented**; plan for polling during live sessions **[A]**. Comments have `live_broadcast_timestamp`. [V] |

Rate-limit note: Meta recommends getting comment IDs from webhooks rather than polling `/feed`, to avoid rate limits [V].

---

## 6. Rate limits, attachments, templates, user profile

### Rate limits [V — Graph API "Rate Limiting" page]

**Pages API**
- With a Page or system-user token, these are **Business Use Case (BUC)** limits: **4,800 × engaged users per 24 hours** per Page.
- Calls made with a user token follow platform limits: error 4/17, error 32 for Pages API calls.

**Messenger**

| API | Limit |
|---|---|
| Messenger API overall | **200 × engaged users per 24 h** |
| Send API: text, links, reactions, stickers | **300 calls/s per Page** |
| Send API: audio, video | **10 calls/s per Page** |
| Conversations API | **2 calls/s per Page** |
| Instagram private replies | 750/hour per account (100/s for some comment types) |

The Send API can also throttle when too many messages go to a single thread. Instagram limits follow the same pattern per account.

**Headers to watch**
- `X-Business-Use-Case-Usage` (`type: messenger|pages`, `estimated_time_to_regain_access`)
- `X-App-Usage`

**Error codes**
- **80006**: Messenger BUC limit
- **80001**: Pages BUC limit
- **613**: custom limit
- **4 / 17 / 32**: platform limits

**Design:** use a per-Page token bucket and back off according to `estimated_time_to_regain_access`. Because limits are **per Page**, multi-tenancy doesn't share one budget, except for app-level platform limits on user-token calls.

### Attachments [V/A]
- Supported types: images, audio, video, files, GIFs, stickers and templates. Up to **30 images** can go in one message (2025-03-19).
- Upload through the **Attachment Upload API**. Saved assets can be reused by `attachment_id`.
- The size limit (historically **25 MB**) was not confirmed on a live page **[A]**.

### Templates and UI [V]
- **Generic template:** up to 10 elements in a carousel; 3 buttons per element; title and subtitle up to 80 characters each; 1.91:1 images.
- **Button template, media template, receipt template** and **product template** (needs a catalog) are documented. Coupon and utility templates also exist.
- **Quick replies:** up to **13**; 20-character titles; 1,000-character payloads. Types are `text`, `user_phone_number` and `user_email`. Quick replies disappear after the next message.
- **Other features:**
  - Persistent menu
  - Sender actions (`typing_on`, `mark_seen`)
  - Reply-to a specific message (2025-07-15)
  - Reactions through the Send API (2025-12-02)
  - Message edits webhook
  - Appointment-booking attachments (2026-03-03)
  - Messenger **Calling API** (GA 2026-02-11)

### User Profile API [V]
- `GET /{PSID}?fields=first_name,last_name,profile_pic` needs the **Business Asset User Profile Access** feature (Advanced Access).
- `locale`, `timezone` and `gender` each need a separate permission.
- Profile data is only returned for users who have **opted in**, meaning they messaged the Page, tapped Get Started, and so on. Click-to-Messenger ad and checkbox-plugin users count only after they reply.
- **Phone-number-only Messenger accounts** are not supported (error 2018218).
- If access is denied, the API returns an empty object.
- `profile_pic` URLs **expire**. Re-fetch them, or store a copy only as long as policy allows.
- No profile-specific rate limit is documented beyond BUC.

---

## 7. Data rules, privacy, AI

### Platform Terms [V] (last updated **2026-02-03**)
- **Prohibited:**
  - discrimination
  - eligibility decisions
  - surveillance
  - selling, licensing or buying Platform Data
  - re-identification
  - building user profiles without valid consent
  - processing for purposes outside what Meta's docs allow
  - material changes to app functionality without re-review
- **Deletion and retention (3.d):** delete Platform Data when:
  - it is no longer needed for a legitimate business purpose
  - Meta or the user asks
  - the user's account is gone
  - the product shuts down
  - law requires it

  Users must have an easy way to request deletion.
- **Privacy policy (4):** a public, non-geoblocked URL, also entered in the App Dashboard. It must describe the data processed, how and why, and how to request deletion.
- **Tech Providers (5.b):** directly relevant to us as a multi-tenant SaaS.
  - Process data **only on behalf of and at the direction of each Client, not for our own purposes**.
  - **Keep each Client's data separate.**
  - Keep a current Client list.
  - Pass along user data requests.
  - Cut off a Client's access if Meta asks.
- **Service providers:** LLM vendors and hosting count as sub-processors. Each needs a written agreement limiting processing to our services, with requirements flowed down to sub-providers.
- **Security:** report incidents through Meta's form. Meta may audit **once a year** (more often if required), and audit costs fall on us if non-compliance is found.

### Developer Policies [V] (last updated **2026-12-01**)
- §5.6: "Don't use any data obtained from us about the people you reach in Messenger … beyond what is needed for the messaging functions."
- No sharing payment card numbers, no selling digital goods through messaging, healthcare restrictions, opt-in and opt-out rules, a support Page with a mailing address, and stable integrations with no "confusing or nonsensical" messages (which matters for LLM failures).

### Data deletion callback [V]
- Configure either a **Data Deletion Request URL** (HTTPS) or a deletion **instructions URL**.
- **The callback flow:**
  - Meta POSTs a `signed_request`, an HMAC-SHA256 with the app secret.
  - Decode it to get the `user_id` (app-scoped).
  - Start deletion.
  - Return `{ "url": "<status page>", "confirmation_code": "<code>" }`.
- Note that the `user_id` is app-scoped (ASID), not a PSID. For Page end users who never logged into our app, we also need a deletion path through our privacy policy and the tenant.

### AI-specific
- **Training on message data:** neither the Platform Terms nor the Developer Policies has a clause that explicitly names AI or ML training. Searches for "AI", "model", "train" and "LLM" found no matches. But Tech Provider terms (5.b, "not for their own purposes"), §3.a (no purposes beyond the docs) and Dev Policy §5.6 together mean that **training a shared or cross-tenant model on tenants' customer conversations is effectively prohibited**.
  - Per-tenant retrieval (RAG) and in-context use serving that tenant is fine.
  - Fine-tuning a per-tenant model *at the tenant's direction* is arguable. Get legal review.
  - Also make sure the LLM vendor does not train on this data (zero-retention or no-training terms).
- **Bot disclosure:** required by law in some places (California, Germany, plus the EU AI Act transparency duty). Meta recommends it everywhere. Default disclosure ON.
- **WhatsApp "AI Providers" ban:**
  - The WhatsApp Business Solution Terms bar providers whose *primary* functionality is a general-purpose AI assistant. New users have been covered since 2025-10-15, everyone since **2026-01-15**. ChatGPT, Copilot and Perplexity left WhatsApp. [S: TechCrunch, 9to5Mac, respond.io]
  - Business bots serving their own customers are explicitly still allowed.
  - In June 2026 the European Commission reportedly ordered interim restoration of access in the EEA. [S, unverified]
  - **Messenger:** we found **no equivalent restriction** in the current Messenger policy, the Developer Policies or the changelog. Smart AI Chat, a business-specific support and sales bot, would fall in the allowed category even under the WhatsApp rule. **Do not market it as a general-purpose assistant**, and keep the bot scoped to the tenant's business.
- **Meta Business Agents (Dev Policy §16):** governs Meta's own agent product and its connectors. It doesn't restrict third-party AI bots, but Meta is now a direct competitor in this slot.

---

## 8. NOT possible via API (state clearly)

1. **Personal profiles:** you cannot read or send a personal Facebook user's DMs. Only **Pages** (and IG professional accounts).
2. **Groups:** no group chat or Messenger group threads. Group *posts* allow private replies only in limited cases (`groups_feed`).
3. **Marketplace messages:** no Marketplace-buyer conversations are exposed through the Messenger Platform; nothing in the docs supports them **[A — no doc confirms support; treat as unavailable]**.
4. **Business-initiated first contact:** a person must start the conversation (via a message, Get Started, ad click, comment → private reply, or opt-in). No cold DMs.
5. **Old history:**
   - The Conversations API returns IDs for all messages, but **details only for the 20 most recent messages** per conversation. Older ones return a "deleted" error.
   - Request-folder threads inactive for 30+ days are not returned.
   - **No full backfill of history** when a tenant connects. Start storing from the moment of connection.
6. **No subscriber list API:** you cannot list all PSIDs that have messaged or opted in. Build the list from webhooks.
7. **Outside 24 hours:** no free-form AI messages; the removed tags return error 100.
8. **Cross-platform:** a Facebook user can't message the IG account, and an IG user can't message the Page.
9. **Profile data:** no access for phone-number-only accounts; no email or phone unless the user taps the quick reply; profile_pic URLs expire.
10. **Multiple private replies:** only one per comment; nothing after 7 days.
11. **Live video comments:** no documented real-time webhook; polling is needed.
12. **Recurring Notifications:** cannot be newly integrated (since 2025-09-01), and shut off outside AU/EU/JP/KR/UK.
13. **Marketing Messages:** unavailable to businesses outside the 20 eligible countries (for example most of the EU, Pakistan, Bangladesh, and others at the time of the FAQ).
14. **Reading other Pages' content** without the Page Public Content Access feature (we don't need it).

---

## Feasibility matrix

| Feature | Feasible? | Permission / feature | Constraints |
|---|---|---|---|
| Connect many tenants' Pages (onboarding) | **Yes** | FLB (`config_id`), `pages_show_list`, `business_management`, `pages_manage_metadata` | Advanced Access + App Review + Business Verification; BISU tokens recommended |
| Receive DMs (webhook) | **Yes** | `pages_messaging`, `pages_manage_metadata` | Subscribe each Page; ACK within 5 s; dedupe; out-of-order; auto-unsubscribed after 1 h of failures |
| AI auto-reply in 24-hour window | **Yes** | `pages_messaging` | Reply within 30 s to every input; disclose automation; no sensitive data requests |
| AI reply after 24 h | **No** (free-form) | — | Only utility templates, paid Marketing Messages, OTN, or a human under `HUMAN_AGENT` |
| Human agent reply up to 7 days | **Yes** | Human Agent feature (App Review + BV) | A human must send it; no automation; no promotional content |
| Utility messages (order, appointment updates) | **Yes** | `page_utility_messaging` | Approved templates, no marketing; pricing and regions to confirm |
| Marketing broadcasts | **Partial** | Marketing Messages API (FLB, ad account) | Paid; opt-in required; 1 per user per day; 20 countries only |
| Recurring Notifications | **No** (new builds) | — | Discontinued 2026-02-10 except AU/EU/JP/KR/UK |
| Human takeover / AI pause | **Yes** | Conversation Routing APIs, `standby`, `messaging_handovers`, `message_echoes` | Handover Protocol is legacy; Page Inbox takes control on reply; Meta Business Agent may own threads |
| Mirror Business Suite replies into our inbox | **Yes** | `message_echoes` | Distinguish by `app_id`; human replies after 24 h need the tag |
| Read Page comments in real time | **Yes** | `feed` webhook + `pages_read_engagement` / `pages_read_user_content` | Includes ad comments; live comments need polling |
| Public reply to comment | **Yes** | `pages_manage_engagement` (+ `pages_read_user_content`) | Tasks MODERATE + CREATE_CONTENT |
| Hide / unhide / delete comment | **Yes** | `pages_manage_engagement` / `pages_read_user_content` | Only on the Page's own objects |
| Like a comment | **Probably** | `pages_manage_engagement` | Not in the current Comment reference; verify in a test |
| Private reply (DM a commenter) | **Yes** | `pages_messaging` | 1 per comment, ≤ 7 days; then a 24-hour window if the user replies |
| Comments on ads / dark posts | **Yes** | same as comments | `feed` webhook fires for ad-post comments; verify private replies on ads in a test |
| Live video comments | **Partial** | `pages_read_engagement` / `pages_read_user_content` | Polling; no documented comment webhook |
| User name / profile pic | **Yes** | Business Asset User Profile Access | Opted-in users only; pictures expire; not for phone-only accounts |
| Templates, quick replies, carousels, media | **Yes** | `pages_messaging` | Limits: 10 elements / 3 buttons / 13 quick replies / 30 images |
| Import full chat history on connect | **No** | Conversations API | Only the last 20 messages' details per thread; 2 calls/s per Page |
| Personal profiles, Groups chats, Marketplace | **No** | — | Not exposed by the Platform |
| Instagram DMs (future) | **Yes** | `instagram_basic`, `instagram_manage_messages` | Separate review; similar rules |
| Train a shared AI model on tenant chats | **No** (policy) | — | Tech Provider terms: process only for that Client; keep data separated |

---

## Risks

1. **App Review / Business Verification delay or rejection:** this blocks all external tenants. Mitigation: submit early, request a minimal permission set, make a screencast per permission, verify the domain and business identity first.
2. **Meta Business Agent competition and conflicts:** Meta bundles a free or cheap native AI agent. When it owns a thread, our sends fail (error 10/2018300) or our app is moved to standby. Mitigation: detect it during onboarding, guide the tenant through routing settings, and differentiate (multichannel, e-commerce integrations, analytics).
3. **Policy shifts:** Meta removed three tags and Recurring Notifications within 2026, and banned general AI assistants on WhatsApp. A Messenger AI-provider rule could follow. Mitigation: position the product as a business-specific agent, track the changelog monthly, keep the architecture channel-agnostic.
4. **24-hour window limits re-engagement:** abandoned-cart and follow-up flows need paid Marketing Messages (20 countries) or utility templates. Sales promises must reflect this.
5. **Webhook reliability:** an outage longer than 1 hour silently unsubscribes Pages. Mitigation: a highly available ingest endpoint, a queue, and a periodic `GET subscribed_apps` check with auto-resubscribe.
6. **Token loss:** an admin leaves, the password changes, or the app is removed. Mitigation: BISU tokens, `debug_token` health checks, and tenant alerts.
7. **Responsiveness enforcement:** LLM latency over 30 seconds, or no reply to stickers or buttons, can restrict the Page. Mitigation: send `typing_on`, a fast fallback reply, and a timeout.
8. **Data and privacy compliance:**
   - Tech Provider obligations: per-client separation, a client list, deletion.
   - LLM vendor as sub-processor: needs a written agreement and no-training terms.
   - GDPR / EU AI Act disclosure.
   - Annual Data Use Checkup and Data Protection Assessment; possible audits.
9. **History gap:** tenants expect old conversations; the API shows only 20 messages per thread. Set expectations.
10. **Rate limits on large Pages or viral comment storms:** BUC limits per Page and Send API throttling per thread. Mitigation: per-Page queues and backoff on `X-Business-Use-Case-Usage`.
11. **Doc instability:** URLs have moved to `/documentation/business-messaging/...` and some deprecation dates conflict (FAQ vs changelog). Re-verify items marked **[A]** in a sandbox before committing to features: liking comments, live-comment webhooks, attachment size, utility pricing, private replies on ads.

---

## Sources

Official Meta (developers.facebook.com), fetched 2026-12-10:
- Messenger Platform overview: https://developers.facebook.com/docs/messenger-platform/overview
- Policy & Usage Guidelines: https://developers.facebook.com/documentation/business-messaging/messenger-platform/policy.md (also /docs/messenger-platform/policy/policy-overview)
- Send Messages: https://developers.facebook.com/docs/messenger-platform/send-messages
- Messenger changelog (latest v27.0; 2025–2026 entries): https://developers.facebook.com/docs/messenger-platform/changelog
- Marketing Messages FAQ (tag and Recurring Notification deprecation, eligibility): https://developers.facebook.com/documentation/business-messaging/messenger-platform/marketing-messages-on-messenger/faq.md
- Utility messages: https://developers.facebook.com/documentation/business-messaging/messenger-platform/send-messages/utility-messages.md
- Human Agent feature: https://developers.facebook.com/documentation/development/features-reference/human-agent
- Webhooks: https://developers.facebook.com/docs/messenger-platform/webhooks
- Page webhooks reference (v27.0): https://developers.facebook.com/docs/graph-api/webhooks/reference/page
- Conversation Routing: https://developers.facebook.com/documentation/business-messaging/messenger-platform/conversation-routing
- Private Replies (v27.0): https://developers.facebook.com/docs/messenger-platform/discovery/private-replies
- Legacy private_replies edge (removed after v3.2): https://developers.facebook.com/docs/graph-api/reference/v27.0/object/private_replies
- Comment reference (v27.0): https://developers.facebook.com/docs/graph-api/reference/comment
- Comments & @mentions (v27.0): https://developers.facebook.com/docs/pages-api/comments-mentions
- Conversations API: https://developers.facebook.com/docs/messenger-platform/conversations
- User Profile: https://developers.facebook.com/docs/messenger-platform/identity/user-profile
- Quick replies: https://developers.facebook.com/documentation/business-messaging/messenger-platform/send-messages/quick-replies.md
- Generic template: https://developers.facebook.com/documentation/business-messaging/messenger-platform/send-messages/template/generic.md
- FAQ: https://developers.facebook.com/documentation/business-messaging/messenger-platform/faq.md
- Rate limiting: https://developers.facebook.com/docs/graph-api/overview/rate-limiting
- Permissions reference: https://developers.facebook.com/docs/permissions
- Facebook Login for Business (v27.0): https://developers.facebook.com/docs/facebook-login/facebook-login-for-business
- Retiring Access Verification (2026-10-09): https://developers.facebook.com/blog/post/2026/10/09/retiring-access-verification-for-tech-provider-apps/
- Platform Terms (updated 2026-02-03): https://developers.facebook.com/terms/dfc_platform_terms/
- Developer Policies (updated 2026-12-01): https://developers.facebook.com/devpolicy/
- Data deletion callback: https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback

Secondary:
- WhatsApp AI-provider ban: https://techcrunch.com/2025/10/18/whatssapp-changes-its-terms-to-bar-general-purpose-chatbots-from-its-platform ; https://respond.io/blog/whatsapp-general-purpose-chatbots-ban ; https://9to5mac.com/2025/10/20/whatsapp-bans-ai-chatbots-from-using-its-business-api/
- Meta Business Agent (June 2026): https://about.fb.com/news/2026/06/meta-business-agent/
- Recurring Notifications end: https://www.socialmediatoday.com/news/metas-recurring-marketing-messages-api-will-end-this-week/811668/
