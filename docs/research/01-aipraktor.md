# Competitor Research 01 — AiPraktor (aipraktor.com)

> Research date: 2026-12-10. Sources: public pages only (no login, no signup). The marketing site, the 164-question Help Center, the legal pages, the public developer docs, the OpenAPI spec, the status page, the Chrome Web Store listing and third-party mentions.
> Most site content is **Bangla-first**. Bangla quotes are translated in this doc. The EN toggle is client-side (localStorage `ct_lang`), so the server-rendered HTML is Bangla.
>
> Legend: **[C]** Confirmed (source given) · **[I]** Inferred · **[U]** Unknown, needs logged-in access

## 0. TL;DR

- **What it is:** a Bangladesh-built, Bangla-first "AI agent" (not a menu/keyword bot) for f-commerce shops and service businesses. It covers Messenger, IG DM, WhatsApp (unofficial, linked device), FB and IG comments, TikTok comments, and a website chat widget with a voice call option. On top of that it is a **full order and ops back office**: order book with 7+ stages, 6 BD couriers, inventory/FIFO profit, suppliers, expenses, a call-center "Call Desk", bookings, leads, broadcasts, follow-ups, a public REST API, webhooks and an MCP server.
- **Pricing model:** **no monthly fee**. Prepaid BDT AI credit, pay-per-AI-action, marketed as "৳1–2 per customer handled end-to-end". The free trial is ৳50 credit for 7 days with no card. WhatsApp costs extra (a 30-day fee; the amount is not public). Top-up is through SSLCommerz (bKash/Nagad/card/Bangla QR). The 1,000 and 2,000 BDT presets are the minimum options shown.
- **Very young:** launched around Oct 2026 (DeshiSaaS lists 21 Oct 2026). The API v1 went public on 2026-12-01. The Chrome extension has **24 users and 0 reviews**. There are **no public reviews or complaints anywhere**. It is a sole proprietorship in Jatrabari, Dhaka.
- **Biggest strengths:** depth of BD-specific e-commerce ops (couriers, COD reconciliation, courier fraud-score, handover sheets, picking lists), truly natural Bangla and Banglish, image and voice understanding, excellent human-handoff design, and radical transparency in its docs.
- **Biggest weaknesses:** WhatsApp is an unofficial API, so there is ban risk (they admit it). The dashboard is mostly English-only. There is no native mobile app (PWA only). Shopify and Daraz are not supported. No conversation export. No PDF/URL ingestion for the knowledge base. Only Bangla and English. BDT-only billing. Some features are admitted as "built but not verified in production". There is no account-level "pause all AI" button.

---

## 1. Dashboard & analytics

| Item | Status | Detail / source |
|---|---|---|
| Single web dashboard, installable as a PWA | [C] | Manifest `start_url: /dashboard/inbox`, with shortcuts for Inbox, Orders and Call Desk (`/dashboard/calls`). Help: "No Play Store/App Store app; install dashboard as app on Android/iPhone/desktop". iPhone push is "not tested by us yet". https://www.aipraktor.com/manifest.webmanifest, https://www.aipraktor.com/help |
| Dashboard modules (from homepage mock + help) | [C] | Inbox (Open/Later/Done; "Waiting"/"Needs you" sorted by longest wait), Notifications (task list that persists until handled), Leads (6-stage pipeline + list + "Today"), Orders (stage tabs, Report, Discounts, Courier, Scan, Export), Follow-ups (Hot/Warm/Cold), Broadcasts, Bookings, Knowledge base, Analytics, Team (+Groups), Products (Catalog/Stock/Sync), Inventory (Stock, Buying list, Purchases, Profit, Suppliers, Places, Expenses), Call Desk, Channels, Billing, Developers, Agent Desk, Saved replies, Comments, Customers, Website chat, Video guide, Help (AI agent). https://www.aipraktor.com/ , /help |
| Analytics content | [C] | For 7/14/30 days: messages handled, AI vs team replies, customers, conversations AI resolved alone vs needed a human, first-response time, peak hours, split by channel, handoff count, team claim speed, waiting now, lead stats, and handoff reasons (last 30 days). "These are AiPraktor's own numbers, not FB reach/followers." /help |
| Orders report | [C] | Order count/value; delivered/cancelled/returned vs the previous period; who took the order (AI / product page / website / which teammate); top products; cancel/hold reasons; per-courier delivery/return/cash-held; new vs returning customers. CSV download is owner-only. /help |
| Call Desk results | [C] | Calls, reach rate, orders within 7 days of a call, best hours, "not interested" reasons, per-caller stats, daily goals, "Team today" live panel. /help |
| Billing analytics | [C] | Per-AI-action ledger (time, purpose, customer short-code, cost in paisa), daily chart, CSV export. /help |
| Published response-time metric | [C] | Median first reply 27s across 529 first replies over 14 days (measured 29 Sep 2026). There is a deliberate ~15s debounce to merge multi-message bursts, configurable 0–15s ("Wait before answering"). /help |
| Onboarding checklist card on dashboard | [C] | "A card at the top tells what's left: products, business info, delivery charge." /help |
| Proactive "morning advice card" | [I] | Mentioned in AiPraktor's FB video captions as summarised by a third party (GitHub `ctravelzone-prog/inboxbondhu` FEATURES-VIDEOS-1-18.md). Not on the site. |
| Exact layout, charts, filters, empty states, dark/light | [U] | The marketing mocks show a dark UI (`theme-color #08090A`), but the real dashboard has not been seen. |

