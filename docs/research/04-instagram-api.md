# 04 — Instagram API feasibility for Smart AI Chat

**Researched:** 2026-12-10
**Graph API version:** the latest is **v27.0**, released 2026-11-04 ([Graph API changelog][gchl]). Earlier versions: v25.0 (2026-02-18) and v26.0 (2026-07-29). Pin to v27.0 and plan an upgrade about every 2 years.
**Scope:** a multi-tenant SaaS where many businesses connect Instagram professional accounts to an AI chatbot, a unified inbox and comment automation.

> Note: Meta is moving its docs from `developers.facebook.com/docs/...` to `developers.facebook.com/documentation/...`. Some old URLs return 404. The `.md` variants of the new pages are the easiest to read.

---

## TL;DR

- **The product is feasible.** AI DM replies, a unified inbox, comment replies, hide/delete and comment-to-DM (Private Replies) are all officially supported.
- **Recommended path: Instagram API with Instagram Login** (`graph.instagram.com`, `instagram_business_*` scopes). It needs no Facebook Page and supports Business and Creator professional accounts. It covers messaging, comments, mentions, publishing and insights.
- **Production prerequisites:** Advanced Access through App Review, Business Verification, and the app in Live mode.
- **Hard constraints:**
  - The business cannot start a conversation. The user must message first, or comment/mention so we can send one Private Reply.
  - Replies must go out within the 24 h window. The `HUMAN_AGENT` tag allows 7 days, for human replies only.
  - Only the 20 most recent messages of a thread can be read through the API.
  - Group DMs and personal accounts are not supported.

---

## 1. Connection paths

Meta now documents **three** setups ([Platform overview][ovw]). The brief asked about two of them.

| | **Instagram API with Instagram Login** ("Business Login for Instagram") | **Instagram API with Facebook Login** (via linked Page) | **Instagram API with Unified Login** (new, "recommended for new integrations") |
|---|---|---|---|
| Host | `graph.instagram.com` | `graph.facebook.com` | `graph.facebook.com` |
| Token | Instagram User token. Short-lived token lasts 1 h; long-lived token lasts 60 d and can be refreshed once it is ≥24 h old ([Business Login][bl]) | FB User token or Page token | Business Integration System User token |
| Facebook Page required | **No** | **Yes**, the IG account must be linked to a Page | No, but a **business portfolio** is required |
| Account types | Professional accounts (Business **or** Creator) | Professional accounts (Business or Creator) linked to a Page. Creator accounts must call the Conversations API once before webhooks flow ([IG Messaging overview][igmo]) | Professional accounts |
| Scopes | `instagram_business_basic`, `instagram_business_manage_messages`, `instagram_business_manage_comments`, `instagram_business_content_publish` (+ Human Agent feature) | `instagram_basic`, `instagram_manage_messages`, `instagram_manage_comments`, `instagram_manage_insights`, `instagram_content_publish`, `pages_show_list`, `pages_read_engagement`, `pages_manage_metadata`, `business_management` (+ Human Agent, Instagram Public Content Access) | `instagram_*` family + FB Login for Business permissions |
| Messaging | Yes, via the native IG endpoint `/<IG_ID>/messages` | Yes, via the Messenger Platform ("Instagram Messaging API") | Yes |
| Comments / mentions | Yes. Mentions arrive inside the `comments` webhook | Yes, with a separate `mentions` field | Yes |
| Hashtag search, product tagging, partnership ads, `story_insights` | No | Yes | Yes |
| `ordered_comments` / `collaborative_media_comments` | No | Yes | Yes |

**2024–2026 changes** ([IG Platform changelog][ichl]):
- **2024-07-23:** Instagram API with Instagram Login launched. No Page is needed, and messaging no longer goes through the Messenger API.
- **Scope rename:** new `instagram_business_*` scopes were introduced on 2024-09-17. The old `business_basic`, `business_manage_messages`, etc. **stopped working on 2025-01-27**.
- **2024-12-04:** the Instagram Basic Display API was deprecated, and all calls now return errors. It was only ever for personal accounts and had no messaging, so it does not matter for us.
- **2025-01-21:** the legacy Instagram v1.0 endpoints were deprecated.
- **2025-06-14:** `force_reauth` was added to Business Login.
- **2026-02-06:** `enable_fb_login` (default `true`) was added. It controls whether the Facebook Login option appears on the Instagram login page.
- **Messaging additions:**
  - Sender actions (typing, mark_seen) on 2025-09-23.
  - `message_edit` webhook on 2025-09-10.
  - PDF attachments on 2025-12-19.
  - Attachment IDs in the Send API on 2026-03-13.
  - Multi-image send became generally available on 2026-05-06.
