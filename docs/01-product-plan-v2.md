# Ecom AI Chat: Product Plan v2 (approved direction)

> **Status:** Approved direction after founder decisions on 2026-12-10. Supersedes §6–§9 of `00-research-report-and-roadmap.md` where they conflict. Research findings in 00 (competitors, Meta constraints, AI engine, architecture) still apply.
> **Date:** 2026-12-10 · **Target date:** 2027-01-15 · **Market:** Bangladesh only
> **Figma file:** "Ecom-AI-Chat" (fileKey `5FCKdVz7FCYwF4648lm4BA`, currently blank [08])
> **Citations:** `[05 §1.2]` = research report 05, section 1.2. `[00 §5.7]` = the v1 research report.
> **Legend:** **Ess** = Essential · **Opt** = Optional · **L1** = private beta, 2027-01-15 · **L2** = public launch (MVP-GA) · ✅ / ⚠️ / ❌ / ❓ as in 00.

---

## 0. Read this first: the short version

1. **A full public launch on 2027-01-15 is not realistic.** The blocker is Meta, not engineering effort alone. Meta App Review needs a working, deployed app and screencasts before submission. Until it approves Advanced Access, we cannot serve other businesses' customers on Messenger, Instagram or WhatsApp [03 §1, 04 §1, 05 §1.2]. Section 2 has the full reasoning.
2. **What 2027-01-15 can be:** the start of an **invite-only private beta** with 5–10 pilot merchants, on a narrowed scope. Channels go live as Meta approvals arrive. Before that, merchants set up their catalog, knowledge and persona and test the AI in the sandbox (Test Lab).
3. **Recommended public launch:** after Eid-ul-Fitr, **about 2027-03-21 to 2027-04-01**. Before that, run an invite-only paid "Ramadan cohort" from about 2027-02-08 if approvals and pilot metrics allow. Ramadan and Eid are the peak f-commerce season. The Ramadan cohort catches it without public-launch risk during peak load.
4. **Things the founder must start this week** are listed in §2.6. The most urgent are creating the Meta app on the verified portfolio, publishing the privacy, terms and data-deletion pages on the production domain, sending the Meta support inquiry (`docs/meta-partner-support-inquiry.md`), and applying for bKash and SSLCommerz merchant accounts.

---

## 1. Decisions log

### 1.1 Founder decisions (2026-12-10)

| # | Decision | Consequence for the plan |
|---|---|---|
| F1 | **Bangladesh only.** No international audience. | Drop USD, Paddle, Stripe, the international ICP and international-readiness work (non-Dhaka generic zones stay as BD districts). BDT billing via **bKash, Nagad (via SSLCommerz) and SSLCommerz**. **Bangla-first UI with an English toggle.** The data model can still use E.164 phones (it costs nothing), but no USD price book. |
| F2 | Founder already has a **business-verified Meta Business Portfolio**. | Removes the slowest pre-step (Business Verification) from the critical path. The **legal name on the portfolio must match** the website footer, privacy policy and app details. Verify the production domain in that portfolio this week [03 §1 pitfalls]. |
| F3 | **Target date 2027-01-15.** Team size and budget not given. | Narrowed L1 scope plus the date reality check in §2. Assumption A2 (below) sets the minimum team. |
| F4 | Bangladesh first, confirmed. | Same as F1. |
| F5 | **5–10 pilot merchants** will share anonymised chats. | Golden Bangla/Banglish eval set (300–500 conversations) is built in January. Consent and data-handling rules are in §2.7. |
| F6 | **Contact Meta partner support** about Access Verification (10 vs 200 WhatsApp onboardings per week). | Ready-to-send message: `docs/meta-partner-support-inquiry.md`. Send this week. |
| F7 | **WhatsApp is required at launch.** | WhatsApp (official Cloud API + Coexistence) is in L1 scope. It is on the critical path (Tech Provider App Review). If WhatsApp approval is late, the L1 beta starts anyway on approved channels and WhatsApp joins on approval. **We never fall back to unofficial WhatsApp** [05 §8]. |
| F8 | **No red/green brand colours.** Primary **Indigo**, neutrals **Slate**, success **Emerald**, danger **Red**, warning **Amber**, info **Sky**. Fonts **Inter** (English) and **Hind Siliguri** (Bangla). | Resolves 00 Q8. Red and green are semantic only. Channel colours (Messenger blue, Instagram gradient, WhatsApp green, Facebook blue) are separate `channel.*` tokens, used only in channel badges and never for status. |
| F9 | **No done-for-you setup service.** Instead, an in-app **Video Tutorials** page. | New module (§7). Self-serve principle (00 D15) is strengthened: no paid setup upsell. |
| F10 | **Agencies are not a year-1 priority.** | Agency cockpit moves to Future. The Org → Workspace data model stays (cheap now, costly to retrofit). Pro allows up to 3 workspaces for multi-brand sellers. |
| F11 | **Keep AI voice calls for order confirmation** on the roadmap. | Plan in §8: Phase 2 feasibility and partner selection, **Phase 3 GA**. |
| F12 | **Provisional BDT pricing** set by product (founder will revise). | §4. |
| F13 | **TikTok is important.** | Feasible: comments MVP+1, DMs Phase 2 after TikTok security review; no comment-to-DM in BD (`docs/research/11-tiktok-api.md`). Status in §9. |
| F14 | **Admin console** (platform super-admin) is required. | Module spec in §6. A minimal version is part of L1, because we cannot run a pilot without impersonation, channel health and AI cost visibility. |
| F15 | Product name **Ecom AI Chat**; Figma file stays "Ecom-AI-Chat". | Housekeeping done. |

### 1.2 Carried-forward decisions from 00 (still valid)

| # | Decision | Change in v2 |
|---|---|---|
| D3 | Official WhatsApp Cloud API only. Coexistence is the default path for BD SMEs. | Now a launch requirement (F7). |
| D4 | Instagram Login (no Page needed) as the default IG connection. | Unchanged. |
| D5 | Playbooks in MVP; visual flow canvas in Phase 2. | L1 ships only 2 playbooks (§5). |
| D6 | Native catalog + COD + Steadfast; no inventory ERP. | Steadfast moves from L1 to L2. |
| D7 | Monthly passes with included AI replies + top-ups; never billed per contact; Meta fees at cost, paid by the merchant. | BDT only (§4). |
| D8 | AI disclosure on by default, not removable (rewordable). | Unchanged. |
| D9 | AI creates a **draft** order; the customer's button tap confirms it. | Unchanged. |
| D10 | Default LLM chosen after the Bangla eval; provisional default `gpt-6-luna` with fallbacks [09 TL;DR]. | Eval runs in January with pilot data. L1 runs on the provisional default. |
| D12 | TypeScript modular monolith, Postgres, Redis/BullMQ, Centrifugo, AWS Singapore [10 §0]. | **For L1, use the lean pre-launch infrastructure** (about $150–300/month [10 §9.6]) and move to the HA setup before L2. |
| D13 | No cross-tenant model training. | Applies to the eval set too (§2.7). |
| D14 | Low-bandwidth PWA; native Android later. | Mobile inbox views are in the Figma inventory (§11). |

### 1.3 Removed or changed from 00

| Removed / changed | Reason |
|---|---|
| ICP 2 (international SMB) and all USD pricing | F1 |
| Paddle / Stripe rails and the non-BD entity question (00 D1/Q1) | F1. **The BD entity that owns the verified Meta portfolio should also own the bKash and SSLCommerz merchant accounts and issue invoices.** |
| ICP 3 (agencies) as a go-to-market target | F10 |
| "Paid done-for-you setup" option (00 D15 upsell) | F9 |
| Web chat widget for the international ICP | De-prioritised to Phase 3 (Opt). BD sellers mostly don't have websites [07 §3.3]. |
| Shopify in Phase 2 | Moves to Phase 3. WooCommerce (about 70% of BD stores [07 §3.3]) stays in Phase 2. |

### 1.4 Assumptions

| # | Assumption | If wrong |
|---|---|---|
| A1 | ৳120 per USD for unit economics. | Re-run §4.4. |
| A2 | **Minimum team for the L1 scope:** 3 full-time engineers (Meta and channels; AI engine; frontend), 1 product designer, and the founder as PM and QA. AI coding assistants are assumed. | With 1–2 engineers, L1 becomes "dogfood on the founder's own Page + sandbox for pilots", and real pilot traffic slips by 3–5 weeks. |
| A3 | Meta App Review takes 3–15 working days per submission, with at least one rejection likely. The Christmas and New Year period may be slower. | §2.4 scenarios. |
| A4 | Prices are shown **VAT-inclusive** pending BD tax advice (15% standard VAT [07 §2.3]). | If shown "+VAT", margins in §4.4 improve by about 13%. |

---

## 2. Launch-date reality check (2027-01-15)

### 2.1 The honest answer

**By 2027-01-15 we can realistically have a working beta that pilot merchants use. We cannot have a public, self-serve, paid launch on all four channels.** Four things stand in the way, and only one of them is under our control:

| Gate | Who controls it | Earliest realistic | Why |
|---|---|---|---|
| **Meta App Review (Advanced Access)** for Messenger, comments, Instagram and WhatsApp permissions | Meta | Submission about 2026-12-28; approval about 2027-01-05 to 2027-01-25; later if rejected | App Review needs a **deployed, working app**, a test login, and **one screencast per permission** showing the full flow (login → asset pick → message arrives in our inbox → AI or agent reply appears in Messenger/IG/WA, under 30 s) [03 §1, 04 §1]. WhatsApp needs two screencasts: sending a message and creating a template [05 §1.2]. So build must come first. |
| **Advanced Access is needed for real customer traffic** | Meta | Same as above | Under Standard Access, Messenger webhooks are delivered only for people with a role on the app [03 §3]. Instagram Standard Access covers only accounts we own or manage that have an app role [04 §1]. WhatsApp: until App Review grants `whatsapp_business_management`, calls on accounts our business doesn't own return error `200` [05 §1.2]. **Pilot merchants' real customers cannot reach our AI until approval.** |
| **WhatsApp onboarding cap** | Meta | 10 new WhatsApp accounts per rolling 7 days by default; 200 after Access Verification, whose status is unclear since the 2026-10-09 retirement [00 §2.3, 03 §1, 05 §1.2] | Enough for 5–10 pilots. **Not enough for a public launch with WhatsApp** (a Facebook ad campaign could bring 100+ signups in a day). |
| **bKash / SSLCommerz merchant approval** | bKash, SSLCommerz | ❓ typically several weeks; needs trade licence, TIN, bank account and a live website with pricing and refund policy (**verify with each provider**) | No automated BDT billing until approved. Not needed for a free pilot. |
| **Build time** | Us | Pilot scope by about 2027-01-12 with the A2 team | The 00 estimate for the full MVP was 3–4 months with 3–5 engineers [00 §7.1, 10 §12]. Five weeks (with the Victory Day holiday on 16 Dec and year-end) covers only the narrowed L1 scope in §2.3. |