## 2. Channel integrations

| Channel | Status | Detail / source |
|---|---|---|
| Facebook Messenger | [C] | Official Meta API via FB Login. Text, images, voice, buttons, product cards, carousels, bill-as-image, 1–5★ rating card, track button. "Seen" and typing indicators are simulated. /help |
| Instagram DM | [C] | Requires an IG Business/Creator account linked to the FB Page, and comes along automatically when the Page is connected. **Cannot connect IG without a FB Page.** No receipt card, rating card or follow-up reminders on IG. No updates after 24h. /help |
| WhatsApp | [C] | **Unofficial**: the business's own number is linked as a device (like WhatsApp Web) by QR scan, via third-party **WaSenderAPI**. Help openly states this breaks WhatsApp rules and can get the number temporarily or permanently banned. Mitigation: it only replies to people who messaged first, with no broadcast or follow-ups on WA. The phone must come online every 14 days. Paid separately per 30 days, and the payment is manually verified. No buttons/cards/carousels; numbered lists and images are used instead. /help, /privacy |
| FB Page post comments | [C] | Public reply that addresses the commenter by name (plus a product image if the comment is about a specific product) **plus a private DM** (comment-to-DM). Auto-deletes certain spam/abuse; hides uncertain ones and notifies the owner. The Comments screen supports manual reply, hide, delete and block (block is FB only). /help |
| IG post comments | [C] | Same as FB, but the public reply has no image. /help |
| TikTok video comments | [C] | Replies to TikTok comments via Channels → Add channel → TikTok. "TikTok messages coming soon". /help, /privacy |
| Website chat widget | [C] | One-line embed (HTTPS only). Visitor gives name and mobile. Branded colour and logo. Images and voice notes, **plus a voice call where the AI talks back**. Off/Test/On switch. Per-visitor daily AI reply cap, then it goes to the team. No product cards in widget recognition results; no booking confirmations through the widget yet. /help |
| Not supported | [C] | FB Groups, WhatsApp Groups, Telegram, Daraz, email, Shopify store sync. /help |
| Multi-account | [C] | Multiple Pages per business (shared catalog and instructions, separate inboxes). **Up to 50 businesses per login** with a switcher. One credit balance across all businesses. A FB Page can belong to only one account. /help |
| Unified inbox | [C] | One inbox across channels: "3 apps, 1 agent, 1 dashboard". **Customer memory is per channel**: the same person on Messenger and on WA counts as 2 customers. The chat view shows only the last 50 entries, with no "load older" button yet. /help |
| Meta permissions requested | [C] | Pages list, messages read/send, post-24h approved updates, comments read/reply/delete, **posts create/schedule/edit/delete**, page settings, insights, user names/photos, IG messages/comments/posting. /help. [I] Broad scopes suggest future post-scheduling features. |
| "Sales reported to Meta" (Conversions API–like) | [C] | From 7 Nov 2026, confirmed Messenger orders are reported to Meta (Page, PSID, amount, currency, later delivery/cancel) so ads can optimise. On by default. /terms, /privacy |
| Ad-aware first reply (knows which ad the customer came from) | [I] | Only in third-party notes of FB video captions. |

## 3. AI chatbot & automation