- **Handover Protocol for Instagram has been retired.** All businesses were migrated to **Conversation Routing** ([Conversation routing][route]).

**Access levels, App Review and Business Verification** ([overview][ovw], [webhook setup][whs], [App Review for apps serving other businesses][ar]):
- **Standard Access** covers only accounts that you own or manage and that have a role on the app. That is enough for development.
- **Advanced Access** is required to serve other businesses' accounts. It requires **App Review** and **Business Verification**.
- The app must be **Live (published)** to receive webhooks for app users.
- App Review for messaging asks for:
  - a screencast of the setup and test flow;
  - a web login URL plus step-by-step instructions;
  - an explanation of the custom inbox (read, reply, delete), or how automation escalates to a human;
  - a demo of an automated reply within **30 seconds**.
- **Human Agent** is a separate, optional feature request. Request it only if the app has a custom inbox for human escalations.

**Recommendation:**
- Default onboarding should use **Instagram Login**. It has the least friction: no Page and no Business Manager.
- Keep Unified Login or Facebook Login on the roadmap for customers who need ad features, `story_insights`, or Meta Business Suite routing.
- The tenant must also enable **Settings → Messages and story replies → Message controls → Connected tools → Allow access to messages**. Without it, API messaging fails ([IG Messaging get-started][igms]).

---

## 2. DM messaging

Sources: [Messaging API (IG Login)][msg], [Policy][pol], [Quick replies][qr], [Generic template][gt], [Ice breakers][ib], [Persistent menu][pm], [Story mention][sm].

- **Window:**
  - The user must message first. After that, the business has a **24 h** standard window.
  - The window extends to **7 days** when the user's first message follows a Click-to-Direct ad.
  - Each user message or button tap resets the window.
- **HUMAN_AGENT tag:** gives a **7 days** window after the user's message.
  - Only for manual human replies (e.g. the business was closed over the weekend). Never for automated or promotional sends.
  - Requires the approved "Human Agent" feature. Without it, sends fail with "Unsupported message tag".
  - One-time notifications, news messaging and Sponsored Messages are **not** available for IG.
- **Content types:**
  - **Text:** UTF-8, ≤1000 bytes.
  - **Images:** PNG/JPEG, ≤8 MB, up to 10 per message.
  - **Audio:** AAC/M4A/WAV/MP4, ≤25 MB.
  - **Video:** MP4/OGG/AVI/MOV/WebM, ≤25 MB.
  - **Files:** PDF, ≤25 MB.
  - **Stickers:** `like_heart` only.
  - **Posts:** the account's own posts (`MEDIA_SHARE`).
  - **Threaded replies:** `reply_to`.
  - **Reactions:** react/unreact via `sender_action`.
  - **Sender actions:** typing indicator and mark_seen.
- **Quick replies:** up to 13, text only, 20-character titles. Email and phone quick replies are disabled on IG. **Not shown on desktop.**
- **Generic template:**
  - Up to 10 elements, shown as a carousel. Title and subtitle are limited to 80 chars each.
  - Up to 3 buttons per element, `web_url` or `postback` only.
  - **Not shown on desktop.**
  - The Instagram Login docs do not cover the button template.
- **Ice breakers:** up to 4 questions, can be localized per locale, set via `messenger_profile`. Not shown on desktop.
- **Persistent menu:** `web_url` and `postback` buttons. About 5 items recommended. Menus cannot be set per user, and updates are not real-time.
- **Welcome Message Flows** (for ads) are supported with Instagram Login (since 2024-10-03).
- **Story replies:** arrive in the `messages` webhook with `reply_to.story` (URL and id; `link_sticker_url` was added 2025-12-12). GIF/sticker story replies are not supported.
- **Story mentions:**
  - Arrive as an attachment with `type: story_mention`, containing a CDN URL.
  - They only arrive from public accounts, or from private accounts that follow the business.
  - Do not store the media itself. Show a placeholder once the URL expires.
  - A mention opens the window, so we can reply.
- **Reactions:** user reactions arrive via `message_reactions`. The business can react to messages.
- **Message requests:**
  - Messages from non-followers land in **Requests**; messages from followers land in Primary.
  - The API does not expose which folder a message is in.
  - Replying through the app moves the thread to **General**.
  - Requests threads inactive for 30 days are not returned by the API.
  - Messages read via the API are not marked Read in the IG app until a reply is sent.
