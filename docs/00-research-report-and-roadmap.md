# Ecom AI Chat: Research Report and Product Roadmap

> **Status:** Draft for founder review and approval, before Figma design starts.
> **Date:** 2026-12-10
> **Product name:** **Ecom AI Chat.** The research reports (01–10) were written under the working name "Smart AI Chat". It is the same product.
> **Inputs:** 12 research reports in `docs/research/` (index in §10). Every claim below cites its source report, e.g. `[01b §2.5]` means report 01b, section 2.5.
> **Legend used throughout:** ✅ present · ⚠️ partial, gated or unproven · ❌ absent · ❓ unknown / not verifiable. **Ess** = Essential, **Opt** = Optional.

---

## 1. Executive summary

### Market situation

- **Bangladesh f-commerce is large, informal and under-tooled.** It has 200k–250k active f-commerce entrepreneurs and 60k+ pages that sell regularly. About 55% of regular sellers are women. Most orders are cash on delivery, and the funnel is: boosted post → "price?" comment → inbox → COD order → confirmation call → courier [07 §1]. Market-size estimates disagree by about 2×, so treat them as directional [07 §1.1].
- **The local AI-chat category is about 2 months old and crowded at the low end.** AIPraktor (launched about Oct 2026) and SSFlows (code dated from 21 Oct 2026) are both very young, with no public reviews [01 §0, 02 §1]. Nabik AI, OmniConva, Jadubot and others charge ৳199–৳5,999/month or pay-per-use [07 §1.5]. Table stakes in BD are: Bangla/Banglish replies, comment-to-inbox, COD order capture, Steadfast/Pathao, voice notes and bKash/Nagad billing [07 §1.5].
- **Global tools have the channels but not the BD commerce, and they price badly.** The #1 complaint pattern across ManyChat, respond.io, Chatfuel and Wati is unpredictable layered billing [06 §4c]. **Meta's own Business Agent (June 2026, free to start) is commoditising "an AI that answers FAQs in DMs"** [03 §4, 06 §2.13].

### Most important findings

| # | Finding | Why it matters | Source |
|---|---|---|---|
| 1 | **Both direct competitors are self-serve on paper but vendor-gated in practice.** AIPraktor's Agent Desk, follow-ups and voice calls are "ask your account manager". SSFlows silently redirects coupons, automations, Instagram and comments. | A truly self-serve product with no hidden gates is a real differentiator. | [01b §0, §7.4; 02b §2.20] |
| 2 | **Neither competitor has a usable team product plus a clean, simple UI.** AIPraktor has deep RBAC but 29 nav items, mixed-language screens and paragraph-heavy copy. SSFlows has a clean Bangla UI but no team, no assignment, fixed labels and a composer that locks after 24 h. | The gap is "AIPraktor's depth with SSFlows' simplicity". | [01b §7; 02b §5] |
| 3 | **WhatsApp is now metered for AI replies.** Since 2026-10-01 every service message after 1,000 free per number per month is billed ($0.0037 in BD). BD marketing templates cost $0.0732, about 6× India. Meta bills tenants in USD by card; BDT is not supported. | Pricing, onboarding (card check) and reply formatting (fewer, longer messages) must reflect this. | [05 §3] |
| 4 | **AIPraktor's WhatsApp is unofficial (linked device via WaSenderAPI), and it admits the ban risk.** SSFlows uses the official Cloud API, with coexistence. | Official WhatsApp is a trust argument we can win on. Never ship unofficial automation. | [01 §2, 05 §8] |
| 5 | **The biggest Meta constraints are timing rules, not features.** There is no free-form AI after 24 h. `HUMAN_AGENT` (7 days) is for humans only. Messenger Marketing Messages are **not available to Bangladesh businesses**. Only 20 messages of history can be read per thread on connect. Marketing on WhatsApp Cloud API ends for new accounts on **2027-04-13**. | Several "obvious" features (re-engagement broadcasts, cart recovery days later, full history import) are infeasible or need a different design. | [03 §2, §8; 04 §5; 05 §4] |
| 6 | **Nobody in social or SMB commerce offers AI QA, explainability or fact-verification.** Intercom Fin and Zendesk have simulations and auto-QA, but only for support. | "An AI you can test and trust" is open ground. It also answers the #4 global pain ("inconsistent AI"). | [06 §4b, §4d] |
| 7 | **Meta App Review, Business Verification and Tech Provider onboarding are the critical path.** They gate every external tenant. Plan 2–6 weeks, with rejection risk. | This must start in week 1, in parallel with design. | [03 §1, 04 §1, 05 §1.2] |

### Recommended positioning

> **"The AI sales agent for Facebook, Instagram and WhatsApp sellers that closes orders in Bangla, Banglish and English: one that you can test, trust and afford."**

- **Beachhead:** Bangladesh f-commerce (Messenger, IG, comments, WhatsApp, COD, couriers).
- **Architecture and pricing:** international-ready from day 1 (USD rail, E.164 phones, non-Dhaka delivery zones, full English parity).
- **Against local tools:** official APIs, real team inbox, self-serve, AI you can test, verified facts.
- **Against global tools:** BD commerce depth, transparent pricing in BDT and USD.
- **Against Meta Business Agent:** "Meta's agent answers. Ours sells, routes, records and proves ROI across all your channels and your team" [06 §4d.11].

### Top decisions needed from the founder (detail in §8)

1. **Legal entity and payment rails.** A non-BD entity is needed for Paddle/Stripe (USD). A BD merchant account is needed for bKash/SSLCommerz. This blocks billing and Meta Business Verification.
2. **Launch sequencing.** Recommended: BD-first public launch with an international-ready product, versus a simultaneous international launch.
3. **WhatsApp in MVP.** Recommended: yes, but only via the official Cloud API with coexistence, and conditional on Tech Provider approval.
4. **MVP scope cut.** Recommended: a playbooks-based automation builder in MVP, with the visual canvas in Phase 2. Native catalog and Steadfast in MVP; Shopify/Woo in Phase 2.
5. **Pricing model.** Recommended: monthly plans with included AI replies plus never-expiring top-ups, never billed per "contact".
6. **Brand colours.** Is red the brand primary or a semantic colour? This affects the "danger" token.
7. **Pilot merchants.** We need 5–10 pilot tenants to build the Bangla/Banglish golden eval set (300–500 conversations) before choosing the LLM.

---

## 2. Research method and limitations

### 2.1 What was accessed

| Report | Method | Depth | Key limitation |
|---|---|---|---|
| 01 AIPraktor (public) | Marketing site, 164-question help centre, legal pages, OpenAPI spec, status page, Chrome store, 1 third-party GitHub note | Deep | Third-party video-caption notes are secondary; the FB page is login-walled |
| 01b AIPraktor (logged in) | Read-only walkthrough of an owner account, **৳50 free trial**, 29 screens | Deep UI coverage | **FB Page never connected; 1 test chat; no products, orders or teammates.** Most screens seen empty. Thread view not opened. Agent Desk locked by vendor. |
| 02 SSFlows (public) | Marketing site, legal pages, **public JS bundle (295 chunks, ~5,800 i18n keys)**, CSP headers | Deep (code-level) | Bundle shows a feature *exists in code*, not that it is enabled. No screenshots (browser locked). |
| 02b SSFlows (logged in) | Read-only walkthrough of a **Free plan** account, 1 page connected, 1 product, 1 owner test chat | Good | Empty states; comments, coupons, automations, Instagram, team and courier not exposed to this account |
| 03 / 04 / 05 Meta APIs | Official Meta developer docs (v27.0), changelogs, rate card xlsx (effective 2026-10-01), plus secondary press | Deep | Docs are mid-migration (`/docs` → `/documentation`); some dates conflict. Items marked [A] need sandbox tests. |
| 06 Market landscape | Vendor pricing pages and third-party roundups (many written by competitors), G2/Capterra/Trustpilot | Medium | Prices changed heavily in 2026; many figures are "reported", not verified on vendor pages |
| 07 Bangladesh market | News (e-CAB data), vendor sites, community packages, academic papers, legal summaries | Medium | Vendor figures unverified; PDPO ratification status disputed |
| 08 Figma audit | Figma MCP, read-only | Complete | **The Figma file is blank.** Nothing to reuse. |
| 09 AI engine | Official model pricing pages, benchmarks, papers | Deep | **No public benchmark compares current models on Bangla/Banglish.** Our own eval is required. |
| 10 Platform architecture | Vendor docs, engineering articles | Deep | Proposal only; cost estimates approximate |

### 2.2 What could not be verified

- **AI quality of either competitor.** No live traffic was sent, so Banglish accuracy, hallucination rate, photo matching and latency are untested [01b §3, 02b §8].
- **AIPraktor:** lead pipeline stages, fraud-score display per order, the 50-entry chat cap, MCP server visibility, whether its WhatsApp is still unofficial (the ৳1,000/mo fee was confirmed but not the connection mechanism), and the account-level AI pause [01b §4].
- **SSFlows:** whether comment automation, coupons and "My Automations" work for any client; Steadfast status sync-back; behaviour at plan limit; Business plan price [02b §3].
- **Meta [A] items:** liking comments via API, live-video comment webhooks, private replies on ad comments, Messenger utility-template pricing and regions, attachment size limit [03 §11].
- **Market:** Banglish model quality, bKash Subscription (auto-debit) eligibility for SaaS merchants, BDCourier API terms, PDPO status, VAT treatment of a foreign SaaS seller [07 open questions].

### 2.3 Conflicting sources (and how this document resolves them)