| Item | Status | Detail / source |
|---|---|---|
| LLM provider | [C] | Through **OpenRouter** ("the model provider in use, e.g. OpenAI or Google"). **BYO provider account** is possible by written agreement. Per-request billing logs the model, size and price. /privacy, /terms |
| Specific model(s) | [U] | Not disclosed. [I] Likely a mix of a cheap fast model for chat and a vision model; "our caching keeps cost low, ours stays warm 24h" suggests prompt caching (Gemini/OpenAI style). |
| "Automation engine" | [C]/[I] | Privacy: "Runs each business's AI workflow… self-hosted by AiPraktor, or by the business itself". [I] Strongly suggests **n8n** (or similar) self-hosted workflows per business. |
| Vision | [C] | Product recognition from customer photos/screenshots in 3 steps: product code in the image (OCR), near-duplicate image match, and visual similarity. If unsure, it shows up to 10 closest products. "We don't publish an accuracy rate." Products must be "prepared" (embedding), which costs credit. /help |
| Voice | [C] | Voice notes are transcribed (Bangla/English) on Messenger, WA and web. Help warns that spoken phone numbers and addresses can be misheard. The website widget has a real-time voice call. /help |
| Language | [C] | Bangla, English or Both (it follows the first message's language). **Banglish understood, reply in Bangla script.** Honorifics are configurable (Sir/Ma'am or Bhaiya/Apu, with or without first name), and gender is inferred from FB data or a BD name list (male default). "Sometimes English questions get Bangla answers." /help |
| Knowledge base | [C] | On by default. Pasted text, Q&A pairs, `.txt/.md/.csv` files. **No PDF, Word, Excel or URL yet.** A "test question" box shows retrieved passages ("meaning + words", i.e. hybrid semantic + keyword search). Ingestion costs credit. /help, homepage mock |
| Catalog as grounding | [C] | Prices only from the catalog. It never invents price, discount, stock, delivery date or policy. If a price is missing, it hands off to a human. /help |
| Custom instructions / "Agent Desk" | [C] | Natural-language editing by chatting with a meta-agent ("make delivery charge 80"). It shows the current value, drafts the change, runs a test chat rendered as the customer's phone, and goes live only on "publish". One-click undo/version rollback. Platform rules cannot be edited. Changes are permissioned by group. *Agent Desk activation is done by AiPraktor staff*, not self-serve. /help, homepage |
| Teach from inbox (RLHF-lite) | [C] | 👍/👎 on every AI reply. 👎 opens a box where you type or speak the correct answer. The agent patches instructions or the KB, replays the customer's question to show the new answer, and Undo is available. It is logged per teammate. /help |
| Saved replies with auto-answer (zero-cost rules) | [C] | Exact-match triggers (normalised for punctuation, emoji, digits and greetings like "bhai/apu"). Keyword AND rules ("delivery + charge"). Suggested trigger lines are mined from real chats, there is a "would have answered N in last 14 days" preview, and conflict warnings. Can send text with variables, images, voice and product cards/carousels. **No AI credit used**, and it works even when credit is zero. Also "Suggest the fitting reply" and "Adapt with AI" helpers. /help |
| Workflows / visual flow builder | [U]/[I] | No visual flow builder is marketed. Automation is rule/agent based. [I] Workflows live in the hidden "automation engine". |
| Human handoff | [C] | The AI decides and records a reason from a fixed list (discount request, complaint, refund, asked for human, out of scope, angry, ready to buy, other). The team is notified (web push, PWA badge, Chrome extension, sound). One-tap Claim, a wait timer, and a configurable auto-return to AI (default 1h; 30m/1h/6h/24h/permanent). Takeover by sending "." from the Messenger/WA inbox (visible to customer). Replies from Meta Business Suite are logged but **do not pause the AI**. No email/SMS/WA alert for handoffs. /help, homepage |
| AI disclosure | [C] | The AI does not volunteer that it is an AI on Messenger/IG/WA and says "we" as the team. If asked, it admits it is the team's AI assistant. The widget states it is AI. /help |
| Guardrails | [C] | No payments taken in chat, never asks for card/OTP, no promises of outcomes (visa, cure), no diagnoses, no unilateral discounts or haggling, no changes after an order is approved. /help |
| FAQ handling | [C] | Via the KB, saved replies and business-info fields (hours, address, delivery, returns). |
| Spam/troll handling, word block, per-post AI notes | [I] | From third-party summaries of FB video captions only. |

## 4. Conversation management