- **Bot disclosure:**
  - Disclosure is required where the law requires it (e.g. California, Germany): at conversation start, after a long gap, and when a human hands back to the bot.
  - Meta recommends disclosure everywhere.
  - Automated replies are expected **within 30 s**.

---

## 3. Comments

Sources: [Comment moderation][cm], [Private replies][pr], [Webhook fields][whf], [Webhook setup][whs].

- **Webhooks** (Instagram Login, needs `instagram_business_basic` + `instagram_business_manage_comments`):
  - `comments` and `live_comments`.
  - `mentions` (@mention of the account in a comment or caption) is **included in `comments`**. Under Facebook Login it is a separate field.
  - Comment webhooks include `original_media_id` for boosted/ad posts.
- **Webhook constraints:**
  - The account that owns the media must be **public**.
  - `live_comments` only flow during the broadcast.
  - Dynamic-ad media has no ad id.
- **Moderation endpoints:**
  - `GET /<media>/comments` and `GET /<comment>/replies`.
  - **Public reply:** `POST /<comment>/replies`.
  - **Hide/unhide:** `POST /<comment>` with `hide`.
  - **Delete:** `DELETE /<comment>`.
  - **Disable/enable comments on a media:** `POST /<media>`.
  - Collaborators can read but not moderate comments on collaborative media.
- **Private Replies (comment → DM):** `POST /<IG_ID>/messages` with `recipient: {comment_id}`.
  - **Eligible sources:** posts, reels, **stories**, **ad posts** and **Live**.
  - **Time window:** within **7 days** of the comment. For Live, only while the broadcast is running.
  - **One** private reply per comment/commenter. Follow-ups are only allowed if the user responds, and then only within 24 h of that response.
  - **Permissions (Instagram Login):** `instagram_business_basic` + `instagram_business_manage_comments`. We should also request `instagram_business_manage_messages` for the follow-up conversation.
  - **Permissions (Facebook Login):** `instagram_basic`, `instagram_manage_comments`, `pages_read_engagement`. Add `ads_management` and `ads_read` if the user has a Business Manager role on the Page.

---

## 4. Rate limits (current)

Source: [Graph API rate limiting][rl].

| API | Limit |
|---|---|
| Instagram Platform (most endpoints: comments, media, insights) | **Business Use Case:** `4800 × impressions` calls per rolling 24 h, per app–user pair. Usage is reported in the `X-Business-Use-Case-Usage` header; throttling returns error `80002`. |
| Business Discovery / Hashtag Search | Platform Rate Limit: **200 × number of app users per hour**. This is the historic "200/hour" figure; it no longer applies to the core APIs. |
| Conversations API (read inbox) | **2 calls/s per IG account** |
| Send API: text, links, reactions, stickers | **100 calls/s per account**. The same page lists 300/s for the Messenger-based IG API, which is inconsistent; design for 100/s. |
| Send API: audio/video | **10 calls/s per account** |
| Private Replies on posts/reels | **750 calls/hour per account** |
| Private Replies on Live comments | **100 calls/s per account** |

**Implication:** a viral post with more than 750 keyword comments per hour must be queued per account. The 7-day window gives slack for that. Use per-tenant token buckets.

---

## 5. Webhook setup, coexistence and what is not possible

**Webhook setup** ([setup][whs]):
- **App-level configuration:** one callback URL, a verify token, and a field list chosen in the App Dashboard.
- **Per-account subscription:**
  - Each tenant's account subscribes with `POST graph.instagram.com/<IG_ID>/subscribed_apps?subscribed_fields=messages,comments,...` using its user token.
  - Under Facebook Login, the subscription is made on the Page.
  - Fields cannot be chosen per account; every account receives all fields enabled at the app level.
- **Delivery:**
  - Batched (up to 1,000 updates), signed with `X-Hub-Signature-256` (HMAC-SHA256 with the app secret).
  - Retried for **36 h** and then dropped. Expect duplicates, so make processing idempotent.
  - HTTPS with a valid certificate is required; mTLS is available.
  - There is no historical replay. Store everything.