Other calendar facts:
- **2027-01-15 is a Friday, the BD weekend.** Keep the date as the official start, but do the technical go-live on **Thursday 2027-01-14** so the team and merchants are at work for the first live day.
- **Ramadan 2027 starts around 2027-02-08 and Eid-ul-Fitr is around 2027-03-10** (moon-dependent). This is the biggest selling season for BD f-commerce. Merchants will not switch tools mid-season unless they are already set up, and our system will see peak load.
- **Pohela Boishakh (2027-04-14)** is the next peak after Eid.
- **2027-04-13:** WhatsApp accounts created on or after this date cannot send marketing via Cloud API [05 §4]. This does not affect L1/L2 (no campaigns), but WhatsApp campaigns in Phase 2 must use the Marketing Messages API.

### 2.2 Proposed plan: three steps instead of one launch

| Step | Date | Who | What | Billing |
|---|---|---|---|---|
| **L1: Private beta** | **2027-01-15** (go-live 01-14) | 5–10 pilot merchants, invite-only | Workspace setup, catalog, knowledge, persona, Test Lab, team inbox. **Real channel traffic on each channel as soon as Meta approves it.** The founder's own business Page / WhatsApp number (owned by our verified portfolio) is used for dogfooding from day 1, if the Day-1 test in §2.5 confirms Standard Access works for it. | Free |
| **L1.5: Ramadan cohort** | about **2027-02-08** (go/no-go on **2027-02-01**) | +20–40 invited merchants (waitlist), onboarded in batches within the WhatsApp cap | Same scope as L1 plus Steadfast, billing, the remaining L2 items that are ready | Paid via SSLCommerz pay link / bKash (manual reconciliation is acceptable); launch discount |
| **L2: Public launch (MVP-GA)** | **about 2027-03-21 to 2027-04-01** (after Eid, before Boishakh) | Self-serve signup, Bangla marketing site, Facebook ads | Full MVP scope (§5), automated billing, tutorials, full admin console | Automated BDT billing, Free plan + trial |

**Why not launch publicly before Ramadan?** It is possible only if every gate clears in the best case (§2.4). A public launch with a 10-per-week WhatsApp cap, manual billing and a two-week-old AI is likely to create bad first reviews during the one season that matters most. The Ramadan cohort captures seasonal revenue and stress-tests Eid volume with merchants who chose to be early.

### 2.3 What is in and out of L1 (2027-01-15)

| In L1 (Ess for pilot) | Out of L1 (moves to L1.5 or L2) |
|---|---|
| Auth (email + password, Google), workspace, invite teammates, system roles (Owner/Admin/Agent) | 2FA (L2), custom roles (Phase 2) |
| Channel connect: FB Page (FLB + BISU tokens), FB comments, Instagram (IG Login), **WhatsApp Embedded Signup with Coexistence** | Human Agent 7-day tag (separate App Review after first approval, L2) |
| Webhook ingest with dedupe, queue, auto-resubscribe check [03 §3] | Full Channel Health Center (L2; basic status card in L1) |
| Unified inbox: list with basic filters, thread, composer with 24 h countdown, take over / give back to AI, echo-based auto-pause, notes, tags, assignment | Saved views, bulk actions, keyboard triage, collision detection |
| Comments view: AI public reply + private reply opener, hide | Comment rules templates, Comment Intelligence |
| AI agent: persona (business type, tone, honorifics, reply language), catalog tools, Q&A knowledge + PDF upload, guardrails, price/stock verifier, AI disclosure, handoff with reason + summary, **Bangla voice-note transcription** | URL crawl, versioning with rollback (L2), autonomy slider |
| **Test Lab v1** (sandbox chat as customer) | Saved test cases + regression (L2/Phase 2) |
| Catalog: products with variants, stock, images, CSV import | Per-product ref links + QR (L2) |
| COD order: AI draft → confirm button → order; manual order; orders list with statuses; delivery zones (inside/outside Dhaka + district) | **Steadfast** booking (L1.5), risk score (L2), incomplete-order queue (L2) |
| Playbooks: **welcome message** and **comment → public reply + private DM** | Follow-up, order-confirmation, office hours, incomplete-order playbooks (L2) |
| Home: 4 KPI tiles (conversations, AI-handled %, waiting on human, orders) | Analytics module, AI-closed revenue, cost meter (L2) |
| Bangla UI + English toggle (key screens), Hind Siliguri + Inter | 100% string coverage (L2) |
| Usage metering of AI replies (counting only; no limits enforced) | Billing, plans, top-ups (L1.5/L2) |
| **Admin console minimum:** tenants list + detail, impersonation with audit, channel connection health, webhook/delivery failure list, AI cost per tenant, feature flags | Everything else in §6 (L2/Phase 2) |
| Privacy policy, terms, **data-deletion callback + page**, deauthorize callback (App Review requirement [03 §7]) | DPA template, DSAR export UI (L2) |
| Video Tutorials: **5–6 Bangla setup videos** on a simple list page | Full tutorials module with progress and CMS (L2) |

### 2.4 Scenarios

| Scenario | Assumption | What 2027-01-15 looks like | Public launch |
|---|---|---|---|
| **Best case** | Submit 12-28, approved by about 01-08 with no rejection; WhatsApp Tech Provider approved at the same time; team as in A2 | Pilots live on Messenger, comments, IG and WhatsApp with real customers on 01-14/15 | Ramadan cohort 02-08; public 03-21 (or an earlier public launch on 02-08 if the founder accepts the risk) |
| **Likely** | One rejection cycle (missing screencast step, unclear `business_management` justification, test login issue) [03 §1 pitfalls] | Pilots fully set up and testing in Test Lab; founder's own Page live; **real pilot traffic from about 01-20 to 01-30** | Ramadan cohort mid-Feb, smaller; public about 03-21 to 04-01 |
| **Bad case** | Two or more rejections, a portfolio/domain name mismatch, or WhatsApp approval lagging | Sandbox-only beta; Messenger/IG approved in late Jan or Feb; WhatsApp later | Public launch after Boishakh (late April); skip the Ramadan cohort |

### 2.5 Critical path with dates

Working week in BD is Sunday–Thursday.

| Date | Milestone | Owner | Blocks |
|---|---|---|---|
| **Thu 12-10 to Sat 12-12** | Meta app created (Business type) and linked to the verified portfolio; production domain verified in Business Settings; WhatsApp product added; FLB configuration (`config_id`) created; Meta support inquiry sent | Founder | Everything Meta |
| **Thu 12-10 to Sat 12-12** | **Day-1 Meta test:** using Standard Access, confirm (a) whether customer messages to a Page owned by our portfolio reach our webhook from people without app roles; (b) whether a pilot's Page/IG works if its admin holds an app role; (c) WhatsApp Cloud API on our own number. Results decide what can run live before approval. | Lead engineer | Dogfood plan |
| **Sun 12-13** | Privacy policy, terms of service and data-deletion instructions page live on the production domain, in English and Bangla, with the **legal name matching the portfolio**; app icon, category and contact email set | Founder | App Review submission |
| **Sun 12-13** | bKash PGW (tokenized checkout) and SSLCommerz merchant applications submitted | Founder | L1.5 billing |
| **Sun 12-13** | Pilot merchants confirmed (5–10), consent forms signed, chat exports requested | Founder | Eval set |
| 12-13 to 12-24 | **"App Review build"**: auth, FLB connect + Page picker, IG Login, WhatsApp Embedded Signup + message send + template create, webhook ingest, inbox thread, AI reply in under 30 s, comment reply/hide/private reply, data-deletion callback. Deployed to production. Design: foundations + inbox, onboarding and connect screens first. | Engineering, design | Screencasts |
| Wed 12-16 | Victory Day (public holiday) | — | — |
| 12-24 to 12-27 | Screencasts recorded (English UI or captions), test login and test Page/IG/WA set up for reviewers, submission notes written (explain `business_management` as a dependency) | Founder + lead engineer | Submission |
| **Mon 12-28** | **Submit App Review #1**: `pages_messaging`, `pages_manage_metadata`, `pages_read_engagement`, `pages_show_list`, `business_management`, `pages_manage_engagement`, `pages_read_user_content`, Business Asset User Profile Access, `instagram_business_basic`, `instagram_business_manage_messages`, `instagram_business_manage_comments`, `whatsapp_business_messaging`, `whatsapp_business_management`. **Request only what the build visibly uses.** | Founder | Real pilot traffic |
| 12-28 to 01-12 | Review window. **Answer any rejection within 24 hours** with a corrected screencast. Meanwhile, build the rest of L1 (Test Lab, catalog, orders, admin console minimum, tutorials list). | All | — |
| 01-04 to 01-13 | Pilot onboarding sessions: workspace, catalog, knowledge, persona, Test Lab. Record the first 5 tutorial videos from these sessions. | Founder + design | L1 quality |
| **Thu 01-14 (official 01-15)** | **L1 private beta go-live** on all approved channels | All | — |
| After first approval | **Submit App Review #2: Human Agent** feature (needs a visible human reply after 24 h in the screencast) [03 §1] | Founder | `HUMAN_AGENT` composer action |
| 01-15 to 01-28 | Golden eval set of 300–500 conversations; model bake-off; pricing validation interviews | AI engineer + founder | Model choice (D10), §4 quotas |
| **Mon 02-01** | Go/no-go for the Ramadan cohort. Criteria: all four channels approved, 👎 rate ≤ 8%, zero invented prices in QA sample, webhook p95 < 2 s, at least one payment rail live | Founder | L1.5 |
| about 02-08 | Ramadan begins; Ramadan cohort onboarding in batches of ≤ 10 WhatsApp accounts/week (unless the cap is raised) | — | — |
| about 03-10 | Eid-ul-Fitr; change freeze for 1 week around it | — | — |
| **about 03-21 to 04-01** | **L2 public launch** | All | — |