| Item | Status | Detail / source |
|---|---|---|
| Status buckets | [C] | Open / Later / Done, shared by the whole team. Done returns to Open on a new message. Mode = `ai` or `human` with `human_until` (API). /help, /developers/reference/conversations |
| Assignment | [C]/[I] | Orders and leads can be assigned to teammates [C]. "Assign chat to a teammate" via the Help agent [C]. Explicit chat-assignment UI [U]. The homepage mock shows teammate scope "Assigned chats" [C]. |
| Notes & tags | [C] (customer-level) | The customer record (keyed by phone) has team notes and tags, invisible to the customer. Orders have internal notes. Chat-level notes/labels [U]. Video caption mentions "assign/label/review chats" [I]. |
| AI copilot side panel | [C] | Summary, ask anything about the customer, draft the next reply (human sends), extract lead. Also in the Chrome extension inside Meta Business Suite. Costs credit. /help |
| Customer timeline | [C] | Messages, images with "What the AI saw", voice with "Show text", comments, and order/booking events in one timeline. /homepage, /help |
| Customer 360 / risk | [C] | Per-phone record across all order sources, plus **courier success/return history** pulled from Pathao, Paperfly, CarryBee and Steadfast. A free public tool, /courier-check (5 checks/day), gives a success % (80%+ ship, 50–79% call first, <50% take advance). Duplicate open order on the same phone is flagged. |
| Team presence | [C] | "Off duty" toggle. Notifications are routed by handoff reason to specific groups. |
| Conversation export | [C] Not available | "Conversation history cannot be downloaded." /help |
| SLA timers, CSAT, canned macros per teammate, collision detection | [U] | |

## 5. Marketing / sales automation & e-commerce