**Coexistence with the native IG inbox** ([Conversation routing][route], [webhook fields][whf]):
- The business can keep replying from the Instagram app or Meta Business Suite.
- To mirror replies sent from other clients into our inbox, subscribe to `message_echoes` (Instagram Login).
- Handover Protocol is retired. **Conversation Routing** sets a *default app*.
  - In zero-config mode all connected apps receive webhooks and may double-reply.
  - Pass and request thread control work; take control is blocked.
  - Apps that do not own the thread get `standby` events and must stay silent.
  - Meta Business Agent (Meta's own AI) can own threads; sends then fail with error 100/2534037.
  - The routing docs assume a Page-linked account. Their behaviour for Instagram Login–only apps is not documented; `messaging_handover` and `standby` webhooks are listed for Instagram Login.
- **Product implication:** add a "pause bot when a human replies" rule, driven by echoes, plus detection of other automation tools such as ManyChat on the same account.

**NOT possible:**

| Capability | Status |
|---|---|
| Personal (non-professional) IG accounts | Not supported. Basic Display is dead. |
| Group DMs | Not supported. Each conversation has one customer. |
| Business-initiated DM to someone who never interacted | Not allowed. The only allowed openers are a Private Reply to their comment/mention, or the user messaging first. Sponsored Messages and one-time notifications (OTN) are not available on IG. |
| Messaging outside 24 h with automation | Not allowed. `HUMAN_AGENT` (7 d) is for humans only. |
| Full history import of old threads | Limited. Threads can be listed, but message details are available only for the **20 most recent messages** per conversation. Requests older than 30 days of inactivity are hidden. |
| Reading which folder a thread is in (Primary/General/Requests) | Not exposed. |
| Quick replies, templates and ice breakers on desktop/web IG | Not rendered. |
| Comments/mentions on private accounts' media | No webhooks. |
| Moderating comments on other accounts' media / collaborator media | Not possible (read-only for collabs). |
| Hashtag search, `story_insights`, product tagging with Instagram Login | Not available. These need Facebook or Unified Login. |

---

## 6. How ManyChat implements comment-to-DM ("Comment LINK to get it")

Sources: [ManyChat comment automation blog][mc1], [ManyChat community: 7 d vs 24 h][mc2], [InstantDM FAQ][idm], [SocialPilot][sp]. ManyChat's own help pages returned 403, so these points are corroborated by third-party and community sources.

1. **Webhook:** a `comments` (or `live_comments`) webhook arrives, and the text is matched against keywords such as "LINK". The trigger can apply to a specific post, all posts, the next post, ads or Live.
2. **Public reply (optional):** a randomized public reply ("Check your DMs!") goes out via `POST /<comment>/replies`. Randomizing it avoids spam signals.
3. **Private reply:** exactly one Private Reply is sent, within 7 days. It is usually an **opening message with a button** ("Send me the link"), not the link itself.
4. **Opening the window:** the Private Reply **does not open the 24 h window**. When the user taps the button (a postback) or replies, the 24 h standard window opens.
5. **Follow-up:** ManyChat then sends the link, asks for an email, etc. "Follow to get it" gating checks follow status at this step.
6. **Window enforcement:** ManyChat blocks scheduled sends once the 24 h window has closed. Smart Delays do not reopen it.
7. **Policy:** this pattern is within policy because each step uses an officially sanctioned entry point (Private Reply → user-initiated reply → standard window). Smart AI Chat can copy it exactly.

---

## Feasibility matrix

| Feature | Feasible? | Permission (Instagram Login) | Constraints |
|---|---|---|---|
| Connect IG Business/Creator account without a FB Page | Yes | `instagram_business_basic` | Advanced Access + App Review + Business Verification; app Live; long-lived token refreshed every <60 d |
| AI auto-reply to inbound DMs | Yes | `instagram_business_manage_messages` | 24 h window; reply in under 30 s; bot disclosure; text ≤1000 bytes |
| Unified inbox (read + reply) | Yes | `instagram_business_manage_messages` | Conversations API 2 req/s/account; only 20 latest messages readable; no folder info |
| Mirror replies sent from IG app | Yes | `instagram_business_manage_messages` (`message_echoes`) | Need dedup + bot-pause logic |
| Human reply after 24 h | Partial | Human Agent feature (App Review) | ≤7 days, humans only, needs custom inbox |
| Media send (image/video/audio/PDF) | Yes | `instagram_business_manage_messages` | 8 MB images (≤10), 25 MB other; 10 req/s for audio/video |
| Quick replies / generic template / ice breakers / persistent menu | Yes | `instagram_business_manage_messages` | Mobile only; 13 QR × 20 chars; 10 cards × 3 buttons; 4 ice breakers |
| Reactions (receive/send) | Yes | `instagram_business_manage_messages` | — |
| Story replies & story mentions | Yes | `instagram_business_manage_messages` | Mentions only from public accounts or followers; don't store media; CDN URL expires |
| Comment webhooks (posts, reels, ads, live) | Yes | `instagram_business_manage_comments` | Account must be public; live only during broadcast |
| Public reply to comment | Yes | `instagram_business_manage_comments` | BUC rate limit; batch where possible |
| Hide / delete comments, disable comments | Yes | `instagram_business_manage_comments` | Not on collaborators' media |
| Comment-to-DM (Private Reply) | Yes | `instagram_business_manage_comments` (+ `_manage_messages`) | 1 per comment, ≤7 d (Live: during broadcast); 750/h/account for posts and reels; window opens only when the user responds |
| @mention in caption/comment detection | Yes | `instagram_business_manage_comments` | Arrives in the `comments` webhook |
| Outbound broadcast / cold DM | **No** | — | Only to users inside an open window |
| Personal accounts | **No** | — | Professional accounts only |
| Group DMs | **No** | — | — |
| Full historical thread import | **No / partial** | — | 20 latest messages per thread |
| Hashtag search / `story_insights` | Not with IG Login | FB/Unified Login | Hashtag search: 200 × users/h |

---

## Risks

1. **App Review and Business Verification are gating items.** Rejection is common, especially for the Human Agent feature. Plan 2–6 weeks, keep a polished screencast, and show a demo reply in under 30 s.
2. **Policy enforcement on comment-to-DM spam.** Identical public replies or aggressive sends can trigger restrictions on the tenant account or on our app. Randomize replies, respect the 750/h limit, and send one private reply only.
3. **Single-app blast radius.** All tenants share one Meta app. One abusive tenant can get the app restricted for everyone. Add per-tenant abuse controls, content policy checks and kill switches.
4. **Coexistence conflicts.** Other tools on the same account, such as ManyChat or Meta Business Agent, can double-reply or take thread control. Conversation Routing behaviour for Instagram Login–only apps is under-documented.
5. **24 h window strictness.** An AI that waits on human review risks missing the window. The `HUMAN_AGENT` tag cannot be used for automated or promotional messages.
6. **Limited history.** Onboarding cannot backfill full inbox history (only the 20 latest messages per thread). We must persist every webhook ourselves, and there is no replay after 36 h.
7. **Token lifecycle.** Instagram Login tokens expire after 60 d unless refreshed. A disconnect or password change revokes them, so we need refresh jobs and reconnect UX.
8. **Fast-moving API.** v27.0 is current, and the docs are mid-migration with conflicting statements: Send API 100 vs 300/s, and permissions for Private Replies. Schema/scope changes have hard cutoffs (e.g. 2025-01-27). Subscribe to the Instagram Platform and Messenger changelogs.
9. **Desktop rendering gaps.** Buttons, quick replies and carousels do not render on IG web. Every flow needs a text fallback.
10. **Legal.** Bot-disclosure rules (CA, DE, EU AI Act). Story media must not be stored. GDPR applies to inbox data storage.

---

[gchl]: https://developers.facebook.com/docs/graph-api/changelog
[ichl]: https://developers.facebook.com/docs/instagram-platform/changelog
[ovw]: https://developers.facebook.com/documentation/instagram-platform/overview
[bl]: https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/business-login
[msg]: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/messaging-api
[pr]: https://developers.facebook.com/docs/instagram-platform/private-replies
[cm]: https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/comment-moderation
[whf]: https://developers.facebook.com/documentation/instagram-platform/webhooks/fields
[whs]: https://developers.facebook.com/documentation/instagram-platform/webhooks/setup
[qr]: https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/messaging-api/quick-replies
[gt]: https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/messaging-api/generic-template
[ib]: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/messaging-api/ice-breakers
[pm]: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/messaging-api/persistent-menu
[sm]: https://developers.facebook.com/documentation/business-messaging/instagram-messaging/features/story-mention
[route]: https://developers.facebook.com/documentation/business-messaging/instagram-messaging/features/conversation-routing
[igmo]: https://developers.facebook.com/documentation/business-messaging/instagram-messaging/overview
[igms]: https://developers.facebook.com/documentation/business-messaging/instagram-messaging/get-started
[ar]: https://developers.facebook.com/documentation/business-messaging/instagram-messaging/app-review/apps-for-other-businesses
[pol]: https://developers.facebook.com/documentation/business-messaging/messenger-platform/policy
[rl]: https://developers.facebook.com/docs/graph-api/overview/rate-limiting
[conv]: https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/conversations-api
[ha]: https://developers.facebook.com/docs/features-reference/human-agent
[mc1]: https://manychat.com/blog/how-to-automate-your-comments-with-manychat/
[mc2]: https://community.manychat.com/general-q-a-43/how-to-send-replies-after-auto-dms-11054
[idm]: https://instantdm.com/faqs/instagram-24-hour-window.md
[sp]: https://www.socialpilot.co/strategy/instagram-comment-to-dm-automation