### 2.6 What the founder must start THIS WEEK (by Sun 2026-12-13)

1. **Create the Meta app** (type: Business) in the verified Business Portfolio. Add Messenger, Instagram (IG Login) and WhatsApp use cases. Create the Facebook Login for Business configuration. Note the App ID for the support inquiry.
2. **Verify the production domain** in Business Settings and make sure the **legal name** in the portfolio exactly matches the name on the website, privacy policy and terms [03 §1 pitfalls].
3. **Register the production domain** (if not done) and set up a business email on it (support@, privacy@). Meta reviewers and payment providers check these.
4. **Publish legal pages** on the domain, publicly reachable (not geo-blocked): Privacy Policy (what Meta data we process, the LLM sub-processors, retention, deletion), Terms of Service with an acceptable-use clause (no general-purpose assistant use, no regulated verticals [05 §5]), Data Deletion Instructions URL, and a refund policy (needed by payment gateways).
5. **Send the Meta support inquiry** (`docs/meta-partner-support-inquiry.md`) via Meta Direct Support from the Business Portfolio.
6. **Apply for a bKash merchant account (PGW / tokenized checkout)** and ask about **bKash Subscription (auto-debit)** eligibility for SaaS at the same time [07 §2.1]. **Apply to SSLCommerz** (covers Nagad, Rocket, cards). Have the trade licence, TIN, BIN (if VAT-registered), bank account and NID ready.
7. **Book a BD tax adviser** for VAT treatment and Mushak invoice requirements [07 §2.3]. This is needed before L1.5 invoices.
8. **Confirm the pilot merchants** (5–10): mix of fashion, cosmetics and gadgets; at least 3 already using the WhatsApp Business app (Coexistence); at least 2 with active comment-heavy boosted posts. Sign a pilot agreement with data consent (§2.7).
9. **Open accounts:** AWS (Singapore) or the lean alternative, the primary and fallback LLM providers with **zero-retention / no-training settings** [09 TL;DR], a Bangla STT provider (Google Chirp 3 or ElevenLabs Scribe [07 §4.3]), Sentry, transactional email.
10. **Confirm the team** (A2). If fewer than 3 engineers are available, tell the pilots now that the first two weeks are setup and sandbox only.
11. **Ask the pilots for Steadfast API keys** (they create them in their Steadfast dashboard) so Steadfast can be tested in January [07 §3.1].
12. **Brief the designer**: Figma foundations (Indigo/Slate tokens, Inter + Hind Siliguri) and the L1 screens first (§11, marked L1).

### 2.7 Pilot data rules (eval set)

- **Written consent** from each pilot merchant, covering: which chats they export, PII removal (names, phones, addresses replaced before storage), use **only for evaluation and quality testing**, deletion on request, no sharing outside the company.
- **Messenger and Instagram exports** that merchants download themselves are the preferred source.
- **WhatsApp:** WhatsApp terms ban using WhatsApp data to train or improve shared models, even anonymised [05 §5]. **Do not use chats received through our WhatsApp integration for the shared eval set.** Chats a merchant exports from their own WhatsApp Business app and gives us under consent are a grey area. **Get a legal opinion before including them.** Until then, use them only to evaluate that merchant's own configuration.
- **Never fine-tune a shared model** on pilot data (D13).

---

## 3. Positioning and ICP (Bangladesh only)

### 3.1 Positioning

> **"Ecom AI Chat: the AI sales assistant for Facebook, Instagram and WhatsApp sellers in Bangladesh. It replies in Bangla and Banglish, takes COD orders, and hands off to your team, using official Meta APIs, with prices you can predict."**
>
> Bangla tagline draft: **"ফেসবুক, ইনস্টাগ্রাম আর হোয়াটসঅ্যাপে আপনার ২৪ ঘণ্টার সেলস অ্যাসিস্ট্যান্ট।"**

| Against | Our claim | Proof points |
|---|---|---|
| AIPraktor | "Everything is self-serve. Official WhatsApp included in the plan." | No account-manager gates [01b §0]; official Cloud API vs unofficial linked device [01 §2]; WhatsApp at no extra ৳1,000/month [01b §2.22]; simpler navigation |
| SSFlows | "A real team inbox, plus Instagram and comments, on every paid plan." | Assignment, notes, tags, saved replies [02b §2.13]; IG and comments exposed [02b §2.20]; Test Lab |
| Nabik AI, OmniConva | "An AI you can test and trust." | Test Lab, "facts the AI used" panel, price verifier, Bangla video tutorials |
| Meta Business Agent | "Meta's agent answers. Ours sells: orders, team, couriers, reports." | [00 §5.8] |

### 3.2 ICP (single segment, three sizes)

| | **S1: Solo / micro seller** | **S2: Growing page (core target)** | **S3: Established brand** |
|---|---|---|---|
| Who | 1–2 people, often women-led home businesses [07 §1], 1 Page, mostly Messenger + comments | 3–15 staff, 1–3 Pages, boosted posts daily, WhatsApp Business app in use, Steadfast/Pathao | 15+ staff or multiple brands, own website (often WooCommerce), moderators on shifts |
| Pain | Can't reply at night or during boosts | Moderators overwhelmed in peaks; fake COD orders; lost orders in chat | Team coordination, reporting, refused deliveries |
| WTP | ৳0–1,000 [07 §1.4] | ৳1,000–2,500 | ৳5,000–25,000+ |
| Plan | Free → Starter | **Growth** | Pro |
| Channel of acquisition | FB groups for sellers, YouTube Bangla tutorials | FB ads, e-CAB/seller community events, referrals | Direct outreach |

**Not targeted in year 1:** agencies (F10), international sellers (F1), regulated verticals (pharma, finance, adult) [05 §5].

---

## 4. Pricing plans (provisional, BDT)

### 4.1 Principles