| Topic | Conflict | Resolution used here |
|---|---|---|
| WhatsApp service-message pricing | 07 §3.5 says AI replies inside 24 h are free. 05 §3.2 says they are billed since 2026-10-01 after 1,000/number/month. | **Use 05.** It is sourced from Meta's official rate card. 07 relied on older third-party tables. |
| Access Verification for Tech Providers | 03 §1 says Meta **retired** it on 2026-10-09. 05 §1.2 lists it as needed to raise the WA onboarding cap from 10 to 200 accounts/week. | **Unresolved.** It may still apply to WhatsApp onboarding caps. Verify with Meta during onboarding (Open question Q6). |
| Meta webhook failure behaviour | 03 §3: Messenger disables webhooks and unsubscribes the Page after **1 h** of failures. 04 §5: IG retries for **36 h**. 05 §6: WA retries for **7 days**. | Treat these as per-channel. Design for the strictest (1 h): HA ingest plus a periodic `subscribed_apps` check with auto-resubscribe. |
| IG Send API rate | The same Meta page lists 100/s and 300/s [04 §4]. | Design for 100/s. |
| AIPraktor dashboard language | Public: "mostly English". Logged in: about half the screens default to Bangla, each with its own toggle. | **Logged-in wins.** The real problem is inconsistency, not English. |
| AIPraktor theme | Marketing is dark (#08090A). The app defaults to light cream with a lime accent. | Logged-in wins. |
| AIPraktor couriers | Homepage says Steadfast and Pathao. Help says 6. App flags 4 of 6 as "no real parcel booked yet". | **Only Steadfast and Pathao are proven** [01b §2.17]. |
| AIPraktor account-level AI pause | Public: none. Logged in: copy mentions pausing the whole business's AI, and a "close business" tab exists but rendered empty. | Unclear. Treat as ⚠️. |
| SSFlows page approval | Copy says "usually within a few hours". Observed: about 4 minutes. | Approval exists (manual gate) but can be fast. |
| SSFlows Leads | Public: paid only. Plan modal: on Free too. | Logged-in plan modal wins (Free). |
| SSFlows Instagram / comments / coupons | Public bundle: built (IG a placeholder, comments gated). Logged in: not visible at all; routes redirect. | Treat as **not available** to customers. |
| Embedding model | 07 §4.2 recommends BGE-M3 as default. 09 §2.4 recommends launching on OpenAI `text-embedding-3-small`, then A/B against BGE-M3. | **Use 09** (no GPU ops at MVP). Switch if BGE-M3 wins by ≥5 points on our Banglish eval. |
| Reply debounce | AIPraktor default 15 s (configurable 0–15 s) [01b §2.22]. 09 §4.1 recommends 1.5–2.5 s. Meta requires an automated reply within 30 s [03 §2]. | Default about 3–5 s, tenant-configurable up to 10 s, always below the 30 s rule. |
| Bangla line height | 07 §4.4: 1.6–1.7. 08 §6: 1.5–1.6. | Use 1.6 for Bangla body text and 1.5 for English (§9.3). |
| Market size | e-CAB vs other estimates differ by about 2× [07 §1.1]. | Directional only. Do not use in investor-grade sizing without a better source. |

---

## 3. Competitor analysis

### 3.1 AIPraktor (aipraktor.com)

**Snapshot.** Bangladesh-built, Bangla-first "AI agent" plus full f-commerce back office. Sole proprietorship in Dhaka. Launched about Oct 2026. Chrome extension has 24 users. No public reviews [01 §0]. Pay-per-use prepaid BDT credit, no subscription. ৳50 / 7-day trial. Minimum top-up ৳1,000. WhatsApp ৳1,000/month per number [01b §0].

| Area | What it does (key facts) | Strengths | Weaknesses |
|---|---|---|---|
| **Dashboard & Analytics** | Overview with setup checklist, 3 KPI tiles (Conversations, Handled-by-AI %, Waiting on human), live queue, "why the AI handed over" breakdown [01b §2.2]. Analytics tabs: Results (incl. **AI spend and cost per customer**), **Ads** (per-ad attribution from the ad referral, no ad-account connection needed), Conversations, People. 8 period presets, PDF export [01b §2.8]. Personal "My Numbers" scorecard [01b §2.29]. | Cost per customer and ad attribution with no setup are rare and valuable. | No CSAT. PDF-only export. No proactive insights ("morning advice card" not found). |
| **Omnichannel** | Messenger, IG DM (only via a linked FB Page), FB/IG comments, TikTok comments only, website widget (voice call globally disabled), WhatsApp at ৳1,000/mo [01b §2.22]. **The public docs say WhatsApp is unofficial (WaSenderAPI linked device) with ban risk admitted** [01 §2]. Up to 50 businesses per login [01 §2]. | Widest channel list in BD. | **Customer memory is per channel** (one person on Messenger and WA = 2 customers) [01 §2]. Chat view limited to the last 50 entries (unverified in the app). IG needs a FB Page. WA ban risk. |
| **AI & Automation** | LLM via OpenRouter (model hidden). Vision product recognition (~৳0.79 to index each product). Voice-note STT. Bangla/English/Both with **Bhaiya/Apu honorifics**. KB accepts only `.txt/.md/.csv`. "Learn from old chats" with review step. **Agent Desk:** natural-language editing, test chat, publish with rollback, but **locked behind the account manager**. Saved replies with **free exact-match auto-answer**, mined trigger suggestions and spintax. 👍/👎 teaching with replay [01b §2.6, §2.19, §2.21]. **No flow builder** [01b §3]. | Best learning loops in the market. Zero-cost saved-reply auto-answer is clever. Strong guardrails (never invents price). | Core AI configuration is vendor-gated. Weak KB ingestion. No deterministic flow builder. Opaque model. |
| **Conversation Mgmt** | Inbox: Waiting/Unread/Open/Done, `/` search, keyboard triage (↑↓, Enter, E). Reason-coded handoff (8 reasons) routed to groups whose phones ring. Auto-return to AI (default 1 h). Chat turns red after 15 min. Notifications as a **durable task queue**. **Tickets** with SLAs and departments. Activity audit trail [01b §2.3–2.11]. | Operations-grade: handoff routing, SLA timers, durable task list. | **Replies from Meta Business Suite do not pause the AI** [01 §3]. Desktop and mobile tabs named differently. No conversation export. Collision detection not seen. |
| **Marketing & Sales Automation** | Comment rules: junk, attacks on the business, complaints, **religious-praise canned replies**, **hide phone numbers from rival sellers**, price-in-public toggle, 50 blocked words [01b §2.5]. Hot/Warm follow-ups inside 24 h, with an optional time-boxed offer. 23-hour broadcasts with live audience count. Orders: 12 status tabs, custom sub-statuses, 6 couriers (only 2 proven), handover sheets, returns, **"To chase"** list, discounts/coupons/combos, **AI negotiation discount with caps** [01b §2.7]. Inventory ERP (FIFO profit, suppliers, expenses). **Call Desk** for tele-sales. CAPI "sales reported to Meta". | Deepest BD commerce in the market. Comment moderation is genuinely local and smart. | AI creates COD orders with **no second confirmation** [01 §5]. Fixed (non-brandable) customer status messages. Shopify not supported. Follow-ups vendor-gated. |
| **Administration & Settings** | 13 areas × No access / Can see / Can do permission matrix, sensitive-action checkboxes, own-only row scoping, member expiry dates, up to 3 owners. TOTP 2FA. **Time-boxed support access with audit.** Per-request billing ledger to 3 decimals. Public REST API, 16 webhook events, MCP server, 2% partner programme [01b §2.25–2.26, 01 §6]. | Best-in-class trust and RBAC for an SMB tool. | BDT only, no VAT/TIN invoices. **At zero credit the AI stops and no notifications fire** [01 §6]. 29-item nav. Language toggles per screen. |

### 3.2 SSFlows (ssflows.com)

**Snapshot.** "AI Sales Agent for Messenger & WhatsApp", BD-only (signup requires a BD mobile number). Operated by Phulkuri Media, Kurigram. Stack: React SPA, Supabase, n8n, Google Gemini [02 §1, §5]. Plans: Free 0৳ (300 replies, 1 page, 5 products), Starter ৳999 (2,000 / 1 page / 25 products / 1 WA), Growth ৳1,999 (4,000 / 2 / 40 / 2 WA), Business on request. Top-up 0.55৳/reply, paid plans only, 3-month validity [02b §2.14].

| Area | What it does (key facts) | Strengths | Weaknesses |
|---|---|---|---|
| **Dashboard & Analytics** | **"Is my AI working?"** health card per page/channel (24 h), "starter mode" warning, onboarding ring with time estimates, sales today + 7-day chart, linked KPI tiles, **"Time running out"** (chats near the 24 h limit), "AI and you" share, best sellers [02b §2.1]. Sales report with CSV/Excel export, year/month/day drill-down [02b §2.10]. | Directly answers the "is the bot alive?" anxiety. Every tile is a filtered deep link. | Commerce-only analytics: no response time, resolution, funnel or peak hours (marketed but absent) [02b §5.9]. Long page with three stacked banners. |
| **Omnichannel** | Messenger (all plans). WhatsApp Cloud API with **coexistence** (paid plans; merchant pays Meta by own card; manual approval) [02b §2.12]. **No Instagram, no web chat, no TikTok** [02b §2.11]. Comments built but not exposed. Channels with AI switched off disappear from the inbox [02 §4.2]. | Official WhatsApp with honest "know before you start" checklist. Connection-health grid (token, webhook, approval) [02b §2.11]. | Not a true unified inbox. Manual page approval. Plan-capped pages (1/1/2/5). |
| **AI & Automation** | Gemini. Instructions (10k chars) + Business Info (20k, **text only**). "Write with AI" wizard. Preset rule chips. Business type and **"purchase word"** (order / admission / booking). Formal-Bangla toggle. Order-form builder with **bilingual labels and live Messenger preview**. **Nightly "could not answer" Teach list** [02b §2.3]. Prices, totals and delivery come from the DB, never the LLM [02 §4.3]. Automation rules exist in code but redirect for clients [02b §2.20]. | Clear separation of database facts from free text. Domain vocabulary switch. Good onboarding wizard. | No file/URL KB. No test sandbox. No versioning. "Training %" is a word-count guess (admitted) [02b §2.3]. Single LLM vendor. |
| **Conversation Mgmt** | One Chat screen + read-only Message History. Filters: needs attention, gave phone, agent on/off. Per-chat Agent switch. **Auto-pause when the page admin replies** (30 min default). 24 h banner; **composer disables after 24 h** [02b §2.13]. | Simple and readable. Auto-pause on human reply. | **No team, no assignment, no saved replies, no customer side panel, no custom tags** (only Incomplete/Complaint/Marked) [02b §2.13]. No `HUMAN_AGENT` path. i18n leak ("cmsg.role.bot"). |
| **Marketing & Sales Automation** | Leads (New/Contacted/Ordered/Won't buy). **Incomplete orders** after 3 asks [02b §2.6]. One follow-up per customer per 3 days with strict safety rules (quiet hours 22:00–08:00, not after order, not beyond 24 h) [02b §2.16]. Delivery zones by address keyword. **Per-product `m.me` ref links** for ads [02b §2.8]. Steadfast only, admin-assigned. **No broadcasts**. | Safety-first follow-up defaults are a good baseline. Ref links are a cheap attribution trick. | Single-axis variants. 500-row import. Product caps 5–80. Payments recorded only, never collected [02b §3]. |
| **Administration & Settings** | Profile, devices ("sign out other devices"), delete account (30-day recovery). Billing with usage meters, 6-month history. EPS payments [02b §2.14–2.15]. | Simple, honest billing (1 reply = 1 count). | **Password change does not ask for the old password.** No MFA in profile. No team section at all. Hidden features with no "upgrade" explanation [02b §5]. |

### 3.3 Side-by-side feature matrix

Best-in-class global vendors are from [06]. "Plan" is the phase recommended in §7.

| Capability | AIPraktor | SSFlows | Best-in-class global | Ecom AI Chat plan |
|---|---|---|---|---|
| **Channels** | | | | |
| Messenger AI replies | ✅ [01 §2] | ✅ [02b §2.11] | ManyChat, respond.io ✅ | MVP · Ess |
| Instagram DM | ⚠️ needs FB Page [01 §2] | ❌ [02b §2.11] | ManyChat ✅ | MVP · Ess (IG Login, no Page needed) |
| WhatsApp (official Cloud API) | ⚠️ unofficial per public docs; ৳1,000/mo [01 §2, 01b §2.22] | ✅ paid, coexistence, manual approval [02b §2.12] | respond.io, Wati ✅ | MVP · Ess, gated by Tech Provider approval |
| FB comment reply + private DM | ✅ rules-based [01b §2.5] | ⚠️ in code, not exposed [02b §3] | ManyChat ✅ (keyword) | MVP · Ess |
| IG comment reply + private DM | ✅ [01 §2] | ❌ | ManyChat ✅ | MVP · Ess |
| AI comment classification and moderation | ⚠️ rule set with AI classes [01b §2.5] | ❌ | NapoleonCat ✅ (standalone) | MVP basic · Phase 2 full "Comment Intelligence" |
| Website chat widget | ✅ (voice disabled) [01b §2.20] | ❌ | Tidio, Intercom ✅ | Phase 2 · Opt |
| TikTok | ⚠️ comments only | ❌ | ManyChat ✅ | Future |
| SMS fallback | ❌ "not yet" [01b §2.23] | ❌ | respond.io ✅ | Phase 2 · Opt (BD) |
| **Inbox** | | | | |
| Unified inbox across channels | ⚠️ per-channel memory [01 §2] | ⚠️ hides AI-off channels [02 §4.2] | respond.io ✅ (merge) | MVP · Ess (merge identities by phone) |
| Assignment and teams | ✅ groups and routing [01b §2.25] | ❌ [02b §2.15] | respond.io ✅ | MVP · Ess |
| Custom tags and internal notes | ⚠️ customer-level; chat labels in videos [01 §4] | ⚠️ fixed labels only [02b §2.13] | respond.io ✅ | MVP · Ess |
| Saved replies | ✅ + free auto-answer [01b §2.6] | ❌ | ManyChat ✅ | MVP · Ess |
| 24 h window handling | ⚠️ respected in follow-ups and broadcasts | ⚠️ countdown, then composer locks [02b §2.13] | ManyChat ✅ | MVP · Ess (window-aware composer, §4.8) |
| `HUMAN_AGENT` 7-day human reply | ❓ | ❌ | respond.io ✅ | MVP · Ess (needs App Review feature) |
| Auto-pause AI when a human replies elsewhere | ⚠️ Business Suite replies don't pause [01 §3] | ✅ [02 §4.3] | — | MVP · Ess (echo-based) |
| AI copilot (summary, draft reply) | ✅ paid per call [01 §4] | ❌ | Intercom ✅ | MVP handoff summary · Phase 2 drafts |
| Collision detection | ❓ | ❌ | respond.io ✅ | Phase 2 · Opt |
| Conversation export | ❌ [01 §4] | ⚠️ read-only history; customer CSV | — | Phase 2 · Opt |
| Mobile | ⚠️ PWA [01b §1] | ⚠️ PWA [02b §1] | ManyChat native app ✅ | MVP PWA · Future native Android |
| **AI** | | | | |
| KB ingestion (PDF/DOCX/URL/Q&A) | ⚠️ txt/md/csv only [01b §2.19] | ⚠️ text boxes only [02b §2.3] | respond.io ✅ | MVP · Ess |
| Learning loop (👎 teach, unanswered list) | ✅ [01b §2.3, §2.21] | ✅ nightly Teach [02b §2.3] | Fin Insights ✅ | MVP · Ess |
| Test sandbox before go-live | ⚠️ vendor-locked [01b §2.21] | ❌ | Fin Simulations ✅ | MVP sandbox · Phase 2 simulations |
| Versioned AI config with rollback | ✅ (locked) | ❌ | Fin ✅ | MVP · Ess |
| Price/stock grounded in data | ✅ [01 §3] | ✅ [02 §4.3] | — | MVP · Ess + post-generation verifier [09 §4.4] |
| Voice-note understanding | ✅ | ✅ | — | MVP · Ess (BD parity) |
| Image-to-product recognition | ✅ (~৳0.79/product index) | ✅ | Agentrixa ✅ | Phase 2 · Ess |
| Model choice / BYO key | ⚠️ BYO by agreement [01 §3] | ❌ Gemini only | Botpress ✅ | Phase 2 · Opt |
| Visual flow builder | ❌ [01b §3] | ❌ (rules hidden) [02b §2.20] | ManyChat ✅ | MVP playbooks · Phase 2 canvas |
| Continuous AI QA / auto-eval | ❌ | ❌ | Zendesk AutoQA, Fin ✅ | Phase 2 · Ess (differentiator) |
| **Commerce** | | | | |
| Native catalog with variants | ✅ 5 option axes [01 §5] | ⚠️ 1 axis, 5–80 product cap [02b §2.8] | — | MVP · Ess (multi-axis) |
| COD order capture in chat | ✅ no second confirm [01 §5] | ✅ confirms total [02 §4.5] | — | MVP · Ess (draft → button confirm) |
| Incomplete-order / "to chase" queue | ✅ [01b §2.7] | ✅ [02b §2.6] | — | MVP · Ess |
| Courier booking | ⚠️ 6 listed, 2 proven [01b §2.17] | ⚠️ Steadfast, admin-assigned [02b §2.20] | Nabik: 4 ✅ [07 §1.5] | MVP Steadfast · Phase 2 Pathao/RedX |
| Fraud / courier-success score | ✅ courier history [01 §4] | ❌ | — | MVP basic · Phase 2 composite |
| Payment links (bKash/Nagad) collected in chat | ❌ recorded only [01 §5] | ❌ recorded only [02b §3] | Chatfuel ✅ (Stripe) | Phase 2 · Ess |
| WooCommerce / Shopify sync | ⚠️ Woo only | ❌ | Wati ✅ | Phase 2 · Ess (Woo first) |
| Coupons and offers | ✅ [01b §2.7] | ⚠️ hidden [02b §2.20] | — | Phase 2 · Opt |
| Inventory / ERP | ✅ full ERP-lite [01b §2.16] | ⚠️ stock ledger | — | MVP stock only · do not build ERP |
| Follow-ups inside 24 h | ⚠️ vendor-gated [01b §2.13] | ✅ paid, single [02b §2.16] | ManyChat ✅ | MVP · Ess |
| Broadcasts / campaigns | ✅ 23 h only [01b §2.14] | ❌ | Wati ✅ (templates) | Phase 2 · Ess (WA via Marketing Messages API) |
| Lead pipeline | ✅ [01 §5] | ✅ [02b §2.7] | Kommo ✅ | MVP basic · Phase 2 custom pipelines |
| Call desk / AI calls | ✅ manual calls [01b §2.9] | ❌ | Nabik AI calls (planned) [07 §1.5] | Phase 2 call tasks · Phase 3 AI voice |
| Tickets with SLAs | ✅ [01b §2.10] | ❌ | Zendesk ✅ | Phase 3 · Opt |
| Ad / post → order attribution | ✅ ad referral [01b §2.8] | ⚠️ ref links | SentLogic ✅ | Phase 2 · Ess |
| Conversions API (sales to Meta) | ✅ [01 §2] | ❌ | — | Phase 2 · Opt |
| **Analytics** | | | | |
| AI-handled %, first response time | ✅ | ⚠️ AI share only | respond.io ✅ | MVP · Ess |
| Sales report | ✅ | ✅ | — | MVP · Ess |
| CSAT | ❌ | ❌ | Fin CX score ✅ | Phase 2 · Opt |
| Export | ⚠️ PDF only | ✅ CSV/Excel | — | MVP CSV |
| **Admin** | | | | |
| RBAC | ✅ 13×3 matrix [01b §2.25] | ❌ | respond.io ✅ | MVP system roles · Phase 2 custom roles |
| 2FA | ✅ | ⚠️ route exists, not exposed [02b §5] | — | MVP · Ess |
| Audit log | ✅ | ❌ (client) | — | MVP · Ess |
| Time-boxed support access | ✅ [01b §2.23] | ❌ | — | MVP · Opt |
| Multi-workspace / agency | ✅ up to 50 businesses | ⚠️ pages per plan | — | MVP data model · Phase 3 agency cockpit |
| BDT billing (bKash/Nagad) | ✅ prepaid [01b §2.24] | ✅ EPS [02b §2.14] | — | MVP · Ess |
| USD billing | ❌ | ❌ | All global ✅ | MVP if entity ready, else Phase 2 |
| Usage ledger and cost transparency | ✅ per request | ✅ usage chart | — | MVP · Ess (+ forecast) |
| Public API / webhooks / MCP | ✅ [01 §5] | ❌ | — | Phase 2 API+webhooks · Phase 3 MCP |
| Full Bangla UI | ⚠️ mixed per screen [01b §0] | ✅ [02b §1] | — | MVP · Ess (global toggle) |
| No vendor-gated features | ⚠️ several gated | ⚠️ manual approvals, hidden routes | — | MVP · Ess (principle) |

---

## 4. Gap analysis

### 4.1 Features in AIPraktor worth beating (not copying)

| AIPraktor feature | Our better version |
|---|---|
| Reason-coded handoff to groups that ring phones [01b §2.25] | Same reasons, plus an **AI summary and suggested reply** attached to every handoff [09 §4.5], plus an SLA timer visible in the list. |
| Free exact-match saved-reply auto-answer [01b §2.6] | Keep it, but surface it as **"zero-cost answers"** in the cost meter so owners see the savings. |
| 👎 teach with replay [01b §2.3] | Teach + replay + **the fix is added to the regression test set** automatically (§4.7). |
| Comment rules (praise, phone hiding, attacks) [01b §2.5] | Ship them as **BD and international templates** with per-post overrides, not one global rule set. |
| Agent Desk publish/rollback [01b §2.21] | Self-serve from minute one, no account manager. |
| Ad attribution without ad-account connection [01b §2.8] | Extend to **post → comment → DM → order** for organic posts too. |
| Cost per customer in analytics | Add a **forecast** ("credit runs out on the 23rd") and Meta WhatsApp fees in the same view. |

### 4.2 Features in SSFlows worth beating

| SSFlows feature | Our better version |
|---|---|
| "Is my AI working?" card [02b §2.1] | A **Channel Health Center**: token status, webhook subscription, Meta Business Agent routing conflicts [03 §4], WA quality rating and tier [05 §1.5], plus one-click fixes. |
| "Time running out" (24 h) panel | A window-aware composer that offers the **next legal action**, not a dead composer (§4.8). |
| Purchase word (order/admission/booking) | Business-type templates that also change pipeline stages and order fields. |
| Bilingual order-form preview | A live channel preview for every message (Messenger / IG / WA render differently; IG desktop doesn't render buttons [04 §2]). |
| Per-product `m.me` ref link | Per-product **m.me / ig.me / wa.me** links plus QR, feeding attribution. |
| Safe follow-up defaults (quiet hours, max 1 per 3 days) | Keep as the default policy; make it editable only within Meta-legal bounds. |

### 4.3 Features missing from both

1. **A real team inbox with a customer side panel**: orders, lifetime value, refused-delivery count, notes, custom tags.
2. **Cross-channel identity merge**: the same phone on Messenger and WhatsApp is one customer.
3. **Document and URL knowledge ingestion** (PDF, DOCX, website crawl), with a chunk viewer.
4. **A visual flow builder** (both are agent + settings only).
5. **AI QA**: pre-launch simulations, auto-eval of replies, regression tests.
6. **Payment links that actually collect** bKash/Nagad advance in chat and confirm the order by webhook.
7. **Shopify** (neither) and robust WooCommerce.
8. **USD billing and international readiness** (E.164 phones, non-Dhaka zones).
9. **CSAT and resolution metrics** with clear definitions [09 §5.5].
10. **A brand-editable customer notification set** (AIPraktor's status messages are fixed text [01b §2.17]).
11. **A `HUMAN_AGENT` path** for human replies after 24 h.

### 4.4 UX/UI weaknesses in both (to avoid)

| Weakness | AIPraktor | SSFlows | Evidence |
|---|---|---|---|
| Copy overload: paragraph explanations on every control | ✅ | ✅ | [01b §7.1, 02b §5.1] |
| Stacked banners push KPIs below the fold on mobile | ✅ (legal + PWA ≈ 25% of viewport) | ✅ (3 banners) | [01b §7.3, 02b §1] |
| Language inconsistency | ✅ per-screen toggles | ⚠️ i18n key leak | [01b §7.2, 02b §2.13] |
| Hidden or vendor-gated features | ✅ "ask your account manager" | ✅ silent redirects | [01b §7.4, 02b §5.4] |
| Duplicated or fragmented settings | ⚠️ (stock in two places) | ✅ (editor at 2 URLs, agent switch in 4 places, mixed save models) | [01b §7.5, 02b §5.2] |
| Navigation density | ✅ 29 items | ⚠️ acceptable | [01b §1] |
| No sample data or demo mode for trials | ✅ | ✅ | [01b §7.11] |

### 4.5 Technical limitations observed

| Limitation | Competitor | Implication for us |
|---|---|---|
| Unofficial WhatsApp; phone must come online every 14 days | AIPraktor [01 §2] | Official Cloud API only. Note that coexistence numbers also disconnect after ~14 days of phone inactivity [05 §2]; show this risk in the UI. |
| Single Hostinger VPS in Malaysia; backups in Ireland | AIPraktor [01 §6] | AWS Singapore with Multi-AZ is a credible "vendor risk" argument for larger merchants [10 §9.5]. |
| ~2.2 MB JS bundle; reported slow loads on filtered BD networks | SSFlows [02 §5] | Performance budget: under ~200 KB initial JS for the agent PWA [07 §6 P1.10]. |
| n8n + single LLM vendor (Gemini) | SSFlows [02 §4.3] | Multi-provider LLM gateway with fallback [09 §1.3]. |
| Manual page and WhatsApp-number approval | SSFlows [02b §2.2] | Fully automated connect with health checks. |
| AI stops silently at zero credit | AIPraktor [01 §6] | Never block inbound. At zero, switch to human-only mode and **alert loudly** [10 §8.4]. |
| Business Suite replies don't pause AI | AIPraktor [01 §3] | Use `message_echoes` with `app_id` to detect human replies anywhere [03 §4]. |

### 4.6 Missing automation opportunities (non-obvious)

1. **Order confirmation that reduces refused COD.** After a draft order, send a confirm card (Messenger buttons / WA reply buttons). No answer in X hours → a WA **utility template** (paid but cheap in BD at $0.0037 [05 §3.3]) or an SMS → then a human call task. This replaces the BD manual "confirmation call" ritual [07 §1.2].
2. **Risk-based advance payment.** If the fraud score is low, the AI asks for a delivery-charge advance via a bKash link, capped by default at the delivery charge or 10%, in line with DCOG 2021 [07 §5.2].
3. **Address-to-courier-area resolution.** Parse text or voice addresses into district/thana and map them to each courier's area IDs before booking [07 §3.1]. Today sellers do this by hand.
4. **Click-to-WhatsApp cost advisor.** Show tenants that chats from CTWA ads are **free for up to 7 days** (Free Entry Point) [05 §3.2], and recommend routing ad traffic there.
5. **WhatsApp reply batching.** Because every delivered service message is billed after 1,000/month, the formatter should prefer **one longer message over several bubbles** on WhatsApp [05 risks §1].
6. **Comment storm handling.** Queue private replies to stay inside IG's **750/hour** limit and the 7-day window [04 §4], instead of failing.
7. **Post photo → product auto-mapping** (AIPraktor does this per post [01b §2.18]) combined with ad comments, so a "price?" comment on an ad gets the right product card in the private reply.
8. **Eid/peak mode.** A one-switch mode that tightens AI autonomy, raises handoff thresholds, and adds a "high volume, replies may be slower" note. BD sellers hire temp moderators for Eid peaks [07 §1.3].
9. **Echo-learning.** Human replies in our inbox become suggested answers (SSFlows does this only for its own inbox [02b §2.3]).

### 4.7 Competitive-advantage features (our wedge)

| Feature | Why it wins | Feasibility | Phase |
|---|---|---|---|
| **Trust layer: "Facts the AI used" panel** on every AI reply, with source citations, price/stock checked by the verifier, and a "why" trace | No local or social tool explains its answers. Answers the global pain about inconsistent AI [06 §4c.4]. | High: citations and verifier are already in the AI design [09 §2.8, §4.4] | MVP |
| **Test Lab**: sandbox chat as the customer → saved test cases → auto-generated Banglish simulations from the catalog → regression runs when KB or prompt changes | Fin-level QA brought down to SMBs [06 §4d.2] | Medium | MVP sandbox; Phase 2 simulations |
| **Autonomy slider**: Draft-only → Approve-risky → Autonomous, per intent | A trust ramp for cautious BD owners; turns edits into training data [06 §4d.9] | High | MVP (2 levels) · Phase 2 per-intent |
| **Comment Intelligence**: intent and spam classification, ad comment protection, complaint escalation, per-post heatmap linked to orders | Combines moderation tools and DM sales [06 §4d.3] | High; Graph API supports hide, delete, reply, private reply [03 §5, 04 §3] | MVP basic · Phase 2 |
| **Transparent cost meter**: AI replies + Meta WA fees at cost + forecast, hard caps, no automatic upgrades | Attacks the #1 global complaint [06 §4c.1] and AIPraktor's unpredictable per-action billing [01 §11.7] | High | MVP |
| **Channel Health Center** | Merchants' #1 operational fear; Meta auto-unsubscribes Pages after 1 h of webhook failure [03 §3] | High | MVP |
| **AI-closed revenue** as the headline metric | Makes ROI visible and enables outcome pricing later [06 §4d.1, §4d.4] | Medium | MVP metric · Phase 3 outcome pricing |

### 4.8 Opportunities for a more intuitive platform

1. **Progressive navigation.** Start with about 7 items (Home, Inbox, Orders, Products, AI Agent, Automations, Settings). Unlock modules (Broadcasts, Call tasks, Tickets) when enabled. Add a ⌘K command palette [01b §8.1].
2. **One global language setting** per user (বাংলা / English), never mixed in one view. Separate tenant setting for Bangla vs Latin digits [07 §4.4].
3. **Window-aware composer.** Show a countdown. When the 24 h window closes, the composer changes to: "Reply as human (7-day tag)" · "Send approved WA template" · "Create call task" · "Send SMS". Never a dead lock [02b §6.1, 03 §2].
4. **Locked features are visible** with a plan badge and a one-line reason, never a silent redirect [02b §5.4].
5. **Consequence-first microcopy in one line, with details in a tooltip or drawer.** Keep AIPraktor's honesty but cut the length [01b §6.1, §7.1].
6. **One canonical place per setting**, with consistent autosave or a sticky save bar [02b §6.6].
7. **Demo workspace** with sample products and conversations, so trial users see a working inbox before connecting a Page.
8. **A single notification centre** for legal notices and the PWA prompt instead of stacked banners.

---

## 5. Platform constraints that shape the product

### 5.1 Feasibility matrix (condensed)

| Capability | Messenger | Instagram | WhatsApp | Notes |
|---|---|---|---|---|
| Connect many tenants | ✅ FLB + BISU tokens [03 §1] | ✅ IG Login, no Page needed [04 §1] | ✅ Embedded Signup v4/v5 [05 §1.3] | All need Advanced Access via App Review + Business Verification |
| AI reply inside 24 h | ✅ | ✅ (text ≤1,000 bytes ≈ 330 Bangla chars [09 §4.6]) | ✅ (billed after 1,000/number/month) | Reply within 30 s; disclose automation |
| AI reply after 24 h | ❌ | ❌ | ❌ (templates only) | — |
| Human reply up to 7 days | ✅ `HUMAN_AGENT` | ✅ `HUMAN_AGENT` | ❌ (templates only) | Human only, needs App Review feature |
| Comment public reply, hide, delete | ✅ | ✅ (account must be public) | n/a | Like-a-comment unverified [03 §5] |
| Private reply to comment | ✅ 1 per comment, ≤7 d | ✅ 1 per comment, ≤7 d, 750/h | n/a | Window opens only when the user replies [04 §6] |
| Marketing outside window | ⚠️ Marketing Messages API, **20 countries, not BD** [03 §2] | ❌ | ✅ templates (MM API) | BD WA marketing is $0.0732/msg |
| Utility / order updates outside window | ✅ utility templates (pricing unverified) | ❌ | ✅ utility templates ($0.0037 BD) | — |
| Carousels / quick replies | ✅ 10 cards, 13 QRs | ⚠️ not rendered on IG desktop/web | ✅ buttons (3), lists (10), product messages (MPM up to 30) | Always provide a text fallback |
| History import on connect | ⚠️ last 20 messages per thread | ⚠️ last 20 messages per thread | ✅ coexistence: 6 months of 1:1 chats, once, within 24 h | Set expectations in onboarding |
| In-chat payments | ❌ | ❌ | ❌ in BD (IN/BR/SG only) [05 §6] | Use payment links |
| Groups, personal profiles, Marketplace | ❌ | ❌ | ❌ (Groups API: OBA only, max 8) | — |
| Voice calling | ✅ Messenger Calling API (GA 2026-02-11) [03 §6] | ❌ | ✅ Calling API (not on coexistence numbers) | Phase 3 |

### 5.2 The 24-hour window (and what it rules out)

- A user message (or button tap) opens a 24 h window. Click-to-Messenger, Click-to-Direct and Click-to-WhatsApp ads extend it to up to 7 days [03 §2, 04 §2, 05 §3.2].
- After 24 h, the bot may **not** send free-form AI text on any channel. The removed Messenger tags (`CONFIRMED_EVENT_UPDATE`, `ACCOUNT_UPDATE`, `POST_PURCHASE_UPDATE`) return error 100 since 2026-04-27. Recurring Notifications are discontinued outside AU/EU/JP/KR/UK [03 §2].
- **Product rule:** every outbound send passes a `MessagingPolicy` check (standard / tag / template / deny) [10 §6.4]. The flow builder warns at design time when a delay crosses the window.

### 5.3 Private-reply rules

- **One** private reply per comment, within **7 days** of the comment (IG Live: only during the broadcast) [03 §5, 04 §3].
- The private reply does **not** open the 24 h window. The window opens only when the user replies or taps a button. So the private reply should be an opener with a button ("Show me the price"), as ManyChat does [04 §6].
- Randomise public replies to avoid spam signals (AIPraktor offers spintax [01b §2.6]).
- IG limit: 750 private replies per hour per account (posts and reels) [04 §4].
- The legacy `/{comment-id}/private_replies` edge is removed. Use `POST /{PAGE_ID}/messages` with `recipient.comment_id` [03 §5].

### 5.4 WhatsApp per-message pricing (effective 2026-10-01, USD per delivered message) [05 §3.3]

| Market | Marketing | Utility | Authentication | Service (AI/human replies) |
|---|---|---|---|---|
| **Bangladesh** | **0.0732** | **0.0037** | **0.0037** | **0.0037** (after 1,000 free per number per month) |
| India | 0.0118 | 0.0014 | 0.0014 | 0.0014 |
| Pakistan | 0.0473 | 0.015 | 0.015 | 0.015 |
| UAE | 0.0576 | 0.0157 | 0.0157 | 0.0157 |
| United Kingdom | 0.0635 | 0.022 | 0.022 | 0.022 |
| North America | 0.025 | 0.0034 | 0.0034 | 0.0034 |

- **Free:** inbound messages; up to 7 days of all categories after a Click-to-WhatsApp ad (Free Entry Point); the first 1,000 service messages per number per month [05 §3.2].
- **Who pays:** as a Tech Provider, Meta bills each tenant's card directly in USD. **There is no BDT.** Without a payment method, service messages stop after the free 1,000 [05 §3.4]. A Solution Partner credit line (Multi-Partner Solution) is the only way to resell in BDT [05 §1.1].
- **Worked BD examples:** 10,000 AI replies/month ≈ $33; one marketing blast to 10,000 users ≈ $732 [05 §3.3].
- Meta reprices quarterly with 1 month's notice. **Rates go in a config table, never in code** [05 risks §8].

### 5.5 The WhatsApp general-purpose-AI ban

- Since **2026-01-15** for everyone, the WhatsApp Business Platform bans providers whose **primary** offering is a general-purpose AI assistant (ChatGPT-style). Exceptions: Brazil, EEA, Italy, Türkiye [05 §5].
- **A business-specific sales and support bot is allowed.** The same terms **ban using WhatsApp data to train or improve any shared model**, including anonymised or aggregate data. Fine-tuning for one business's exclusive use is allowed [05 §5].
- **Product rules:** topic guardrails that decline off-topic requests [09 §4.4]; an always-available human path; no cross-tenant training; zero-retention / no-training LLM settings; block regulated verticals at signup; never market Ecom AI Chat as a general assistant [03 §7, 05 §5].
- Messenger has no equivalent rule, but Meta's Tech Provider terms ("process only on behalf of each client") effectively prohibit cross-tenant training there too [03 §7].

### 5.6 Marketing Messages API deadline

- Marketing on WhatsApp **Cloud API** is being sunset: **new Messaging accounts created on or after 2027-04-13 cannot send marketing via Cloud API; global cutoff 2027-10-13** [05 §4].
- 2027-04-13 is **about 4 months from today**, so likely around our launch. **Build WhatsApp campaigns on the Marketing Messages API from day one.** Service, utility and authentication stay on Cloud API.

### 5.7 App Review, Business Verification and the Tech Provider path

| Step | What | Notes | Source |
|---|---|---|---|
| 1 | Business Verification of our own legal entity | Legal name, documents and domain must match. **Depends on the entity decision (D1).** | [03 §1, 05 §1.2] |
| 2 | Meta app (Business type) with Facebook Login for Business, `config_id`, BISU tokens | Tokens survive admin password changes | [03 §1] |
| 3 | App Review for Advanced Access: `pages_messaging`, `pages_manage_metadata`, `pages_read_engagement`, `pages_show_list`, `business_management`, `pages_manage_engagement`, `pages_read_user_content`, Human Agent, Business Asset User Profile Access; IG `instagram_business_*`; WA `whatsapp_business_messaging`, `whatsapp_business_management` | One screencast per permission showing the end-to-end flow; English UI or captions; working test login; AI reply demo under 30 s | [03 §1, 04 §1, 05 §1.2] |
| 4 | Tech Provider status for WhatsApp | WA onboarding cap: 10 new accounts per 7 days by default; 200 after verification (Access Verification conflict, see §2.3) | [05 §1.2] |
| 5 | Ongoing | Annual Data Use Checkup, Data Protection Assessment, data deletion callback, public privacy policy URL | [03 §7] |

**Timeline:** plan 2–6 weeks for review, with possible rejection, especially for Human Agent [04 risks §1]. **This is the MVP's critical path.** We need a minimal "connect → inbox → AI reply" build by about week 6–8 to record screencasts.

### 5.8 Meta Business Agent as competitor and routing hazard

- Launched June 2026. Free to start; paid tiers coming. Over 1M businesses reportedly use it. WhatsApp bills it at $2 per 1M tokens (about 4–5¢ per message) [05 §3.1, 06 §2.13].
- **When it owns a thread, our app is put on standby and our sends fail** (Messenger error 10/2018300; IG error 100/2534037) [03 §4, 04 §5].
- **Product implication:** onboarding must detect it (`messaging_feature_status`) and guide the tenant to make Ecom AI Chat the default routing app. Positioning must avoid head-on "FAQ answering" competition (§1).

### 5.9 Product ideas that are NOT feasible (do not design for them)

| Idea | Why not | Source |
|---|---|---|
| Cold DMs / first contact by the business | The user must message, comment or click an ad first | [03 §8, 04 §5] |
| AI follow-ups or cart recovery after 24 h on Messenger/IG | No free-form automated messages after 24 h; `HUMAN_AGENT` is human-only | [03 §2, 04 §2] |
| Messenger marketing broadcasts for BD businesses | Marketing Messages API covers 20 countries; BD not included | [03 §2] |
| Recurring Notifications | Discontinued (except AU/EU/JP/KR/UK) | [03 §2] |
| Importing full Messenger/IG history on connect | Only the 20 most recent messages per thread | [03 §8, 04 §5] |
| Reading personal profiles, FB Groups chats, Marketplace messages | Not exposed | [03 §8] |
| WhatsApp groups / Status posts / broadcast lists on coexistence numbers | Not supported | [05 §7] |
| In-chat WhatsApp Pay in Bangladesh | India, Brazil and Singapore only | [05 §6] |
| Unofficial WhatsApp (QR / linked-device) automation | Violates WhatsApp ToS; permanent ban risk | [05 §8] |
| Billing Meta WhatsApp fees in BDT through us (as Tech Provider) | Meta bills tenants in USD; BDT unsupported | [05 §3.4] |
| A shared model trained on tenants' conversations | Prohibited by WhatsApp terms and Tech Provider terms | [03 §7, 05 §5] |
| General-purpose "ask me anything" assistant on WhatsApp | Banned since 2026-01-15 | [05 §5] |
| Exactly-once message sends | Meta APIs have no idempotency key; surface "unknown" states | [10 §6.5] |
| Real-time FB live-video comment webhooks | Not documented; polling needed | [03 §5] |
| Automatic FB ↔ IG identity linking by Meta | Cross-platform messaging isn't linked; merge ourselves by phone/email | [03 §8] |
| Quick replies / carousels on IG desktop | Not rendered; text fallback needed | [04 §2] |

---

## 6. Positioning, ICPs, pricing and packaging

### 6.1 Positioning

| Against | Our claim | Proof points |
|---|---|---|
| Local BD tools (AIPraktor, SSFlows, Nabik, OmniConva) | "Official, self-serve, and a real team product. The AI you can test." | Official WA; no vendor gates; team inbox; Test Lab; verified facts panel |
| Global tools (ManyChat, respond.io, Wati) | "Built for COD commerce, with prices you can predict." | Couriers, fraud score, Bangla/Banglish; never billed per contact; Meta fees at cost |
| Meta Business Agent | "Meta's agent answers. Ours sells, routes, records and proves ROI." | Orders, CRM, team routing, analytics, multi-channel |

### 6.2 Ideal customer profiles

| | **ICP 1: BD f-commerce seller** (beachhead) | **ICP 2: International SMB / e-commerce** | **ICP 3: Agencies and page managers** |
|---|---|---|---|
| Who | FB/IG page selling fashion, cosmetics, gadgets, food; 1–15 staff; COD-heavy [07 §1.4] | Shopify/Woo/IG sellers in South Asia, SEA, MENA (and diaspora); 1–20 staff | BD and regional agencies running pages for clients; managed-bot vendors (৳2,500–45,000/month) [07 §1.4] |
| Channels | Messenger + comments + WhatsApp, IG growing | IG + WhatsApp + web | All |
| Jobs to be done | Reply instantly during boosts and Eid; capture COD orders; cut fake orders; book couriers | Answer DMs 24/7; recover carts; route to the team; prove ROI | Manage many clients from one login; clone setups; report ROI to clients |
| WTP | ৳0–1,000 (mass), ৳1,000–2,500 (growing), ৳5,000–25,000+ (brands) [07 §1.4] | $15–100+/month [07 §1.5] | Reseller margin 20–30% [06 §4e.7] |
| Must-haves | Bangla UI, Banglish AI, COD, Steadfast/Pathao, bKash billing, voice notes | Card billing in USD, English parity, Shopify, templates | Multi-workspace, roles, white-label (later), client reports |
| Priority | **P0 (MVP)** | P1 (MVP-ready product, Phase 2 go-to-market) | P2 (data model in MVP, cockpit in Phase 3) |

### 6.3 What competitors charge

| Vendor | Model | Price | Source |
|---|---|---|---|
| AIPraktor | Prepaid credit, no subscription | ~৳1–2 per customer; ~৳0.05 per inbox reply observed; min top-up ৳1,000; WA ৳1,000/mo | [01 §6, 01b §2.24] |
| SSFlows | Monthly plans | ৳0 / ৳999 / ৳1,999 / custom; top-up ৳0.55/reply | [02b §2.14] |
| Nabik AI | Monthly + credits | ৳1,499 (600 credits, 5 seats) / ৳5,499 / ৳25,000+/yr | [07 §1.5] |
| OmniConva | Monthly + credits | ৳199 – ৳4,999 | [07 §1.5] |
| ManyChat | Active contacts | $14 – $139+/mo | [06 §2.1] |
| respond.io | Monthly active contacts | $79 – $279+/mo; AI agents from $159 | [06 §2.2] |
| Wati | Plan + per-message markup | $59 – $279/mo; Astra AI $99–399 extra | [06 §2.4] |
| Intercom Fin | Seats + outcomes | $0.99 per resolution | [06 §2.8] |

### 6.4 Recommended model

**Monthly plan (30-day pass) with included AI replies, plus never-expiring top-up credits.** Count **AI replies**, never contacts. Human replies, inbound messages and zero-cost saved-reply answers are unlimited and free [06 §4e.1, 07 §2.2, 09 §1.4].

Rules:
- AI is on **every** plan, including Free, with a cap. Never gate AI behind the top tier [06 §4e.5].
- Hard spending caps by default, alerts at 80% and 100%, **no automatic upgrades**, self-serve cancel, monthly plans with no annual lock-in [06 §4e.6].
- At zero credit: inbound continues, the AI switches to human-only mode, and the owner is alerted by push, email and in-app [10 §8.4].
- **Meta WhatsApp fees are paid by the tenant directly at Meta's cost** (Tech Provider model) and shown in our cost meter. We never mark them up [05 §3.4, 06 §4e.4].
- "Pro" model tier replies consume a credit multiplier (e.g., 5×) [09 §1.4].

### 6.5 Proposed packaging (provisional, to validate in pilot)

| Plan | BDT / 30 days | USD / month | AI replies incl. | Channels | Seats | Key inclusions |
|---|---|---|---|---|---|---|
| Free | ৳0 | $0 | 200 | 1 FB Page (Messenger + comments) + 1 IG | 1 | Inbox, AI agent, catalog (≤25 products), COD orders |
| Starter | ৳990 | $19 | 1,500 | 1 FB + 1 IG + 1 WA | 2 | Follow-ups, leads, Steadfast, Test Lab sandbox |
| Growth | ৳2,490 | $59 | 5,000 | 3 channel sets | 5 | All couriers, fraud score, automations, analytics, API (Phase 2) |
| Pro | ৳5,990 | $149 | 15,000 | 10 channel sets | 15 | Custom roles, multiple workspaces, priority support, BYO key |
| Agency (Phase 3) | Custom | from $249 | Pooled | Many workspaces | — | Client workspaces, reseller margin, white-label |
| Top-up credits | ~৳0.50/reply | ~$0.005/reply | Never expire | — | — | Usable on any plan (SSFlows restricts top-ups to paid plans) |

**Unit-economics check (must be validated before publishing prices):**
- Estimated AI cost on the Standard tier is **$6–10 per 1,000 conversations** (about 6 replies each), i.e. roughly **৳0.12–0.20 per reply** at an assumed ৳120/USD [09 §7.3].
- Bangla tokenization can raise this by **1.3–2×** [09 §7], i.e. up to about **৳0.40 per reply** in the worst case.
- At Growth (৳2,490 / 5,000 replies), full use costs ৳600–2,000 in AI. That margin is acceptable at typical use (most tenants don't use 100%) but thin in the worst case. **The included reply counts above are deliberately lower than 07's suggestion (2,000 / 8,000 / 25,000 [07 §6]) for this reason.** Revisit after measuring real Bangla traffic in the pilot.
- Against SSFlows (৳999 for 2,000 replies), our Starter offers fewer replies but adds IG, comments, a 2-seat team inbox and the sandbox. The value story must lead with those.
- **Outcome pricing** (pay per AI-closed order, e.g. $0.50–1.00 or 1–2% of AI-attributed GMV with a cap) is a Phase 3 experiment, once attribution is trustworthy [06 §4e.2–3].

### 6.6 Payment rails

| Rail | For | Recurring? | Phase | Source |
|---|---|---|---|---|
| **bKash Tokenized Checkout** (agreement) | BD | Saved wallet, OTP per charge | MVP (or Phase 2 if merchant approval is slow) | [07 §2.1, 10 §8.2] |
| **SSLCommerz** (or aamarPay) | BD: Nagad, Rocket, cards, net banking | No; prepaid pass + pay link | MVP | [07 §2.1] |
| **bKash Subscription** (true auto-debit) | BD | Yes | Phase 2 (apply early; eligibility unknown) | [07 §2.1] |
| **Paddle** (Merchant of Record) | International USD | Yes | MVP if a non-BD entity exists, else Phase 2 | [10 §8.2] |
| Stripe | International | Yes | Only with a US/UK/SG entity | [07 §2.1] |
| Manual bank transfer | Agencies, annual BD deals | — | MVP (admin-marked, audited) | [10 §8.2] |

VAT: BD standard rate 15%; non-resident digital service providers must register and appoint a VAT agent. **Get BD tax advice** [07 §2.3].

---

## 7. Product roadmap

### 7.1 MVP definition

> **MVP (one line):** A Bangla/English team inbox for Facebook Messenger, Instagram DM, FB/IG comments and WhatsApp, with a self-serve AI sales agent that answers from the tenant's catalog and knowledge, captures and confirms COD orders, books Steadfast, and hands off to humans, billed in BDT (and USD if the entity is ready).

**Phase timing is indicative** and assumes a small team (about 3–5 engineers plus 1 designer). It depends on team size (open question Q3) and on Meta review:
- **MVP:** months 0–4. Closed pilot from about month 3, public BD launch at month 4–5.
- **Phase 2:** months 5–8.
- **Phase 3:** months 9–14.
- **Future:** later.

**Critical path (start week 1):** entity and Business Verification → Meta app → "App Review build" (connect + inbox + AI reply) by about week 6–8 → App Review submission → Tech Provider onboarding for WhatsApp. **Everything that touches external tenants is blocked until this clears.** Pilot tenants can be added as app testers under Standard Access while review runs [03 §1].

### 7.2 Roadmap by module

#### Unified Inbox

| Item | Phase | Ess/Opt | Rationale | Dependencies |
|---|---|---|---|---|
| Channel connect: FB Page (FLB), IG (IG Login), WA (Embedded Signup + coexistence) | MVP | Ess | Core | App Review; Tech Provider for WA |
| Unified list: filters (channel, status, assignee, tag, AI/human), search, keyboard triage | MVP | Ess | Table stakes [06 §4a.5] | Webhook ingest |
| Thread view with customer side panel (orders, LTV, notes, tags, risk score) | MVP | Ess | Missing in SSFlows [02b §2.13] | CRM, Orders |
| Identity merge by phone across channels | MVP | Ess | AIPraktor keeps per-channel memory [01 §2] | CRM |
| Assignment, teams, round-robin auto-assign | MVP | Ess | SSFlows has none | Org & Team |
| AI ↔ human handoff: reason codes, take over / give back, auto-return timer, echo-based auto-pause | MVP | Ess | Market expectation [07 §6 P0.2] | `message_echoes` [03 §4] |
| Window-aware composer: countdown, HUMAN_AGENT tag, WA template, call task | MVP | Ess | Infeasibility of AI after 24 h [03 §2] | Human Agent feature approval |
| Saved replies + zero-cost exact-match auto-answer | MVP | Ess | Parity with AIPraktor, cuts AI cost | — |
| Internal notes, custom tags, @mentions | MVP | Ess | Missing in both | — |
| Comments as a first-class inbox view (reply, hide, delete, private reply) | MVP | Ess | BD funnel starts in comments [07 §1.2] | `pages_manage_engagement`, IG comments scope |
| Notifications as a durable task queue + web push (PWA) | MVP | Ess | AIPraktor's best ops idea [01b §2.4] | — |
| AI handoff summary on every escalation | MVP | Ess | Cheap and high value [09 §4.5] | AI Engine |
| Collision detection ("X is replying") | Phase 2 | Opt | Multi-agent teams | Real-time |
| AI copilot: draft reply, rewrite, translate BN↔EN | Phase 2 | Ess | Agent-assist gap in BD [07 §1.5] | AI Engine |
| SLA timers and "red after N min" | Phase 2 | Opt | Ops maturity | — |
| Conversation export (CSV/JSON) and DSAR export | Phase 2 | Ess | Missing in AIPraktor; compliance [10 §9.2] | — |
| Web chat widget | Phase 2 | Opt | International ICP | — |
| SMS fallback (Alpha SMS / SSL Wireless) | Phase 2 | Opt | BD: outside-window confirmations [07 §3.4] | SMS provider |
| Tickets with SLAs and departments | Phase 3 | Opt | Larger brands only [01b §2.10] | — |
| Native Android app | Future | Opt | PWA first [07 §6 P1.10] | — |

#### AI Engine

| Item | Phase | Ess/Opt | Rationale | Dependencies |
|---|---|---|---|---|
| LLM gateway (one primary + one fallback provider), metering per reply | MVP | Ess | Cost control, resilience [09 §1.3] | Billing |
| Persona setup: business type, purchase word, tone, Apni/Bhaiya-Apu honorifics, reply language (mirror customer / BN / EN) | MVP | Ess | BD parity [01b §2.23, 02b §2.3] | — |
| Catalog tools (`search_products`, `get_product`) and delivery-charge tool; prices only from tools | MVP | Ess | Trust [09 §3] | Catalog |
| Post-generation price/stock verifier | MVP | Ess | Differentiator; "never invents price" | — |
| Knowledge base: Q&A editor, PDF/DOCX upload, URL/sitemap crawl, retrieval test box | MVP | Ess | Both competitors weak here | pgvector |
| Voice-note transcription (Bangla) with transcript in inbox | MVP | Ess | BD parity [07 §4.3] | STT provider |
| Guardrails: off-topic decline, prompt-injection defenses, moderation, AI disclosure | MVP | Ess | WhatsApp policy [05 §5] | — |
| Escalation scoring (confidence, intent, sentiment, explicit "human" request) | MVP | Ess | [09 §4.5] | — |
| Test Lab v1: sandbox chat as customer, save as test case | MVP | Ess | AIPraktor locks it; SSFlows lacks it | — |
| Versioned AI config: draft → test → publish → rollback | MVP | Ess | Trust | — |
| Learning loop: 👍/👎 + "fix the answer", nightly unanswered list | MVP | Ess | Parity with both | — |
| "Facts the AI used" panel (citations in inbox) | MVP | Ess | Wedge | — |
| Autonomy levels: Draft-only / Autonomous (2 levels) | MVP | Opt | Trust ramp | — |
| **Bangla/Banglish golden eval set** (300–500 conversations) and model selection | MVP (pre-build) | Ess | No public benchmark exists [09 §1.2] | **Pilot merchants (Q5)** |
| Image-to-product recognition | Phase 2 | Ess | BD parity; vision models | Catalog images |
| Learn from old chats (WA coexistence history) | Phase 2 | Opt | Only WA can import 6 months [05 §2] | Coexistence |
| Test Lab v2: auto-generated simulations, regression runs, LLM-judge sampling | Phase 2 | Ess | Differentiator [06 §4d.2] | Eval infra |
| Per-intent autonomy, Pro model tier, BYO key | Phase 2 | Opt | Monetisation | Billing |
| Self-hosted BGE-M3 / reranker (if it wins the eval) | Phase 2 | Opt | Quality on Banglish [09 §2.4] | GPU node |
| Dialect support (Sylheti, Chittagonian) | Future | Opt | [07 §6 P2] | Eval data |

#### Automation Builder

| Item | Phase | Ess/Opt | Rationale | Dependencies |
|---|---|---|---|---|
| Flow engine (Postgres state + queue timers), window-aware sends | MVP | Ess | Everything else runs on it [10 §6] | MessagingPolicy |
| **Playbooks** (configurable templates, not a canvas): welcome message (with voice note), comment → public reply + private DM, keyword reply, follow-up inside 24 h (Hot/Warm, quiet hours), incomplete-order recovery, order confirmation, office hours | MVP | Ess | Covers about 80% of BD needs with low learning curve; neither competitor has a canvas | Flow engine |
| Visual canvas: triggers, conditions, actions, waits, AI step, A/B | Phase 2 | Ess | Table stakes globally [06 §4a.3]; clearest gap vs both [01b §8.4] | Flow engine |
| "Describe it" → AI-drafted flow with explanation | Phase 2 | Opt | Cuts the learning curve [06 §4d.7] | Canvas |
| Broadcasts: WA templates via **Marketing Messages API**, opt-in segments, cost estimate before send; Messenger/IG only to contacts inside the window | Phase 2 | Ess | Deadline 2027-04-13 [05 §4] | Tech Provider, templates |
| WA template manager with rejection-risk hints, quality and tier monitor | Phase 2 | Ess | [06 §4d.8] | — |
| Sequences (multi-step, stop on reply or purchase) | Phase 2 | Opt | [10 §6.1] | Canvas |
| Webhooks in/out, HTTP request node, Zapier/Make | Phase 3 | Opt | Integrations | Public API |

#### CRM

| Item | Phase | Ess/Opt | Rationale | Dependencies |
|---|---|---|---|---|
| Contacts with merged identities, custom fields, tags, notes, timeline (messages, comments, orders) | MVP | Ess | Missing in both | Inbox |
| Lead capture (phone given / product interest) + simple pipeline (New → Contacted → Ordered / Lost) | MVP | Ess | Parity [02b §2.7] | — |
| CSV import/export of contacts | MVP | Ess | Sheets is the de facto OMS [07 §3.3] | — |
| Segments (saved filters: bought before, district, refused count, VIP) | Phase 2 | Ess | Eid/Boishakh campaigns [07 §6 P1.15] | — |
| Custom pipelines and lead scoring (rule-based → ML later) | Phase 2 | Opt | [09 §6] | — |
| Call tasks (call list, outcomes, confirmation and reorder calls) | Phase 2 | Opt | BD tele-sales culture [01b §2.9] | — |
| AI voice confirmation calls in Bangla | Phase 3 | Opt | Nabik is planning it [07 §1.5] | WA/Messenger Calling API or telco |

#### E-commerce

| Item | Phase | Ess/Opt | Rationale | Dependencies |
|---|---|---|---|---|
| Native catalog: products, multi-axis variants, stock, images, CSV/XLSX import (Bangla/English headers) | MVP | Ess | Most BD sellers have no website [07 §3.3] | — |
| Order capture: AI draft → **confirm button** → order; manual orders; statuses; custom sub-statuses | MVP | Ess | Avoids AIPraktor's no-confirm risk | AI tools |
| Delivery zones (inside/outside Dhaka presets, district zones, international-ready custom zones) with address tester | MVP | Ess | Both have it; Dhaka-locking is SSFlows' weakness | — |
| Incomplete-order queue | MVP | Ess | Parity | — |
| **Steadfast** booking + status webhooks + tracking messages | MVP | Ess | Most common courier [07 §3.1] | Tenant API keys |
| Basic risk score (Steadfast fraud score + own order history) with "ask advance" rule | MVP | Opt | Fake orders are the #1 loss [07 §1.3] | Steadfast API (quota-limited) |
| Per-product m.me / ig.me / wa.me ref links + QR | MVP | Opt | Cheap attribution | — |
| Pathao, then RedX; courier adapter interface | Phase 2 | Ess | [07 §3.1] | — |
| bKash/Nagad payment links for advance or prepay, auto-confirm by webhook | Phase 2 | Ess | Neither competitor collects | Payment aggregator |
| WooCommerce sync (two-way), then Shopify app | Phase 2 | Ess | Woo ≈ 70% of BD stores [07 §3.3]; Shopify for international | — |
| Coupons, quantity and combo offers, AI-negotiation discount with caps | Phase 2 | Opt | AIPraktor parity | — |
| Composite fraud score (BDCourier + network + conversation signals) | Phase 2 | Opt | Network signal needs legal basis | Legal review (PDPO) |
| Cross-tenant fraud network (hashed phones, opt-out) | Phase 3 | Opt | Strongest moat; legal risk | Counsel, consent |
| COD reconciliation, returns, multi-courier routing, DCOG SLA timers | Phase 3 | Opt | [07 §6 P2] | — |
| Conversions API (sales to Meta), Google Sheets sync | Phase 2 | Opt | — | — |
| WhatsApp catalog / multi-product messages | Phase 3 | Opt | [05 §6] | Commerce Manager |
| Inventory ERP (suppliers, expenses, FIFO profit) | Not planned | — | AIPraktor's territory; distracts from core | — |

#### Analytics

| Item | Phase | Ess/Opt | Rationale | Dependencies |
|---|---|---|---|---|
| Home: today's conversations, AI-handled %, waiting on human, orders and revenue, **AI-closed revenue** | MVP | Ess | Headline metric | — |
| AI performance: resolution rate (strict definition [09 §5.5]), handoff reasons, first response time AI vs human, 👎 rate | MVP | Ess | — | — |
| Sales report + CSV export | MVP | Ess | Parity | — |
| Cost meter: AI replies used, credits, Meta WA fees (from webhook pricing objects), forecast | MVP | Ess | Wedge | Billing |
| Agent performance (per teammate) | Phase 2 | Opt | AIPraktor "My Numbers" | — |
| Ads / post → order attribution | Phase 2 | Ess | [01b §2.8, 06 §4d.4] | Referral data |
| Comment heatmap per post/ad (intent, sentiment) | Phase 2 | Opt | Comment Intelligence | — |
| CSAT (rating card after resolution) | Phase 2 | Opt | Neither has it | — |
| Refused-delivery analytics by district, product, ad | Phase 3 | Opt | [07 §6 P2.18] | Courier data |
| Scheduled reports (email / WhatsApp) | Phase 3 | Opt | — | — |

#### Org & Team

| Item | Phase | Ess/Opt | Rationale | Dependencies |
|---|---|---|---|---|
| Auth: email/password, Google, TOTP 2FA, session management ("sign out everywhere") | MVP | Ess | SSFlows security gaps [02b §5.7] | — |
| Org → Workspace → Members data model (multi-workspace from day 1) | MVP | Ess | Agencies later [10 §2.1] | — |
| System roles: Owner, Admin, Agent, Viewer; inbox visibility all/team/assigned | MVP | Ess | [10 §7.2] | — |
| Audit log | MVP | Ess | Trust | — |
| Billing: plans, BDT rails, usage meters, top-ups, invoices (with BIN/VAT fields) | MVP | Ess | — | Entity, payment approvals |
| USD billing via Paddle | MVP / Phase 2 | Ess | International ICP | **Non-BD entity (D1)** |
| Onboarding wizard + demo workspace + Channel Health Center | MVP | Ess | Activation | — |
| Global language setting (বাংলা / English) per user; digits preference per workspace | MVP | Ess | [01b §8.2] | — |
| Meta data-deletion and deauthorize callbacks; privacy policy; DPA | MVP | Ess | App Review requirement [03 §7] | — |
| Time-boxed support access with audit | MVP | Opt | AIPraktor's trust idea | — |
| Custom roles, enforce 2FA, member expiry | Phase 2 | Opt | — | — |
| Public API + outgoing webhooks (Standard Webhooks) | Phase 2 | Opt | Integrations [10 §10] | — |
| Agency cockpit: client workspaces, cloned templates, client reports, reseller billing | Phase 3 | Ess (for ICP 3) | [06 §4d.6] | — |
| MCP server, white-label, SSO | Future | Opt | — | — |

### 7.3 Dependency summary

| Dependency | Blocks | Mitigation |
|---|---|---|
| Legal entity decision (D1) | Business Verification, Paddle, bKash merchant | Decide in week 1 |
| Meta App Review + Business Verification | All external tenants on all Meta channels | Submit by about week 8; minimal permissions; one screencast per permission |
| Human Agent feature approval | `HUMAN_AGENT` composer action | Ship the composer without it; enable on approval |
| WhatsApp Tech Provider + onboarding cap | WhatsApp in MVP | If not approved by ~4 weeks before launch, move WA to Phase 2 item #1 |
| Pilot merchants (Q5) | Golden eval set, model choice, pricing validation | Recruit 5–10 in month 1 |
| bKash merchant / agreement approval | Tokenized renewals | Launch with SSLCommerz pay links |
| Courier API keys per tenant | Courier booking | Tenant-supplied, encrypted |

### 7.4 MVP success metrics (first 90 days after public launch; targets are proposals)

| Metric | Target | Why |
|---|---|---|
| Activation: signup → channel connected → first AI reply sent | ≥ 50% of signups within 24 h; median time ≤ 15 min | Self-serve promise |
| AI-handled share of conversations (no human message) | ≥ 60% for active tenants | Core value |
| Price/stock accuracy in AI replies (verifier + QA sample) | 100% (zero invented prices) | Trust wedge |
| Median first response time (AI) | ≤ 10 s, excluding debounce | Meta 30 s rule |
| 👎 rate on AI replies | ≤ 5% | Quality |
| Orders captured via AI per active tenant per week | Baseline in pilot, then +20% month over month | ROI story |
| Paying tenants | 50 within 90 days (BD) | Market proof |
| Free → paid conversion | ≥ 8% | Pricing fit |
| 30-day logo retention (paid) | ≥ 80% | Fit |
| AI cost per reply | ≤ ৳0.25 median | Unit economics (§6.5) |
| Webhook-to-inbox latency p95 | < 2 s [10 §9.3] | Reliability |
| Channel disconnects detected and surfaced | 100% within 1 h | Health Center promise |

---

## 8. Decisions, assumptions and open questions

### 8.1 Key decisions and assumptions log

| # | Decision / assumption | Recommendation | Basis |
|---|---|---|---|
| D1 | Legal entity | Set up a **non-BD entity** (US/UK/SG) for Paddle/Stripe and international contracts, plus a **BD entity or merchant account** for bKash/SSLCommerz. Business Verification should use whichever entity owns the Meta app. | [07 §2, 10 §13.1] |
| D2 | Launch sequencing | **BD-first** public launch; product international-ready from day 1 (English parity, USD rail, E.164, generic zones). International go-to-market in Phase 2. | §6.2 |
| D3 | WhatsApp | **Official Cloud API only**, coexistence as the default path for BD SMEs. **Never** unofficial automation. In MVP if Tech Provider approval lands in time. | [05 §2, §8] |
| D4 | Instagram connection path | **Instagram Login** (no Page needed) by default; Facebook/Unified Login later for ad features. | [04 §1] |
| D5 | Automation builder in MVP | **Playbooks** on the real flow engine in MVP; visual canvas in Phase 2. | §7.2 |
| D6 | Commerce scope | Native catalog + COD orders + Steadfast in MVP. Woo/Shopify, Pathao/RedX and payment links in Phase 2. **Do not build an inventory ERP.** | §7.2 |
| D7 | Pricing model | Monthly passes with included AI replies + never-expiring top-ups; never bill per contact; Meta fees at cost. Quotas provisional until Bangla cost is measured. | §6.4–6.5 |
| D8 | AI disclosure | **On by default and not removable** (tenant can reword). AIPraktor doesn't volunteer it; we choose compliance with Meta's recommendation and the EU AI Act direction. | [03 §2, 09 §4.7] |
| D9 | Order creation | AI creates a **draft**; only the customer's button tap (postback) confirms it. | [09 §4.2] |
| D10 | LLM | Choose the default model **after** the Bangla golden-set eval. Provisional default `gpt-6-luna` with Claude Haiku 5.5 / Gemini Flash-Lite as fallbacks. Paid tiers only; no-training settings. | [09 TL;DR] |
| D11 | Embeddings and vector store | OpenAI `text-embedding-3-small` + Postgres pgvector with forced RLS at launch; A/B BGE-M3. | [09 §2.4–2.5] |
| D12 | Stack and hosting | TypeScript monorepo (Next.js + NestJS modular monolith), Postgres + Redis/BullMQ, Centrifugo, AWS Singapore + Cloudflare. | [10 §0] |
| D13 | Data use | No cross-tenant model training. Cross-tenant fraud network only after legal review and with opt-out. | [03 §7, 05 §5, 07 §5.1] |
| D14 | Mobile | Low-bandwidth PWA in MVP; native Android later. | [07 §6 P1.10] |
| D15 | Self-serve principle | No feature requires contacting us. A paid setup service may exist as an upsell, not a gate. | [01b §8.3] |
| D16 | Bot response debounce | Default about 3–5 s, configurable up to 10 s; never above Meta's 30 s rule. | §2.3 |
| A1 | Assumption | ~৳120/USD for unit economics. | — |
| A2 | Assumption | Team of about 3–5 engineers + 1 designer for the phase timings. | — |
| A3 | Assumption | Meta review takes 2–6 weeks, with at least one rejection cycle. | [04 risks §1] |
| A4 | Assumption | Frontier small models handle common Banglish well enough; to be proven by the eval. | [07 §4.1] |

### 8.2 Open questions for the founder

| # | Question | Why it matters |
|---|---|---|
| Q1 | Which legal entity (or entities) will own the product, the Meta app and the payment accounts? Is a non-BD entity planned? | Blocks Business Verification, Paddle/Stripe and bKash (D1). |
| Q2 | Do you already have a Meta Business Portfolio that is Business-Verified, with a verified domain? | Can shorten the critical path by weeks. |
| Q3 | Team size, budget and target launch date? | Sets realistic phase lengths (A2). |
| Q4 | Confirm BD-first launch (D2), or is international revenue needed from day 1? | Changes MVP billing and go-to-market. |
| Q5 | Can you recruit 5–10 pilot merchants willing to share anonymised chat history? | Required for the Bangla golden eval set and price validation. |
| Q6 | Do we accept the Access Verification uncertainty (§2.3), or should we contact Meta partner support first? | WhatsApp onboarding cap (10 vs 200 per week). |
| Q7 | Is WhatsApp a launch-blocker for you, or can it move to Phase 2 if Meta approval is late? | MVP scope risk. |
| Q8 | Brand colours: is **red** the brand primary, with green as secondary/success? Or are red and green semantic only? Do you have exact hex values or a logo? | Red as primary conflicts with "danger" semantics (§9.3). |
| Q9 | Should we offer a paid "done-for-you" setup service (common in BD at ৳2,500–45,000 [07 §1.4])? | Revenue and onboarding model. |
| Q10 | Agencies: is ICP 3 a priority for year 1, or Phase 3 as proposed? | Data model is ready either way; the cockpit timing changes. |
| Q11 | Do you want AI voice calls (order confirmation) on the roadmap, given cost and telco complexity? | Phase 3 item; may be dropped. |
| Q12 | Pricing: approve the provisional packaging (§6.5), including a Free tier with AI? | Needed for the Billing screens in Figma. |
| Q13 | Is TikTok (comments/DMs) important for your target sellers? | Currently "Future". |
| Q14 | Should the Figma file name stay "Ecom-AI-Chat" (it already matches the product name)? | Housekeeping [08 §4]. |

---

## 9. Inputs for the Figma phase

The Figma file is **blank** (one empty page, no styles, no variables, empty linked team library) [08 §1–3]. Everything below starts from zero. Recommended file structure: Cover · Readme · Foundations · Components · Patterns · Screens (per module) · Prototypes · Archive [08 §6].

### 9.1 Required screen list per module

Each screen needs **empty, loading and error states**, a **Bangla and English** version of at least the key screens, **mobile (375)** for Inbox, Thread, Orders, Notifications and Home, and **dark mode** for key screens.

| Module | Screens (MVP unless marked) |
|---|---|
| **Auth** | Sign in · Sign up · Verify email (code) · Forgot / reset password · 2FA challenge · Accept invite |
| **Onboarding** | Business setup (name, type, purchase word, language, currency/market) · Connect channels (FB, IG, WA with coexistence path and "know before you start") · Meta Business Agent / routing conflict fix · Add products (manual / CSV / demo data) · Delivery zones · AI persona · Test your AI (sandbox) · Go live checklist · Demo workspace banner |
| **Home / Dashboard** | KPI row (conversations, AI-handled %, waiting, orders, AI-closed revenue) · Channel health card · Setup checklist · Cost meter widget · Handoff reasons · Recent orders · Waiting chats |
| **Inbox** | Conversation list (filters, saved views, bulk actions) · Thread with customer side panel · Window-aware composer (open / closing / closed states) · Handoff banner (AI / human / returning) · AI reply with "facts used" expansion · Internal note · Saved reply picker · Create order from chat · Comments view (feed, rules, private reply) · Notifications task queue |
| **AI Agent** | Persona and language · Knowledge sources list (Q&A, files, URLs, sync status) · Source detail with chunks · Retrieval test · Test Lab (sandbox chat, test cases; Phase 2: simulations, regression results) · Versions (draft / published / rollback, change log) · Unanswered questions (teach) · Guardrails and escalation settings · Autonomy level |
| **Automations** | Playbooks gallery · Playbook editor (welcome, comment→DM, follow-up, order confirmation, incomplete order, office hours) · Run log · Phase 2: flow canvas, node config drawers, broadcast composer with cost estimate, WA template manager |
| **CRM** | Contacts list (filters, tags) · Contact profile (timeline, identities, orders, notes) · Leads pipeline (board + list) · Import / export · Phase 2: segments, call tasks |
| **E-commerce** | Products list · Product editor (variants matrix, images, stock, ref links) · CSV import with preview · Orders list (status tabs) · Order detail (timeline, courier, risk score) · New order form · Incomplete orders · Delivery zones with address tester · Courier connection (Steadfast) · Phase 2: payment links, store sync (Woo/Shopify), coupons |
| **Analytics** | Overview · AI performance · Sales · Cost and usage · Phase 2: agents, attribution, comments heatmap |
| **Channels** | Channel list · Channel detail (health grid: connection, token, webhook, routing, WA quality/tier) · Reconnect flow |
| **Team** | Members · Invite · Roles (system roles in MVP; Phase 2 permission matrix) · Teams · Audit log |
| **Billing** | Plan and usage · Change plan (BDT / USD) · Top-up · Payment (bKash, SSLCommerz, Paddle) · Invoices and receipts · Meta WhatsApp cost explainer |
| **Settings** | Workspace (name, timezone, language, digits, currency) · Profile and security (2FA, sessions) · Notifications · Business info (hours, policies, payment methods) · Support access · Data and privacy (export, deletion) · Phase 2: API keys, webhooks |

### 9.2 UX patterns to adopt and to avoid

| Adopt (adapted) | From | Avoid | Seen in |
|---|---|---|---|
| Consequence-first microcopy (one line + "Learn more") | AIPraktor [01b §6.1] | Paragraph explanations on every control | Both [01b §7.1, 02b §5.1] |
| Cost shown at the point of action | AIPraktor [01b §6.2] | Hidden or vendor-gated features | Both |
| Preview before commit (sync, broadcast test-to-self, publish with rollback) | AIPraktor [01b §6.3] | Silent redirects for locked features | SSFlows [02b §5.4] |
| "Is my AI working?" health card | SSFlows [02b §2.1] | Stacked banners above KPIs on mobile | Both |
| Linked KPI tiles that open pre-filtered lists | SSFlows [02b §2.1] | Per-screen language toggles; mixed-language views | AIPraktor [01b §7.2] |
| 24 h countdown on threads | SSFlows [02b §2.13] | A composer that simply locks after 24 h | SSFlows |
| Live channel preview (phone mock) for messages and order forms | SSFlows [02b §2.3] | Two editors at two URLs; a setting in four places; mixed save models | SSFlows [02b §5.2] |
| Notifications as a durable task list | AIPraktor [01b §2.4] | Different tab names on desktop and mobile | AIPraktor [01b §1] |
| Keyboard triage in the inbox (↑↓, Enter, E, /) | AIPraktor [01b §2.3] | 29-item flat navigation | AIPraktor |
| Reason-coded handoff with auto-return timer | AIPraktor [01b §2.25] | Fake "training %" scores | SSFlows [02b §2.3] |
| Draft → test → publish → rollback for AI config | AIPraktor [01b §2.21] | Customer-facing message text that the brand can't edit | AIPraktor [01b §2.17] |
| Onboarding with time estimates per step | SSFlows [02b §2.1] | Empty trial with no sample data | Both |
| Bottom tab bar on mobile (Inbox · Orders · Home · Notifications · More) | AIPraktor [01b §1] | PWA install banner on every screen | Both |

Also design for these channel realities: IG text ≤ 1,000 bytes (about 330 Bangla characters); IG desktop does not render buttons or carousels; Messenger carousels up to 10 cards / 3 buttons; quick replies up to 13 with 20-character titles [04 §2, 09 §4.6].

### 9.3 Design-system notes

**Colour (decision Q8 pending).**
- Build two variable collections: `Primitives` (ramps 50–950 for brand red, green, neutral, amber, blue, plus channel colours for Messenger, Instagram, WhatsApp and Facebook) and `Semantic` (bg, surface, text, border, primary, success, danger, warning, info) with **Light and Dark modes** [08 §6].
- **Red/green tokens:** if red is the brand primary, define `danger` as a clearly different hue (e.g., an orange-red) and always pair it with an icon and label. Otherwise users can't tell "primary action" from "destructive". If green is primary, it collides with `success` and WhatsApp green in the same way; give channel badges their own tokens.
- Red and green together are the most common colour-blindness confusion pair. **Never use red vs green alone to show state** (e.g., AI on/off, delivered/returned). Always add an icon, label or shape.
- Check WCAG AA contrast (4.5:1 for body text) for both modes, especially red on dark surfaces.

**Typography.**
- **Bangla:** **Hind Siliguri** (400 / 500 / 600 / 700) for all Bangla UI text [08 §6, 07 §4.4].
- **English:** recommended **Inter** (variable, with tabular figures for prices, tables and KPIs; strong at small sizes; good x-height match with Hind Siliguri). Alternative if Inter feels too generic: **Plus Jakarta Sans**.
- Line height: Bangla body ≈ **1.6**, English ≈ **1.5**. Consider Bangla body one step larger (e.g., 15/24 vs English 14/20) because conjuncts need room.
- **Never apply letter-spacing or text-transform (uppercase) to Bangla.** Test conjuncts (ক্ষ, জ্ঞ, ন্ত্র) and ৎ in every component [07 §4.4]. Note that AIPraktor uses monospace uppercase "eyebrow" labels, which don't work for Bangla.
- Text styles: Display, H1–H4, Body L/M/S, Label, Caption, each with BN and EN variants.

**Numbers, currency and dates.**
- Workspace setting: Latin digits (default; many sellers prefer them for prices and phones) or Bangla digits ০–৯. Lakh/crore grouping for BDT (১,২৩,৪৫৬ / 1,23,456).
- Currency: "৳1,250" (drop decimals for retail). USD as "$12.50". Timezone Asia/Dhaka by default [07 §4.4].
- Phone inputs: E.164 with a BD-friendly mask (accept 01XXXXXXXXX, +880, Bangla digits).

**Layout and components.**
- Breakpoints: 1440 / 1280 desktop, 768 tablet, 375 mobile. 4-pt spacing scale [08 §6].
- Chat-specific components: message bubble (customer / AI / human agent / automation / system / internal note), AI "facts used" expander, composer with window states, channel badge, conversation list item, handoff banner, order card, product card / carousel preview, flow node (Phase 2).
- Density: a compact "pro" density for the inbox and tables, with help in tooltips and drawers [02b §6.6].
- Performance target for the agent PWA: under ~200 KB initial JS; image thumbnails; works on cheap Android over 3G [07 §6 P1.10].

---

## 10. Appendix: index of source reports

| # | File | Title / scope | Method | Date |
|---|---|---|---|---|
| 01 | `docs/research/01-aipraktor.md` | AIPraktor: public research | Public site, help centre, legal, OpenAPI, status page | 2026-12-10 |
| 01b | `docs/research/01b-aipraktor-logged-in.md` | AIPraktor: logged-in audit (29 screens, screenshots in `screens/aipraktor/`) | Read-only, ৳50 trial account, FB Page not connected | 2026-12-10 |
| 02 | `docs/research/02-ssflows.md` | SSFlows: public and JS-bundle research | Public site, legal, bundle (~5,800 i18n keys), CSP | 2026-12-10 |
| 02b | `docs/research/02b-ssflows-logged-in.md` | SSFlows: logged-in audit (screenshots in `screens/ssflows/`) | Read-only, Free plan, 1 page, 1 product | 2026-12-10 |
| 03 | `docs/research/03-meta-messenger-comments-api.md` | Messenger + FB Page comments API feasibility | Official Meta docs (v27.0) | 2026-12-10 |
| 04 | `docs/research/04-instagram-api.md` | Instagram API feasibility | Official Meta docs (v27.0), ManyChat pattern via third parties | 2026-12-10 |
| 05 | `docs/research/05-whatsapp-api.md` | WhatsApp Business Platform feasibility, pricing, AI policy | Official Meta docs, rate card effective 2026-10-01 | 2026-12-10 |
| 06 | `docs/research/06-market-landscape.md` | Wider market and competitive benchmark | Vendor pages, third-party roundups, review sites | Dec 2026 |
| 07 | `docs/research/07-bangladesh-market.md` | Bangladesh market requirements (f-commerce, payments, couriers, language, regulation) | News, vendor sites, packages, papers | 2026-12-10 |
| 08 | `docs/research/08-figma-audit.md` | Figma file audit ("Ecom-AI-Chat": blank) | Figma MCP, read-only | 2026-12-10 |
| 09 | `docs/research/09-ai-engine.md` | AI engine design (models, RAG, guardrails, cost) | Official model pricing, benchmarks, papers | 2026-12-10 |
| 10 | `docs/research/10-platform-architecture.md` | Platform architecture (stack, tenancy, ingestion, billing, security) | Vendor docs, engineering articles | 2026-12-10 |