| Item | Status | Detail / source |
|---|---|---|
| Comment auto-reply + comment-to-DM | [C] | See §2. |
| Lead capture | [C] | Auto-lead when a customer asks about a specific product or price, wants to order, or gives a phone number. Merged into one open lead. 6-stage pipeline, "Today" call list, assign, CSV/Excel export. Off by default for product businesses. /help |
| Follow-ups | [C] | Default on. AI classifies silent customers as Cold (nothing sent), Warm (1 reminder) or Hot (2). Sent only inside Meta's 24h window and **Messenger only**. Skipped if handed to a human or already ordered. /help |
| Broadcasts | [C] | Only to people who messaged in the **last 23h** (Meta-compliant). Must test on own chat first. Not on WA or web. No imported lists. /help |
| Product recommendations | [C] | Asks a clarifying category question first, then shows up to 10 products as a carousel. Mentions one upsell offer before the order. Stops pushing alternatives once the customer chooses. /help |
| Offers | [C] | Special offers list; quantity offers ("2 for ৳X + free delivery"); combo offers; coupons (best single discount applies, no stacking). Coupon types (%, fixed, free delivery, expiry/min/usage) per video captions [I]. |
| Order taking | [C] | AI collects name, phone and full address in one message and creates a **COD order directly (no second confirm)**, status Pending, then sends the product card, bill image, order page link and rating request. Customer can edit or cancel while Pending. /help |
| Order pipeline | [C] | Pending → On Hold (reasons + follow-up date) → Approved → Processing (optional) → Ready to Ship → In-Transit → Delivered (Payment Due / Collected, Partial) / Flagged (Pending Returned, Returned, Damaged) / Cancelled (reasons). Orders can never be deleted. Full history. Bulk actions. Invoice print with QR. Picking list. Scan screen. Courier handover sheet. "Export and hand off" to an external OMS. /help |
| Couriers | [C] | Steadfast, Pathao, RedX, Paperfly, CarryBee, eCourier (merchant's own credentials). A human books the courier, never the AI. Courier webhooks auto-advance the status. Weight-based booking. COD collection tracking. Delivery zones (inside/outside Dhaka + custom zones). /help |
| Post-purchase | [C] | Status updates in chat (using Meta-approved templates after 24h for courier updates), 1–5★ rating, review request 1 day after delivery with the merchant's review link. /help |
| Inventory & accounting | [C] | Stock per location, FIFO cost/profit, buying list (backorders), suppliers with dues, expenses, shelf count with barcode scanner, Excel export. /help |
| Payments | [C] | No payment gateway for end customers. bKash/Nagad advance is recorded manually by the team with the TrxID. The AI never confirms receipt. /help |
| E-commerce integrations | [C] | **WooCommerce only** (keys + "Sync now", webhook orders). Shopify/any site: AI can scrape a product page URL or a public FB post to add a product. CSV/XLSX import with variants (up to 5 options, per-option SKU, images, price deltas) and Google Drive image links. ~5,900-SKU catalog is the largest run. No Shopify/Daraz/Google Sheets sync. /help |
| Public API / webhooks / MCP | [C] | REST v1 (orders, products incl. batch 100, inventory, customers, conversations mode, leads, bookings, webhooks, events). Bearer `ak_live_`/`ak_test_` keys, read-only or read-write, IP allowlist, test mode, idempotency, 300 req/min, signed webhooks retried up to 8 times over ~1 day, **MCP server** (`/api/mcp`, 29 tools), and `llms.txt`/`llms-full.txt` with "Copy for AI" buttons. Laravel recipe. API is free. https://www.aipraktor.com/developers, https://www.aipraktor.com/api/v1/openapi.json |
| Call Desk (outbound tele-sales) | [C] | Auto call queue of non-buyers with phone numbers, order-confirmation calls, reorder calls, call outcomes, retry rules, "missed call" auto message, DND, per-caller anti-abuse limits, BD and India time zones. Calls are placed from the caller's own phone (no VoIP, no recording). Screen is English only. /help |
| Service businesses / bookings | [C] | Receptionist mode: custom intake questions, booking request, team confirms in one tap (optional auto-confirm), no calendar or availability engine, advance TrxID capture, reminders the day before and a few hours before. /help |

## 6. Admin (team, roles, billing, plans, limits)

| Item | Status | Detail / source |
|---|---|---|
| Roles | [C] | Owner ("client admin") sees everything. Teammates see the whole business or only selected Pages. **Groups** grant permissions (examples named: Manager, Accounts, Orders and delivery, Call team, Reports, Billing, "Export data to a file"). Invite by email. **Unlimited teammates.** /help, homepage |
| Security | [C] | TOTP 2FA, scrypt password hashes, lockout, login logs kept 400 days, auto-logout after 30 days of inactivity, "log out all devices". **Support access is off by default**: staff must request it, the owner grants 24h/7d/until revoked, every access is logged and visible, and there is a 1h emergency override with notification. AES-256-GCM encryption of connection keys. Nightly encrypted backups to AWS Ireland (14 nightly + 8 weekly copies). https://www.aipraktor.com/security |
| Plans | [C] | **None.** No subscription or tiers. Pay-as-you-go prepaid credit. /terms §8 |
| Currency | [C] | **BDT only** (৳). Refund policy says "in Bangladeshi Taka". /refund-policy |
| Prices | [C]/[U] | "৳1–2 average per customer end-to-end, incl. our service". Per-reply price varies by tokens, images, voice and KB lookups, shown in paisa per action [C]. Recharge presets ৳1,000 / ৳2,000 or more [C]. **No service charge**: a ৳1,000 recharge gives ৳1,000 credit [C]. WhatsApp 30-day fee amount [U]. Paid "setup service" price varies and is quoted by phone [C/U]. Exact per-token markup [U]. |
| Free trial | [C] | ৳50 credit, 7 days from Page connect, no card. Once per account and per FB Page. |
| Payment rails | [C] | SSLCommerz (bKash, Nagad, card, net banking, Bangla QR). Manual bKash/Nagad/bank transfer with TrxID matching. |
| Low-balance handling | [C] | Configurable threshold, email to all logins plus a dashboard banner. At zero the AI stops on all channels, messages are still stored but **no notifications fire**, and it auto-resumes on recharge. |
| Credit expiry / refunds | [C] | Credit never expires. Non-refundable except for double-charge or failure cases. Request within 30 days, reply in 3 working days, refund in 7–10 days. Setup fee refundable until satisfied or 14 days after completion. |
| Limits | [C] | 50 businesses per login. No product cap by default (admin-imposed cap possible, with an "Ask for higher limit" button). Chat view shows the last 50 entries. API 300 rpm. Web widget per-visitor daily AI cap (number [U]). Call Desk list upload up to 1,000 rows. Calls per number per day 1–10 (default 3). |
| Self-serve gaps | [C] | No "pause whole business" button, no account-close button, no WA disconnect, and Agent Desk activation is done by staff. |
| Partner program | [C] | **2% of every recharge** for life of the client. Payout monthly at ≥ ৳500 via bKash/Nagad/bank. AiPraktor does setup and support for referred clients. https://www.aipraktor.com/partners |
| Data residency | [C] | Operated from BD. App, DB (self-hosted PostgreSQL/Supabase), automation engine and mail on a **Hostinger VPS in Malaysia**. Backups on AWS Ireland. /privacy, /help |

---

## 7. Target market & positioning

- **[C] Target:** Bangladeshi Facebook/Instagram sellers (clothing, food, bags, books, home decor) and service businesses (coaching, clinics, salons, travel, study-abroad consultancy), from solo sellers to teams with several moderators. /about
- **[C] Positioning:** "Not a normal chatbot — the most advanced AI agent". Their comparison table contrasts it with menu/keyword bots that have no image, voice, order or memory features and charge monthly fees whether you use them or not. Cost framing is **AI vs moderator salary** (৳15,000/month moderator = ৳1.25 per reply, vs ৳1–2 per whole customer).
- **[C] Tagline:** "ব্যবসা চালান আপনি, ঝামেলা সামলাবে AI" ("You run the business, AI handles the hassle"). Manifest (EN): "AI agents that act for your business."
- **[C] International:** essentially BD-only. Call Desk supports India/Kolkata, which hints at an Indian/West Bengal expansion [I]. No USD pricing, no international payment method, and no languages beyond Bangla and English.
- **[C] Trust/compliance angle:** heavy emphasis on "no cookies/trackers", Meta 24h-rule compliance, data ownership, a public status page (status.aipraktor.com, about 99.93–99.99% uptime since 20 Nov 2026, several short outages on 9 Dec 2026), and a trade-licence number in the footer.

## 8. Language support

- **[C]** AI replies in Bangla, English or both. Banglish input is understood. Bangla-script output uses culturally correct honorifics.
- **[C]** Website, signup/login, setup wizard, setup guide, Agent Desk and Feedback are in Bangla (with an EN toggle). **The rest of the dashboard (Inbox, Orders, Leads, Billing, Products) is English only**, and so is Call Desk. Terms and Privacy are English. Emails are bilingual.
- **[I]** Uses the Anek Bangla web font for the Bangla UI.

## 9. Tech stack hints

| Hint | Evidence |
|---|---|
| **Next.js (App Router, RSC) built with Turbopack** | `vary: rsc, next-router-state-tree…`, `x-nextjs-cache`, `x-nextjs-prerender`, `/_next/static/chunks/turbopack-*.js` |
| Cloudflare in front of origin, origin locked to CF | headers `server: cloudflare`, cf-ray DAC; /privacy, /security |
| Blue/green or multi-slot deploy | `x-aipraktor-slot: aipraktor-a`, `x-aipraktor-build: b9a1d8f` |
| Hostinger VPS (Malaysia), self-hosted PostgreSQL/Supabase | /privacy |
| OpenRouter for LLMs (OpenAI/Google behind it) | /privacy |
| Per-business "automation engine" workflows (n8n likely) | /privacy wording [I] |
| WaSenderAPI for WhatsApp (unofficial) | /privacy |
| Zoho ZeptoMail (email), SSLCommerz (payments), web push | /privacy |
| Status page: static nginx site + `status.json`, probed from Ireland | https://status.aipraktor.com/status.json |
| Fonts: Instrument Sans, Chivo 900, IBM Plex Mono, Anek Bangla | `<link rel=preload>` on home |
| API: OpenAPI 3.1, Stripe-style design (idempotency keys, cursor pagination, `object` field, `req_` ids, test/live keys, events + resend) | /developers, openapi.json |
| MCP server (Streamable HTTP, stateless) + llms.txt | /developers/mcp, /developers/ai |
| robots.txt blocks AI training crawlers (Cloudflare managed) and has `Content-Signal: ai-train=no` | /robots.txt |
| Very rapid shipping cadence; docs read like they are AI-assisted and continuously generated (exact dates, "we haven't tested X yet") | Help center, changelog (v1 on 12-01, big update on 12-09) |

## 10. UX/UI impressions (from public mocks only)

- **[C]** Dark, premium "dev-tool" aesthetic (near-black `#08090A`, mono-type labels such as "ONE AGENT · EVERY INBOX"), with animated phone-chat demos of a full order flow ("salam → choice → photo → size → order → receipt → courier → review") and a timed side-by-side "AI vs moderator" demo.
- **[C]** Strong copywriting in colloquial Bangla, with a step-by-step cost calculator. The setup timeline promises "live in 10 minutes".
- **[C]** Floating support widget: AI agent first (asks for name and mobile, so lead capture comes first), then WhatsApp, Messenger and phone.
- **[I]** The product is extremely feature-dense (20+ menu areas). That is great for power users but heavy for a first-time solo seller. English-only internal screens are a friction point for BD SMB owners.
- **[U]** Real dashboard look and feel, mobile PWA ergonomics, speed.

## 11. Weaknesses & risks (opportunities for Smart AI Chat)

1. **Unofficial WhatsApp** (WaSenderAPI, linked device). Ban risk is admitted, there is no broadcast or follow-ups on WA, and the phone must come online every 14 days. → *Offer official WhatsApp Cloud API with templates.*
2. **BD-only commercial model.** BDT and SSLCommerz only, no USD/Stripe, two languages only. → *International pricing and multi-language support are open territory.*
3. **Dashboard mostly English.** Bangla stops at setup. → *Full Bangla UI is a differentiator for BD SMBs.*
4. **No native mobile app**, and iPhone push is untested. → *Native Android app (most BD sellers are on Android).*
5. **Integrations gap.** No Shopify, Daraz or Google Sheets sync. KB has no PDF/Word/URL ingestion. → *Shopify plus document/URL KB.*
6. **No conversation export.** The chat view is capped at the last 50 entries. Memory does not merge across channels.
7. **Pay-per-AI-action pricing is unpredictable.** It is hard to budget and depends on long chats, images and KB size. Recharge minimum is about ৳1,000. → *Predictable flat plans or hybrid plans with quotas could win price-sensitive sellers. Conversely, "no monthly fee" is a strong hook we must answer, e.g. with a free tier.*
8. **Ops gaps admitted in docs.** No account-level AI pause, no self-serve account closure, Agent Desk activated by staff, WhatsApp payment verified manually, several "built but not seen in production" features (IG/WA bill images, camera scan, WooCommerce product webhook).
9. **When credit hits zero, no notifications fire at all.** Messages are stored silently, so there is a risk of missed sales.
10. **Replies from Meta Business Suite don't pause the AI.** Teams must remember "." or Take over.
11. **Tiny traction signals.** Extension has 24 users, DeshiSaaS listing has 0 upvotes and no comments, and there are no public reviews. The company is a sole proprietorship. → *Vendor-risk argument for larger merchants.*
12. **Inconsistent claims.** The homepage FAQ says "AiPraktor also has access" to chats, while /security says "no one at AiPraktor can see without your permission". The homepage says courier updates for "Steadfast and Pathao", while help lists 6 couriers. FB video captions mention KB "from PDF/link/image", while help says PDF and links are not supported yet.

**User complaints:** none found publicly (no Trustpilot, G2, Chrome reviews, YouTube or Reddit). The Facebook page content was not accessible without login. **[U]**

## 12. Notable ideas worth matching or beating

- Reason-coded human handoff with auto-return timer, "." takeover, and a persistent notification-task list.
- Zero-cost exact-match "saved replies that answer automatically", with mined trigger suggestions and a 14-day "would have answered" preview.
- Teach-by-👎 with replay test, draft → test → publish versioning of the bot "prompt", edited in natural language.
- Courier fraud score (with a free public lead-magnet tool), COD reconciliation, handover sheets, picking lists.
- Call Desk for BD tele-sales culture (order-confirmation calls are standard practice in BD f-commerce).
- Developer story: Stripe-like API, MCP server, llms.txt, "Copy for AI".
- Partner program (2% recurring) aimed at agencies and FB page managers.
- Radical honesty in docs ("we haven't tested this on iPhone"), which builds trust.

## 13. Sources

- Homepage: https://www.aipraktor.com/
- Help center (164 Q&As, 13 topics): https://www.aipraktor.com/help
- About: https://www.aipraktor.com/about
- Security: https://www.aipraktor.com/security
- Privacy: https://www.aipraktor.com/privacy
- Terms: https://www.aipraktor.com/terms
- Refund policy: https://www.aipraktor.com/refund-policy
- Data deletion: https://www.aipraktor.com/data-deletion
- Partners: https://www.aipraktor.com/partners
- Careers: https://www.aipraktor.com/careers
- Courier check: https://www.aipraktor.com/courier-check
- Signup and login: https://www.aipraktor.com/signup , https://www.aipraktor.com/login
- Developers: https://www.aipraktor.com/developers (MCP: /developers/mcp, AI: /developers/ai, changelog: /developers/changelog)
- OpenAPI: https://www.aipraktor.com/api/v1/openapi.json
- PWA manifest: https://www.aipraktor.com/manifest.webmanifest ; sitemap: https://www.aipraktor.com/sitemap.xml
- Status: https://status.aipraktor.com (data: /status.json)
- Chrome extension: https://chromewebstore.google.com/detail/aipraktor-assistant/amnajnlfhelammpbnbbgcfhnbkjjjpmj (v1.0.2, 24 users, 0 ratings)
- DeshiSaaS listing: https://deshisaas.com/products/aipraktor (launch 21 Oct 2026, 0 upvotes)
- Third-party notes on AiPraktor's FB feature videos (secondary, caption-based, treat with caution): https://github.com/ctravelzone-prog/inboxbondhu (FEATURES-VIDEOS-1-18.md)
- Demo FB shop (not opened): facebook.com/AiPraktorDemoShoppingPage ; FB page: https://www.facebook.com/AiPraktor (login-walled)

---

## Questions to verify after login

**Onboarding & setup**
- [ ] How long does signup → Page connect → first AI reply really take? Which Meta permission dialogs appear?
- [ ] What do the setup wizard questions look like, and is there a template per business type?
- [ ] Does the ৳50 trial credit arrive instantly? How many real conversations does ৳50 cover?
- [ ] What does the onboarding checklist card contain? How good are the video guides?

**Dashboard & analytics**
- [ ] Screenshot every menu area: layout, navigation density, mobile PWA vs desktop.
- [ ] Which analytics charts and filters exist? Can you export analytics? Is there AI resolution rate and CSAT?
- [ ] Is a "morning advice card" or any proactive insights present?

**Channels**
- [ ] WhatsApp 30-day fee: exact amount, verification time, and the consent notice text.
- [ ] Is the unified inbox truly merged? Check filters by channel/page/status/assignee and search.
- [ ] Comment automation: per-post settings, keyword triggers, the "per-post AI notes" and "word block" features, and what spam auto-delete looks like.
- [ ] TikTok comments setup and quality. Website widget customisation options and its voice call quality/latency.
- [ ] Multi-page and multi-business switching UX.

**AI**
- [ ] Which model(s) are used (visible in the billing ledger "model" field)? Per-action costs for text, image and voice replies.
- [ ] Bangla quality: dialect, Banglish handling, honorific accuracy, hallucination rate on price and stock.
- [ ] Agent Desk: how is it activated? Is the instruction structure editable? What does versioning/undo history look like?
- [ ] Knowledge base: size limits, file types, retrieval test results, chunk display.
- [ ] Saved replies: auto-answer matching accuracy and the suggestion-mining UI.
- [ ] Image recognition accuracy on our own test catalog. How long does "Preparing" take, and what does it cost per product?
- [ ] Is there any visual flow/workflow builder, or is it only agent + rules?

**Conversation management**
- [ ] Chat assignment, chat-level tags/labels, internal notes in the thread, collision detection, canned responses per user.
- [ ] Handoff notification latency. The Claim flow. Timer options.
- [ ] Is the 50-entry chat history cap still in place? Is there a "load older" button?

**Sales & e-commerce**
- [ ] Order form fields, order page (customer-facing) design, bill image template, invoice/QR print.
- [ ] Courier connection UX for each of the 6 couriers. Fraud score display per order.
- [ ] Coupon types and limits. How do quantity/combo offers appear in chat?
- [ ] Follow-up message samples (Hot/Warm). Broadcast composer and audience count.
- [ ] Lead pipeline stage names. Call Desk UI.
- [ ] WooCommerce sync depth (variants, images, stock). Can a Shopify URL import be done in bulk?

**Admin & billing**
- [ ] Full list of permission groups and individual permissions. Per-page scoping UI.
- [ ] Billing page: ledger granularity, minimum recharge, low-balance threshold settings, receipts, VAT/TIN on invoices.
- [ ] Setup service price range. Partner dashboard.
- [ ] Developer section: key scopes, request logs, webhook delivery logs.
- [ ] Support access request/grant UX and the audit log.
- [ ] Is account deletion or a business pause self-serve yet?
