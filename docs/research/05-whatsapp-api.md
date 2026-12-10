# 05 — WhatsApp Business Platform feasibility for Smart AI Chat

**Researched:** 2026-12-10
**API:** WhatsApp Cloud API on Graph API **v27.0** (the version Meta's current examples use, e.g. [Display names][dn]).
**Scope:** a multi-tenant SaaS where many businesses (international + Bangladesh) connect WhatsApp numbers to an AI chatbot, a unified inbox and marketing automation.

> Note: Meta has moved WhatsApp docs from `developers.facebook.com/docs/whatsapp/...` to `developers.facebook.com/documentation/business-messaging/whatsapp/...`. Append `.md` to a page URL for a clean text version. Rates below come from Meta's official USD rate card (xlsx), **effective 2026-10-01**, linked from the [pricing page][pricing].

---

## TL;DR

- **Feasible, through the official Cloud API only.** The On-Premises API was sunset on **2025-10-23** and can no longer send messages ([On-Prem sunset][onprem]).
- **Onboarding route: become a Tech Provider** (Business Verification, App Review for Advanced Access to `whatsapp_business_messaging` and `whatsapp_business_management`, then Access Verification). Tenants connect through **Embedded Signup v4/v5**. A tenant can keep using the WhatsApp Business **app** on the same number ("Coexistence").
- **Our product is allowed under the AI policy.** The 2026 "AI Providers" ban covers companies whose **primary** product is a general-purpose AI assistant (the ChatGPT/Perplexity type). A business-specific sales and support bot is allowed. **Two duties follow from it:**
  1. Do not let tenants turn the bot into an open-ended general assistant.
  2. **Never use WhatsApp data to train or improve shared models.** Fine-tuning is allowed only for one business's exclusive use.
- **Pricing changed again on 2026-10-01, and this matters most for an AI-chat product.**
  - **Service messages (free-form replies, including AI replies) are billed again.** Each number gets **1,000 free per month**, then pays per message. In Bangladesh that is **$0.0037** per message.
  - Utility templates sent inside the 24 h window are no longer free.
  - Bangladesh marketing is expensive: **$0.0732** per message, about 6x India's rate.
- **Billing friction:** a Tech Provider has no credit line. Each tenant must add its **own card** to its Messaging account. Billing is in USD, and **BDT is not a supported currency**. Without a payment method, service messages stop after the free tier.
- **Upcoming deadline:** marketing messages on Cloud API are being sunset. Messaging accounts created on or after **2027-04-13** cannot send marketing messages on Cloud API, and the global cutoff is **2027-10-13**. **Build campaigns on the Marketing Messages API for WhatsApp from day one** ([MM API overview][mmapi]).
- **Not possible:** reading personal WhatsApp accounts, posting Status updates, groups for normal tenants (the Groups API needs an Official Business Account and caps groups at 8 participants), syncing group chats under Coexistence, and in-chat payments in Bangladesh.

---

## 1. Cloud API onboarding for a SaaS

### 1.1 Partner types ([Partners overview][partners])

| | Solution Partner (BSP) | **Tech Provider** (recommended start) | Tech Partner |
|---|---|---|---|
| Full WhatsApp services to clients | Yes | Yes | Yes |
| Credit line, so clients skip adding a card | **Yes** | **No** | No |
| Bills clients directly for Meta usage | Yes | No. Meta bills the client; "the Tech Provider will bill for other services" | No |
| Meta Business Partner | Yes | No | Yes |
| Direct Support | Yes | Yes | Yes |

Meta's guidance: *"becoming a Solution Partner is a lengthy process, so if you don't need a credit line and don't need to invoice your clients for API usage directly, consider becoming a Tech Provider instead."* A Tech Provider can also form a **Multi-Partner Solution** with a Solution Partner who shares its credit line with our tenants ([Partners overview][partners]). For Bangladesh, where many SMEs lack an international card, this is a useful fallback.

### 1.2 Requirements to become a Tech Provider ([Become a Tech Provider][tp])

1. A Meta app with the WhatsApp use case and a connected business portfolio.
2. **Business Verification** of our own company: legal name, address, phone, email, website, plus documents if Meta cannot find the business.
3. **App Review.** It needs app settings (icon, privacy policy, category) and **two screencasts**: one sending a message from our app that arrives in WhatsApp, and one creating a template. The result is **Advanced Access** to:
   - `whatsapp_business_messaging`, to send messages on clients' behalf.
   - `whatsapp_business_management`, to access clients' accounts. *"Without it, API calls … on accounts not owned by your business return error code `200`."*
4. **Access Verification**, which raises the onboarding cap.
5. Use **business tokens** (Business Integration System User tokens), one per tenant. Tech Providers *"should use business tokens exclusively"* ([Partners overview][partners]).

**Onboarding caps** ([Embedded Signup overview][es]):
- Default: 10 new WhatsApp accounts per rolling 7 days.
- After Business Verification, App Review and Access Verification: **200 per rolling 7 days**.
- Above 200 per week requires becoming a Meta Business Partner.

### 1.3 Embedded Signup flow ([Embedded Signup overview][es])

- A JS SDK popup (`FB.login`) launched from our dashboard. The tenant picks or creates a business portfolio, enters and verifies a phone number (theirs or one we provide), and grants our app access.
- It returns `waba_id`, `phone_number_id` and an exchangeable **code**. Then we: exchange the code for a business token, subscribe our app to the tenant's Messaging account webhooks, and **register** the number (skip registration for Coexistence).
- **Versions:** Embedded Signup v2 and v3 were **deprecated on 2026-10-15**, and their sessions now run as v4. In v5, Business-app (Coexistence) onboarding is on by default. **Hosted Embedded Signup** needs no code on our site ([Partners overview][partners]).
- **Account model change in 2026:** the WABA is splitting into a **WhatsApp account (WAAC)** (phone numbers and identity) and a **Messaging account** (templates, billing, webhooks). The Cloud API flow creates a **per-partner Messaging account**. Existing `waba_id`s keep working ([Embedded Signup overview][es]).
- Tenants keep full access to WhatsApp Manager, and we *"cannot restrict this access in any way."*
- Testing: a sandbox test account is available, plus **555 test numbers** (US +1-555, up to 2 per tenant). These are limited to 5 messages per 24 h until the display name is approved.

### 1.4 Business Verification, display name and OBA

- **Tenant Business Verification** is optional for going live. It is needed for higher messaging limits, more phone numbers and OBA ([Partners overview][partners]). Partner-led verification is available only to **Select/Premier Solution Partners**, not to Tech Providers.
- **Display name:** verified automatically against the guidelines *"when you reach a higher messaging limit."* The result comes in the `phone_number_name_update` webhook and `name_status` (`APPROVED`/`DECLINED`). The name can be changed **10 times per 30 days**, and the number must be **re-registered within 14 days** of approval ([Display names][dn]).
- **Official Business Account (blue tick)** requirements ([OBA][oba]): a verified portfolio, at least **30 days** on the platform, two-step verification, an approved display name, and compliance with policy. It is **not available for WhatsApp Business app (Coexistence) numbers**.
- **Template limits:** **250 templates** per Messaging account if the portfolio is unverified, up to **6,000** if verified, and at most **100 template creations per hour** ([Template fundamentals][tpl]).

### 1.5 Messaging limits and how they scale ([Messaging limits][ml], [2025 change][mlchg])

- The limit counts **unique users reached outside a customer service window** (business-initiated templates) per **moving 24 h**.
- Since **2025-10-07** the limit is set **per business portfolio** and shared by all its numbers, not per number.
- Tiers: **250 (new portfolio) → 2,000 → 10,000 → 100,000 → Unlimited**.
- **250 → 2,000** requires one of: Business Verification, partner-led verification, or 2,000 delivered messages outside the service window to unique users within 30 days using high-quality templates.
- **Automatic scaling** applies once the portfolio is at 2,000 or more. The portfolio needs high-quality messages and must have used at least 50% of its limit in the last 7 days. Each step happens *"within 6 hours."*
- **Quality rating:** since Oct 2025 the "Flagged" state is gone, and *"if your business phone number quality rating drops, its messaging limit will not be downgraded."* Low quality still blocks upgrades and pauses templates.
  - Template ratings: `GREEN`/`YELLOW`/`RED`/`UNKNOWN` ([Template quality][tq]).
  - Number ratings: High/Medium/Low.
  - Webhooks: `phone_number_quality_update`, `business_capability_update` (`max_daily_conversations_per_business`) and `account_alerts`.

**Multi-tenant implication:** each tenant owns its own portfolio, so limits are isolated per tenant. One tenant's spam does not cap another tenant's limit. Meta still reviews our app as a whole for enforcement.

---

## 2. Coexistence: same number in the WhatsApp Business App and Cloud API ([Onboard WhatsApp Business app users][coex])

- **Availability:** generally available through Embedded Signup (`featureType: whatsapp_business_app_onboarding`, the default in v5). Requirements:
  - We must be a Tech Provider or Solution Partner.
  - The tenant needs WhatsApp Business app **2.24.17 or later**.
  - We must use **session logging**.
  - Our webhooks must handle `history`, `smb_app_state_sync`, `smb_message_echoes` and `account_update`.
- **History sync:**
  - **1:1 chats from the most recent 6 months** and all WhatsApp contacts can be synced, if the business opts to share history.
  - We must start the sync **within 24 hours** of onboarding. Otherwise the tenant must be offboarded and redo the flow.
  - Contact sync and history sync can each run **only once**.
  - If the business declines to share history, we get error `2593109`.
- **Mirroring:** messages sent from the app arrive in the `smb_message_echoes` webhook, so the unified inbox shows both sides. Messages sent from the app stay **free** and do not open or extend Cloud API service windows.
- **Limitations:**
  - **Fixed 20 mps throughput** for the number.
  - **Group chats are not synced.**
  - Disappearing, view-once and live-location messages are disabled in 1:1 chats.
  - **Broadcast lists are disabled** (existing lists become read-only).
  - Calls, catalog/orders/status tools, labels, quick replies, the business profile and Channels are not available through the API. They keep working in the app.
  - Companion devices are unlinked at onboarding and must be re-linked. WhatsApp for Windows and WearOS are not supported.
  - Groups API and OBA are not available for these numbers.
- **Disconnection risk:** the link drops if the phone's primary device is inactive about **14 days** (`PRIMARY_INACTIVITY`) or a companion device is inactive about 30 days. The tenant can also disconnect from the app (Settings → Account → Business Platform). We are notified with the `account_update` event `PARTNER_REMOVED`. We **cannot** deregister these numbers by API.

**Recommendation:** offer Coexistence as the default path for Bangladesh SMEs, who already run on the Business app. Make the 24 h sync window and the 14-day inactivity risk visible in the UI.

---

## 3. Pricing ([Pricing][pricing], [AI Providers pricing][aipricing])

### 3.1 Model

- **Per-message pricing since 2025-07-01.** Meta charges per **delivered** business-to-user message, by category and by the recipient's country code. Inbound user messages are free.
- **Categories:**
  - **Template messages:** Marketing, Utility, Authentication (plus an Authentication-International rate in some markets).
  - **Non-template messages:** **Service** (any free-form reply, *"powered by a 3rd-party AI solution or people"*), and **Meta Business Agent**, a new category since **2026-07-01** for replies from Meta's own AI agent, at $2.00 per 1M tokens (about 4–5¢ per message).
- **24 h customer service window (CSW):** opens and resets with each user message or call. Free-form messages are allowed only inside it. Outside it, only templates can be sent.

### 3.2 What is free, as of 2026-10-01

| Item | Rule |
|---|---|
| **Free Entry Point (FEP) window** | A user arrives from a **Click-to-WhatsApp ad** (Android/iOS only; desktop and web are not supported), and the business replies within the CSW. The window then stays open *"for up to 7 days"*. Inside it, **marketing, utility, authentication and service messages are all free**. Meta Business Agent messages are still charged. Older material says 72 h; the current page says up to 7 days. |
| **Service free tier** | **1,000 delivered service messages per business phone number per month**, with no rollover. Charging starts at the **1,001st** message. Webhook pricing `subtype: free_tier`. |
| ~~Utility inside CSW~~ | Free from 2025-07-01 to 2026-09-30. **Charged again since 2026-10-01.** |
| ~~All service messages~~ | Free from 2024-11-01 to 2026-09-30. **Charged beyond the free tier since 2026-10-01.** |
| Government and non-profit | Service messages stay free beyond the tier until 2027-12-31 if Meta deems the organization eligible (`PAID_EXEMPT`). |

> *"If businesses do not have a payment method for their Messaging account(s), Meta will deliver service messages within the free tier but not deliver them after the free tier has been used."* ([Pricing][pricing])

### 3.3 Rates: USD per delivered message, effective 2026-10-01 (Meta rate card)

| Market | Marketing | Utility | Authentication | Auth-International | Service |
|---|---|---|---|---|---|
| **Bangladesh** | **0.0732** | **0.0037** | **0.0037** | 0.096 | **0.0037** |
| India | 0.0118 | 0.0014 | 0.0014 | 0.0304 | 0.0014 |
| Pakistan | 0.0473 | 0.015 | 0.015 | 0.075 | 0.015 |
| Indonesia | 0.0411 | 0.025 | 0.025 | 0.136 | 0.025 |
| Saudi Arabia | 0.0576 | 0.0107 | 0.0107 | 0.0598 | 0.0107 |
| UAE | 0.0576 | 0.0157 | 0.0157 | 0.051 | 0.0157 |
| United Kingdom | 0.0635 | 0.022 | 0.022 | n/a | 0.022 |
| North America | 0.025 | 0.0034 | 0.0034 | n/a | 0.0034 |
| Rest of Asia Pacific | 0.0842 | 0.0113 | 0.0113 | n/a | 0.0113 |

- On 2026-10-01 Bangladesh was **moved out of "Rest of Asia Pacific."** Its utility and authentication rates fell, and a new Auth-International rate was added.
- Volume tiers (monthly, per portfolio, per market and category) discount **utility and authentication only**.
- Meta changes prices only on Jan 1, Apr 1, Jul 1 or Oct 1, with at least 1 month's notice for rate changes.
- Next change: on **2027-01-01**, USD rates fall for India and Indonesia, and Colombia's rates rise.

**Worked examples for a Bangladesh tenant:**
- AI bot sending 10,000 replies per month: 9,000 billable × $0.0037 = **about $33/month** in Meta fees.
- Same bot with all chats from Click-to-WhatsApp ads: **$0** (FEP).
- One marketing blast to 10,000 Bangladeshi users: **about $732**.
- 10,000 order or shipping updates sent outside the window: **about $37**.

### 3.4 Who pays

- **Tech Provider (us):** Meta bills each tenant's **Messaging account** directly. The tenant adds a card in Billing Hub. We bill only our SaaS fee. The tenant cannot message until a payment method is attached, except service messages within the free tier.
- **Solution Partner:** shares its **credit line**, invoices the tenant and can mark up. This is the only way to resell Meta usage in BDT or on local invoices.
- **Currencies:** 16 are supported: USD, AED, ARS, AUD, BRL, CLP, COP, EUR, GBP, IDR, INR, MXN, MYR, PEN, SAR, SGD. **There is no BDT.** The currency is fixed at account creation; changing it requires the Currency Migration API.
- **Billing localization deadlines:** India-based customers must migrate to **INR by 2026-12-31**, and Brazil-based customers to **BRL by 2027-06-30**. Messages from non-compliant accounts stop being delivered after those dates.
- **Multiple partners on one number:** each Messaging account is billed separately. *"Solution Providers are charged only for messages sent through their own Messaging account."*
- **AI Providers pricing** (general-purpose assistants only) has a separate `general_purpose_ai` category and is billed only in markets where Meta is legally required to allow such assistants (Brazil, the EEA, Italy, Türkiye). **It does not apply to us** as long as we stay business-specific.

---

## 4. Templates ([Template fundamentals][tpl], [Template review][trev])

- **Categories:** Marketing, Utility, Authentication. Meta may **re-categorize** templates; for example, utility content judged promotional becomes marketing and must then route through the MM API.
- **Review:** automated plus manual review, *"up to 24 hours."* Statuses go APPROVED (Active – Quality pending), REJECTED, PAUSED or DISABLED, and appeals are possible. The `message_template_status_update` webhook reports changes.
- **Variables:**
  - `positional` (`{{1}}`) or `named` (`{{first_name}}`). Each variable needs an example value.
  - Common rejection reasons: non-sequential or malformed placeholders, special characters in variables, and too many variables for the text length.
- **Components:**
  - Headers: text, image, video, document or location.
  - Body and footer.
  - Buttons: quick reply, URL, phone, copy code, OTP, Flow, catalog/MPM.
- **Rich formats:**
  - **Media-card carousel**: up to **10 cards**, marketing only.
  - **Product-card carousel**.
  - **Catalog and multi-product (MPM)** templates.
  - **Flow** templates.
  - Limited-time-offer and coupon templates.
- **Template pacing** ([pacing][pacing]):
  - New, unpaused, or non-`GREEN` marketing templates may be "held for quality assessment" after a threshold. The send response shows `message_status: held_for_quality_assessment`.
  - On bad feedback, held messages are dropped with error **132015** and the template is **paused**.
  - Utility templates are paced for 7 days after a utility template has been paused.
  - Meta aims to deliver 99% of held messages within 1 h.
- **Per-user marketing frequency cap** ([per-user limits][peruser]):
  - WhatsApp limits how many marketing templates **one user receives from all businesses**, adapting to that user's read rate. Error **131049**.
  - Wait 24 h or more before retrying. Repeated retries within 24 h are blocked.
  - Marketing messages sent inside an open CSW **do not count** toward the cap.
  - **Marketing templates are not delivered to US (+1 US area code) numbers** (since 2025-04-01).
- **Marketing Messages API for WhatsApp** (formerly "MM Lite") ([overview][mmapi], [features][mmfeat]):
  - Generally available since **2025-11-19**.
  - Uses the same billing model and rate as Cloud API marketing.
  - Adds quality-based delivery ("up to 9% more delivered"), GIF headers, Android deep links, TTL from 12 h to 30 days, benchmarks and recommendations, and a **max price per message** option.
  - Delivery optimizations and click metrics are disabled in the EEA, UK, Japan, South Korea and Nigeria.
  - **Timeline:** sunset announced 2026-10-13. **From 2027-04-13 new Messaging accounts cannot send marketing via Cloud API.** **Global cutoff is 2027-10-13.** Service, utility and authentication stay on Cloud API.

---

## 5. AI policy: the "AI Providers" restriction (critical)

**Source:** Meta Terms for WhatsApp Business Platform (formerly "WhatsApp Business Solution Terms"), §4.7 "AI Providers". The current version is *"Last Modified: September 23, 2026"* ([Terms][terms]). It applied to new users from **2025-10-15** and to **all existing users from 2026-01-15** ([AI Providers pricing][aipricing], [TechCrunch][tc]).

**Text of the prohibition**, as quoted by [TechCrunch][tc] and matched against fragments of the live terms page:

> "Providers and developers of artificial intelligence or machine learning technologies, including but not limited to large language models, generative artificial intelligence platforms, general-purpose artificial intelligence assistants, or similar technologies as determined by Meta in its sole discretion ("AI Providers"), are strictly prohibited from accessing or using the WhatsApp Business Solution, whether directly or indirectly, for the purposes of providing, delivering, offering, selling, or otherwise making available such technologies when such technologies are the primary (rather than incidental or ancillary) functionality being made available for use, as determined by Meta in its sole discretion."

**Further clauses in §4.7 of the live terms** (fragments returned by the fetch tool; the full verbatim text could not be retrieved):
- **Country carve-out:** *"such technologies may be made available to businesses in certain countries as set forth"* in Meta's AI Providers pricing doc. Those countries are Brazil, Italy, the EEA and Türkiye ([AI Providers pricing][aipricing]).
- **Retaining an AI vendor is allowed:** *"you may retain an AI Provider as your Solution Provider."*
- **Data-use ban (important for us):** *"you may not directly or indirectly allow WhatsApp Business Platform Data, including any anonymous, aggregate, or derived forms of WhatsApp Business Platform Data, to be used to create, develop, train, or improve any machine learning or artificial intelligence systems, models, or technologies"*, *"provided that you may use WhatsApp Business Platform Data to fine-tune an AI Model that is for your exclusive use."*

**Meta's stated scope** ([TechCrunch][tc]):
- *"The purpose of the WhatsApp Business API is to help businesses provide customer support and send relevant updates."*
- Meta's example of an allowed use: a travel company running a customer-support bot.
- The AI Providers pricing page (2026) confirms: *"AI Providers are only permitted to offer general-purpose AI assistants on the WhatsApp Business Platform where Meta is legally required to permit this use case."*

| Banned | Allowed |
|---|---|
| ChatGPT, Perplexity, Copilot-style "ask me anything" assistants offered over WhatsApp where the AI is the product | A business's own AI agent answering questions about **its** products, orders, bookings and policies |
| A SaaS letting a tenant run a general chatbot where AI chat is what the end user gets | AI-drafted replies and auto-replies inside our inbox, with human handoff |
| Training or improving shared or foundation models on WhatsApp conversations, including anonymised or aggregate data | Using conversation data to fine-tune a model used **only by that tenant**; RAG over the tenant's own catalog and FAQ |

The [Business Messaging Policy][policy] (last updated 2026-09-23) also applies:
- Opt-in is required.
- Automation may be used in the 24 h window, but there *"must also have available prompt, clear, and direct escalation paths"* (human agent transfer, phone, email and so on).
- Restricted and prohibited verticals include alcohol, drugs and real-money gambling.

**Product rules we must enforce:**
1. Ground the bot's scope in the tenant's business. Use a system prompt and topic guardrails so it refuses off-topic or general-assistant requests.
2. Always offer a "talk to a human" path.
3. Use no WhatsApp data for cross-tenant or base-model training. Use LLM vendor settings with no training and zero retention.
4. Enforce opt-in for marketing.
5. Block regulated verticals at signup.

---

## 6. Platform capabilities

| Area | Facts |
|---|---|
| **Webhooks** | Events: `messages` (inbound messages and statuses sent/delivered/read/failed with a `pricing` object), `message_template_status_update`, `message_template_quality_update`, `phone_number_quality_update`, `phone_number_name_update`, `account_update`, `account_alerts`, `business_capability_update`, `calls`, and for Coexistence `history`/`smb_message_echoes`/`smb_app_state_sync`. Meta delivers concurrently and **retries for up to 7 days** with backoff. Servers must handle about **3x outbound mps** for statuses, with **median latency at or below 250 ms** and fewer than 1% of requests over 1 s ([Throughput][thr]). One app-level webhook URL serves all tenants, so route by `waba_id`/`phone_number_id`. |
| **Throughput** | **80 mps per number** by default. Automatic upgrade to **1,000 mps** if the portfolio is Unlimited, the number reached 100K or more unique users outside the CSW in 24 h, and quality is Medium or better. **Coexistence numbers are fixed at 20 mps.** Error `130429` ([Throughput][thr]). **Pair limit:** 1 message per 6 s to the same user (about 600 per hour), error `131056` ([About the platform][about]). |
| **Management API rate limits** | 200 requests per hour per app per Messaging account, or 5,000 per hour for active accounts with a registered number ([About the platform][about]). |
| **Media** | Images (JPEG/PNG/static WebP): 5 MB. Audio (AAC/AMR/MP3/M4A/OGG-Opus): 16 MB. Documents: 100 MB. Video and stickers have their own limits. Uploaded media IDs last **30 days**, webhook media IDs **7 days**, and **download URLs expire after 5 minutes**, so download inbound media immediately to our storage ([Media][media]). |
| **Interactive messages** | Reply buttons (up to 3), lists (up to 10 sections and 10 rows total), CTA URL buttons, location request, address, Flows, and product messages ([Lists][list], [Buttons][btn]). |
| **WhatsApp Flows** | Multi-screen native forms (lead capture, booking, quotes, sign-up). Static, or dynamic through our encrypted data-exchange endpoint. Can be sent inside the CSW or as a Flow template ([Flows][flows]). |
| **Catalog and commerce** | Product catalog in Commerce Manager or the Commerce API, connected to the WAAC. Message types: **catalog**, **single-product (SPM)**, **multi-product (MPM, up to 30 items)** and product carousel. **Native cart** (up to 99 units per item, per device), submitted as an `order` webhook with `product_items`. We cannot push a cart to the user. Cloud API threads show no cart icon in the header ([Catalogs][catalogs]). No geographic restriction is documented for catalogs. Expect Commerce Policy review of items. |
| **Payments** | Native in-chat checkout (`order_details`/Payments API) exists only for **India** (UPI and others), **Brazil** (Pix, boleto, links) and **Singapore**. **It is not available in Bangladesh** ([Payments India][payin]; Brazil/Singapore per partner sources such as [Infobip][infobip]). For Bangladesh, send a **payment link** (bKash, Nagad, SSLCommerz) in a CTA-URL button and confirm by utility template or Flow. |
| **Calling API** | VoIP voice, with WebRTC or SIP. Requires a Cloud API number (**not Coexistence**) and a messaging limit of at least 2,000. User-initiated calls work everywhere Cloud API works. Business-initiated calls work everywhere **except the US, Canada, Egypt, Vietnam and Nigeria**, so **Bangladesh is OK** ([Calling][calling]). |
| **Groups API** | Open to **OBA numbers only**. Max **8 participants**, invite-link join, 10,000 groups per number. No interactive, commerce, auth or calling messages. Not available on Coexistence numbers ([Groups][groups]). |

---

## 7. What is not possible

1. **Reading or automating personal WhatsApp accounts.** The API only works with registered business numbers.
2. **Posting Status updates or Channels** through the API. Coexistence lists the status tools and Channels as "Not supported."
3. **General WhatsApp groups.** Coexistence does not sync group chats, and the Groups API needs OBA and allows at most 8 participants. This is not a community or broadcast tool.
4. **Broadcast lists** under Coexistence are disabled. Use templates instead.
5. **Free-form outreach** outside the 24 h window. Only paid, approved templates are allowed there.
6. **Marketing to US numbers.** These messages are blocked.
7. **In-chat payments in Bangladesh.**
8. **Calling on Coexistence numbers**, and business-initiated calls from US, CA, EG, VN or NG numbers.
9. **Restricting a tenant's WhatsApp Manager access**, or deregistering a Coexistence number by API.
10. **Businesses in or users from** Cuba, Iran, North Korea, Syria, Crimea, Donetsk or Luhansk ([Support][support]).
11. **Training shared AI models** on WhatsApp data (§5).

---

## 8. Unofficial automation (common in Bangladesh): do not use

Many local tools automate WhatsApp Web or WhatsApp Business by QR code (whatsapp-web.js, Baileys, browser "bulk senders").

- They break the [WhatsApp Terms of Service][wtos], which prohibit:
  - *"bulk messaging, auto-messaging, auto-dialing"*
  - *"any non-personal use of our Services unless otherwise authorized by us"*
  - accessing the service *"through automated or other means"*
  - *"create software or APIs that function substantially the same as our Services."*
- **Risk:** permanent number bans without warning, with no appeal path through a partner. That would destroy a tenant's main sales channel.
- **Decision:** official Cloud API and Coexistence only. Tenants migrating from such tools should onboard through Coexistence on a clean number.

---

## Feasibility matrix

| Capability | Feasible? | Path / constraint |
|---|---|---|
| Multi-tenant onboarding | ✅ | Tech Provider + Embedded Signup v4/v5. Up to 200 new accounts per week after verification. |
| Keep the tenant's existing Business-app number | ✅ | Coexistence. 6-month 1:1 history sync, 20 mps cap, no groups or broadcast lists. |
| AI chatbot (business-specific) | ✅ | Allowed. Must stay incidental to the business, with human escalation. |
| General-purpose AI assistant | ❌ | Banned since 2026-01-15, except in legally mandated markets. |
| Train shared models on chats | ❌ | Prohibited. Per-tenant fine-tuning is allowed. |
| Unified inbox (1:1) | ✅ | Webhooks plus `smb_message_echoes` for app-sent messages. |
| Unified inbox (groups) | ❌ / ⚠️ | Not synced. Groups API is OBA-only, max 8. |
| Marketing broadcasts | ✅ ⚠️ | Approved templates, messaging limits, per-user caps, pacing. **Must use MM API by 2027.** |
| Drip and automation flows | ✅ | Templates outside the CSW, free-form inside it, Flows for forms. |
| Click-to-WhatsApp ads free window | ✅ | FEP up to 7 days, all categories free except Meta Business Agent. |
| Catalog / product messages / cart | ✅ | SPM, MPM (30 items), carousels, order webhook. |
| In-chat payments (BD) | ❌ | IN/BR/SG only. Use payment links. |
| Voice calling | ✅ ⚠️ | Cloud-API-only numbers, messaging limit of 2,000+. Business-initiated calls OK in BD. |
| Status posts | ❌ | Not in the API. |
| Read personal WhatsApp | ❌ | Not possible. ToS violation. |
| BDT billing | ❌ | No BDT. Tenants pay Meta in USD by card, or through a Solution Partner credit line. |

---

## Risks and cost implications

1. **Service messages are billed again (since 2026-10-01).**
   - An AI chat product now generates Meta fees on every reply after 1,000 per number per month.
   - At Bangladesh's $0.0037 this is cheap. In markets like Germany ($0.055) or the UK ($0.022) it adds up.
   - **Action:** price plans per conversation or message. Show a Meta-cost estimate. Have the bot answer in **fewer, longer messages** rather than several short bubbles, since each delivered message is billed.
2. **Tenant card requirement.**
   - As a Tech Provider, tenants without a payment method stop receiving service-message delivery after 1,000 per month and cannot send templates.
   - Bangladeshi SMEs often lack international cards.
   - **Action:** build a payment-method check into onboarding. Evaluate a Multi-Partner Solution with a Solution Partner for a credit line and local invoicing, at the cost of their margin.
3. **Bangladesh marketing cost is high:** $0.0732 per message, 6x India. Campaign ROI is weaker. Push tenants toward Click-to-WhatsApp ads (free 7-day window) and opt-in segmentation.
4. **Marketing on Cloud API ends 2027-10-13**, and new accounts lose it from 2027-04-13. Build the campaign module on the MM API now, and route templates by category, including re-categorized ones.
5. **AI policy is enforced at Meta's "sole discretion."**
   - A tenant misusing our bot as a general assistant could put our app at risk.
   - **Action:** add topic guardrails, a human handoff, an acceptable-use clause in our ToS, and per-tenant data isolation. Keep WhatsApp data out of any shared training or eval sets unless the data is the tenant's own and used exclusively for them.
6. **Meta is now a competitor.** Meta Business Agent (its own AI agent, $2 per 1M tokens) is priced and marketed against third-party AI (Meta's pricing page compares it with an estimated "~9-10¢" for third-party AI). Expect Meta to push it to SMEs. Differentiate on omnichannel (IG/FB/WA/web), commerce integrations and Bangla-language quality.
7. **Operational and quality risks:**
   - Template pacing or pausing (error 132015).
   - Per-user caps (error 131049).
   - Messaging-limit tiers for new tenants starting at 250 per day.
   - Coexistence disconnects after 14 days of phone inactivity.
   - Media URLs that expire in 5 minutes.
   - The onboarding cap of 10 per week until we pass Access Verification. **Do this before launch.**
8. **Price volatility.** Meta reprices quarterly (Jan, Apr, Jul, Oct 1) with only 1 month's notice. Read rates from a config table that we update each quarter. Never hard-code them.

---

## Sources

[pricing]: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing
[aipricing]: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/ai-providers
[terms]: https://www.facebook.com/legal/Meta-Terms-for-WhatsApp-Business-Platform
[tc]: https://techcrunch.com/2025/10/18/whatssapp-changes-its-terms-to-bar-general-purpose-chatbots-from-its-platform/
[policy]: https://whatsappbusiness.com/policy/
[partners]: https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/overview
[tp]: https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/get-started-for-tech-providers
[es]: https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/overview
[coex]: https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users
[dn]: https://developers.facebook.com/documentation/business-messaging/whatsapp/display-names
[oba]: https://developers.facebook.com/documentation/business-messaging/whatsapp/official-business-accounts
[ml]: https://developers.facebook.com/documentation/business-messaging/whatsapp/messaging-limits
[mlchg]: https://developers.facebook.com/documentation/business-messaging/whatsapp/upcoming-messaging-limits-changes
[tq]: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-quality
[tpl]: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview
[trev]: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-review
[pacing]: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-pacing
[peruser]: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/marketing-templates/per-user-limits
[mmapi]: https://developers.facebook.com/documentation/business-messaging/whatsapp/marketing-messages/overview
[mmfeat]: https://developers.facebook.com/documentation/business-messaging/whatsapp/marketing-messages/features
[thr]: https://developers.facebook.com/documentation/business-messaging/whatsapp/throughput
[about]: https://developers.facebook.com/documentation/business-messaging/whatsapp/about-the-platform
[media]: https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/media
[list]: https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/interactive-list-messages
[btn]: https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/interactive-reply-buttons-messages
[flows]: https://developers.facebook.com/documentation/business-messaging/whatsapp/flows
[catalogs]: https://developers.facebook.com/documentation/business-messaging/whatsapp/catalogs/catalogs-overview
[payin]: https://developers.facebook.com/documentation/business-messaging/whatsapp/payments/payments-in/overview
[infobip]: https://www.infobip.com/blog/whatsapp-payments
[calling]: https://developers.facebook.com/documentation/business-messaging/whatsapp/calling
[groups]: https://developers.facebook.com/documentation/business-messaging/whatsapp/groups
[support]: https://developers.facebook.com/documentation/business-messaging/whatsapp/support
[onprem]: https://developers.facebook.com/docs/whatsapp/on-premises/sunset
[wtos]: https://www.whatsapp.com/legal/terms-of-service

- Meta pricing page and USD rate card (xlsx, effective 2026-10-01): [pricing]
- AI Providers pricing policy (effective 2026-02-16, updated 2026-10-15): [aipricing]
- Meta Terms for WhatsApp Business Platform §4.7 (last modified 2026-09-23): [terms]; TechCrunch, 2025-10-18: [tc]
- WhatsApp Business Messaging Policy (last updated 2026-09-23): [policy]
- Partners, Tech Provider and Embedded Signup docs: [partners], [tp], [es]; Coexistence: [coex]
- Display names, OBA, messaging limits and the 2025 change: [dn], [oba], [ml], [mlchg]
- Templates, review, quality, pacing, per-user limits: [tpl], [trev], [tq], [pacing], [peruser]
- Marketing Messages API overview and features: [mmapi], [mmfeat]
- Throughput, platform rate limits, media: [thr], [about], [media]
- Interactive lists and buttons, Flows, catalogs, payments: [list], [btn], [flows], [catalogs], [payin], [infobip]
- Calling, Groups, country restrictions: [calling], [groups], [support]
- On-Premises sunset: [onprem]; WhatsApp consumer ToS: [wtos]
