
## 08 Automations (page `3:13`)

All frames use library instances, Semantic variables, BN/EN text styles and Bangla digits (technical IDs and EN/Mono stay Latin). Screens inside the app use an App Shell clone (Bangla nav, Automations active).

**Section A · List & template gallery (`33:713`)**
- `33:714` List / Light. KPI cards, 7-day runs chart, AI insight card, Eid/peak-mode toggle, filters, and an 8-row table (status, trigger, runs, success bar, last run, toggle). Includes a failed row (24h window) and the plan-limit footer.
- `33:5898` Template gallery / Light. Category pills and 9 templates with Bangla descriptions. Channel constraint notes on cards; lead qualification is locked by plan (Pro).
- States: Empty `33:9250` · Loading `33:9369` · Error `33:9438`

**Section B · Template setup wizard, MVP (`33:23446`)**
- `33:23447` Step 1, trigger. Pages (TikTok disabled), post picker, keywords + AI intent, live FB preview.
- `33:33721` Step 2, public replies. Randomised replies, per-post override, human-like delay.
- `33:34566` Step 3, private DM. Product card, quick replies, Meta one-reply rule, Messenger preview, AI insight.
- `33:60031` Step 4, review, test & activate. Checklist with an Instagram warning, test trace, toast, impact estimate.
- `33:60728` Follow-up editor with a 24h-window violation. Includes fixes, window timeline, quiet hours (incl. Jumu'ah) and channel rules.

**Section C · Flow builder, Phase 2 (in section "C · Flow builder")**
- `36:75008` Canvas / Light. Contains:
  - Header with view switch (editor / run logs / versions), test and publish.
  - Node palette (5 categories, hover state).
  - 10 Flow Node instances at 70% zoom: trigger, action, wait-for-reply, condition, AI, delay, branch.
  - Elbow edges with Yes/No labels.
  - A 24h-window warning on the follow-up node, plus a live-count info chip.
  - Drop zone with a dragged palette item.
  - Toolbar, validation pill, zoom controls, minimap.
  - AI node config panel.
- `37:4152` Canvas / **Dark**: the same frame with the Semantic mode set to Dark.
- `37:4403` Validation errors. Error nodes, an orphan node, issues panel, publish disabled with tooltip.
- `37:46489` Test run. Executed path highlighted, step chips, current node, test-mode banner, simulated chat, collected variables, step controls.
- `38:6203` Run history & per-contact logs. KPIs, filter chips, runs table, contact timeline drawer with Meta error #10 detail, AI fix tip.
- `40:6408` Publish & version history. Publish modal with diff, warning, in-flight contacts choice and note; versions panel v1–v4.
- `40:7530` Empty canvas (new flow). Start-with-trigger card, template shortcuts, video link.

**Local components (section "Local components", x 9000):** `36:60637` Local/Palette Item (State=Default|Hover|Dragging; Label, Icon swap) · `36:60662` Local/Node Annotation (Type=Warning|Error|Info; Label).

**Open issues**
- Wait-for-reply and branch reuse the Delay and Condition Flow Node variants with swapped icons. The library could add dedicated `Type=Wait` and `Type=Branch` variants.
- Edges are token-stroked vectors, not Flow Edge instances: Flow Edge is fixed-height and vertical only.
- The publish modal and the builder panels are custom token-bound frames: Modal and Drawer slots can't take children without detaching.
- Inside node instances, the Type label in the Overline style is uppercase-styled; this is fine for Bangla.

## 06 AI Agent (page `3:11`)

All frames use the 1440 App shell: Sidebar Nav Item instances with Bangla labels and "AI এজেন্ট" active, plus a Top Bar instance with the breadcrumb set. Colours, spacing and radius are bound to Semantic/Primitive variables, and text uses BN/EN text styles. Cards use `Elevation/xs`.

**Section "Flow 1 — Overview & AI on/off"**
- `33:8085` AI Agent / Overview / Light contains:
  - "Draft v13 unpublished" banner, 9-tab module nav and 4 KPI cards
  - 14-day AI-resolved vs handoff bar chart
  - Per-channel AI on/off rows: Messenger and Instagram on; WhatsApp paused (manual); FB comments draft-only; TikTok "pending review" with a disabled toggle
  - "Teach the AI" unanswered preview, an AI insight card and recent-changes feed with avatars
  - Right rail: persona summary, model tier (Standard selected, Pro locked "শীঘ্রই"), credits meter with top-up, KB health and guardrails summary

**Section "Flow 2 — Configure"**
- `33:19819` Persona & Language / Unsaved changes contains:
  - Business type, AI name, tone segmented control, honorifics, reply-language mirroring (বাংলা/Banglish/English) and AI disclosure line
  - Live preview of a Banglish reply with a "why it answered this way" panel
  - Dark unsaved-changes bar
- `33:28160` Instructions editor / Draft contains:
  - General instructions and plain-language "যখন … তখন …" rule cards (drag order, toggles, changed/new badges)
  - One rule in edit mode with an "AI যেভাবে বুঝেছে" interpretation and a conflict warning
  - Draft → test → publish steps showing 11/12 tests passed and 1 failure, a v12 diff and writing tips
- `33:51606` Guardrails & Handoff contains:
  - KPIs, locked hard rules (price/stock verifier with the last blocked reply shown), topics to avoid as chips, decline message and confidence threshold
  - Handoff triggers with 7-day counts, reason and summary internal note, routing team with online avatars, auto-return timer, and a note on HUMAN_AGENT 7-day and the WhatsApp template rule

**Section "Flow 3 — Test, publish & versions"**
- `33:66339` Test Lab Playground / Light and `33:68308` Dark (Dark is a clone with the Semantic mode set to Dark) contain:
  - Simulated Messenger chat in Banglish with a product card and a typing indicator
  - Channel / customer / language setup and saved test cases (pass/fail)
  - Reasoning panel: confidence 0.91, language and intent detected, price and stock check, sources with relevance scores, rules and guardrails applied, and a tool-call trace
  - Feedback and "fix answer" actions
- `33:78292` Versions & Rollback contains:
  - Version timeline: draft, live, previous, and a rolled-back version with its reason, plus rollback buttons
  - v12→v13 diff: side-by-side rule, added rule and settings table
  - Pre-publish impact check with an AI insight

**Local helpers:** a script helper library is stored as shared plugin data on page `3:11` (namespace `ecomai`, key `prelude`). This is build tooling only; no library components were edited and no local components were created.

**Added after the limit reset:**
- Flow 1 additions:
  - `37:10994` State: AI paused because credits ran out. Includes the red explainer, waiting-chat counts, top-up CTAs, every channel paused, and an AI insight about waiting order chats.
  - `37:11593` State: loading skeleton.
  - `37:43060` Mobile 375: AI on/off per channel, with the master toggle, credits, channel list and bottom tab bar.
  - `37:43258` Mobile 375: "Pause AI" bottom sheet with 1 hour / until tonight / until I turn it on.
- Flow 3 additions:
  - `36:63854` Publish v13 confirm dialog: pre-publish checklist, affected channels, staged rollout (20% first) and change note.
  - `36:63974` Rollback to v11 confirm dialog: v12 vs v11 metrics, what you lose, reason, and a Danger CTA.
  - `37:40445` State: Test Lab price/stock mismatch blocked. Shows the blocked draft next to the corrected reply, verifier detail, the root-cause source, and a backup-model warning.
- Flow 4 (Learn) additions:
  - `36:69094` Unanswered questions queue: clusters with frequency and phrasings in Bangla, Banglish and English. One cluster is expanded with an AI-suggested answer (with source), the edit box, the save-as FAQ/rule choice, and "send to the 3 customers still inside the 24h window". Right rail: teaching progress, a leaderboard, an insight and tips.
  - `37:40612` State: unanswered queue empty. Celebratory illustration composition, stats and CTAs.
  - `36:73040` AI quality review: 👍/👎 KPIs, a filterable list of rated replies and an error-type breakdown. The detail pane shows the conversation, the Disliked feedback, "why the AI said this" (a stale PDF beat a newer web page), the correction form that saves as an answer and removes the stale source, and a follow-up to the customer.
  - `36:78481` AI usage & credits: run-out alert, KPIs, daily credit chart with forecast and run-out day, breakdown by channel and by feature (text, voice notes, comments, free Test Lab), top-up packs (bKash), at-limit behaviour, alerts and a credit ledger.
- Digits: Bangla-digit conversion has been applied to all text on page 06, except technical IDs, mono text, Banglish/English strings, and versions like v13.
- Sections on page 06 were re-stacked so they no longer overlap.

**07 KB follow-up (done by the 06 agent):**
- Checked KB Sources `33:18841` visually. It renders correctly.
- Enriched the four older state frames:
  - `33:32781` empty: video link, 3-step setup checklist, AI insight.
  - `33:32856` loading: status line.
  - `33:32897` crawl blocked: crawl log in mono, impact stats, insight, video link.
  - `33:33007` file too large: size meter, page analysis, "use catalog sync instead" insight, re-upload dropzone.
- Re-fitted the sections on page 07.
- KB frames still use Latin digits. They are left for the separate digit-conversion pass.

**Open issues:**
- Bangla text inside library instances is switched to BN styles by override (the components default to EN styles).
- In the Overview chart, the y-axis labels are illustrative and not exactly to scale.
- Empty auto-layout spacers defaulted to 100px height and were fixed to 1px. Recheck the Versions timeline cards for leftover gaps.

## 05 Comments (page `3:10`) — DONE

**Section "Comments — Main flow" (`33:2323`)**
- `33:2324` Comments / Default / Light (1440×1024). Header with stats, channel tabs (All / FB / IG / TikTok / Ad comments) and AI auto-reply + moderation chips. Below it, three panes:
  - post list with tinted thumbnails, counts and an intent breakdown bar;
  - comment stream grouped by post: AI insight card, rule chip, intent tags, AI status, nested AI reply, auto-hidden summary;
  - detail panel: public reply (AI draft), private reply DM with button opener and the 7-day/once rule, per-post automation (keywords → reply + DM).
- `33:29727` Dark variant of the same screen (Semantic mode = Dark).
- `33:40947` Ad comments + bulk select: bulk hide/like/AI-reply bar and toast with undo.

**Section "Comments — Moderation & Automation"**
- `33:86367` Moderation review queue: KPI cards, queue table (scam/spam/abuse/competitor/complaint rows with AI reason and confidence, unhide/block), AI moderation rules card (toggles, sensitivity, blocklist, learning tip), TikTok hide-only note.
- `36:72264` Automation rule editor (playbook: comment → public reply + DM), 1440×1564:
  - 5 step cards: posts/ads/channels, keywords + AI intent, 3 randomized public replies, DM with opener buttons, safety conditions;
  - TikTok reply-only notice;
  - live FB preview + Messenger DM;
  - 7-day results with a bar chart;
  - video help card.

**Section "Comments — States" (`36:78248`)**
- `36:78249` Empty — no channel connected.
- `36:78311` Empty — all caught up.
- `36:78359` Loading skeleton.
- `36:78396` Error — token expired.
- Detail-panel states:
  - Private reply already used
  - Private reply expired (>7 days)
  - Hidden comment
  - TikTok — no comment-to-DM (disabled DM button with tooltip explaining BD restriction; DM inbox pending review)
- `37:41846` Mobile reply (375×812): post strip, comment, AI suggestions, composer with Public / Private DM toggle.

## 11 Channels (page `3:16`) — DONE

**Section "Channels — List & health"**
- `37:47850` Channels / List / Light. Contents:
  - error banner for an expired token and 4 summary KPIs;
  - channel table: Messenger, FB comments, Instagram, WhatsApp, TikTok and a broken FB page. Each row has a status badge and health chips (token / webhook / last message / payment / DM review), a daily volume sparkline, and Manage or Reconnect;
  - "add channel" cards with plan usage bars, the TikTok card (comments on / DMs in review), and a plan-locked card (2nd WhatsApp number on Pro).
- `40:35263` WhatsApp detail — health grid. Contents:
  - header with number, WABA ID and Coexistence badge;
  - "Meta payment method missing" warning;
  - 9 health cards: connection, token, webhook, display name (in review), messaging tier with usage bar, quality rating scale, Coexistence phone activity (9 of 14 days), Meta payment method, routing;
  - monthly WhatsApp cost card and event log.

**Section "Channels — Connect flows" (`41:1087`, 600–640 modal cards with steppers)**
- Facebook (Facebook Login for Business):
  - 1 Explainer
  - 2 Page picker (plan limit 2/3, page already connected, page in another workspace)
  - 3 Success
  - Error — missing permission
- TikTok:
  - 1 Explainer (comments available / DMs in review / no comment-to-DM in BD / ad comments soon)
  - 2 Connected — DMs pending review
- Instagram (Instagram Login):
  - 1 "Allow access to messages" instructions (3 phone-step cards)
  - Error — personal account
  - 3 Success
- WhatsApp (Embedded Signup):
  - 1 Know before you start: Coexistence, card for Meta fees, 14-day phone activity, plus a checklist
  - 2 Embedded Signup popup guide (generic schematic, not a Meta replica), with a warning to pick "existing app"
  - 3 History sync consent
  - 4 Success — display name pending, Tier 1, quality high, payment missing, sync progress
  - Waitlisted (onboarding slots full)

**Section "Channels — Errors & states" (`41:65713`)**
- `41:65714` Reconnect — token expired: modal over the list with scrim; shows impact numbers, the "7 days backfilled" note, steps and the error code.
- Disconnect confirmation: consequences list plus "type the last 4 digits" input.
- Plan locked — upgrade: Growth vs Pro plans with a prorated price note.
- Empty — none connected: hero with channel marks, CTAs and 3 tip cards.
- Loading skeleton.

**Local components:** none. Only library instances and local frames are used.

**Notes / open issues:**
- Bangla digits were applied to new frames and converted on earlier ones. A few component-property texts (sidebar nav counts in older shells, some segmented labels) may still show Latin digits — leave for the global digit pass.
- Phone numbers, IDs and error codes stay Latin (EN/Mono).
- `findOne` on freshly cloned App Shell instances sometimes returns null. The workaround is to traverse by child path.
- Top-bar search placeholder is still English (component default).


## 07 Knowledge Base (page `3:12`)

**Flow 1 — Sources** (section `33:14412`)
- `33:18841` Sources / Light:
  - Header with a "watch how" link, KPIs (18 sources, 2,346 chunks, 82% coverage, last sync) and type tabs with search and filter.
  - Source table: website + sitemap, WooCommerce catalog (live price/stock), PDF, DOCX processing with a progress bar, FAQ, text snippet, a file that is too large (25 MB > 20 MB) and a blocked crawl (robots.txt / 403). Each row has a "used in answers" sparkline.
  - Right rail: AI insight, coverage gaps, catalog check, sync errors.
- `33:26160` Add source modal: picker for 5 types, upload area, file rows including a "too large" error.
- `33:32781` Empty state · `33:32856` Loading · `33:32897` Error / crawl blocked · `33:33007` Error / file too large.

**Flow 2 — Website crawl** (section `33:43709`)
- `33:43017` Crawl setup: sitemap detection, include/exclude paths, max pages, robots.txt, re-crawl schedule, crawl preview.
- `33:47791` Crawl in progress:
  - Progress 148/312 and a stepper.
  - Live page list with done / duplicate / skipped / 403 / queued statuses.
  - "Just learned" facts, each with its source page.
  - Conflict card: PDF says 3 days, website says 7. The AI hands these questions to a human until the merchant resolves it.

**Flow 3 — Source detail & FAQ** (section `33:60029`)
- `33:59247` Source detail:
  - Chunk cards with tokens, usage, and edit/exclude actions.
  - Retrieval test with a Banglish query: ranked results with relevance scores and a 0.45 cut-off, then a draft answer with citations, confidence and the conflict warning.
- `33:67330` FAQ editor:
  - Question with Bangla, Banglish and English variations.
  - Answer with a live `{ডেলিভারি_চার্জ}` placeholder.
  - Tags, channels, linked products, preview and performance card.
  - Unsaved bar with ⌘S.

**Flow 4 — Coverage & sync** (section `33:80459`)
- `33:79515` Coverage gaps & sync:
  - Topic coverage with good / partial / gap / conflict badges.
  - AI-clustered unanswered questions with "add answer".
  - Sync timeline and source health.

**Local components:** none. Two plain-frame compositions were used instead: the FAQ preview chat bubbles (the library bubble is fixed at 400px) and the add-source dialog (the Modal slot can't take children).

**Open issues:**
- `33:18841` was enriched after its last screenshot and still needs a visual check (the Figma MCP limit was reached).
- On the coverage screen, the "unanswered questions" KPI shows a red down arrow, although fewer is better. The KPI component has no "lower is better" option.
- The breadcrumb has a fixed width and cuts off long labels.
- The Dropzone "Uploading" state has a hard-coded file name.
- The KB Flow 1 state frames were built before the "premium" direction arrived and may need more richness.

---

## 04 Inbox (page `3:9`)

Desktop 1440 wide, Bangla-first. Layout: collapsed sidebar (72) · views/filters rail (200) · conversation list (328) · thread (fluid, ~528) · customer panel (312). Main frames are 1440×1120 so more of the thread is visible.

### Sections and frames
| Section | Frame | Node |
|---|---|---|
| A · Inbox — main | Inbox / Default / Light | `33:2822` |
| | Inbox / Default / Dark (Semantic mode = Dark; Theme Switch set to Dark) | `33:38242` |
| B · Thread states | Inbox / AI handling + Note @mention / Light (AI banner, incoming image, AI order card, AI typing, note composer, mention picker) | `33:56225` |
| | Inbox / Window closed · WhatsApp template-only / Light (template list with preview and Meta fee, call task, free-tier meter) | `33:70252` |
| | Inbox / Window closed · Messenger HUMAN_AGENT / Light (640 wide; next-legal-action menu, HUMAN_AGENT 7-day chip and policy hint, send failed with reason and retry) | `33:79018` |
| C · Actions | Inbox / Create COD order drawer · Draft / Light (AI autofill, line items with qty, address, courier, partial-advance payment, COD summary, risk note) | `33:91773` |
| | Create order / Sent for confirmation | `33:92250` |
| | Create order / Confirmed | `33:92311` |
| | Inbox / Bulk actions + Filters open / Light (selectable rows, bulk bar, filter popover, "save as view", success toast with undo) | `33:99738` |
| D · States (880×640) | Empty (no channels) `34:112960` · Empty (all done, with AI tip and today summary) `34:113080` · No results (filtered) `34:113182` · Loading skeleton `34:113297` · Channel disconnected `34:113373` · WhatsApp history sync `34:113536` · Customer blocked `34:113672` | |
| E · Overlays | Product picker `34:122464` · Saved replies picker `34:122627` · Assign dropdown `34:122662` | |

Sections: A `34:124100`, B `34:124104`, C `34:124109`, D `34:124115`, E `34:124124`.

### What the main screen covers
- **Rail:** views with counts (সব খোলা, আমার, অ্যাসাইন হয়নি, মানুষ দরকার, AI চালাচ্ছে, @ উল্লেখ, স্নুজ, সমাধান), channels with official logos (TikTok shown dimmed with "রিভিউ"), team with online status and load, and saved views.
- **List:** search, wrapping filter chips, and sort. Rows show selected, unread with count, SLA warning, AI-handled, assigned, @mention, order badge and resolved. Each row has a channel badge on the avatar.
- **Thread header:** status pill, collision warning ("নুসরাত-ও দেখছেন"), assign button and resolve.
- **Takeover banner:** reason and AI auto-return timer, with an "AI-কে দিন" button.
- **Messages:** ad-referral system message, incoming text, AI product card with feedback, AI text, voice note with AI transcript, handoff and assignment system messages, internal note with @mention, outgoing message.
- **Collision line:** "নুসরাত টাইপ করছেন".
- **Composer:** Reply/Note tabs, 24h window chip, AI suggested reply (use / edit / regenerate), saved-reply chips with shortcuts, draft, and a toolbar with attach, image, emoji, voice, saved replies, product picker, order and AI rewrite.
- **Customer panel:** tabs, identity merged across 3 channels, create-order CTA, LTV/orders/refused stats, lead-stage pipeline, courier fraud score (success rate, Steadfast/Pathao/RedX breakdown, advice), tags, custom fields, order history and notes.

### Local components (section `33:2238`, x=9000)
- `Inbox/Window Chip` `33:2279` (Open / Expiring / Closed / Human agent / Template only)
- `Inbox/Filter Chip` `33:2292`
- `Inbox/Quick Reply Chip` `33:2293`
- `Inbox/Field Row` `33:2300`
- `Inbox/Order Row` `33:2303`
- `Inbox/Panel Section Header` `33:2320`
- `Inbox/Handoff Banner` `33:16455` (Human active / AI handling / Needs human)

### Open issues
- **Composer component:** the library Composer `20:2012` has 100px-tall spacer frames that leave empty bands. The inbox uses a locally composed composer instead. The library component should be fixed.
- **English labels:** some library parts are English-only: Status Pill ("Human", "AI agent", "Pending"), Order Status Chip, the "Was this AI reply helpful?" feedback, and the order card's Read-receipt label. They need BN labels or a BN variant.
- **Long Bangla labels:** Sidebar Nav Item labels wrap when long, so saved-view names were shortened.
- **Unread rows:** they use a larger name style (BN/Title), inherited from the component.
- **Screenshot check:** the Figma MCP screenshot quota ran out partway through. Later frames were checked with in-script `node.screenshot()` instead. The Messenger HUMAN_AGENT frame was last checked before its messages were reordered.
- **Bound fills rendering black:** cloned frames with bound fills sometimes rendered black until re-resolved (fixed on the order step chips). Watch for this in other clones.
- **Not designed:** keyboard-shortcuts sheet (L2) and AI "facts used" expander (L2). The Comments view belongs to page 05.

---

## 13 Team (page `3:18`) · 14 Billing (page `3:19`) · 15 Settings (page `3:20`)

Built from 01-product-plan-v2 §11.14–11.16 and §4. Desktop 1440 with the app shell rebuilt from library instances (Sidebar Nav Item, Top Bar with breadcrumb, Progress). All colours, spacing and radii are bound to Semantic/Primitive variables, all text uses BN/* or EN/* styles. Bangla copy, Latin digits, and ৳ amounts use lakh grouping. Sections are stacked top to bottom with 200px gaps, and each frame has a label above it.

### 13 Team
| Section | Frame | ID |
|---|---|---|
| Members `33:4143` | Team / Members / Light (seat card, KPIs, filters, members table with a pending invite, AI 2FA tip, onboarding video card) | `33:3290` |
| | State · Seat limit reached (warning banner, disabled invite button, add seat ৳200 or go Pro) | `33:17153` |
| | State · Empty (owner only) | `33:17244` |
| | State · Loading | `33:17304` |
| | State · Error | `33:17333` |
| | Invite member modal (email or SMS, role cards incl. custom role marked Phase 2, team, capacity, seat note) | `33:44004` |
| Roles & permissions `33:59010` | Role cards + permission matrix (owner/admin/agent/viewer + custom "অর্ডার ম্যানেজার" preview), AI tip | `33:57690` |
| Availability & hours `33:81439` | KPIs, today's coverage timeline (shifts, now marker, AI coverage), availability table (status, capacity, workdays, shift, auto-away), availability rules | `33:80461` |
| Auto-assignment `33:90788` | Default method (round-robin / least busy / manual queue), routing flow, 5 ordered rules with match counts, options, AI insight | `33:89891` |
| Teams & groups (L2) `33:101828` | Sales and Support group cards with stats and channels, add-group card | `33:101257` |

Local components: none. Every repeated element uses a library component.

### 14 Billing
| Section | Frames |
|---|---|
| Plan & usage `33:31933` | Overview Light `33:31089`, **Overview Dark `33:31936`**; states: Trial `33:46225`, Usage 80% `33:46312`, 100%/AI paused `33:46402`, Renewal T-3 `33:46477`, Payment failed `33:46556`, Grace `33:46633`, Suspended `33:46700`, Loading `33:46701`, Error `33:46735` |
| Plans `33:64413` | Plans (monthly/annual, ৳0/৳999/৳2,499/৳5,999, add-ons, comparison) `33:63426`; Downgrade warning modal `33:69229` |
| Top-up & checkout `33:102463` | Top-up packs + bKash/Nagad/SSLCommerz checkout (VAT-inclusive) `33:101831`; Redirecting `33:102483`, Success `33:102531`, Failed `33:102581`, Cancelled `33:102624`, Pending verification `33:102666` |
| Ledger & invoices `34:114607` | Credit ledger `34:113919`; Invoices `34:114610`; Invoice detail (Mushak-6.3, BIN) `34:136937` |
| WhatsApp Meta fees `34:137795` | Explainer (free 1,000, card in Meta Billing Hub, rates, CTWA free, worked example, estimator) `34:137153` |
| Mobile `34:142991` | Overview 375 `34:142558`; Checkout bKash 375 `34:142867` |

Local components (section `33:18707`): Local/WA Free-tier Meter `33:18706`, Local/Credit Ledger Row `33:18731`, Local/Payment Method Option set `33:18753`, Local/Plan Card `33:18839`.

### 15 Settings
| Section | Frames |
|---|---|
| Business & workspace `33:26157` | Business profile `33:25353`; Workspace `33:36511`; Business hours `33:37185`; states: Loading `34:120173`, Unsaved changes bar `34:120216`, Permission denied (viewer) `36:42968` |
| Notifications `33:54660` | Notifications (event × in-app/email/push/SMS, quiet hours) `33:53582`; Mobile 375 `33:54663` |
| Inbox setup `34:106007` | Saved replies `34:105209`; Tags `34:106025`; Custom fields `34:119075`; Saved replies empty `34:120057` |
| Integrations `34:127179` | Integrations (WooCommerce, Shopify, Steadfast, Pathao/RedX P2, SMS gateway, Sheets) `34:126235`; Sync failed state `34:127182`; API & webhooks `34:135324`; Connect Steadfast drawer `34:136136` |
| Security & privacy `35:14121` | Profile & security `35:13216`; Mobile 375 `36:42727`; Audit log (incl. support access) `35:14140`; Support access `36:17302`; Data & privacy `36:18058`; Delete workspace modal `36:18788` |

Local components (section `33:25328`): Local/Integration Card `33:25285`, Local/Session Row `33:25317`, Local/Settings Toggle Row `33:25326`.

### Open issues
- The sidebar plan chip uses Bangla digits ("১৮ দিন বাকি"); everything else uses Latin digits. Billing uses the renewal date 28 ডিসে 2026 to match that chip.
- The invoice seller name and BIN are placeholders.
- Input values render in the component's muted value colour, so they can read as placeholders. The Input component needs a "filled" style.
- The Invite modal overlay was cloned from the Members screen before the guidance cards were added to it.
- The mobile session list is built by hand rather than from Local/Session Row. Settings label columns are 280px instead of 360px to fit the 856px content column.
- An empty `v({fx:1})` spacer defaults to 100px tall. The ones found were fixed; watch for others.
- The Figma MCP call limit was hit once during the build and the call succeeded on retry.

---

## 09 Contacts CRM (page `3:14`) and 10 Orders & Catalog (page `3:15`)

**Sources:** 01-product-plan-v2.md §11.10, §11.11 and §5.4. Bangla-first copy. Frames use the App Shell pattern (cloned from `27:90`), with the nav and breadcrumb localized. Colours, spacing and radius are bound to Semantic or space/radius variables, and text uses the BN/* and EN/* styles. The Dark frames are made by setting the Semantic mode to Dark.

### Page 10 — Orders & Catalog
| Section | Frame | Node |
|---|---|---|
| Orders — List (`33:11920`) | Orders / List / Light | `33:10418` |
| | Orders / List / **Dark** | `33:21851` |
| | Orders / List / Empty (new workspace) | `33:21930` |
| | Orders / List / Loading skeleton | `33:22121` |
| | Orders / List / Error | `33:22252` |
| | Orders / List / Mobile 375 | `33:27766` |
| Orders — Detail (`33:45952`) | Order detail / Light — confirmed via button, high-risk fraud warning, Steadfast/Pathao booking, timeline, bKash advance | `33:45084` |
| | State panels: Draft `33:55734` · Awaiting confirmation `33:55796` · Confirmed `33:55856` · Booked/in transit + tracking `33:55955` · Delivered `33:56017` · Returned `33:56080` · Cancelled `33:56136` · Booking failed `33:56207` | |
| | Order detail / Mobile 375 | `33:65520` |
| Orders — Create & queues (`33:66337`) | New / edit order form (zone auto-detect, risk check, coupon) | `33:65685` |
| | Incomplete orders queue (24h window, HUMAN_AGENT, WA template) | `33:83244` |
| | Delivery zones + address tester | `33:84009` |
| Orders — Courier, payments & coupons (`33:90791`) | Courier settings (Steadfast connected, Pathao, RedX soon) | `33:90792` |
| | Courier settings / Invalid keys | `33:91277` |
| | Bulk booking / Confirm dialog | `33:91578` |
| | Bulk booking / Result (partial failure) | `33:91720` |
| | bKash payment link dialog (P2) | `33:97245` |
| | Coupons list (P2, AI negotiation cap) | `33:97368` |
| Catalog — Products (`34:108179`) | Products / Light (categories rail, AI-ready status, plan usage) | `34:107002` |
| | Empty · Loading · Out of stock · Plan limit reached · Error | `34:117982` · `34:118120` · `34:118218` · `34:118549` · `34:118665` |
| | Products / Mobile 375 | `34:118745` |
| Catalog — Editor, categories & import (`34:126219`) | Product editor (variants matrix, images, price ৳, AI readiness, chat preview, ref links + QR) | `34:124866` |
| | Categories (AI synonyms) | `34:132244` |
| | CSV import / Column mapping (BN/EN headers) | `34:132890` |
| | CSV import / Preview with row errors | `34:133503` |

**Local components** (section `33:10320`): Local/Order Row `33:10385`, Local/Order Table Head `33:10417`, Local/Order Card Mobile `33:27719`, Local/Mobile Bottom Tabs `33:27765`, Local/Product Row `34:106979`, Local/Product Table Head `34:107001`.

### Page 09 — Contacts CRM
| Section | Frame | Node |
|---|---|---|
| CRM — Contacts list (`34:142556`) | Contacts / Light (saved views and segments rail, tags, KPI strip, duplicate banner, bulk bar, filter chips) | `34:141131` |
| | Contacts / **Dark** | `36:56484` |
| | Empty · Loading · Error | `34:145821` · `34:145946` · `34:146051` |
| | Contacts / Mobile 375 | `34:146143` |
| CRM — Contact profile (`35:34701`) | Contact profile / Light (merge suggestion, merged identities, custom fields, AI summary, timeline, courier success ratio, fraud score, purchase history) | `35:33722` |
| | Merge duplicates / Compare dialog | `36:1941` |
| | Contact profile / Mobile 375 | `36:2225` |
| CRM — Leads pipeline (`36:31528`) | Board (kanban by stage, drag in progress, AI score, window chips) | `36:30486` |
| | List view | `36:31530` |
| CRM — Import / Export (`36:43074`) | Import upload · Column mapping · Validation errors · Export dialog | `36:43075` · `36:43199` · `36:43693` · `36:43974` |
| CRM — Segments, fields & tasks (`36:46605`) | Segment builder (P2) · Custom fields & tags · Call tasks (P2) | `36:46606` · `36:47417` · `36:48104` |

**Local components** (section `34:141037`): Local/Contact Row `34:141104`, Local/Contact Table Head `34:141130`, Local/Lead Card `36:30485`.

### Open issues / notes
- Order Status Chip has no "Draft" or "Packed" variant. "Packed" uses Status=Processing with its label overridden to প্যাকড, and "Draft" uses a Neutral Badge. Consider adding Draft and Packed variants to the library.
- The KPI Stat Card delta text is not a component property, so it was overridden directly. Text inside library components (Order chip, Alert, Empty State) has its style swapped to BN/* per instance. A library-level BN variant would be cleaner.
- The Progress Bar fill is a fixed-width child, not driven by Value. Fills were resized per instance; consider a Value-driven fill.
- Product and order images are tinted placeholders with icons. No real photography was used.
- The mobile bottom tab bar is a local component. Reconcile it with 18 Mobile Inbox if that page builds its own.
- The `bg/*` variables can't be used as strokes, because their scope excludes stroke and the result renders black. Use `border/*` for rings.

## 00 Public Site (page `31:87`, new, inserted before 01 Auth)
Desktop 1440 marketing layout with local nav + footer; Bangla default; premium direction applied (floating product preview, KPI sparkline card, social proof, testimonials/stats band).
- **Landing** (section `33:9247`): Light BN `33:8953` (hero + live chat mock + floating AI KPI & handoff cards, channels strip incl. TikTok "DMs soon", 6 features, pilot stats + 3 testimonials, how it works with watch-how, pricing teaser, tutorials teaser, FAQ, CTA band, footer) · Dark `33:20518` · EN toggle (top of page) `33:20785` · Mobile 375 `33:30813`
- **Pricing** (`33:62674`): Monthly `33:62125` (4 BDT plans, 30-day/annual toggle, AI quota chip, trial note, comparison table, top-ups ৳250/1,000/3,500, add-ons, WhatsApp Meta-fee table + worked example + card warning, FAQ) · State Annual selected `33:72777`
- **Legal** (`33:84747`): Privacy BN `33:84533` · Terms EN `33:84750` · Refund BN `33:84980` (TOC, plain-language summary, BN/EN switch, PDF, version history)
- **Data deletion** (`33:99605`): Instructions + code lookup `33:99340` · Request received `33:99608` · Completed `33:99665` · Code not found `33:99688`
- **Contact** (`34:111026`): `34:110745`
- **Beta waitlist** (`34:111331`): Form `34:111029` · Submitted (position #148, referral) `34:111393` · Already on list `34:111432`
- **Local components** (`33:2701`, far right): Local/Logo `33:2703`, Local/Public Nav `33:2710`, Local/Public Footer `33:2769`
- Open issues: no mobile for pricing/legal/contact; DS Progress Bar fill is fixed (~72%) so pricing worked-example and waitlist bars don't reflect values; "©" glyph missing in Noto Sans Bengali (replaced with year text).

## 01 Auth (page `3:6`)
Split layout: 600px solid `brand/primary` brand panel (local component) + raised form card; mobile 375; states as 560px frames.
- Sign up (`33:24443`): Light `33:24322`, Dark `33:24446`, Mobile `33:24581`, Validation errors `33:24737`, Email taken `33:24875`
- Verify email (`33:33406`): Light/timer `33:33285`, Mobile `33:33462`, Wrong code `33:33546`, Expired `33:33638`, Resend available `33:33719`
- Sign in (`33:46986`): Light `33:46859`, Dark `33:46989`, EN `33:47099`, Mobile `33:47313`, Wrong password `33:47446`, Locked `33:47571`, Google continuing `33:47640`
- Forgot/reset (`33:62861`): Forgot `33:62734`, Mobile `33:62921`, Sent `33:63003`, Reset form `33:63080`, Invalid link `33:63149`, Success `33:63205`
- 2FA setup L2 (`33:72145`): Scan & verify `33:72018`, Recovery codes `33:72310`
- 2FA challenge (`33:72606`): Light `33:72479`, Mobile `33:72650`, Wrong code `33:72728`, Recovery code `33:72774`
- Accept invite (`34:117245`): Valid `34:117118`, Mobile `34:117369`, Expired `34:117491`, Already member `34:117576`, Signed in as other `34:117702`
- Beta invite gate (`34:117898`): Default `34:117771`, Invalid `34:117979`
- Local components (`33:9553`): Logo `33:9569`, Google Button `33:9570`, Or Divider `33:9577`, Phone Input `33:9611`, Password Strength `33:9653`, OTP Input `33:9693`, Auth Brand Panel `33:13188`
- Open issues: mobile OTP uses rescale(0.84) (no Sm size); brand-panel chat bubbles hand-built (Chat Bubble text not exposed); EN sign-in keeps Bangla customer chat intentionally.

## 02 Onboarding (page `3:7`)
Wizard steps in focused layout; checklist/hub/connect flows in app layout (Local/App Sidebar + DS Top Bar).
- Welcome (`33:44967`): `33:44663`, Mobile `33:44970` · Business setup (`33:62004`): `33:61591`, Mobile `33:62007`
- Checklist (`33:74244`): Partial `33:73403`, Dark `33:74247`, 0% `33:85180`, Complete `33:85363`, Mobile `33:85429`, Watch-how drawer `33:85652`
- Channels hub (`33:94007`): Some connected (TikTok comments + DM pending review) `33:93351`, None `33:94010`, Locked by plan `33:94148`
- Facebook (`34:111854`): Explainer `34:111444`, Page picker `34:111857`, Success `34:112293`, Missing permission `34:112717`, No Pages `34:112809`, Connected elsewhere `34:112866`, Connecting `34:112928`
- Instagram (`34:123175`): Login `34:122750`, Allow messages `34:123178`, Verify success `34:123579`, Setting off `34:123955`, Personal account `34:124012`, Success toast `34:124063`
- WhatsApp (`34:130948`): Know before you start `34:130516`, Embedded Signup `34:130951`, History consent `34:131403`, Result+sync `34:131829`, Waitlisted `34:140327`, Declined history `34:140419`, App too old `34:140484`, Sync in progress `34:140554`, Success `34:140597`
- Routing conflict L2 (`34:140708`): Detected `34:140638`, Fixed `34:140711` · Add products `34:148017` · Delivery zones `34:148405` · AI persona `35:32924` · Test your AI `35:33260`
- Go-live (`36:9699`): Ready `36:9361`, Blockers `36:9702`, Live `36:9806`, Mobile `36:9880` · Demo workspace L2: `36:38166`, Exit demo `36:38823`
- Local components (`33:7341`): Logo `33:7343`, Watch How Link `33:7350`, Checklist Item `33:7507`, App Sidebar `33:10133`, Channel Connect Card `33:27472`, Meta Popup `33:27546`, Video Mini Player `33:27670`
- Open issues: DS Progress Bar (`11:745`) fill fixed ~72% — needs a library fix; mobile checklist watch-how link clipped; some app frames have empty space at the bottom; add-products/zones/persona/test-AI are desktop only.

## 16 Video Tutorials (page `3:21`) · 17 Notifications & States (page `3:22`) · 18 Mobile Inbox (page `3:23`)

Bangla-first, Latin digits, all colour/spacing/radius bound to Semantic variables, BN/EN text styles only. Dark frames use the Semantic `Dark` mode (`4:2`), not re-colouring.

### 16 Video Tutorials
| Section / frame | Node | States |
|---|---|---|
| Flow 1 — Tutorials library `33:4146` | Library / Light `33:4147` | Setup course 67% + next step, continue watching, category tabs (6 categories), recommended, support strip |
| | Library / Empty search `36:46184` | 0 results, suggested topics, ask-support CTA |
| | Library / Loading `36:46250` | Skeleton grid |
| | Library / Mobile 375 `36:46296` | Course progress, chips, continue card, list rows |
| | Player / Mobile 375 `36:46487` | Data saver 240p, next-step CTA, chapters, helpful |
| Flow 2 — Video player `36:10663` | Player / Light `36:10664` | Video with chapter-segmented scrubber, CC/360p/1x, Bangla caption, "এখনই করুন" CTA, helpful, chapters + transcript, playback settings, related, still-stuck |
| | Player / Data-saver `36:11324` · Failed to load `36:11375` | Poster + 240p/transcript; error + retry low quality |
| Flow 3 — Watch-how `36:64610` | Drawer open over Channels › WhatsApp connect `36:64611` | Context-synced chapter, related, support |
| | Floating mini-player `36:65047` · Mobile sheet `36:65410` | Minimised PiP; mobile bottom sheet |
| Flow 4 — Support & tickets `36:74005` | New ticket `36:74006` · Submitted `36:74467` · My tickets + thread `36:74512` · Mobile new ticket `36:74909` | AI deflection, attachments, context disclosure, live chat/WhatsApp/call options, timeline, resolve feedback |

Local components (section `33:2091`): **Video Card** set `33:2196` (Not started / In progress / Completed), **Watch How Link** `33:2197`, **Chapter Row** set `33:2227` (Default / Active / Done).

### 17 Notifications & States
| Section | Frames |
|---|---|
| Flow A — Notification centre `34:115369` | Light `34:115370`, Dark `34:116167`, Empty `34:116235`, Loading `34:116306` |
| Flow B — Feedback reference sheet `34:108204` | `34:108205`: when-to-use cards, toasts, inline alerts, global banners in priority order, do/don't |
| Flow C — Global pages `34:133936` | 403 `34:133937`, 404 `34:134244`, 500 `34:134576`, Maintenance `34:134638`, Offline `34:134717`, Session expired `34:135013` |
| Flow D — Limits `34:140752` | Plan limit 80% `34:140753`, Credits exhausted 100% modal `34:140842`, Feature locked `34:140954` |
| Flow E — Banners in context `34:148782` | Meta token expired on Channels `34:148783`, Impersonation / support view `34:149171`, AI paused + top-up modal `34:149521` |
| Flow F — Mobile states `35:25696` | Offline `35:25697`, 403 `35:25830`, 500 + toast `35:25950`, Credits sheet `35:26112` |

Local components (section `33:99169`): **Global Banner** set `33:99299` (Token expired, Impersonation, Maintenance, Incident, Offline, Reconnecting, Credits low, AI paused; text overridden via nodes "Message"/"Action label"), **State Hero** `33:99300`.

### 18 Mobile Inbox (375, PWA)
| Section | Frames |
|---|---|
| Flow 1 — List `33:17377` | Light `33:17378`, Dark `33:17647`, Pull-to-refresh `33:17665`, Offline `33:17923`, Empty `33:18176`, Loading `33:18309` |
| Flow 2 — Thread `33:42162` | AI handling Light `33:42163` / Dark `33:42432`, Human Light `33:42459` / Dark `33:42629`, Window closing (24h chip) `33:52491`, Window closed (template-only / HUMAN_AGENT) `33:52616`, Keyboard open `33:52769`, Sending/Failed `33:52955` |
| Flow 3 — Sheets `33:64419` | Customer `33:64420`, Create order `33:64614`, Assign `33:64790` |
| Flow 4 — Notifications & push `33:77695` | Notifications Light `33:77696` / Dark `33:77969` / Empty `33:77997`, Lock-screen push `33:87352`, Permission prompt `33:87415`, Permission denied `33:87514`, Comment reply `33:87650` |

Local components (section `33:9694`, shared by 16/17/18): Mobile Status Bar `33:9695`, Mobile App Bar `33:9701`, Mobile Tab Bar set `33:9994`, Filter Chip set `33:10001`, Bottom Sheet Header `33:10002`, Push Notification `33:10017`, Mobile Composer set `33:29422` (Default/Typing/Window closing/Window closed), Mobile Thread Header `33:29423`, Notification Item set `33:77694` (Chat/Handoff/Order/Mention/Warning/Announcement).

### Open issues
- No real video thumbnails or images: tinted placeholders with topic icons are used.
- DS Progress Bar fill has a fixed width (202), so it was resized manually per instance. It should become a FILL/percentage in the DS.
- DS Order Status Chip and Table Row have English text baked in, so they were translated manually per instance.
- DS Composer is desktop only (720), so a Mobile Composer was built locally. It should be promoted to Components.
- The icon set has no `pause` icon (`6:379` is "stop"), so a local two-bar glyph is used. Add `pause` to Icons.
- Mobile frames are 375 wide per the brief, but the DS rule says 390. This needs a decision.
- The spacing scale has no 6/10/14 tokens, so those values snap to 4/8/12. The DS Global Banner and Mobile components should be promoted from local.
- The impersonation view is in English on purpose (support staff UI). Confirm the language policy.

## 19 Admin Console (page `3:24`)
English UI, desktop 1440, light mode, Latin digits. The admin console has its own shell: a dark-mode sidebar with an "ADMIN" marker and a top bar with a PRODUCTION environment badge, 2FA session timer and admin user. Content uses the premium direction: stat cards with sparklines, AI insight cards, layered elevated cards and real BD data.

| Section | Frames |
|---|---|
| Access `33:7896` | Sign in `33:7894`, 2FA `33:7942`, Wrong code `33:8006`, IP not allowed `33:8058`, Session expired `33:8082` |
| Overview `33:15205` | Default `33:14414`, Loading `33:49936`, Error `33:49959`, Permission denied (Support role) `33:50023` |
| Tenants `33:51500` | Default (filters) `33:74821`, No results `33:51502`, Loading `33:51568` |
| Tenant detail `33:77035` | Overview · Active `33:76165` / Trial `33:94315` / Suspended `33:94975`, Members `33:95590`, Channels `33:96475`, Usage & AI cost `34:108606` |
| Tenant detail L2 `34:109670` | Subscription & invoices `34:109547`, Credits ledger `34:109823`, AI config (read-only) `34:110011`, Tickets `34:110237`, Internal notes `34:110433`, Audit log `34:110621` |
| Tenant actions `34:120396` | Suspend `34:120395`, Extend trial `34:120495`, Change plan `34:120601`, Reset 2FA `34:120699`, Delete workspace (two-person) `34:120811`, Approval pending `34:120895` |
| Impersonation `34:127408` | Start session modal `34:127407`, Tenant app + banner Active `34:127410`, Time running out `34:127704`, Ended `34:127785`, Session log `34:127840` |
| WhatsApp slots `34:143727` | Default + waitlist `34:142995`, Cap reached `34:143729` |
| Plans & promos `34:145077` | Plans editor · Draft `34:144478`, Version history · Published & grandfathered `34:145079`, Promo codes `34:145262` |
| Subscriptions & payments `35:23946` | Subscriptions (past due, grace) `35:22996`, Payments list + detail `35:23948`, Detail Failed `35:24834` / Pending `35:24900` / Refunded `35:24976`, Manual payment marking `35:25167`, Invoices `35:25169` |
| Usage & credits `36:29580` | Usage & AI cost · Anomaly `36:28949`, Credit adjust modal · Needs approval `36:29701`, Approvals & ledger `36:29703`, Bulk grant `36:30332` |
| Channel health & webhooks `36:44948` | Channel health · Broken & at risk `36:44076`, Webhook monitor · Alerting `36:44950`, DLQ replay confirm `36:45590`, Delivery failures (error-code explainer) `36:45592` |
| AI quality `36:67619` | Review queue + item (rubric) `36:67054`, Empty queue `36:67621`, Eval sets & model runs `36:67967` |
| Flags & announcements `36:69092` | Feature flags (kill switches, % rollout) `36:68488`, Announcements list (live/scheduled/draft/expired) `36:76519`, Editor + BN/EN preview `36:77060` |
| Support & tutorials `36:78246` | Support tickets · SLA breached `36:77599`, Video CMS library (draft/published) `37:40679`, Editor + placements + analytics `37:41300` |
| System & compliance `37:49540` | System health · Degraded `37:48872` / Incident `37:49542`, Compliance DSAR queue `37:50248`, Audit logs + event detail `37:50884` |
| Admin users & settings | Admin users `40:31425`, Permission matrix (7 roles × 21 modules) `40:32259`, Invite admin `40:34152`, Platform settings `40:34154` |

Local components (section `33:95`, x=30000): Admin / Sidebar `33:448`, Admin / Top Bar `33:518`, Admin / Health Chip set `33:561` (Healthy/At risk/Broken/Degraded/Unknown), Admin / Approval Chip set `33:587` (Pending/Approved/Rejected), Admin / Impersonation Banner set `33:712` (Active/Expiring/Ended).

### Open issues
- The Health Chip, Approval Chip and Impersonation Banner were built locally. They match §11.19 and should be promoted to Components.
- DS Progress fill is a fixed width, so plan usage bars in Tenant detail are not data-accurate.
- The Impersonation Banner's ticket text defaults to #4821 and must be overridden per use.
- Charts are static vectors (bars/sparklines). Video thumbnails are tinted placeholders.
- Segmented Control labels default to Day/Week/Month on some pages.
- Not drawn as separate frames (covered elsewhere): the Tenant detail "Workspaces" and "Orders volume" tabs, and Feature-flag change history (History button only).
- Bangla preview strings now use Latin digits, per the "Latin digits" direction. Confirm whether merchant-facing Bangla previews should use Bangla numerals.

## 03 Dashboard (page `3:8`) · 12 Analytics (page `3:17`)

All frames are Bangla by default, with Bangla digits throughout (KPIs, charts, axes, dates, times, ৳ amounts, phone numbers). These stay Latin: order IDs (#DF-…), SKUs, intent codes, error/request codes, and mono text. Colours, spacing and radius are bound to Semantic/Primitive variables, text uses BN/* and EN/* styles, and Dark mode is set through the Semantic collection mode (`4:2`). Every frame has a label above it.

Chart colour convention:
- AI = `brand/accent`; Human = `status/info`.
- Single series = `brand/primary`; channels use `channel/*`.
- Heatmap = `brand/primary` at 5 opacity steps.
- Previous period = dashed `text/tertiary`; targets/limits = dashed `status/success` or `status/danger`.
- Gridlines = `border/subtle`.
- No 3D and no gradients.

### 03 Dashboard — sections and frames
**Home dashboard**
- Home / Default / Light `33:26751`. Contains:
  - Greeting header and 3 AI insight cards, including "৳৪২,০০০ worth of orders came from comments".
  - 8 KPIs (conversations, AI-handled %, human-handled, median FRT, orders via chat, revenue ৳, lead conversion, CSAT).
  - AI vs human stacked chart with tooltip and summary strip.
  - AI usage & credits card with top-up CTA.
  - Channel performance table.
  - AI health per channel (WhatsApp needs attention; TikTok DM pending review).
  - Automation performance with toggles.
  - Handoff reasons, waiting-on-human chats and recent orders with thumbnails.
- Home / Default / Dark `33:81442`
- Home / Mobile 375 / Light `33:81963` and Dark `33:82262`

**Home states**
- New workspace (setup checklist 3/8, video, trial card, dashed KPIs) `33:97930`
- Loading skeleton `33:98575`
- Error `33:98841`
- Channel broken + credits low (90%) `33:102695`
- AI paused at zero credits `33:103943`

**App shell & navigation**
- Sidebar instances: expanded (Growth) `34:120897`, Free plan with locked module `34:121017`, collapsed 72 px with hover tooltip `34:121149`.
- Collapsed sidebar layout `34:121252`
- Workspace switcher (open) `34:121541`
- Notifications dropdown: unread `34:121748` (tabs, 6 items, PWA prompt) and empty `34:121985`
- Command palette ⌘K `34:128938`
- Mobile More menu `34:129609`

**Local components** (section `33:5642`, far right):

| Component | Node ID |
| --- | --- |
| Local/Usage Chip | `33:5643` |
| Local/Workspace Switcher | `33:5656` |
| Local/Legend Item | `33:5666` |
| Local/Insight Card | `33:5669` |
| Local/Notification Item (Unread=True/False) | `33:5715` |
| Local/Top Bar · App | `33:5716` |
| Local/Sidebar (Expanded Growth / Expanded Free / Collapsed) | `33:13019` |
| Local/Checklist Item (Done/Current/Todo) | `33:13105` |
| Local/Channel Health Row | `33:13106` |
| Local/Mobile Tab Bar | `33:13121` |

### 12 Analytics — sections and frames
Every frame has a date range, a compare checkbox and channel filter chips, 6 tabs, and Export (CSV).

- **Overview**:
  - Light `35:5786`. Contains:
    - 8 KPIs.
    - Daily conversations line chart (current vs previous period) with annotation.
    - Channel mix.
    - Busy-hours heatmap with peak chips.
    - Comment → order funnel.
    - Top products from chat (thumbnails, sparklines).
    - AI suggestions.
  - Dark `35:7113`.
- **Tabs**:
  - Conversations `36:37332`: weekly volume by channel, status breakdown with the 24-hour window tip, top intents, first-response histogram, message types.
  - AI performance `36:65500`: resolution vs handoff with the 80% goal, handoff reasons, unanswered questions with "উত্তর যোগ করুন", like/dislike feedback.
  - Sales & attribution `36:66281`: post → comment → auto-DM → reply → order → ৳ funnel, CSV download, top posts with thumbnails, revenue by channel. Notes say TikTok has no comment-to-DM and TikTok DM is pending review.
  - Team `37:14652`: agent select, leaderboard for সাবরিনা, আরিফ, মাহমুদুল and তাসনিম plus an AI comparison row, hourly workload vs agents online, coaching tips.
  - Cost & usage `37:15467`: run-out warning, credit burn forecast against the 5,000 limit, top-up/upgrade options, usage by feature, WhatsApp numbers and Meta fees.
- **States**:
  - No data yet `40:12018`
  - Loading skeleton `40:12507`
  - Error (partial data plus error code) `40:12970`
  - Export modal `40:13437`
  - Team tab plan-locked, Growth → Pro upsell `40:14036`

### Open issues
- The local Top Bar (usage chip, language toggle), Sidebar, Insight Card and Legend Item should be promoted to the library. Analytics depends on the local Top Bar and Sidebar.
- Progress Bar has no numeric value or fill property, so the internal "Fill" layer was resized by hand.
- The library Order Status Chip labels are English ("Confirmed/Pending") on Bangla screens. They need BN labels.
- Converting digits shifted some text from EN/* to BN/* styles. Bangla digits are slightly wider, so check tight table columns once real data is in.
- On mobile, the tab-bar badge slightly overlaps the icon.
- design-system.md says mobile is 390 wide; the brief says 375. I used 375.
- Only the Overview has a Dark frame in Analytics. Dark mode for the other tabs works through the mode switch but has no reference frames.

---

## Library fixes (🧩 Components `3:4`, 🎨 Foundations `3:3`) — 2026-12-10

All main components were edited in place, so their IDs and existing property names are unchanged. No screen page was touched. Instances on the screens pick up the changes automatically, but per-instance overrides stay as they are.

| # | Fix | Where |
|---|---|---|
| 1 | **Progress Bar** has a new `Percent` variant (0–100 in steps of 10, 44 variants). Percent sets the Fill width, and Fill uses a SCALE constraint so it stays proportional when the bar is resized. The original variants became Percent=70 (≈ the old 72%). | `11:745` |
| 2 | **Input / Textarea / Select** have a new `State=Filled` variant with the value in `text/primary`; Default keeps the grey placeholder. Control borders now bind to the new `border/control` token (Light slate/450 #8191A6 = 3.21:1, Dark slate/500 = 3.75:1 on surface), and hover borders to `border/control-hover`. The same border applies to Search, unchecked Checkbox and unselected Radio. | `10:297`, `10:333`, `10:467`, `10:505`, `10:541`, `10:555`; vars `41:1964`, `41:66918` |
| 3 | **text/tertiary** in Light now uses the new primitive slate/550 #5F6F86: 4.67:1 on bg/subtle and 5.12:1 on surface. text/secondary is 6.92:1, so the two stay distinct. The Foundations swatch and the contrast table were updated. | var `4:135`, primitive `41:1963` |
| 4 | **Composer**: the 100px spacers are now 1px Fill, and toolbar and header items are centred. Reply is 720×251 (was 383) and Note is 720×167. | `20:2012` |
| 5 | **Order Status Chip** adds `Draft` (pencil icon, neutral) and `Packed` (package icon, muted), plus a `Language=EN\|BN` axis. **Status Pill** and **AI Reply Feedback** also get `Language=EN\|BN` with Bangla copy and BN/* text styles. | `11:719`, `11:479`, `21:1840` |
| 6 | **KPI Stat Card** has a new `Lower is better` toggle (True/False variant) that flips the delta colours. The delta text is now a `Delta` text property. | `13:486` |
| 7 | **Breadcrumb**: each level hugs its text up to a max width (160 / 200 / 280) and then truncates to one line with an ellipsis. | `15:645` |
| 8 | **Modal / Drawer** have a new `Content` instance-swap slot, with the new `Slot/Placeholder` component as the default. You can swap in any local component without detaching. The Modal slot hugs the content height. | `16:976`, `16:980`, `41:70454` |
| 9 | **Flow Node** adds `Type=Wait` (wait for reply; outputs Replied / No reply) and `Type=Branch` (split; outputs A / B). **Flow Edge** adds `Direction=Vertical\|Horizontal` and stretches when resized. The new **Flow Edge/Curve** is an S-bend with an arrow and an optional label. | `22:2114`, `22:2140`, `41:79601` |
| 10 | The new **Icon/pause** follows the Lucide style with a 2px stroke bound to text/primary. play `6:317` and stop `6:379` were checked and already exist. | `41:79610` |
| 11 | **Pagination** exposes its nested Page 1–5, and **Stepper** exposes Step 1–3 (Number now 1/2/3). The Filled input variants carry their own sample values. | `15:742`, `15:799` |
| 12 | The new section **App Shell & Admin** (`41:79935`) holds promoted copies: App Top Bar `41:79949`, App Sidebar `41:79961`, App/Usage Chip `41:79936`, App/Workspace Switcher `41:79942`, Insight Card `41:80012`, Mobile Tab Bar `41:80021`, Health Chip `41:80045`, Approval Chip `41:80061` and Impersonation Banner `41:80071`. Nested Usage Chip and Workspace Switcher instances were re-pointed to the library copies. | Components page |

The component sections were repacked to remove overlaps after the sets grew, and then restacked vertically.

**Follow-ups for screen owners (not done, because screen pages are out of scope)**
- Screen instances that show typed values in `State=Default` still look grey. Switch them to `State=Filled`.
- Progress bars that were resized by hand keep their width overrides. Reset the Fill size and pick a `Percent`.
- Order chips with manual BN overrides (Processing→প্যাকড, a Neutral Badge for Draft) should move to `Status=Packed/Draft, Language=BN`.
- Unanswered-question KPIs should set `Lower is better=True`.
- Local Top Bar, Sidebar, Insight Card, Mobile Tab Bar and Admin chips on pages 03, 12, 18 and 19 should be swapped to the library copies.
- Hand-drawn flow edges and the local pause glyph can now be replaced with library parts.

**Not fixed**
- The Progress Bar is quantised to steps of 10%. Figma has no numeric component property, so an exact value needs a manual Fill resize.
- Flow Edge/Curve is a single S-bend shape. You mirror or rotate it for other routings; it has no orthogonal elbow routing.

## Digit localisation pass (2026-12-10)

Rule: digits follow the UI language. Bangla screens use Bangla digits ০–৯, Indian (lakh) grouping for amounts of ৳১,০০,০০০ and up, and Latin AM/PM ("৩:১২ PM", confirmed by founder). English frames (names containing "/ EN", "EN toggle" or "English") were skipped.

**How it was done.** A script walked every TEXT node, including overrides inside instances. Edits used `insertCharacters`/`deleteCharacters` per number token, so mixed styles were kept. Converted digits sitting in an Inter run were switched to the matching BN/* style, or to Noto Sans Bengali at the same weight.
- These stay Latin: `#ORD`/`#EAC`-style IDs, `ABC-123`/SKU tokens, letter+digit tokens (v13, 2FA, 240p, 30ml, 4G, 2m, 25h), URLs, emails, IP addresses, `(404)`/HTTP codes, `ERR_…`/`Error 190`, USSD codes (`*247#`), "TLS 1.3", "Phase 2", "iPhone 13", JetBrains Mono text, OTP/PIN boxes and the mobile status bar (9:41 · 4G · 100%).
- In error or code contexts, digit runs of 5 or more digits stay Latin.
- English and Banglish sentences were left alone.
- "সকাল/বিকেল/রাত ১০:৩০" was rewritten as "১০:৩০ AM/PM".

| Page | Nodes changed (edits) | Notes / exceptions |
|---|---|---|
| 00 Public Site `31:87` | 122 (139) + 2 time | EN frames skipped: Landing (EN toggle) and Terms / English. Kept Latin: #EAC-1042, TLS 1.3, AES-256, Phase 2, the email/URL line, and the phone in the "01712-345678 দিয়ে…" invite-code context. |
| 01 Auth `3:6` | 19 (31) + 2 time | 38 OTP digit boxes and 40 mono nodes kept Latin. "Sign in / Default / EN" skipped. |
| 02 Onboarding `3:7` | 94 (131) + 4 time, 1 EN→BN style fix | Banglish customer messages ("Order korbo 2 ta…") kept Latin. Phase 2, JS-104 and #RB-2231 kept. |
| 04 Inbox `3:9` | 436 (590) | Relative times "2m / 12m / 1h / 25h" in list rows stayed Latin because they are English abbreviations. **Copy follow-up:** change them to "২ মি", "১ ঘ". #EAC IDs kept. |
| 07 Knowledge Base `3:12` | 269 (347) + 1 time | HTTP 403, chunk #04 and sitemap.xml kept. "0 MB / 25 MB / 312 URL" stayed Latin (unit tokens). |
| 09 Contacts CRM `3:14` | 33 (42), 3 reverted | The import column-mapping sample values (`36:43357`, `36:43492`, `36:43582`) deliberately mix scripts, so they were restored. ERR_CONTACTS_502 and TrxID kept. |
| 10 Orders & Catalog `3:15` | 63 (75), 4 reverted | CSV mapping samples (`34:133054`, `34:133099`, `34:133144`) and "(404)" (`34:133810`) restored. SF-/JM- codes, EID10 and HTTP 401 kept. |
| 13 Team `3:18` | 130 (208) | Durations such as "2m 14s" / "< 5m" kept Latin. **Copy follow-up.** |
| 14 Billing `3:19` | 525 (738), 6 EN→BN style fixes | USSD *247# restored to Latin in 4 nodes. Kept Latin: INV-…, TrxID, Mushak-6.3, BIN, "Visa ••4421", "VAT 15%", "bKash · 01711-***789". |
| 15 Settings `3:20` | 251 (367) + 1 time, 2 style fixes | Kept Latin: IPs, iPhone 13, DBID, TRAD/DNCC, sf_live_ keys, ticket #4821, the "ল্যাটিন — ৳1,250" format example, status bar, and "184 ms" latency values. |
| 16 Video Tutorials `3:21` | 125 (200) + 1 time | 240p/360p/1x and status bar kept. The "নতুন" badge in 3 instances uses an EN style (instance, not changed). |
| 17 Notifications & States `3:22` | 244 (290) + 1 time | "Error 190" (`34:108603`, `I34:149043;16:1110`) restored to Latin after conversion. v1 and #EAC kept. |
| 18 Mobile Inbox `3:23` | 255 (324) | Status bar kept. 48 protected-context nodes (OTP/status) and 12 numeric labels in main components were not touched. |
| 19 Admin Console `3:24` | 20 | Only merchant-facing Bangla was converted: tenant/impersonation preview, inbox/thread preview, the announcement BN title and body plus live preview, the credit-grant BN preview, and BN merchant ticket messages. The English admin UI, including ৳ figures in English rows, stays Latin. |
| 06 AI Agent `3:11` (sweep) | 32 (53) + 4 time | Remaining sidebar/list counts and times. v9–v13 version labels kept. |
| 03 Dashboard, 05 Comments, 08 Automations, 11 Channels, 12 Analytics (sweep) | **not done** | Write calls were blocked by the session's permission classifier. Pages are untouched by this pass. |

**Text set in an EN style while containing Bangla digits or letters (inside instances, so they were logged and not changed):**
- 04 Inbox: Sidebar "ইনবক্স" label ×6, from the library Sidebar component.
- 16 Video Tutorials: "নতুন" badge ×3.
- 17 Notifications & States: "হোমে ফিরুন" and "সাপোর্টে জানান" buttons.
- 18 Mobile Inbox: 39 conversation-list and button labels.

Fix: give the library components BN text styles. Plain text nodes in an EN style were switched to BN/* on pages 02, 14 and 15.

**Issues and follow-ups**
- No clipping was seen in the Billing Overview (`33:31089`) or Mobile Inbox Thread (`33:42163`) screenshots, and no converted node used fixed-size (NONE) auto-resize. Still, check tight table columns.
- Phone numbers are not consistent everywhere. They are Bangla in most Bangla UI, but stay Latin when they sit next to Latin tokens ("bKash · 01711-***789", "WhatsApp 01958-000111" beside an email) or in code contexts.
- Latin digits restored inside a Noto Sans Bengali run (the reverts above) render with Noto's Latin glyphs.

## Final polish pass — pages 00–09 (2026-12-10)

Founder-approved pass, following `polish-brief.md`. Pages 10–19 were handled by a separate agent. The edits touched screen frames only; main components, including the local ones on screen pages, were not changed. Each page got a scripted dry-run count first, then the apply step. Tasks: 1 = leftover Latin digits, 2 = duration abbreviations, 3 = Input/Textarea/Select → Filled, 4 = Progress Bar Percent, 5 = chip/pill/feedback Language, 6 = EN style on Bangla text inside instances, 7 = KPI "Lower is better".

**Tasks 3, 4 and 7 were blocked by a library defect, so they were not applied on any page.** The new variants carry no component-property bindings:
- Input `10:297`, Textarea `10:333`, Select `10:467`: every `State=Filled` variant has 0 bound layers. Swapping to one shows the library's sample text ("Label" / "Rahim Uddin" / "Helper text") and unhides the helper.
- Progress Bar `11:745`: all 40 variants with `Percent≠70` lack the Label/Value/Show header bindings.
- KPI Stat Card `13:486`: the 3 `Lower is better=True` variants lack the Label/Value/Delta/Comparison/Icon/Show icon bindings.
- I tried task 3 on 26 inputs on 01 Auth, saw the text get wiped, and reverted all 26 to `State=Default`. Labels and values come back from the instance properties, the value fill is re-bound to `text/primary`, and a screenshot of Sign up `33:24322` was checked.
- **Library fix needed:** bind the Filled, Percent and Lower-is-better variants to the same properties as their Default siblings, then rerun tasks 3, 4 and 7. The candidate counts below come from the dry-runs.

| Page | T1 digits | T2 durations | T5 chips → Language | T6 EN→BN style | Blocked candidates (T3 / T4 / T7) | Notes |
|---|---|---|---|---|---|---|
| 00 Public Site `31:87` | 0 | 2 ("12s" → "১২ সে") | 2 Status Pill AI → BN | 0 | 13 / 2 / 0 | EN frames skipped: Landing EN toggle `33:20785`, Terms / English `33:84750`. Waitlist bar "২২–২৬ ডিসেম্বর" has no derivable % value. |
| 01 Auth `3:6` | 0 | 0 | 0 | 0 | 26 (tried and reverted) / 0 needed (৭/১০ = 70) / 0 | Recovery and invite codes (7KQ2-…, BETA-…) kept Latin. |
| 02 Onboarding `3:7` | 0 | 0 | 5 (1 chat-bubble Order chip Confirmed BN, override dropped; 4 Status Pills → BN) | 0 | 17 / 12 / 1 ("রিটার্ন" KPI `36:38510`) | WhatsApp app version "2.24.17+" (`I34:140512;11:367`) kept Latin. |
| 03 Dashboard `3:8` | 0 | 0 | 22 Order Status Chips → BN | 0 | 0 / 9 / 6 ("প্রথম উত্তরের মধ্যমা সময়" ×6) | Page already uses Bangla digits throughout. The one Latin value ("7,240 / 10,000", `33:98134`) is in a hidden progress header. |
| 04 Inbox `3:9` | 0 | 63 (list-row times "2m / 41m / 1h / 25h" → "২ মি / ৪১ মি / ১ ঘ / ২৫ ঘ"; "1m 42s" → "১ মি ৪২ সে") | 45 (Status Pill, Order Status Chip, AI Reply Feedback → BN) | 6 (Sidebar "ইনবক্স" labels) | 8 / 1 / 0 | Resolves the earlier copy follow-up. 114 nodes changed in total. |
| 05 Comments `3:10` | 29 in 28 nodes (sidebar and tab counts "সব (6)" → "সব (৬)", ৳৫,০০০, "(২:১০)", "২ ঘণ্টা") | 0 | 0 | 26 | 0 / 0 / 0 | First digit pass on this page. "Ad ID 23851 4402 117" (`33:41295`) kept Latin. @handles kept. |
| 06 AI Agent `3:11` | 0 | 0 | 5 AI Reply Feedback → BN | 0 | 17 / 2 (৮২% → 80) / 3 (handoff reply time, back to AI, cost per AI order) | Custom Bangla copy ("এই উত্তর কি কাজে লেগেছে?", "কী ভুল ছিল?") differs from the BN variant text, so those overrides were kept. |
| 07 Knowledge Base `3:12` | 0 | 0 | 0 | 0 | 7 / 2 (৬৪% → 60, ৪৭% → 50) / 0 | Nothing applicable. |
| 08 Automations `3:13` | 0 | 0 | 0 | 0 | 15 / 0 / 0 | First sweep of this page found no leftover digits, durations or chips to fix. |
| 09 Contacts CRM `3:14` | 0 | 0 | 7 Order Status Chips → BN; the manual BN text overrides matched and were dropped | 0 | 30 / 2 (৫/১২ → 40) / 0 | The import samples `36:43357`, `36:43492`, `36:43582` and the explainer `36:43939` ("→ 01712345678") stay Latin on purpose. |

**Totals applied (00–09):** 29 digit edits, 65 duration edits, 86 component Language switches, 32 EN→BN style fixes. Inputs, progress bars and KPI cards are unchanged, apart from the reverted test on 01.

**Checks:** No text node with fixed sizing was edited, so the clip risk is 0. Screenshots checked: Auth Sign up `33:24322`, Inbox `33:2822`, Comments `33:2324`, Dashboard Home `33:26751`, CRM Contact profile `35:33722`. No clipping or overflow was found. Nested instances inside the swapped chips went stale after the swaps, which is expected; nothing failed.

## Final polish pass — pages 10–19 (2026-12-10)

Founder approved. Only screen frames were edited. No main components (library or local) were touched, and no layouts were changed. I ran a dry-run count on every page before applying.

**Scope change from the coordinator, received mid-pass:**
- **Task 3 skipped.** The Filled variants of Input `10:297`, Textarea `10:333` and Select `10:467` have no component-property bindings, so swapped instances showed library sample text. Instead, typed values stay on State=Default and the value text fill is bound to `text/primary` (`4:133`). Placeholders (text ending in "…", or the "Placeholder" default) and Focus/Error/Disabled states were left alone.
- **Task 4 (Progress Bar Percent) and task 7 (KPI "Lower is better") skipped.** The non-default variants have no Label/Value/Delta bindings, so a swap would wipe instance text. Nothing had been swapped yet, so nothing needed reverting. **Follow-up:** add the bindings to `11:745` and `13:486`, then rerun.
  - Progress candidates: most bars are already right at Percent=70 (e.g. ৩,৪১২/৫,০০০). Bars that need a new value include page 10's ৪২% → 40, ৯৪% → 90, ১৮২/৩০০ → 60, ২৩/৫০ → 50, ৮৮/২০০ → 40 and ১০০/১০০ → 100; page 11's ১/৩ → 30 and ১/১ → 100; and page 17's ১০,০০০/১০,০০০ → 100.
  - KPI candidates: 10 রিটার্ন রেট ×2; 12 প্রথম উত্তরের মধ্যমা ×3, ক্যান্সেল / রিটার্ন ×3, হ্যান্ডঅফ রেট, ডিসলাইক রেট, উত্তর পায়নি, প্রথম উত্তর (মানুষ), সমাধানের গড় সময়, প্রতি রিপ্লাইয়ে খরচ, গড় মেসেজ / চ্যাট; 13 গড় প্রথম রেসপন্স ×2, অপেক্ষমাণ চ্যাট; 19 Channel disconnects, Open tickets. Several of these also set Trend by meaning instead of by direction (for example Trend=Up on "−৯ সে"). Set Trend to the delta's sign when "Lower is better" is applied.
- **Task 5** was tested first on 3 chips on page 10 (`33:45336`, `I33:11125;33:10366`, `I33:11270;33:10366`). Size, position, text and colour were all preserved, so it was then applied in bulk.
  - Chips whose only overrides were the label text, and whose text matched the variant label, got `resetOverrides()` and then the new variant.
  - All other chips kept their text override; only Language (and Status where needed) changed.

| Page | T1 digits | T2 durations | T3-alt value colour | T5 chips → Language | T6 EN→BN style | Notes / skipped |
|---|---|---|---|---|---|---|
| 10 Orders & Catalog `3:15` | 0 | 0 | 54 | 36 → BN (3× Processing→**Packed**; 3 overrides reset) | 0 | The 4 known CSV/"(404)" reverts were kept. "বেছে নিন…" is a placeholder. |
| 11 Channels `3:16` | 0 | 0 | 0 | 0 | 1 (`41:61737`) | Phone "+880 1711-845210" and the matching "last 4 digits" input 5210 stay Latin (EN/Mono phone context). |
| 12 Analytics `3:17` | 0 | 0 | 0 | 5 Status Pills → BN (all reset, so they now read এআই / সমাধান হয়েছে / খোলা / স্নুজড / অপেক্ষমাণ) | 0 | — |
| 13 Team `3:18` | 0 | 9 ("2m 14s"→"২ মি ১৪ সে", "-18s", "+1h", "< 5m", "1m 48s", "3m 05s") | 12 | 0 | 0 | — |
| 14 Billing `3:19` | 0 | 0 | 7 | 0 | 0 | Audited section by section (a whole-page scan timed out). Clean. |
| 15 Settings `3:20` | 0 | 0 | 56 | 0 | 0 | "ল্যাটিন — ৳1,250" is a format example, kept on purpose. |
| 16 Video Tutorials `3:21` | 0 | 0 | 1 | 0 | 0 | "রাফিকে উত্তর লিখুন…" is a placeholder. |
| 17 Notifications & States `3:22` | 0 | 0 | 0 | 11 → BN (text kept) | 0 | — |
| 18 Mobile Inbox `3:23` | 0 | 0 | 0 | 19 → BN (text kept) | 37 (list items, buttons, bubble meta, AI feedback) | Overrides "অপেক্ষমাণ" on Pending order chips and "AI এজেন্ট" on AI pills differ from the BN labels, so they were kept. |
| 19 Admin Console `3:24` | 0 | 0 | 60 | 0 (already EN) | 9 (merchant names and BN announcement/preview text) | The English admin UI stays Latin, including ৳ figures. 4 "Draft" Badges are announcement drafts, not orders, so they were left as they are. |

**Notes**
- Some T6 hits on page 19 are English sentences that contain a Bangla fragment (`I34:120310`, `I34:120640`). The whole run now uses BN/Body, so its Latin text renders in Noto's Latin glyphs.
- Chips that kept their text override are visually correct, but they will not pick up future label changes from the library.

## Library binding fix (2026-12-10)

Fixes the defect that blocked tasks 3, 4 and 7 of the 00–09 polish pass. Only main components on 🧩 Components (`3:4`) were edited. No screen page was touched, and no component was deleted or recreated, so all IDs are unchanged.

- **Method:** for each set, the property definitions were read from the COMPONENT_SET and the `componentPropertyReferences` of a correctly bound sibling (State=Default / Percent=70 / Lower is better=False) were copied onto the layer at the same path in every affected variant. A dry run first confirmed that layer names and hierarchy already matched in every affected variant (0 missing, duplicate or extra paths), so no renames were needed.
- **Bound:** 162 layers in total.
  - Input `10:297`, Select `10:467` (2 Filled variants each): Label (characters + Show label), Control/Value, Helper (Show helper), Helper/Helper text, Control/Leading icon (Show leading icon + Leading icon swap).
  - Textarea `10:333` (1 Filled variant): Label + Show label, Value, Helper + Helper text.
  - Progress Bar `11:745` (40 variants, Percent≠70): Header (Show header), Header/Label, Header/Value.
  - KPI Stat Card `13:486` (3 Lower is better=True variants): Header/Label, Header/Icon wrap (Show icon), Header/Icon wrap/Icon (Icon swap), Value, Trend row/Delta/Delta value (Delta), Trend row/Comparison.
- **Side effect:** the Filled variants' sample values ("Rahim Uddin", "Please deliver after 5 pm.", "Dhaka") became the shared default "Placeholder", still in `text/primary`. Figma keeps one default per TEXT property for the whole set. A test that set a per-variant sample changed the default for every variant, so the default was reverted to "Placeholder".
- **Verification:** temporary instances were placed on the Components page well to the right of the content, then deleted (IDs 63:2777, 63:2860, 63:2885, 63:2972, 63:3008, 63:3108, 63:3143, 63:3176). On each instance, custom text was set and every boolean flipped, then the variant was switched:
  - Input: Default → Filled → Sm → Error → Filled → Md.
  - Textarea: Default → Filled → Focus → Filled.
  - Select: Default → Filled → Sm → Default → Filled.
  - Progress Bar: 70 → 0 → 40 → Danger → 100 → 70 → 10.
  - KPI: False → True → Down → Neutral → False → True.
  All custom text, booleans and icon swaps (Icon/plus) persisted at every step, both as property values and as visible rendered text. Screenshots of all five sets were checked.
- **Next:** tasks 3 (→ Filled), 4 (Progress Percent) and 7 (KPI Lower is better) can now be re-run on screen pages.

## Final polish — tasks 3/4/7 — pages 00–09 (2026-12-10)

This pass reruns the three tasks that were blocked earlier, now that the library binding fix is in. Only screen-frame instances were edited: no main components and no layouts. Each instance was edited by a script that took a snapshot before and after the property change. The snapshot covered every visible text node (characters, text style, font), every nested icon instance, the instance size, and all other component property values. If anything differed, the script was set to revert that instance automatically. Each task was first tested on 3 instances, and the before/after values were checked by hand: Contact `34:110879`, `34:110913` and `34:110944`; Dashboard progress `33:54867`, `33:102801` and `33:104049`; Dashboard FRT KPIs `33:27125`, `33:81468` and `33:102721`. **No reverts were needed in the bulk runs.** Labels, values, helper text, counters, Bangla text, BN text-style overrides, icon swaps and booleans were all preserved.

| Page | T3 → State=Filled | T4 Progress Percent | T7 KPI Lower is better |
|---|---|---|---|
| 00 Public Site `31:87` | 13 (Contact ×6, Beta waitlist ×6 incl. referral link, Data-deletion code) | 1 (১,০০০/১,০০০ → 100) | 0 |
| 01 Auth `3:6` | 26 (names, emails, passwords, recovery/invite codes; the EN frame included) | 0 (৭/১০ already 70) | 0 |
| 02 Onboarding `3:7` | 17 | 12: ৮৬/৫০০ → 20 ×4, ১/৩ → 30 ×2, ৫২/৮৬ (৬০%) → 60, ১,২৪০/৩,২০০ → 40 ×2, ০/২, ০/১,০০০ and ২২/২,০০০ → 0 | 1: রিটার্ন `36:38510` (Trend Down → Up to match "+১২.৫%", so it shows red) |
| 03 Dashboard `3:8` | 0 | 9: ৩,৯১২/৫,০০০ → 80 ×6, ৪,৫১২ → 90, ৫,০০০ → 100, ০/৫০০ → 0 | 6: প্রথম উত্তরের মধ্যমা সময় ×6 (Trend Up → Down for "−১১ সে", now green) |
| 04 Inbox `3:9` | 8 (COD drawer ×6, filter selects ×2) | 1 (২৪/২৫ → 100) | 0 |
| 05 Comments `3:10` | 0 | 0 | 1: ভুল হাইড (আনহাইড) "−২" → green |
| 06 AI Agent `3:11` | 17 | 2 (৮২% → 80, ১০০% → 100) | 6: মানুষের কাছে হস্তান্তর ×2 (−২.১%, red → green); উত্তরহীন প্রশ্ন "+৯" (Neutral → Up, red); গড় হ্যান্ডঅফ উত্তর সময় "−১:২০" (Up → Down, green); একই ভুল আবার "০" (Up → Neutral, grey); AI দিয়ে অর্ডার প্রতি খরচ "−৳০.৪০" (red → green) |
| 07 Knowledge Base `3:12` | 7 | 2 (৬৪% → 60, ৪৭% → 50) | 1: উত্তরহীন প্রশ্ন "−৩৮" → green |
| 08 Automations `3:13` | 15 | 0 | 0 |
| 09 Contacts CRM `3:14` | 30 | 2 (৫/১২ → 40) | 0 |
| **Total** | **133** | **29** | **15** |

**What was left alone**
- **T3:** placeholders stay on Default: "কাস্টমার হিসেবে … লিখুন…" (02, 08), "বিষয় যোগ করুন, যেমন …" (06) and "বেছে নিন…" (09). Fields in Focus, Error or Disabled state also stay as they are.
- **Value colour overrides:** none were found on pages 00–09. Every Filled value now resolves to `text/primary` (`4:133`) from the variant, with no fill override.
- **T4:** no Fill had a hand-resized width override, so nothing needed resetting. Two bars on 02 (`33:94001`, `34:132224`) still carry a Fill visible=false override, which matches the Percent=0 variant.
- **T4 skipped:** waitlist bar `34:111338` ("২২–২৬ ডিসেম্বর", no % value); hidden-header bars `33:98134` and `34:113564` (7,240/10,000, already 70); and bars already at 70 (৭/১০, ১২/১৭, ৭৪%).
- **T7 skipped as ambiguous** (not clearly lower-is-better, or no numeric delta): মানুষ হ্যান্ডেলড (03), AI-তে ফেরত গেছে (06), রিভিউ বাকি (05, 06) and অমিল তথ্য "নতুন" (07).

**Checks:** Screenshots were taken of Contact `34:110745`, Home `33:26751`, Checklist `33:73403`, AI Agent Overview `33:8085`, Coverage gaps `33:79515` and Segment builder `36:46606`. Values render dark, bar fills match their labels and KPI deltas show the intended colours. No clipping or reflow was seen.

**Copy follow-ups (not changed)**
- The 02 demo রিটার্ন KPI shows "+১২.৫%", which looks copied from the conversations card. It now renders red.
- The 00 Contact textarea counter reads "০ / ৫০০" while the field holds text.

## Final polish — tasks 3/4/7 — pages 10–19 (2026-12-10)

This pass re-ran the three tasks skipped earlier, now that the library binding fix is in. Only screen-frame instances were edited. Before bulk-applying each task, I tested it on 3 instances and compared properties, visible text, text styles, icons and size before and after. The bulk scripts ran the same check on every instance and would switch an instance back if anything changed.

**Test results**
- **Task 3**, on page 10 `33:45840`, `33:66294` and `33:45867`: labels, values, helper text, BN text styles and size were all kept. The swap to Filled also removed the old `text/primary` fill override on the value by itself, because it now matches the variant. No separate cleanup was needed.
- **Task 4**, on page 10 `33:45775`, `33:97857` and `34:125889`: text was kept. The Fill now follows the variant (for example 135/338 at 40%). None of the bars on pages 10–19 had a hand-sized Fill override, so there was nothing to reset.
- **Task 7**, on page 12 `35:6430`, `35:6496` and `36:65945`: text and icons were kept. The delta colour now follows the meaning: "−৯ সে" is green (`4:154`), and "+০.৯ পয়েন্ট" on returns stays red (`4:161`).

| Page | T3 → Filled | T4 Progress Percent | T7 KPI Lower is better |
|---|---|---|---|
| 10 Orders & Catalog | 54 | 12 (৪২%→40 ×2, ৯৪%→90, ৬/৮→80, ১৮২/৩০০→60, ৬৪/১০০→60, ২৩/৫০→50, ১০০/১০০→100, ৮৮/২০০→40, ৮৪%→80, ৫০/৫০→100, ৮৫%→90) | 2 (রিটার্ন রেট, Down) |
| 11 Channels | 0 (only a Focus input) | 4 (১/৩→30 ×2, ১/১→100 ×2) | 0, see below |
| 12 Analytics | — | — | 13 (প্রথম উত্তরের মধ্যমা ×3, হ্যান্ডঅফ রেট, ডিসলাইক রেট, গড় মেসেজ/চ্যাট, প্রথম উত্তর (মানুষ), সমাধানের গড় সময়, প্রতি রিপ্লাইয়ে খরচ → Trend Down/green; ক্যান্সেল/রিটার্ন ×3, উত্তর পায়নি → Trend Up/red) |
| 13 Team | 12 | 0 (all ≈68–70%) | 3 (গড় প্রথম রেসপন্স ×2, অপেক্ষমাণ চ্যাট → Down) |
| 14 Billing | 7 | 13 (812/1,000→80 on 4 nested meter instances; ২১২/৫০০→40, ৫/১৪→40, ৪,০১২/৫,০০০→80, top-up "০"→0, ৫,০০০/৫,০০০→100, "০ বাকি" (Danger)→100, ২৭/৩০→90, ৪,৫৬০/৫,০০০→90, গ্রেসের দিন ২/৫→40) | — |
| 15 Settings | 56 | 7 (৬৪%→60 ×2; the Tags "সবচেয়ে বেশি ব্যবহৃত" bars scaled to the top tag, ১,০৪২=100: ২১৪→20, ৭৬→10 ×2, ৫৮→10) | — |
| 16 Video Tutorials | 7 | 0 (৬৭%→70 already) | — |
| 17 Notifications & States | 0 (only a Focus input) | 4 (৮,০১২/১০,০০০→80, ১০,০০০/১০,০০০→100 ×3) | 3 (মানুষের অপেক্ষায় ×3; 2 stay Trend Neutral, the AI-paused one becomes Trend Up/red) |
| 18 Mobile Inbox | 3 | — | — |
| 19 Admin Console | 60 | 5 (tenant plan usage: 4/5→80, 812/2,000→40, 21/50→40, 1/2→50; Embedded Signups 8/10→80; 3,412/5,000, 2/3 and 4/6 were already 70) | 1 (Channel disconnects +4 → Trend Up/red) |
| **Total** | **199** | **45** (page 14 counts the 4 nested meter overrides, not the local main) | **22** |

**Notes and exceptions**
- **Page 14 Billing.** At first I changed bar `33:18698` inside the local main component `Local/WA Free-tier Meter` (`33:18706`). I switched it back to Percent=70 and set its 4 screen instances (`I33:31748;…`, `I33:32595;…`, `I34:137592;…`, `I34:142737;…`) to 80 instead. A check of pages 10, 11, 13, 15, 16, 17, 18 and 19 found no other target instances inside local main components.
- **Page 19 textareas (9).** The Filled variant brings its own "46 / 500" counter, which is not bound to a property. After each swap I set the counter back to the screen's original "0 / 500". **Follow-up:** the counters on filled textareas across pages 10–19 still show 0 (for example "০ / ৫০০" in Settings). Update them to the real character count, or bind Counter to a property.
- **Not changed:**
  - Placeholders stayed Default: `34:133397` "বেছে নিন…" and `36:74902` "রাফিকে উত্তর লিখুন…".
  - Focus, Error and Disabled inputs keep their state and their `text/primary` value binding.
  - Bars with a hidden header and the library default "7,240 / 10,000" have no visible value, so they stay at 70.
  - Bars with no ratio stay at 70: "১৭ বার" (10), "মেয়াদ শেষ হতে ১ দিন" and "অপঠিত চ্যাট ১২৬" (14), and "১৮ মিনিট বাকি" (17).
- **KPIs skipped on purpose:**
  - Page 11 সতর্কতা/সমস্যা: the trend row is used as a status line with no delta. Red is intended.
  - Page 19 "Open tickets · 3 SLA breached": this is a count, not a delta.
  - Page 12 মানুষ হ্যান্ডেলড, টিমের হ্যান্ডেল করা চ্যাট and গড় অর্ডার মূল্য: Neutral, or a measure where higher is better.
  - Page 12 Meta / WhatsApp ফি (+৳১৮০, Neutral): fees grow with volume, so it is left Neutral. Flip it if the founder wants cost increases shown in red.
- **Page 17 placeholder deltas.** The মানুষের অপেক্ষায় cards still show the sample delta "+১২.৫%". **Copy follow-up.**
- **Screenshots checked:** Analytics KPI row 2 `35:6429`, Billing Trial `33:46225`, Settings Tags `34:106025`, Settings Business profile `33:25353`, Admin Tenant detail `33:76165`. No clipping or reset text was found.

## Dark premium sidebar + English dashboard (2026-12-10)

**Tokens added**
- Primitives: `color/ink/950` #0B1020, `ink/900` #121931, `ink/800` #1A2240, `color/alpha/white-5`, `white-8`, `indigo-500-18`. `color/alpha/white-12` was rewritten to white at 12%.
- Semantic: `sidebar/bg`, `sidebar/bg-elevated`, `sidebar/border`, `sidebar/section-label`, `nav/item-hover`, `nav/item-active`, `nav/accent`, `nav/text-active`, `nav/count-bg`. The `sidebar/*` tokens are dark in both modes. The `nav/*` tokens stay light-friendly in Light mode, so Settings nav and the Views rail are unchanged.

**Rule:** the app sidebar is always dark. Every sidebar container sets the Semantic collection to Dark mode explicitly and uses the `sidebar/bg` fill and `sidebar/border` stroke. Its children use the normal semantic tokens.

**Components**
- Sidebar Nav Item `15:643`:
  - Active has a 3px `nav/accent` indicator bar, a translucent indigo fill, white label and indigo icon.
  - Hover uses `nav/item-hover`.
  - Count uses `nav/count-bg`.
- App Sidebar `41:79961` (all 3 variants):
  - Dark mode.
  - Section labels: প্রধান মেনু / AI ও অটোমেশন / রিপোর্ট ও সেটআপ.
  - AI-credit card on Growth.
  - Upgrade card restyled on Free.
  - Profile row (avatar, name, role, more).
  - Spacer set to FILL.
- App/Workspace Switcher `41:79942` uses the elevated fill.

**Screens updated (sidebar frames set to Dark and sidebar/bg)**
- 03 (Local/Sidebar), 04–11, 13–17, 19 (Admin / Sidebar), Patterns, and 02 (Local/App Sidebar).
- 12 Analytics inherits from the 03 Local/Sidebar component.
- Screen sidebars keep their existing item lists. Section labels, the credit card and the profile row are only in the library App Sidebar.

**03 Dashboard: English version**
- Section "Home dashboard — English" `75:102010`, frame `Home / Default / Light / EN` `75:102011`.
- All UI copy is in English, with Latin digits (lakh grouping kept: ৳8,46,250) and EN/* text styles. Order Status Chips are set to Language=EN and the language toggle shows EN.
- Customer chat messages stay in their original Bangla, as real customer input would.

**English versions: Inbox and Orders (2026-12-10)**
- 04 Inbox: section "Inbox — English" `77:16574`, frame `Inbox / Default / Light / EN` `77:16575`.
- 10 Orders & Catalog: section "Orders — English" `77:8374`, frame `Orders / List / Light / EN` `77:8375`.
- Same method as the Dashboard: UI copy in English, Latin digits, EN/* styles, Language=EN chips and the language toggle set to EN.
- Customer messages, and replies written to customers (AI suggestions, composer draft, sent bubbles, last-message previews), stay in Bangla.
- Labels shortened to fit English: Handoff, Comments, Non-Dhaka, VIP, Warm, Bargain, Via button, By call.

## Inventory, page split, Settings hub + couriers (2026-12-10)

**Page split.** "10 Orders & Catalog" is now "10 Orders" (page `3:15`). Catalog moved to a new page, "10b Catalog & Inventory" `81:9640`, with these sections: Catalog — Products `34:108179`; Catalog — Editor, categories & import `34:126219`; Catalog — Inventory `80:11821`.

**Inventory** (section `80:11821`). Scope is stock on the native catalog only, no ERP (plan D6).
- `80:11822` Catalog / Inventory / Light (BN):
  - KPIs: on hand, stock value, low stock, reserved
  - AI demand banner: sold-out variants customers asked for, with waitlist and restock actions
  - Variant stock table: tabs, search, on hand / reserved / available bar + days of cover, status + waitlist count, −/+ stepper
  - Right rail: stock movement log and stock rules toggles
- `83:3847` Dark; `83:4819` Light / EN.
- `85:4864` Adjust stock — variant matrix drawer: reason chips, ± vs set-total mode, bulk "apply to all", colour × size grid (now / change / result, waitlist per cell), row and column totals, shipment note, summary (+55 units, 7 variants, 10 waitlisted customers notified), save.

**15 Settings** (page `3:20`)
- Settings nav is restructured on all 15 existing frames: সেটিংস হোম; অ্যাকাউন্ট; ওয়ার্কস্পেস (+ ভাষা ও অঞ্চল); new group অর্ডার ও ডেলিভারি (কুরিয়ার ও ডেলিভারি, পেমেন্ট মেথড, অর্ডার সেটিংস); ইনবক্স; ইন্টিগ্রেশন; নিরাপত্তা ও ডেটা.
- New section "Settings home & commerce" `87:8141`:
  - `87:8142` Home: search, setup completeness 82% with 3 to-dos, and 12 category cards in 4 groups with status badges, plus a billing strip.
  - `87:8631` Couriers & delivery:
    - KPIs
    - Connected couriers: Steadfast (default), Pathao, CarryBee, RedX (token expired; reconnect)
    - Available to connect: Paperfly, eCourier, Delivery Tiger, own rider
    - Smart routing: auto courier selection with 5 ordered rules
    - Charge comparison table
    - Booking defaults: auto-book, pickup, weight, note, fallback courier, tracking link
  - `91:10664` Connect CarryBee drawer: 3-step stepper, verified credentials, pickup store, successful test with synced rates, zone assignment, backup / COD remittance toggles.
  - `87:9615` Payment methods: COD, bKash merchant, Nagad (not connected), Rocket, bank, card (Phase 2); advance-payment rules; AI message preview; verification.
  - `87:10104` Order settings: confirmation methods (button / team call / AI voice call Phase 3), auto-cancel, customer delivery charges by zone, free-delivery threshold, order ID prefix, invoice size, return window, link to inventory rules.
  - `87:10595` Language & region: UI language, digits, time/date format, timezone, currency with lakh grouping, week start, weekend, AI reply languages, preview.
- **Open:** Integrations `34:126235` still has its own "কুরিয়ার" group (Steadfast/Pathao). Point it to the new Couriers page or remove it.
- Courier logos are letter tiles, not official marks.

**Official logos, test connection, BDCourier fraud check (2026-12-10)**
- New page "00 Brand logos" `95:87` has 12 logo components on a white plate:
  - Steadfast `95:235`, Pathao `95:251`, CarryBee `95:261`, RedX `95:263`, Paperfly `95:286`, eCourier `95:340`, Delivery Tiger `95:382`, BDCourier `95:384`, bKash `95:386`, Nagad `95:388`, Rocket `95:390`, SSLCommerz `95:392`.
  - The original files are kept below the components as `src/*`.
  - Sources: each brand's own website; bKash and Delivery Tiger use their Play Store app icons.
  - Before launch, get brand-kit files from each partner, because some are low-res web assets.
- Letter tiles were swapped for these logos on:
  - Couriers & delivery
  - Connect CarryBee drawer
  - Payment methods
  - The Steadfast/Pathao/RedX cards on Integrations `34:126235` and `34:136136` (those cards are detached from Local/Integration Card)
- Every connected courier card now has a "টেস্ট কানেকশন" (Ghost) button and a "শেষ টেস্ট" line. RedX shows a failed test: 401 token expired.
- Couriers & delivery has a new card, "ফ্রড চেক · BDCourier" `96:11684`:
  - connection status and test, monthly checks used, risky customers caught, refusal-rate impact
  - success-rate tiers: 80%+ auto-book; 50–79% team call; 20–49% advance delivery charge; under 20% or 3+ refusals, hold for the owner
  - options: new customers count as "caution"; show the risk badge in inbox and orders
  - a sample check with a per-courier history breakdown
- Routing rule 4 now reads "BDCourier সফলতা < ৫০%".
- Usage numbers are illustrative; BDCourier's API pricing and limits are not checked yet.
- **BDCourier attribution in Inbox and Orders (2026-12-10):**
  - The 7 Inbox "কুরিয়ার ফ্রড স্কোর" risk cards (including Dark and EN) now show courier logos instead of names, plus a "Source" row: BDCourier logo, check time and Refresh.
  - On order detail `33:45084`:
    - the risk row reads "BDCourier সফলতা ৪২%"
    - the customer card has a per-courier history (Steadfast ৩/৬, Pathao ১/৪, RedX ১/২) and a source row
    - the alert banner and timeline credit BDCourier
  - Order detail Mobile and New order now mention BDCourier as well.

## Change 2026-12-10 — Courier history on New / edit order form
- `33:65685` (Orders / New order / Light, page 10): once a phone number is entered, a full-width **Courier history** panel (`100:6634`) appears at the top. It shows the number, when it was checked, a risk badge and a re-check button. Below that come an overall success block (৯৪%, ১৬/১৭ delivered, totals), one tile each for Steadfast, Pathao, RedX and Paperfly (success %, total, delivered, returned; Paperfly shows no record), and an AI advice strip.
- The old small "কাস্টমার রিস্ক চেক · BDCourier" card in the right column was removed because the new panel replaces it. The frame now hugs its content (1331 → 1657 px tall).
- New local component `Local/Courier Stat Tile` (`100:6604`), in the local components section.
- Not done yet: the loading state (while checking) and the high-risk state (red badge, advance-required advice), plus the Inbox Create COD order drawer (`33:91773`) and the mobile order screens.
- Rev 2 (2026-12-10): the panel (`100:6634`) now has a full-width **overall status strip** on top (৯৪%, success bar, records found in 5 of the 6 couriers, totals: ১৭ orders · ১৬ delivered · ১ returned · ০ cancelled). Below it, **6 courier cards sit in one row**: Steadfast, Pathao, Carrybee, RedX, Paperfly and eCourier, each with its official logo (taken from the courier's own website favicon/app icon and set as an image fill on `Logo`). The cards were made compact (124 px tall), with the % on the same line as the bar. Frame `33:65685` is now 1743 px tall.

## File-wide cleanup 2026-12-10
- All 144 Figma sections now have a #373737 background. The 712 frame labels sitting directly on sections were switched to light grey (#E6E6E6) so they stay readable.
- Clipped shadows: 272 container frames were un-clipped so input focus rings and card shadows show in full. Frames where real content runs past the edge (scroll areas such as Content slot / Board / Grid) were left clipped on purpose.
- KPI cards on Settings / Couriers & delivery (`87:8631`): the trend row now fills the card width and the comparison text wraps.
- Overlaps fixed: 08 Automations section A (Empty, Loading and Error row moved down 320, sections B and C shifted down), plus the Local components sections on 01 Auth, 03 Dashboard and 10 Orders. 10 Orders "Create & queues" was resized and "Courier, payments & coupons" moved down 412. The Dashboard tooltip-over-collapsed-sidebar overlap is deliberate.

## Meta Conversions API connect (2026-12-10, page 15 Settings)
- `34:126235` Settings / Integrations / Light: new group **"বিজ্ঞাপন ও ট্র্যাকিং"** (`110:11826`) with three cards: Meta Conversions API (connected; 64 sales sent today, event match 7.8/10), TikTok Events API (coming soon · Phase 2) and Google Analytics 4 (not connected). Chips updated: All ১২, new "বিজ্ঞাপন ৩" chip, Connected ৫.
- New frame `112:11878` **Settings / Integrations / Connect Meta Conversions API drawer**: setup steps, connected Business account, Pixel/Dataset select, on/off toggle "বিক্রির খবর Meta-কে পাঠান", event/status checkboxes (Purchase on confirm ✓, update final value on delivery ✓, cancel/return ✓, Lead ☐, InitiateCheckout ☐), test event code, SHA-256 hashing privacy note, test-event success, recent events log, and footer (send test event / cancel / save).
- The Integrations section was enlarged to 7280×1636, and the sections below were moved down 256.
- Roadmap note: this feature is planned for Phase 2 (optional) in the roadmap. The design is ready if it moves into MVP.
- Change (2026-12-10): **courier integrations removed from the Integrations page.** In `34:126235` and the Meta drawer background (`112:11878`), the "কুরিয়ার" group and filter chip are removed and the counts updated (All ৯, Connected ৪). The tip banner now sends users to Settings › কুরিয়ার ও ডেলিভারি. The "আজ বুক হওয়া পার্সেল" stat is now "আজ Meta-তে পাঠানো বিক্রি ৬৪", and the subtitle reads "স্টোর, বিজ্ঞাপন ও SMS". The "Connect Steadfast drawer" frame (`34:136136`) was deleted; courier connect lives under Couriers & delivery (`87:8631`, CarryBee drawer `91:10664`). The Meta drawer moved into its slot, and the Integrations section shrank to 5720×1384, with the sections below moved back up.
- Change (2026-12-10): **official logos on the Integrations page** (`34:126235`, the Meta drawer background and header `112:11878`, Sync failed `34:127182`). Each logo is the brand's own icon, taken from its website (favicon, app icon or brand SVG rendered to PNG) and set as an image fill (FIT, white background) on the card's `Logo tile`: WooCommerce, Shopify, Facebook, Meta, TikTok, Google Analytics, SSL Wireless, BulkSMSBD (wordmark; card detached so the tile could be 88 px wide) and REVE SMS. **Google Sheets card removed; REVE SMS card added.** The SMS group was renamed "SMS গেটওয়ে" (chip "SMS") and the "মনোযোগ দরকার" (needs attention) count is now ০ (it was for the Sheets token).
- Change (2026-12-10): **Book courier: choose between couriers** (page 10 Orders, section "Orders — Detail"). New frame `117:6810` "Orders / Detail / Book courier — choose courier" holds the centred modal `119:7466`:
  - AI suggestion strip.
  - A 3×2 grid of courier cards, each showing its official logo instance from 00 Brand logos (Steadfast, Pathao, CarryBee, RedX, Paperfly, eCourier). Cards show charge, delivery time, COD/return fee and this customer's success record. States: selected (Steadfast, AI suggestion), cheapest (CarryBee), not connected (Paperfly) and no service in the area (eCourier).
  - Parcel details: COD, weight, delivery type, note.
  - After-booking toggles: tracking link on Messenger, print A6 label, mark as shipped.
  - Footer with charge summary, a cancel button and "Steadfast-এ বুক করুন".
  - New local component `Local/Courier Option Card` `119:7439`.
  - On the order detail Courier booking card (`33:45084` and the copy in the new frame), the Steadfast/Pathao segmented control was replaced by a "Courier picker" row (logo, AI suggestion, charge, a "বদলান" (change) link that opens the modal).
- Change (2026-12-10): **Media library** (new section "Catalog — Media library" `124:5487` on page 10b Catalog & Inventory; opened from অর্ডার ও প্রোডাক্ট › মিডিয়া লাইব্রেরি). Four frames:
  - `124:5488` **Media / Library / Light**:
    - Left column: storage meter (৩.২/৫ GB) and folders (Products, Chat attachments, Ads & posts, Video, Documents), plus smart folders (Unused, Missing AI description, Recently uploaded).
    - Centre: type tabs, search, sort, grid/list toggle, a bulk-selection bar, and a 4-column grid of 16 tiles (photos, video with play icon and duration, PDF, voice note, an upload in progress, "বর্ণনা নেই" (no description) and "অব্যবহৃত" (unused) badges).
    - Right detail panel: preview, actions, an "এআই চ্যাটে পাঠাতে পারবে" (AI can send this in chat) toggle, the AI description (alt text) the bot uses to match customer requests, tags, and "যেখানে ব্যবহার হচ্ছে" (where it's used: product, saved reply, FB post).
  - `125:6664` **Media / Upload / Modal**: drag-over dropzone; per-file rows (done with WebP compression, AI writing a description, uploading at 64%, waiting, ZIP not supported); folder select; toggles for AI description, auto-compress and white background.
  - `125:7019` **Media / Library / Empty**: empty state with upload and "import from Facebook page" buttons, and photo tips.
  - `127:8679` **Media / Picker / Send from library: Inbox**: modal over the Inbox with AI-matched images shown first ("এআই মিল", AI match), an out-of-stock flag, an AI-written caption and "২টি ছবি পাঠান" (send 2 photos).
  - New component `Local/Media Tile` `124:6888` (section "Local components — Media").
  - Sample product photos come from one Figma AI-generated contact sheet, cropped per tile (placeholder imagery, not real catalogue photos).
- Change (2026-12-10): **Ways into the Media library.**
  - **Sidebar submenu:** under "অর্ডার ও প্রোডাক্ট" (Orders & products), on all 20 Orders, Catalog and Media frames on pages 10 and 10b, in Bangla and English. Items: অর্ডার (Orders), প্রোডাক্ট (Products), ইনভেন্টরি (Inventory), মিডিয়া লাইব্রেরি (Media library). The active item depends on the screen. New component `Local/Sidebar Sub Item` `129:16331` (Active True/False; bound to sidebar nav variables so it works in dark mode).
  - **Product editor** `34:124866`: "লাইব্রেরি থেকে বেছে নিন" (choose from library) button in the "ছবি ও ভিডিও" (photos & video) card header.
  - **Inbox:** new frame `129:24935` "Media / Inbox / Photo tray". The image button in the reply box opens a photo tray `130:9847` docked above the reply box:
    - tabs for AI match (৩), Library (১৮৪) and Catalog (৪২)
    - a thumbnail strip with an upload tile and price chips; selection is numbered
    - a "দাম ও লিংক সহ পাঠান" (send with price and link) toggle and a "২টি পাঠান" (send 2) button
    - "সব দেখুন" (see all) opens the full picker `127:8679`

    This replaces a dropdown-menu version the user rejected.
- Change (2026-12-10): Product editor `34:124866`: removed the upload tile from the "ছবি ও ভিডিও" (photos & video) row. Photos are now added only through "লাইব্রেরি থেকে বেছে নিন" (choose from library); the picker has its own upload button.