- **Count AI replies, not contacts.** One AI reply = one AI-written message delivered to a customer. **Free and unlimited:** inbound messages, human replies, saved-reply exact-match auto-answers ("zero-cost answers"), comment hides.
- **AI on every plan,** including Free [00 §6.4].
- **30-day passes**, prepaid (SSLCommerz has no recurring API; bKash agreements still need the customer's PIN per charge [07 §2.1]). Reminders at T-3, T-1, T-0; **5-day grace**: inbox works, AI pauses.
- **Hard caps by default.** At 80% and 100% of AI replies, alert by push, email and in-app. At zero, **inbound continues, AI switches to human-only mode, loud alert** [10 §8.4]. No automatic upgrades.
- **WhatsApp Meta fees are paid by the merchant directly to Meta** (in USD, by card) [05 §3.4]. We show them in the cost meter, but never bill or mark them up.
- **Prices VAT-inclusive** (A4), pending tax advice.

### 4.2 Plans

| | **Free** | **Starter** | **Growth** ⭐ | **Pro** |
|---|---|---|---|---|
| **Price / 30 days** | **৳0** | **৳999** | **৳2,499** | **৳5,999** |
| Annual (pay 10, get 12) | — | ৳9,990 | ৳24,990 | ৳59,990 |
| **AI replies included** | 100 / month | 1,500 | 5,000 | 12,000 |
| Facebook Pages (Messenger + comments) | 1 | 1 | 3 | 10 |
| Instagram accounts | 1 | 1 | 3 | 10 |
| **WhatsApp numbers (official, Coexistence)** | — | 1 | 2 | 5 |
| Team seats | 1 | 2 | 5 | 15 |
| Workspaces (brands) | 1 | 1 | 1 | 3 |
| Products | 25 | 200 | 2,000 | Unlimited |
| Knowledge files / URLs | 3 | 10 | 50 | 200 |
| Voice-note transcription | ✅ (counts as 1 AI reply) | ✅ | ✅ | ✅ |
| Team inbox, assignment, notes, tags, saved replies | ✅ (1 seat) | ✅ | ✅ | ✅ |
| COD orders, delivery zones | ✅ | ✅ | ✅ | ✅ |
| Test Lab | Sandbox | Sandbox + 20 saved tests | + regression runs (Phase 2) | + simulations (Phase 2) |
| Playbooks | Welcome, comment→DM | All MVP playbooks | All | All |
| Steadfast booking | — | ✅ | ✅ | ✅ |
| Pathao / RedX (Phase 2) | — | — | ✅ | ✅ |
| Risk score (fraud check) | — | — | ✅ | ✅ |
| Analytics | Home KPIs | Home + sales | Full + CSV export | Full + agent performance |
| Chat history retention | 90 days | 1 year | 2 years | 3 years |
| Audit log | — | 30 days | 90 days | 1 year |
| AI voice confirmation calls (Phase 3) | — | — | Metered | Metered, discounted |
| Support | Video tutorials + help centre | + in-app ticket | + WhatsApp chat support (business hours) | + priority, 4-hour response |

**Trial:** every new workspace starts with a **14-day Growth trial with 500 AI replies, no payment needed**, then drops to Free unless the merchant pays. **WhatsApp connection in trial is enabled only once our onboarding cap is 200/week**. Until then, WhatsApp slots go to paying and pilot merchants first (admin console tracks the slots, §6).

**Add-ons (monthly):** extra seat ৳200 · extra FB Page + IG account ৳300 · extra WhatsApp number ৳400. AIPraktor charges ৳1,000/month per WhatsApp number [01b §2.22].

### 4.3 Top-up credits

| Pack | Price | Per AI reply |
|---|---|---|
| 500 replies | ৳250 | ৳0.50 |
| 2,500 replies | ৳1,000 | ৳0.40 |
| 10,000 replies | ৳3,500 | ৳0.35 |

- Available on **every plan, including Free** (SSFlows limits top-ups to paid plans [02b §2.14]).
- **Do not expire while the account is active** (market norm [07 §1.5]). Plan replies are used first and do not roll over.
- Pro model tier (Phase 2): 1 Pro reply = 5 credits [09 §1.4]. Image-to-product recognition (Phase 2): 2 credits.

### 4.4 Unit-economics check

Assumptions: AI cost per reply ৳0.12–0.20 typical on the Standard tier and up to ৳0.40 if Bangla tokenisation doubles cost [09 §7.3, 00 §6.5]. Net revenue = price ÷ 1.15 VAT, minus about 2% payment fee.

| Plan | Net revenue | AI cost at 60% use, ৳0.20 | AI cost at 100% use, ৳0.40 (worst case) | Gross margin (typical → worst) |
|---|---|---|---|---|
| Starter ৳999 | ≈ ৳850 | ৳180 | ৳600 | ≈ 79% → 29% |
| Growth ৳2,499 | ≈ ৳2,130 | ৳600 | ৳2,000 | ≈ 72% → 6% |
| Pro ৳5,999 | ≈ ৳5,110 | ৳1,440 | ৳4,800 | ≈ 72% → 6% |
| Top-up ৳0.35–0.50 | ≈ ৳0.30–0.42 | ৳0.20 | ৳0.40 | ≈ 33–52% → ~0% |

- Typical margins are healthy. **Worst-case margins are thin**, which is why Pro includes 12,000 replies, not the 15,000 in 00 §6.5. **Measure real cost per reply in the January pilot (target ≤ ৳0.25 median) and fix the quotas before L2.**
- Infrastructure (about ৳20k–35k/month lean, ৳70k–120k/month HA [10 §9.6]) and support are not included above.

### 4.5 Competitor comparison

| Vendor | Entry paid plan | What it includes | Cost per included AI unit | Source |
|---|---|---|---|---|
| **Ecom AI Chat Starter** | **৳999** | 1,500 replies, FB + IG + **official WA**, comments, 2 seats | ৳0.67 | — |
| SSFlows Starter | ৳999 | 2,000 replies, 1 page, 25 products, 1 WA, no team | ৳0.50 | [02b §2.14] |
| OmniConva Starter | ৳999 | 4,000 credits ("from 12 paisa/message") | ৳0.25 | [07 §1.5] |
| Nabik AI Pro | ৳1,499 | 600 credits, 1 FB/1 IG/1 WA, 5 seats | ৳2.50 | [07 §1.5] |
| AIPraktor | Prepaid, min ৳1,000 top-up | ~৳1–2 per customer; WA ৳1,000/month extra | ~৳0.05 per inbox reply observed | [01 §6, 01b §2.24] |

Our Starter has **fewer included replies than SSFlows and OmniConva**. The sales story must lead with what they lack: Instagram and comments on all paid plans, a 2-seat team inbox, official WhatsApp included, Test Lab, Bangla video tutorials and no hidden gates. **If pilot interviews show reply count is the deciding factor, the first lever is Starter at 2,000 replies**, which is affordable at typical cost.

### 4.6 WhatsApp Meta fees (paid by the merchant; shown in the product)

| Item | Meta price (BD, from 2026-10-01) | ≈ BDT at ৳120 | Source |
|---|---|---|---|
| Service messages (AI or human replies inside 24 h) | First **1,000 per number per month free**, then $0.0037 each | ≈ ৳0.44 each | [05 §3.2–3.3] |
| Utility templates (order confirmation or shipping update outside 24 h) | $0.0037 | ≈ ৳0.44 | [05 §3.3] |
| Marketing templates (Phase 2 campaigns) | $0.0732 | ≈ ৳8.78 | [05 §3.3] |
| Chats from Click-to-WhatsApp ads | Free for up to 7 days | ৳0 | [05 §3.2] |

**Worked example (Growth merchant):** 3,000 WhatsApp AI replies/month → 2,000 billable → about **$7.40 (≈ ৳890)** paid to Meta by card, on top of our ৳2,499.

**Product consequences:**
- WhatsApp connect flow includes a **"know before you start"** step: an international or dual-currency card is required in Meta Billing Hub for more than 1,000 replies per month; without it, Meta stops delivering replies after the free tier [05 §3.2].
- The cost meter shows WhatsApp free-tier usage per number and **warns at 800/1,000**.
- The WhatsApp reply formatter prefers **one longer message over several bubbles** [00 §4.6].
- **Phase 2:** evaluate a Multi-Partner Solution with a Solution Partner credit line, so merchants without international cards can pay in BDT [05 §1.1].

---

## 5. Revised roadmap

**Phase timing** (assumes team A2 and the likely scenario in §2.4):
- **L1: Private beta.** 2027-01-15.
- **L2: Public launch (MVP-GA).** About 2027-03-21 to 2027-04-01. L1.5 (Ramadan cohort) ships L2 items as they are ready.
- **Phase 2:** April–July 2027.
- **Phase 3:** August–December 2027.
- **Future:** 2028 and later.

### 5.1 Channels and inbox

| Item | Phase | Ess/Opt | Notes |
|---|---|---|---|
| FB Page connect (FLB + BISU), webhook ingest, auto-resubscribe | L1 | Ess | [03 §1, §3] |
| FB comments: reply, hide, private-reply opener | L1 | Ess | Private reply needs a button opener [00 §5.3] |
| Instagram via IG Login (DMs + comments) | L1 | Ess | Tenant must enable "Allow access to messages" [04 §1] |
| WhatsApp Embedded Signup with Coexistence, history sync within 24 h, "know before you start" | L1 | Ess | F7; 14-day phone inactivity warning [05 §2] |
| Unified list + thread + notes + tags + assignment + take over / give back + echo-based auto-pause | L1 | Ess | |
| Composer with 24 h countdown and next-legal-action menu | L1 (countdown) · L2 (full menu) | Ess | [00 §4.8] |
| Saved replies + zero-cost auto-answer | L2 | Ess | |
| Basic channel status card → full Channel Health Center | L1 → L2 | Ess | |
| Meta Business Agent routing-conflict detection | L2 | Ess | [00 §5.8] |
| `HUMAN_AGENT` 7-day reply | L2 | Ess | Separate App Review |
| Durable notification task queue + web push (PWA) | L2 | Ess | |
| Saved views, bulk actions, keyboard triage | L2 | Opt | |
| AI copilot (draft, rewrite, Bangla↔English) | Phase 2 | Ess | |
| Collision detection, SLA timers | Phase 2 | Opt | |
| Conversation export, DSAR export | Phase 2 | Ess | PDPO [07 §5.1] |
| SMS fallback (Alpha SMS / SSL Wireless) | Phase 2 | Opt | [07 §3.4] |
| **TikTok** comments (MVP+1) / DMs (Phase 2) | Feasible (§9) | Ess (founder) | `11-tiktok-api.md` |
| Web chat widget | Phase 3 | Opt | |
| Native Android app | Future | Opt | |

### 5.2 AI engine

| Item | Phase | Ess/Opt |
|---|---|---|
| LLM gateway (primary + fallback), metering per reply | L1 | Ess |
| Persona (business type, purchase word, tone, Apni / Bhaiya-Apu, reply-language mirroring) | L1 | Ess |
| Catalog tools, delivery-charge tool, price/stock verifier | L1 | Ess |
| Q&A knowledge + PDF/DOCX upload | L1 | Ess |
| Bangla voice-note transcription | L1 | Ess |
| Guardrails, off-topic decline, AI disclosure, escalation with reason + summary | L1 | Ess |
| Test Lab v1 (sandbox) | L1 | Ess |
| Golden eval set + model selection | L1 (Jan) | Ess |
| URL / sitemap crawl, retrieval test box | L2 | Ess |
| Versioned AI config (draft → test → publish → rollback) | L2 | Ess |
| Learning loop (👍/👎, fix the answer, nightly unanswered list) | L2 | Ess |
| "Facts the AI used" panel | L2 | Ess |
| Test Lab saved cases | L2 | Ess |
| Autonomy: Draft-only / Autonomous | L2 | Opt |
| Image-to-product recognition | Phase 2 | Ess |
| Test Lab v2: auto simulations, regression, LLM-judge | Phase 2 | Ess |
| Pro model tier | Phase 2 | Opt |
| Learn from WhatsApp Coexistence history (tenant-exclusive) | Phase 2 | Opt |
| Per-intent autonomy | Phase 3 | Opt |
| Dialects (Sylheti, Chittagonian) | Future | Opt |

### 5.3 Automations

| Item | Phase | Ess/Opt |
|---|---|---|
| Flow engine with window-aware sends | L1 | Ess |
| Playbooks: welcome message, comment → public reply + DM | L1 | Ess |
| Playbooks: follow-up inside 24 h (quiet hours 22:00–08:00), order confirmation, incomplete-order recovery, office hours | L2 | Ess |
| Eid / peak mode switch | L2 | Opt |
| Visual flow canvas | Phase 2 | Ess |
| WhatsApp broadcasts via **Marketing Messages API**, template manager, cost estimate | Phase 2 | Ess |
| "Describe it" → AI-drafted flow | Phase 3 | Opt |
| Sequences | Phase 3 | Opt |

### 5.4 Commerce and CRM

| Item | Phase | Ess/Opt |
|---|---|---|
| Catalog with variants, stock, images, CSV import (Bangla/English headers) | L1 | Ess |
| COD order: draft → confirm button → order; manual order; statuses | L1 | Ess |
| Delivery zones (inside/outside Dhaka, districts) | L1 | Ess |
| Contacts with merged identity by phone, timeline, tags, notes | L1 (basic) → L2 | Ess |
| **Steadfast** booking + status webhooks + tracking messages | L1.5 | Ess |
| Incomplete-order queue | L2 | Ess |
| Risk score (Steadfast fraud score + own history) with "ask advance" rule | L2 | Opt |
| Per-product m.me / ig.me / wa.me links + QR | L2 | Opt |
| Leads pipeline, CSV import/export | L2 | Ess |
| Pathao, then RedX | Phase 2 | Ess |
| bKash/Nagad payment links for advance payments, auto-confirm by webhook | Phase 2 | Ess |
| WooCommerce two-way sync | Phase 2 | Ess |
| Segments | Phase 2 | Ess |
| Human call tasks (call list, outcomes) | Phase 2 | Opt |
| Coupons, combos, capped AI negotiation | Phase 2 | Opt |
| **AI voice confirmation calls** | **Phase 3** | Ess (founder) · §8 |
| Composite fraud score (BDCourier + signals) | Phase 3 | Opt |
| Shopify | Phase 3 | Opt |
| COD reconciliation, returns, DCOG SLA timers | Phase 3 | Opt |
| Cross-tenant fraud network | Future | Opt (legal review) |

### 5.5 Analytics, billing, org, help

| Item | Phase | Ess/Opt |
|---|---|---|
| Home KPIs (4 tiles) | L1 | Ess |
| AI-closed revenue, AI performance, sales report, cost meter + forecast + WA free-tier meter | L2 | Ess |
| Agent performance, attribution (ad/post → order), CSAT | Phase 2 | Opt |
| Refused-delivery analytics, scheduled reports | Phase 3 | Opt |
| Auth, workspace, invites, system roles | L1 | Ess |
| 2FA, sessions, audit log | L2 | Ess |
| Custom roles, enforce 2FA | Phase 2 | Opt |
| Public API + outgoing webhooks | Phase 3 | Opt |
| Billing: plans, SSLCommerz pay link, bKash checkout, top-ups, invoices with BIN/Mushak fields | L1.5 (manual) → L2 (automated) | Ess |
| bKash agreement / Subscription auto-renew | Phase 2 | Opt |
| Onboarding wizard + demo workspace | L2 | Ess |
| **Video Tutorials** (§7) | L1 (list) → L2 (full) | Ess |
| In-app support tickets | L2 | Ess |
| **Admin console** (§6) | L1 (minimum) → L2 → Phase 2 | Ess |
| Agency cockpit | Future | Opt (F10) |

---

## 6. Admin console (platform super-admin) module spec

### 6.1 Purpose and principles

The operator's internal console for running Ecom AI Chat: supporting tenants, watching Meta channel health, controlling cost, and reviewing AI quality.

- **Separate app and subdomain** (e.g. `admin.` on the production domain). Separate login. **2FA mandatory.** Optional IP allowlist. Sessions expire after 8 hours.
- Uses a **separate database role that bypasses row-level security, with every access audited** [10 §2.2, §7.4].
- **Tenant-visible support access:** every impersonation appears in the tenant's own audit log ("Ecom AI Chat support viewed your workspace, 14:02–14:20, reason: ticket #123"). AIPraktor's time-boxed support access is the model [01b §2.23].
- English-first UI (internal tool), but every tenant-generated text displays in Bangla correctly.
- **No customer message content in list views** by default. Content is shown only inside an audited tenant view or impersonation.

### 6.2 Admin roles

| Role | Can do |
|---|---|
| **Super Admin** | Everything, including admin user management, plans and pricing, feature flags, destructive actions |
| **Support** | Tenants (read), impersonation (read-only by default), tickets, channel health, delivery failures, announcements (draft) |
| **Billing / Finance** | Subscriptions, payments, invoices, refunds, manual payment marking, credit adjustments up to a limit (above it needs Super Admin approval) |
| **AI Quality Reviewer** | AI quality review queue, eval sets, labels; tenant conversations only within assigned review items |
| **Content Manager** | Video tutorial CMS, announcements, help articles |
| **Engineer / On-call** | System health, webhook monitor, DLQ replay, feature flags (non-pricing), read-only tenants |
| **Auditor (read-only)** | Audit logs and reports, no tenant data |

Permission matrix: module × (None / View / Edit / Approve). Sensitive actions (impersonate with write access, refund, credit adjustment over ৳5,000, plan price change, tenant suspension, data deletion) require a **reason** and are logged; some require **two-person approval**.

### 6.3 Modules

| # | Module | Key functions | Phase |
|---|---|---|---|
| 1 | **Overview dashboard** | Active tenants, signups (today/7d/30d), trial → paid conversion, MRR (BDT), AI cost today vs revenue, WhatsApp onboarding slots used this week, channel disconnects (24 h), open tickets, system status | L1 (basic) → L2 |
| 2 | **Tenants & workspaces list** | Search by name, owner phone/email, Page ID, IG ID, WABA ID, phone number ID; filters (plan, status, trial ending, channel health, WhatsApp connected, risk flags); columns (plan, MRR, AI replies used, last active, health) | L1 |
| 3 | **Tenant detail** | Tabs: Overview (owner, plan, usage, health) · Workspaces · Members (roles, 2FA status, last login) · Channels · Subscription & invoices · Usage & AI cost · Credits ledger · AI config (read-only, versions) · Orders volume · Tickets · Internal notes · Tenant audit log. Actions: suspend/reactivate, extend trial, change plan, reset 2FA, resend invite, force channel resubscribe, export data, delete (two-person). | L1 (Overview, Members, Channels, Usage) → L2 (all) |
| 4 | **Impersonation with audit** | Start session: reason (required), ticket link, mode (**read-only** default; write needs Super Admin), duration (15/30/60 min). Persistent red banner "You are viewing [tenant] as support — read-only — 23:41 left — End". Every page view and action logged. Tenant sees it in their audit log. Optional tenant-approval mode for Pro. | L1 |
| 5 | **Plans & entitlements** | Plan catalog (versioned, grandfathering), prices in BDT, limits and feature keys [10 §8.1], add-ons, top-up packs, trial settings, promo codes and launch discounts | L1.5 |
| 6 | **Subscriptions** | List with status (`trialing → active → past_due → grace → suspended → canceled` [10 §8.3]), renewal dates, payment rail, dunning stage; manual renew/extend | L1.5 |
| 7 | **Payments & invoices** | All bKash / SSLCommerz transactions with gateway IDs and IPN validation status; failed and pending payments; refunds; **manual bank-transfer marking** (with proof upload, audited); invoice list and PDF (with BIN, Mushak fields); reconciliation export (CSV) | L1.5 (manual) → L2 |
| 8 | **Usage & AI token costs** | Per tenant, per model, per day: AI replies, input/output/cached tokens, STT minutes, cost in USD and BDT, **margin per tenant**, top spenders, anomaly alerts (sudden cost spike, possible abuse or prompt injection loops); LLM price table and FX rate as config | L1 (per-tenant cost) → L2 |
| 9 | **Credit adjustments** | Grant/deduct credits with reason codes (compensation for outage, goodwill, pilot, correction), approval above threshold, full ledger history; bulk grant (e.g. compensation for all tenants affected by an incident) | L1.5 |
| 10 | **Meta channel health** | All connections: Pages, IG accounts, WhatsApp numbers. Per connection: token status (`debug_token`), webhook subscription (`subscribed_apps`), last event received, error rate, Business Agent routing conflict, WhatsApp quality rating, messaging tier, Coexistence status (`PRIMARY_INACTIVITY` risk, `PARTNER_REMOVED`) [05 §2]. Filters: broken, at risk, healthy. Actions: force resubscribe, notify tenant. | L1 (basic) → L2 |
| 11 | **WhatsApp onboarding slots** | Rolling 7-day count of Embedded Signups vs cap (10 or 200), waitlist of merchants waiting for a slot, priority (paid > pilot > trial), slot reservation | L1 |
| 12 | **Webhook monitoring** | Ingest rate per channel, processing lag, p95 latency, duplicate rate, signature failures, dead-letter queue with **replay**, alerts at 15 min of failures (before Meta's 1 h unsubscribe on Messenger [03 §3]) | L1 (DLQ + lag) → L2 |
| 13 | **Message delivery failures** | Failed outbound sends by channel, error code (e.g. WA `131049`, `131056`, `130429`; Messenger 10/2018300; IG 100/2534037 [03 §4, 04 §5, 05 §6]), tenant and time; plain-language explanation per code; retry where safe; "unknown" sends (no idempotency [10 §6.5]) | L1 (list) → L2 |
| 14 | **AI quality review queue** | Sources: customer-visible 👎, verifier blocks (price/stock mismatch), guardrail triggers, low-confidence handoffs, random 1–2% sample, tenant reports. Review item shows the conversation excerpt, retrieved facts, tool calls, model, prompt version. Rubric labels (correct / wrong fact / wrong language / tone / should have handed off / policy). Outcomes: add to that tenant's regression set, file bug, notify tenant. **WhatsApp items are reviewed only for that tenant's own benefit, never added to shared training data** [05 §5]. | L2 |
| 15 | **Eval sets & model runs** | Golden Bangla/Banglish set, per-model results, regression runs before prompt/model changes | L1 (internal, can be scripts) → Phase 2 (UI) |
| 16 | **Feature flags** | Flags at global / plan / tenant level, percentage rollout, kill switches (e.g. "disable AI replies on WhatsApp globally", "disable comment automation"), change history | L1 |
| 17 | **Announcements** | In-app announcements (notification centre item or dismissible banner, never stacked [00 §4.4]), email; targeting by plan, channel, segment, specific tenants; schedule; Bangla + English versions; preview | L2 |
| 18 | **Support tickets** | Inbox of tickets from the tenant app (category, plan, priority by plan, SLA timer), tenant context side panel, macros, internal notes, link to impersonation, status; CSAT after close | L2 |
| 19 | **Video tutorial CMS** | §7.4 | L2 |
| 20 | **System health** | Service status (API, ingest, workers, scheduler, realtime), queue depths, Postgres/Redis health, LLM provider latency and error rates (with fallback state), STT provider, Meta Graph API error rates, bKash/SSLCommerz status, Steadfast API status; incident banner toggle for tenants | L1 (links to Grafana/Sentry) → L2 (native page) |
| 21 | **Compliance: data requests** | Meta data-deletion callbacks and deauthorize events queue, tenant deletion requests (with 30-day recovery), customer DSAR (export/delete per contact) status | L1 (deletion callback log) → L2 |
| 22 | **Audit logs** | All admin actions: who, what, tenant, before/after values, reason, IP; filter and export; tamper-evident (append-only) | L1 |
| 23 | **Admin users & roles** | Invite admins, assign roles, enforce 2FA, deactivate, last login, session revoke | L1 |
| 24 | **Platform settings** | Meta WhatsApp rate table (quarterly updates [05 §3.3]), LLM price table [09], FX rate, VAT rate, default limits, legal page versions | L2 |

---

## 7. Video Tutorials module spec

### 7.1 Goal

Replace a done-for-you setup service (F9) with **short Bangla videos** that let a seller finish setup alone, plus "watch how" links at the exact point where people get stuck.

**Competitive baseline:** AIPraktor has a Video Guide with **62 Bangla videos** grouped by screen, search, a watched counter ("1/62 watched") and a corner player that keeps playing while the user works [01b §2.27]. SSFlows has 3 embedded YouTube videos plus "How to do it" links in its onboarding ring [02b §2.1, §2.18]. **To beat them:** fewer but task-complete videos, linked to the exact control, with progress tied to setup completion, captions and a data-saver mode.

### 7.2 Merchant-facing features

| Feature | Detail | Phase |
|---|---|---|
| **Tutorials page** (nav: "সাহায্য ও টিউটোরিয়াল" / "Help & Tutorials") | Grid of video cards grouped by category; search; filter by category; "Continue watching" row; "Recommended for you" (based on unfinished setup steps) | L1 (simple list) → L2 |
| **Categories** | Getting started · Connect channels (Facebook, Instagram, WhatsApp) · AI assistant setup · Products & catalog · Orders & delivery · Team inbox · Automations · Billing & plans · Troubleshooting | L2 |
| **Video card** | Thumbnail, Bangla title, duration (target 1–4 min), category tag, progress bar, "New" badge, completion tick | L2 |
| **Player page** | Video, Bangla title and short description, **chapters**, **Bangla captions and English subtitles**, transcript (searchable, helps on slow networks), "Do this now" button deep-linking to the related screen, "Was this helpful? 👍/👎", related videos, "Still stuck? Contact support" | L2 |
| **Progress** | Per user: not started / in progress (%) / completed; resumes where left off; "Setup course" progress linked to the onboarding checklist | L2 |
| **Contextual "watch how" links** | Small "▶ দেখুন কীভাবে" link next to complex controls and in empty states (e.g. WhatsApp connect, Coexistence, delivery zones, CSV import, persona). Opens a **mini player in a drawer** without leaving the page. Each placement maps to a video by a placement key. | L2 |
| **Onboarding integration** | Each onboarding step has an optional 60-second video | L2 |
| **Low-bandwidth mode** | Adaptive streaming with **240p/360p default on mobile data**, a "data saver" toggle, poster image until play, no autoplay | L2 |
| **Language** | Bangla voice-over by default. English subtitles. English-voice versions only where needed for App Review screencasts. | L1 |

### 7.3 Hosting

- **Recommended:** a streaming service with adaptive bitrate and signed URLs (e.g. Cloudflare Stream or Bunny Stream). It has no YouTube recommendations or ads, and progress can be tracked through the player API.
- **Alternative:** unlisted YouTube embeds (free, familiar, works well on BD networks), but progress tracking is weaker and competitor ads can appear next to it. The same videos can also be published publicly on a YouTube channel for acquisition (S1 sellers search YouTube).

### 7.4 Admin CMS (in the admin console)

- Video list with status: draft / scheduled / published / archived.
- Editor: title and description (Bangla + English), category, upload or URL, thumbnail, duration, chapters, caption files (Bangla, English), transcript, related screen deep link, plan visibility, "New" badge period.
- **Placements:** map placement keys (e.g. `channels.whatsapp.connect`, `catalog.import`, `ai.persona`) to videos; preview where each appears.
- Ordering within categories; featured video.
- **Analytics per video:** views, unique viewers, average % watched, completion rate, 👍/👎, search terms with no results, and **correlation with setup completion** (did watchers finish the step?).

### 7.5 L1/L2 launch content

| # | Video (Bangla) | Category | Phase |
|---|---|---|---|
| 1 | Ecom AI Chat in 2 minutes | Getting started | L1 |
| 2 | Connect your Facebook Page | Connect channels | L1 |
| 3 | Connect Instagram (and turn on "Allow access to messages") | Connect channels | L1 |
| 4 | Connect WhatsApp without losing your Business app (Coexistence) + card for Meta fees | Connect channels | L1 |
| 5 | Add products (manual and CSV) | Products | L1 |
| 6 | Set up your AI's persona and test it in Test Lab | AI assistant | L1 |
| 7 | Delivery zones and charges | Orders & delivery | L2 |
| 8 | How COD orders are captured and confirmed | Orders & delivery | L2 |
| 9 | Team inbox: assign, notes, take over from AI | Team inbox | L2 |
| 10 | Comment → inbox automation | Automations | L2 |
| 11 | Connect Steadfast and book parcels | Orders & delivery | L2 |
| 12 | Plans, AI replies, top-ups and Meta WhatsApp fees explained | Billing | L2 |
| 13 | "My AI stopped replying": troubleshooting | Troubleshooting | L2 |

---

## 8. AI voice calls for order confirmation

### 8.1 Why it matters

Manual confirmation calls are a standard step in BD COD (post → inbox → COD order → **confirmation call** → courier) [07 §1.2]. Refused COD deliveries are a major loss [07 §1.3]. Nabik AI already sells AI COD confirmation calls on its ৳5,499 tier [07 §1.5].

### 8.2 Phase decision

| Phase | Scope |
|---|---|
| **L2** | Order confirmation by **chat buttons** (Messenger / IG / WhatsApp), then a WhatsApp **utility template** if no reply (≈ ৳0.44 [05 §3.3]). No calls yet. |
| **Phase 2 (Apr–Jul 2027)** | **Human call tasks** (call list, one-tap dial from the phone, outcome buttons) · **telephony feasibility spike (2–3 weeks)** · choose a provider and sign a partner agreement · Bangla TTS/STT voice quality test with pilot recordings · legal check |
| **Phase 3 (Aug–Dec 2027)** | **AI voice confirmation calls GA**: outbound Bangla call, reads order summary and total, asks to confirm / change / cancel (voice or keypad), updates order status, falls back to a human call task. Metered on Growth and Pro. |

### 8.3 Channel options

| Option | How | Pros | Cons / to verify |
|---|---|---|---|
| **A. WhatsApp Business Calling API** | VoIP via WebRTC or SIP from the merchant's WhatsApp number | Business-initiated calls are allowed in Bangladesh [05 §6]; no telco licence needed; caller sees the brand | **Not available on Coexistence numbers** (our default onboarding path) [05 §2]; needs a messaging limit of 2,000+ [05 §6]; ❓ whether the user must grant call permission first; ❓ per-minute price for BD; customer must have WhatsApp |
| **B. Messenger Calling API** | VoIP inside Messenger (GA 2026-02-11 [03 §6]) | No telco | ❓ business-initiated rules, ❓ pricing; customers rarely answer Messenger calls from businesses |
| **C. Local PSTN via a BTRC-licensed provider** | SIP trunk from a licensed **IPTSP** (IP telephony service provider; 09xxx numbers) or an **enterprise voice/SIP product from a mobile operator** (Grameenphone, Robi, Banglalink) | Rings any phone, works for customers without data; local caller ID gets better answer rates | ❓ provider availability for SIP API access; ❓ per-minute cost (to verify; expect low single-digit ৳ per minute); ❓ contract and KYC; numbers must be from a licensed provider |
| **D. International CPaaS** (e.g. Twilio-type) calling BD mobiles | Calls terminate via licensed international gateways | Fast to build | Foreign caller ID → low answer rate; high per-minute cost; **routing VoIP into BD outside licensed gateways is illegal**, so only use providers terminating through legal IGW routes |

**Recommendation:** **C (local licensed SIP) as primary** for reach, **A (WhatsApp Calling) as secondary** for merchants on Cloud-API-only numbers. Avoid D except for a prototype.

### 8.4 Cost estimate (to validate in Phase 2)

Per confirmation call of about 60–90 seconds: telephony (❓, to verify), streaming Bangla STT + TTS (Google Chirp 3 / ElevenLabs class [07 §4.3]), plus LLM turns (small on the Standard tier [09 §7]). **Working assumption: ৳3–8 all-in per completed call.** That suggests a price of **৳8–12 per completed call** from credits (e.g. 1 call = 20 AI-reply credits), only charged when answered.

### 8.5 Regulation and what must be verified

| Item | What to check | With whom |
|---|---|---|
| BTRC licensing | We must not operate telephony ourselves; use a licensed IPTSP / operator. Confirm a SaaS can resell AI calls over a licensee's trunk. | BTRC-licensed provider, telecom lawyer |
| Unsolicited / automated call rules | Whether BTRC rules on promotional calls and robocalls apply to transactional order-confirmation calls; calling hours; do-not-call rules | Telecom lawyer |
| Caller ID | Whether a merchant-branded or masked caller ID is permitted | Provider |
| Call recording and consent | Disclose that the call is automated and recorded at the start; retention under PDPO [07 §5.1] | Lawyer |
| AI disclosure | The bot says it is an automated assistant for [merchant] in the first sentence (same as D8) | Product |
| WhatsApp Calling | Call-permission requirement, BD pricing, eligibility of our numbers | Meta (also asked in the support inquiry) |
| Voice quality | Bangla TTS naturalness, STT accuracy on addresses, numbers and Banglish; dialects | Pilot test |

---

## 9. TikTok status

**Status: feasible via official APIs; comments first, DMs after TikTok's security review** (source: `docs/research/11-tiktok-api.md`, 2026-12-10).

| Item | Feasible in BD? | API | Phase | Constraints |
|---|---|---|---|---|
| TikTok comment replies (AI public reply, hide/unhide, like) | ✅ Yes | Accounts API (TikTok API for Business), `comment.update` webhook (~5 min delay) | **MVP+1** (right after launch) | Accounts API access form required (since 2026-03-20); cannot delete others' comments (hide only); 40 req/min per account per endpoint, 600/min app-wide at basic tier; ad comments need separate Marketing API |
| TikTok DMs in unified inbox | ✅ After review | Business Messaging API (webhook + reply) | **Phase 2** | Needs TikTok Data Security & Privacy Review (manual, starts within ~10 working days, no SLA); seller needs Advanced Access or Verified Business Account; customer must message first; 10 msgs in first 48 h, unlimited for 48 h after each customer reply, then 3; no broadcasts; only last 20 messages per conversation |
| TikTok comment-to-DM | ❌ Not in BD | — | — | Official feature limited to US, VN, ID, TH |
| TikTok Shop orders | ❌ Not in BD | — | Future (watch) | TikTok Shop not available in Bangladesh |

**Action this week (founder):** create the TikTok for Business developer app, submit the Accounts API access form and the Data Security & Privacy Review — approval is the long pole. Use the Business API account-holder login (not Login Kit). No unofficial integrations.

**Design implication:** TikTok appears as a channel in Connect channels (comments "available", DMs "pending review" state), in the Comments module, and in the inbox channel badges.

---

## 10. Design-system decisions for Figma

- **Colour tokens:** Primitives: Indigo, Slate, Emerald, Red, Amber, Sky ramps (50–950) plus `channel.messenger`, `channel.instagram`, `channel.whatsapp`, `channel.facebook`, `channel.tiktok`. Semantic: `primary` = Indigo, `bg/surface/border/text` = Slate, `success` = Emerald, `danger` = Red, `warning` = Amber, `info` = Sky. Light and Dark modes.
- **Never show state with colour alone.** AI on/off, delivered/returned, healthy/broken always get an icon and a label (red-green colour blindness) [00 §9.3].
- **WhatsApp green is a channel colour, not "success".** Keep them visually distinct (icon shape + label).
- **Typography:** Hind Siliguri for Bangla, Inter for English (tabular figures for prices and KPIs). Bangla body 15/24 (line height 1.6), English 14/20. No letter-spacing or uppercase on Bangla.
- **Numbers:** ৳ with lakh grouping (৳1,23,456); Latin digits by default, Bangla digits optional per workspace.
- **Language:** one global Bangla/English toggle per user; Bangla is the default for new users.
- **Breakpoints:** 1440 / 1280 / 768 / 375. Mobile-first for Inbox, Thread, Orders, Notifications, Home.

---

## 11. Screen inventory for the Figma phase

**Conventions**
- Every screen needs: **default, loading (skeleton), empty, error** states, unless noted.
- **BN** = design in Bangla (default) and English. **M** = mobile 375 view required. **D** = dark mode for this screen.
- Phase: **L1** = needed for 2027-01-15 (design first) · **L2** · **P2** · **P3**.
- Admin console: English only, desktop only (1440/1280), light mode.

### 11.1 Public site (needed for App Review and payment gateways)

| Screen | Key states | Phase |
|---|---|---|
| Landing page (Bangla, English toggle) | Hero, channels, how it works, pricing teaser, tutorials teaser, FAQ | L1 (simple) → L2 |
| Pricing page | 4 plans, monthly/annual toggle, top-ups, WhatsApp Meta-fee explainer, FAQ | L2 |
| Privacy policy | Bangla + English | L1 |
| Terms of service | Bangla + English | L1 |
| Data deletion instructions + deletion status page (Meta callback confirmation code lookup) | Request received / completed | L1 |
| Refund policy | — | L1 |
| Contact / support | — | L1 |
| Beta waitlist signup | Submitted, already on list | L1 |

### 11.2 Auth

| Screen | Key states | Phase |
|---|---|---|
| Sign up (email or Google, BD phone) | Validation errors, email taken | L1 · BN · M |
| Verify email (code) | Wrong code, expired, resend timer | L1 · BN · M |
| Sign in | Wrong password, locked, Google | L1 · BN · M |
| Forgot / reset password | Sent, invalid link, success | L1 · BN · M |
| 2FA setup (TOTP) + recovery codes | — | L2 · BN |
| 2FA challenge | Wrong code, use recovery code | L2 · BN · M |
| Accept invite | Valid, expired, already member, signed in as other user | L1 · BN · M |
| Beta invite gate ("Enter invite code") | Invalid code | L1 · BN |

### 11.3 Onboarding

| Screen | Key states | Phase |
|---|---|---|
| Welcome + language choice (বাংলা / English) | — | L1 · BN · M |
| Business setup: name, business type, purchase word, product categories | — | L1 · BN · M |
| Onboarding checklist (with time estimates and "watch how" videos) | 0%, partial, complete | L1 · BN · M |
| Connect channels hub | None connected, some connected, TikTok comments available / DMs "pending review", locked by plan | L1 · BN |
| Connect Facebook: FLB popup explainer → Page picker → permissions result | Missing permission, no Pages, Page already connected to another workspace, success | L1 · BN |
| Connect Instagram: IG Login → "Allow access to messages" instructions → verify | Setting not enabled, personal account (needs professional), success | L1 · BN |
| Connect WhatsApp: "know before you start" (Coexistence, card for Meta fees, 14-day phone activity) → Embedded Signup → history-sync consent → result | **Waitlisted (onboarding slots full)**, declined history, Business app too old, success, sync in progress | L1 · BN |
| Meta Business Agent routing conflict fix | Detected, fixed | L2 · BN |
| Add products: manual / CSV / demo data | — | L1 · BN |
| Delivery zones quick setup (inside/outside Dhaka charges) | — | L1 · BN |
| AI persona quick setup | — | L1 · BN |
| Test your AI (Test Lab embedded) | — | L1 · BN |
| Go-live checklist + AI on switch | Blockers listed, ready, live | L1 · BN · M |
| Demo workspace banner + exit demo | — | L2 · BN |

### 11.4 App shell and navigation

| Screen / component | Key states | Phase |
|---|---|---|
| Desktop sidebar (Home, Inbox, Orders, Products, Customers, AI Assistant, Automations, Analytics, Settings; Help & Tutorials at bottom) | Collapsed, locked modules with plan badge | L1 · BN · D |
| Top bar: workspace switcher, search / ⌘K, notifications, usage chip, language toggle, profile | — | L1 · BN · D |
| Mobile bottom tab bar (Inbox · Orders · Home · Notifications · More) + More menu | Unread badges | L1 · BN · M · D |
| Notification centre (single place for announcements, legal notices, PWA install prompt) | Empty, unread | L2 · BN · M |
| Command palette (⌘K) | — | L2 · BN |
| Global states: offline, reconnecting, session expired, permission denied, 404, 500, maintenance/incident banner, impersonation banner (tenant view) | — | L1 · BN · M |
| Plan limit / upgrade modal | 80%, 100%, feature locked | L1.5 · BN · M |

### 11.5 Home

| Screen | Key states | Phase |
|---|---|---|
| Home dashboard: KPI tiles (conversations, AI-handled %, waiting on human, orders) | New workspace, normal | L1 · BN · M · D |
| + AI-closed revenue, channel health card, setup checklist, cost meter, waiting chats, recent orders, handoff reasons | No channel connected, channel broken, credits low, AI paused at zero | L2 · BN · M · D |

### 11.6 Inbox (desktop)

| Screen | Key states | Phase |
|---|---|---|
| Conversation list: filters (channel, status, assignee, tag, AI/human), search | Empty (no channels), empty (all done), loading, filtered no results | L1 · BN · D |
| Thread view: messages (customer / AI / human / automation / system / internal note bubbles), attachments, voice note with transcript, product cards, order card | AI handling, human took over, returning to AI timer, customer blocked | L1 · BN · D |
| Customer side panel: identity (merged channels), tags, notes, orders, LTV, refused count, risk score | New customer, repeat customer, merged identity | L1 (basic) → L2 · BN |
| Composer: text, emoji, attachments, saved reply picker, AI draft | Window open; **window closing (<1 h countdown)**; **window closed → next legal action menu** (Human Agent 7-day reply, WA template, call task); WA free-tier warning; sending failed with reason | L1 (countdown, closed lock) → L2 (full menu) · BN |
| Handoff banner (reason, AI summary, suggested reply) | — | L1 · BN |
| AI reply "facts used" expander (sources, price check ✓) | Verified, verifier blocked | L2 · BN |
| Internal note + @mention | — | L1 · BN |
| Saved replies picker and manager | Empty | L2 · BN |
| Create order from chat (drawer) | Draft, sent for confirmation, confirmed | L1 · BN |
| Assign / reassign dropdown, tag picker | — | L1 · BN |
| Comments view: feed by post/ad, comment detail, public reply, private reply opener, hide/delete | Private reply already used, >7 days (expired), hidden | L1 · BN |
| Bulk actions, saved views | — | L2 · BN |
| Keyboard shortcuts sheet | — | L2 |
| WhatsApp history-sync in progress state in list | — | L1 · BN |

### 11.7 Inbox (mobile agent views, 375)

| Screen | Key states | Phase |
|---|---|---|
| Mobile conversation list with filter chips (Waiting, Mine, All, AI) | Empty, offline, pull-to-refresh | L1 · BN · M · D |
| Mobile thread | AI handling, human, window closing, window closed | L1 · BN · M · D |
| Mobile composer with quick actions (saved reply, attach, take over / give back) | Keyboard open, sending, failed | L1 · BN · M · D |
| Customer panel as bottom sheet | — | L1 · BN · M |
| Create order bottom sheet | — | L1 · BN · M |
| Comment reply on mobile | — | L1 · BN · M |
| Push notification permission prompt + notification examples (new chat, handoff, order) | Denied | L2 · BN · M |
| Mobile notifications / task list | Empty | L2 · BN · M · D |
| PWA install prompt (once, in notification centre) | — | L2 · BN · M |

### 11.8 AI Assistant

| Screen | Key states | Phase |
|---|---|---|
| Persona & language (business type, tone, honorifics, reply language, AI disclosure text) | Unsaved changes | L1 · BN |
| Knowledge: sources list (Q&A, files, URLs) with sync status | Empty, processing, failed file | L1 (Q&A + files) → L2 (URLs) · BN |
| Q&A editor | — | L1 · BN |
| Source detail with chunks + retrieval test box | — | L2 · BN |
| Test Lab: sandbox chat as customer (choose channel preview: Messenger / IG / WA) | — | L1 · BN |
| Test Lab: saved test cases, run results | Pass/fail | L2 · BN |
| Test Lab: simulations, regression results | — | P2 · BN |
| Guardrails & escalation (handoff rules, topics to decline, auto-return timer) | — | L1 (basic) → L2 · BN |
| Versions: draft / published / rollback, change log | — | L2 · BN |
| Unanswered questions (teach) | Empty | L2 · BN |
| Autonomy level | — | L2 · BN |
| AI on/off per channel | Paused (credits), paused (manual) | L1 · BN · M |

### 11.9 Automations

| Screen | Key states | Phase |
|---|---|---|
| Playbooks gallery | Active, inactive, locked by plan | L1 · BN |
| Playbook editor: welcome message (incl. voice note) | — | L1 · BN |
| Playbook editor: comment → public reply + private DM (keywords, per-post overrides, randomised replies) | — | L1 · BN |
| Playbook editors: follow-up (quiet hours), order confirmation, incomplete order, office hours | Window-violation warning | L2 · BN |
| Run log | Failed runs with reason | L2 · BN |
| Eid / peak mode | On/off | L2 · BN |
| Flow canvas, node drawers, broadcast composer with Meta cost estimate, WA template manager | Template rejected | P2 · BN |

### 11.10 Customers (CRM)

| Screen | Key states | Phase |
|---|---|---|
| Contacts list (filters, tags) | Empty | L1 (basic) → L2 · BN · M |
| Contact profile (timeline across channels, identities, orders, notes) | Merge suggestion | L2 · BN · M |
| Leads pipeline (board + list) | — | L2 · BN |
| Import / export CSV | Mapping, errors | L2 · BN |
| Segments, call tasks | — | P2 · BN · M |

### 11.11 Products and orders

| Screen | Key states | Phase |
|---|---|---|
| Products list | Empty, out of stock, plan limit reached | L1 · BN · M |
| Product editor (variants matrix, images, stock, price, ref links + QR) | — | L1 (no ref links) → L2 · BN |
| CSV import with preview and Bangla/English header mapping | Row errors | L1 · BN |
| Orders list with status tabs | Empty | L1 · BN · M · D |
| Order detail (timeline, customer, items, delivery charge, courier, risk score) | Draft, awaiting customer confirmation, confirmed, booked, delivered, returned, cancelled | L1 → L2 · BN · M |
| New / edit order form | — | L1 · BN · M |
| Incomplete orders | — | L2 · BN · M |
| Delivery zones with address tester | — | L1 · BN |
| Courier: Steadfast connection + booking (single and bulk) | Invalid keys, booking failed | L1.5 · BN |
| Pathao / RedX, payment links, WooCommerce sync, coupons | — | P2 · BN |
| Voice confirmation call log on order | Answered, confirmed, no answer, cancelled | P3 · BN |

### 11.12 Analytics

| Screen | Key states | Phase |
|---|---|---|
| Overview | No data yet | L2 · BN · D |
| AI performance (resolution, handoff reasons, response time, 👎 rate) | — | L2 · BN |
| Sales report + CSV | — | L2 · BN |
| Cost & usage (AI replies, credits, forecast, WhatsApp free tier and Meta fees per number) | — | L2 · BN |
| Agents, attribution, CSAT | — | P2 · BN |

### 11.13 Channels

| Screen | Key states | Phase |
|---|---|---|
| Channels list | Healthy, warning, broken | L1 · BN |
| Channel detail / health grid (connection, token, webhook, routing, WA quality and tier, Coexistence phone-activity) | Each check failing | L1 (basic) → L2 · BN |
| Reconnect flow | — | L1 · BN |
| Disconnect confirmation | — | L1 · BN |

### 11.14 Team

| Screen | Key states | Phase |
|---|---|---|
| Members list | Pending invite, seat limit reached | L1 · BN |
| Invite member modal | — | L1 · BN |
| Roles (system roles; permission matrix in P2) | — | L1 → P2 · BN |
| Teams / groups | — | L2 · BN |
| Audit log (incl. support access entries) | — | L2 · BN |

### 11.15 Billing (BDT)

| Screen | Key states | Phase |
|---|---|---|
| Plan & usage (current plan, renewal date, AI replies used, top-up credits) | Trial, active, grace, suspended | L1.5 · BN · M |
| Choose / change plan (monthly / annual) | Downgrade warnings | L1.5 · BN · M |
| Top-up packs | — | L1.5 · BN · M |
| Checkout: bKash / SSLCommerz (Nagad, Rocket, cards) | Redirect, success, failed, cancelled, pending verification | L1.5 · BN · M |
| Invoices and receipts (BIN field, Mushak-ready PDF) | — | L1.5 · BN |
| Renewal reminder and grace-period states (in-app) | T-3, T-0, grace, suspended | L2 · BN · M |
| Meta WhatsApp fees explainer (free 1,000, card needed, CTWA free window) | — | L1 · BN |

### 11.16 Settings

| Screen | Key states | Phase |
|---|---|---|
| Workspace (name, logo, timezone, digits, default language) | — | L1 · BN |
| Profile & security (password, 2FA, sessions / sign out everywhere) | — | L1 → L2 · BN · M |
| Notification preferences | — | L2 · BN · M |
| Business info (hours, policies, payment methods, DBID) | — | L1 · BN |
| Support access (grant / revoke time-boxed access) | Active grant | L2 · BN |
| Data & privacy (export, delete workspace with 30-day recovery) | — | L2 · BN |

### 11.17 Help, tutorials and support

| Screen | Key states | Phase |
|---|---|---|
| Tutorials page (simple list) | — | L1 · BN · M |
| Tutorials page (categories, search, continue watching, recommended) | Empty search | L2 · BN · M |
| Video player page (chapters, captions, transcript, "do this now", helpful?) | Data-saver mode, video failed to load | L2 · BN · M |
| Contextual "watch how" mini-player drawer | — | L2 · BN · M |
| Contact support / new ticket form | Submitted | L2 · BN · M |
| My tickets list + ticket thread | — | L2 · BN · M |

### 11.18 Admin console (operator, English, desktop)

| Screen | Key states | Phase |
|---|---|---|
| Admin sign in + mandatory 2FA | Wrong code, IP not allowed | L1 |
| Overview dashboard | — | L1 (basic) → L2 |
| Tenants list | Filters, no results | L1 |
| Tenant detail: Overview tab | Trial, active, suspended | L1 |
| Tenant detail: Members, Channels, Usage & AI cost tabs | — | L1 |
| Tenant detail: Subscription & invoices, Credits ledger, AI config, Tickets, Notes, Audit tabs | — | L2 |
| Tenant actions: suspend, extend trial, change plan, reset 2FA, delete (two-person approval) | Approval pending | L2 |
| Start impersonation modal (reason, ticket, mode, duration) | — | L1 |
| Impersonation banner (in tenant app) + session log | Time running out, ended | L1 |
| WhatsApp onboarding slots + waitlist | Cap reached | L1 |
| Plans & entitlements editor | Draft version, published, grandfathered | L1.5 |
| Promo codes | — | L2 |
| Subscriptions list | Past due, grace | L1.5 |
| Payments list + payment detail (gateway IDs, IPN status, refund) | Failed, pending, refunded | L1.5 |
| Manual payment marking (proof upload) | — | L1.5 |
| Invoices list | — | L2 |
| Usage & AI costs (by tenant, model, day; margin) | Anomaly alert | L1 (per tenant) → L2 |
| Credit adjustment modal + approvals | Needs approval | L1.5 |
| Meta channel health (all connections) | Broken, at risk | L1 |
| Webhook monitor (rates, lag, DLQ + replay) | Alerting | L1 (DLQ) → L2 |
| Message delivery failures (by error code, explanation, retry) | — | L1 |
| AI quality review queue + review item detail (rubric) | Empty queue | L2 |
| Eval sets & model runs | — | P2 |
| Feature flags (global / plan / tenant, % rollout, kill switch) | — | L1 |
| Announcements list + editor (targeting, schedule, preview BN/EN) | Scheduled, live, expired | L2 |
| Support tickets inbox + ticket detail with tenant panel | SLA breached | L2 |
| Video tutorial CMS: list, editor, placements, analytics | Draft, published | L2 |
| System health | Degraded, incident | L1 (links) → L2 |
| Compliance: data deletion / DSAR queue | — | L1 (log) → L2 |
| Audit logs | — | L1 |
| Admin users & roles (permission matrix) | — | L1 |
| Platform settings (Meta rate table, LLM price table, FX, VAT) | — | L2 |

### 11.19 Component library additions (beyond 00 §9.3)

Channel badge (incl. TikTok), window countdown chip, next-legal-action menu, WhatsApp free-tier meter, "watch how" link + mini player, video card with progress, plan-lock badge, impersonation banner, health check row, error-code explainer row, credit ledger row, approval chip (two-person), Bangla/English toggle, ৳ amount with lakh grouping.

---

## 12. Updated open questions (remaining)

| # | Question | Needed by |
|---|---|---|
| O1 | Team size and budget (A2). Can 3 engineers + 1 designer be in place by 2026-12-14? | This week |
| O2 | Which legal entity owns the verified portfolio, and does it hold a trade licence, TIN and bank account for bKash/SSLCommerz? | This week |
| O3 | Production domain name and brand logo (for the app icon and legal pages) | This week |
| O4 | Approve the three-step launch plan (L1 → Ramadan cohort → public after Eid) | 2026-12-14 |
| O5 | Approve or revise the pricing in §4 before the billing screens are designed | 2027-01-10 |
| O6 | Prices VAT-inclusive or "+VAT"? (needs tax adviser) | 2027-01-31 |
| O7 | TikTok scope after report 11 | Resolved: see §9 |
| O8 | Who records the Bangla tutorial videos (founder voice, hired presenter)? | 2026-12-28 |
| O9 | Legal opinion on using merchant-exported WhatsApp chats in the eval set (§2.7) | 2027-01-10 |
