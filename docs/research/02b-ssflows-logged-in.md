# SSFlows: logged-in product audit

**Date:** 2026-12-10
**Method:** Read-only walkthrough of `ssflows.com` in a logged-in browser. Nothing was saved, submitted, connected, paid for or deleted. Dialogs were opened and then closed with Escape or Cancel. The UI was viewed in Bangla, the account default. The language switcher was not changed because the preference appears to be saved server-side.
**Companion to:** `02-ssflows.md`, the public and bundle research.
**Screenshots:** `docs/research/screens/ssflows/*.jpeg`. They hold no end-customer data. The only chat in the account is the owner's own test conversation.

## 0. The account we looked at

- **Plan:** Free (0৳). Limits are 300 agent replies a month, 1 page and 5 products.
  - 1 Facebook Page is connected and Approved, and the agent is ON.
  - There is 1 product, 0 orders, 0 customers and 0 leads.
  - There is 1 chat thread: the owner testing their own page.
  - No WhatsApp number is connected.
  - Onboarding is at step 4 of 6.
- **What this means for the audit:** most screens were seen in their **empty state**. We could not see order-detail screens, customer detail, lead detail, courier sending or the "unanswered questions" list with real data.
- **Page approval speed:** the account was created on 20 Nov at 10:51. The "Page approved" notification arrived on 20 Nov at 10:55, so approval took about **4 minutes**.

---

## 1. Global shell (all pages)

| Element | Notes |
|---|---|
| **Left sidebar** | Groups and their items (all visible, nothing collapsed):<br>• **Overview:** Dashboard<br>• **Agent Connect:** Agent Page<br>• **Business:** AI Training, Orders, Incomplete Orders, Leads, Products, Customers, Sales<br>• **Channels:** Facebook Page, WhatsApp<br>• **Communication:** Chat<br>• **Account:** Billing, Profile, Settings, Notifications, Video Guide<br>• **Help:** Support, WhatsApp Support (wa.me link), Visit Website<br>A plan widget sits at the bottom ("Free 0 / 300" plus an "Upgrade plan" button). The sidebar collapses with "Narrow menu (Ctrl+B)". |
| **Top bar** | • Breadcrumb ("Overview / Dashboard")<br>• **Setup 4/6** popover: checklist of Account, FB page, First product, Teach AI, Delivery charge and time, Test message<br>• **Notifications** bell, a dropdown of recent items with "Mark all read" and "See all"<br>• **Theme** menu: Light, Dark, System<br>• **Language** menu: English, বাংলা<br>• **Account** menu: email, "Logged in", Profile, Settings, Visit website, Logout |
| **PWA banner** | "Install SSFlows app on your phone" with Install, QR code and Hide buttons. The app is pushed hard for order and message alerts. |
| **Visual style** | shadcn/Radix and Tailwind. Dark theme by default (follows the system setting) with a teal accent. Very generous spacing, large Bangla type, emoji icons inside forms, and many explanatory sentences on every screen. |
| **Mobile (390 px)** | No horizontal overflow. The sidebar becomes a "Menu" drawer button. The header holds the logo, a setup-progress ring, bell, theme, language and avatar. Cards stack. The install banner and long alert copy push the real KPIs below the first screen (`18-mobile-dashboard.jpeg`, `19-mobile-orders.jpeg`). |
| **Language** | Every client screen is fully Bangla, with English product terms mixed in (Messenger, WhatsApp, CSV, Excel). An English UI exists through the switcher. **One i18n leak:** "cmsg.role.bot" shows as raw text in Message History. |

---

## 2. Section-by-section findings

### 2.1 Dashboard (`/dashboard`): `01-dashboard-bn.jpeg`

**Layout (top to bottom):**
1. **Warning banner:** "AI is in starter mode". The Business Info is empty, so the AI answers only from the product list and collects name and number for other questions. Includes a "Train AI" CTA.
2. **"Is my AI working right"** health card for the last 24 hours, per page and per channel (Messenger, WhatsApp). Shows a status pill ("All OK").
3. **Onboarding ring:** 67%, 4 of 6 steps. Steps are Account, Page, Products, Training, Settings, Test. Shows the current step's CTA ("Teach AI your business, ~5 min"), a "How to do it" video link, the next step ("Delivery charge and time, 2 min"), a full setup video and "Stuck? Ask on WhatsApp".
4. **Sales:** today's sales in ৳ and a 7-day bar chart (Fri to Thu).
5. **KPI tiles, all linked:** Pending orders, Needs reply, Total orders, Customers, Agent replies (7 days).
6. **Stock by product:** Tracked, Low, and Out counts, plus a per-product stock list.
7. **Recent orders** and **Waiting chats**, each with "See all".
8. **Right rail "Report":** Today, 7 days or 30 days tabs. Panels:
   - Messages this month (0/300)
   - "Time running out" (chats near the 24-hour window)
   - "AI and you" (AI vs human reply share)
   - New leads
   - Order status
   - Best sellers

**Strengths:**
- Answers "is the bot alive?" directly, which is a real merchant anxiety.
- Has a guided activation path with time estimates.
- Makes the 24-hour window visible.
- Every tile is a deep link with filters already applied.

**Weaknesses:**
- Very long page with three stacked banners and cards before the numbers.
- No conversion rate.
- No peak-hours chart (marketed earlier, not present).
- No per-channel analytics beyond the health card.

### 2.2 Agent Connect (`/bot-connect`): `02-agent-connect-pages.jpeg`

- Shows a "Plan limit reached" alert with a "See plans" link, because the page limit is 1 of 1.
- Filter chips: All, Pending, Approved, Rejected (with counts).
- **Page card:**
  - Name and FB Page ID
  - Agent ON/OFF switch
  - Mini-KPIs (pending orders, needs reply, today's sales, total agent replies)
  - Quick links: Edit, Products, Orders, Chat, Settings
  - **"Reconnect"** button (not clicked)
- No visible "Connect with Facebook" button, because the plan cap is hit. The `/pages/new` route redirects here.

### 2.3 Page edit / AI Training (`/pages/:id/edit` and `/train-ai`): `03-…jpeg`, `04-…jpeg`

`/train-ai` is the same editor with tabs: **🧭 Agent instructions | 🏪 Business info | 🧾 Order form | 🎓 Teach**.

**Header widget: "How trained is your agent?"** Shows 17% with chips: ✓ Instructions, + Address & hours, + Delivery, + Payment, + Returns, + 10 Q&As. A note says it is "a guess from word count; changes nothing".

**Agent instructions tab:**
- **Page name** and **Page ID** (read-only, "cannot be changed").
- **Business name.**
- **"What does this business sell?"** select. Options: Online shop, Home-made/packaged food, Clothing, Cosmetics/skincare, Electronics/gadgets, Digital products, Training/courses, Service provider. The value is auto-guessed from products ("assumed from your products; change if wrong").
- **"What do you call a purchase?"** Options: Order, Admission, Booking, Appointment, Other. The agent uses this word with customers.
- **Reply language.** Options: Match the customer (Bangla, Banglish or English), Always Bangla script, Always English.
- **"Formal Bangla"** toggle (standard written Bangla, no colloquialisms).
- **"Show many products at once"** toggle (carousel or gallery with image, name, price and Order / Large-image buttons).
- **Agent Instructions** textarea, **10,000-character** limit.
  - "Write with AI" button.
  - Warning not to write order, payment or discount rules here, because SSFlows handles them.
  - **Preset rule chips** that insert text: Give our number on request, Never lower prices, State delivery time, Don't make things up, Only talk about our products.
- **Active** switch ("agent replies when active").
- Cancel and **Update** buttons.

**Business info tab:**
- Six guided topic cards, each with "Add" (append-only, "your earlier text never changes"): Address & hours, Delivery, Payment, Returns & exchange, Contact, About us.
- **Business Information** textarea, **20,000-character** limit, with "Write with AI".
- Warning: do NOT put delivery charges or prices here. Charges come from Settings and prices from Products.
- **Text only.** There is no file, PDF or URL upload and no website crawl.

**Order form tab:**
- Default fields, each with Active and Required toggles plus a **Bangla label and an English label**: Mobile, Name, Product, Quantity, Address (area, thana, district).
- "Add custom field" button and "Reset form".
- **"Order confirmation last line"** radio:
  - Standard: "We'll call to confirm" (the default)
  - None
  - Custom text
- **Live preview:** Messenger-style phone mock with a Bangla/English toggle that updates in real time.

**Teach tab ("Questions the agent couldn't answer"):**
- Questions are mined **nightly** from chats. Answer one and it is appended to Business Info.
- Empty state: "Nothing yet. Chats are read once a day."
- Caveat on screen: replies written in Facebook's own inbox are invisible; only SSFlows-inbox replies become suggested answers.

**Strengths:**
- Strong guardrail messaging that separates facts held in the database (price, delivery) from free text.
- Domain vocabulary switch (order vs admission vs booking).
- Live preview of the order form.
- Preset rule chips.
- Formal-Bangla toggle.

**Weaknesses:**
- Two identical editors at two URLs (`/train-ai` and `/pages/:id/edit`).
- Saving is split: "Update" for most fields but a separate "Save" inside the order-form block.
- The training score is admittedly fake ("word count guess").
- No knowledge upload, no test-chat sandbox inside the editor, no versioning.

### 2.4 Orders (`/orders`): `05-orders-empty.jpeg`

- **Header:** page selector, "New order", Excel and CSV export.
- **KPIs:** Today's orders, Today's sales, Pending, This month (count and ৳).
- **Status tabs with counts:** All, New, Confirmed, Shipped, Delivered, Cancelled.
- **Date chips:** Today, Yesterday, 7 days, 30 days, Custom.
- **Search** by name, phone or order ID.
- **Source filter:** All sources, AI agent auto-order, Manual entry.
- "Reset filters" button.
- Empty state: "No orders yet. New orders appear here instantly."
- **Not observable with zero orders:** order detail, courier "Send to courier", status change UI.

### 2.5 New order (manual) (`/orders/new`): `06-manual-order-form.jpeg`

Intro text: "Enter orders that came by phone or comment. Stock, delivery and price work exactly like agent orders."

| Block | Fields |
|---|---|
| Product | Product search with results showing price and stock, then an "Add" button |
| Customer | Phone (`01XXXXXXXXX`), Name, Address textarea, **Delivery area** toggle (Inside Dhaka / Outside Dhaka) |
| Payment | **Payment method:** COD, bKash, Nagad, Rocket, Bank transfer, Cash in hand<br>**"Money received"** switch<br>Order note |
| Summary | Subtotal, Delivery (60৳), Total |
| Actions | Create order, Cancel |

The order is also pre-fillable from a chat: the inbox "Order" button passes the customer's PSID and name.

### 2.6 Incomplete orders (`/incomplete-orders`)

- Explanation: customers who did not give all details **after the AI asked three times**. These are not orders yet, so stock is not reduced and nothing goes to the courier.
- Workflow: phone the customer, then press "Complete order". The completed order moves to the order list with a ⏳ mark. If the customer later supplies the details in chat, the move happens automatically.
- Empty state: "No incomplete orders. All orders so far came with full info."

### 2.7 Leads (`/leads`): `07-leads-empty.jpeg`

- Purpose: customers who left a phone number in chat. The page says "Call or WhatsApp — Messenger only allows replies within 24h."
- **KPIs:** Awaiting call, Call today, Ordered, Lead-to-order %.
- **Tabs:** New, Contacted, Ordered, Won't buy.
- **Search** by name, number or note.
- CSV download.
- Available on Free (the plan modal lists "Leads & follow-up list" on Free too).

### 2.8 Products (`/products`, `/products/new`, `/products/:id/edit`): `08`, `09`, `10`, `20`

**List:**
- Table or Card view toggle.
- "Import from Excel" and "Add product" buttons.
- Explainer: the agent sends matching photos from this list.
- **KPI filter chips:** Total, Out of stock, Low stock.
- **Table columns:** order, image, product and slug, price, **stock (inline editable)**, active switch, actions (Edit, Duplicate).

**Import dialog:**
1. Download a template. Several rows with the same name become variations of one product.
2. Upload `.xlsx` or CSV, **max 500 rows**. "Existing products are not touched."

**Product form:**

| Field | Details |
|---|---|
| Product type | Physical (stock and delivery apply) or Digital/Service (course, consultation, download, booking) |
| Name, Slug | Slug is auto-generated from the name |
| Messenger link (edit page only) | A per-product `m.me` ref link with "Copy link" for posts and ads. The agent then knows exactly which product the chat is about. |
| Pricing | Regular price ("auto number: 4500"), Sale price (optional) |
| Variations | Toggle. **One dimension** with a custom name ("What do you call these?", e.g. colour). Row columns: name, price, discount, stock, image, plus "Add variation". The base price is ignored when variations are on. |
| Description | 4,000 characters, used by the AI |
| Active | Switch |
| Main image | Required. PNG, JPG or WebP, max 5 MB. Change or Remove. |
| Gallery | Up to 5 more images (6 in total) |
| Video link | YouTube or Facebook; the agent sends it on request |
| Customer preview | Messenger mock with "Single product" and "Many products" (carousel) tabs |
| Stock tracking | "Count what's left?" switch and stock quantity. When stock hits zero the agent stops selling the product. |
| Sort order | Number; smaller shows first |
| Stock ledger (edit page) | "Opening stock − sold = now" plus a history of orders that moved stock |

**Bug seen:** the ledger shows "0 opening − 0 sold = 10 now". The numbers are inconsistent when stock was set directly.

### 2.9 Customers (`/customers`)

- Page selector, "0 customers", search by name or phone, CSV export.
- Empty state only. The customer detail screen could not be observed.

### 2.10 Sales report (`/reports`)

- Filters: "All my pages" or a single page; range of Last 7 days, Last 30 days, This month, All time.
- Excel and CSV download.
- Grouping: Year, Month, Day, plus a "Quick range" button.
- Empty state: "No sales yet."
- Built from orders only. There are **no conversation or AI analytics** here.

### 2.11 Channels: Facebook Pages (`/pages`, `/pages/:id`): `11-facebook-page-detail-health.jpeg`

- **List card:** name, ID, Active, product count, order count, unread count.
- **Detail page:**
  - Health grid: Connection = Connected, Token = OK, Webhook = Active, Approval = Approved
  - Agent on/off switch
  - Office-hours summary ("24h open — read-only, change in Settings")
  - Last 5 orders and last 5 chats
- **No Instagram toggle or section anywhere.** `/channels/instagram` redirects to `/pages`.

### 2.12 Channels: WhatsApp (`/whatsapp`): `12-whatsapp-connect.jpeg`

**Two connection paths** (neither was clicked; both open Meta Embedded Signup):
1. **New number** ("not yet on any WhatsApp"): "Connect WhatsApp".
2. **Business-app number (coexistence):** "My number is active on the WhatsApp Business app". The number keeps working in the app, which must be updated, and some features such as groups change.

**"Know before you start"** expander lists five points:
1. You need a Facebook account that is admin of a Business Portfolio. One can be created inside the window.
2. The website field cannot be empty. Use the FB page URL if there is no website.
3. If the number is on WhatsApp or WA Business already, the first button will not work. Use option 2 or get a new number.
4. Uncheck the three optional boxes that are pre-ticked on the last screen.
5. **You must add your own card in Meta to pay message costs.** Display-name approval can take time.

After signup, "we will review and switch the number on" (manual approval). There is also a "Need help? We'll connect it for you" WhatsApp link.

### 2.13 Chat / Inbox (`/conversations`): `13-inbox-owner-test-chat.jpeg`

**Tabs:** Chat, Message History.

**Chat tab, left column:**
- Search by name, ID or phone.
- **Date popover:** All time, Today, Yesterday, Date, Custom.
- Filter chips: All, Needs attention, Gave phone (n).
- **"More" menu:** Agent on, Agent off, Marked, Incomplete, Complaint, Order.
- Thread list: name, date, last-message preview. Footer: "All chats loaded".

**Chat tab, thread pane:**
- Header: name, "Search in messages", **Mark**, **Label** menu, **Order** button (prefilled new-order link), **per-chat Agent switch**.
- Bubbles with timestamps.
- **24-hour window banner:** "Facebook only allows replies within 24h of the customer's last message." When the window expires the composer is **disabled** and reads "Reply time over".
- Composer: attach (image, voice, video, file), **record voice**, text, Send.

**Labels are fixed. Only two are user-applicable: Incomplete and Complaint.** You cannot create your own tags.

**Missing from the inbox:**
- No customer side panel (orders, notes, tags) in the thread view
- No assignment or agents
- No saved replies
- No message tags (HUMAN_AGENT) to reply after 24 hours
- No FB comments in the inbox

**Message History tab:**
- Read-only log of all messages ("stored as sent; cannot be edited").
- Filters:
  - Page: All my pages
  - Text search
  - Sender: Everyone, Customer, Agent, You
  - Range: 7, 30 or 90 days, All time
- Each row shows the role (with the **untranslated "cmsg.role.bot" key**), page, a masked customer ID, the timestamp and the text.

### 2.14 Billing (`/billing`, `/plans`): `15-billing-usage.jpeg`, `16-plan-upgrade-modal.jpeg`

**Message balance card:**
- Total remaining 300, plan messages 300, top-up 0.
- **Top-up rules:**
  - **55 paisa per message**
  - Valid **3 months** from purchase
  - Usable only while a plan is active (paused when the plan lapses, resumes on renewal)
  - **Top-ups are available only on paid plans**

**Tabs:** Plan & usage, Payment history (empty).

**Plan & usage tab:**
- Current plan: Free 0৳, start date, "no expiry date set", and a "Change plan" button.
- Usage this month:
  - Agent replies 0 of 300
  - Pages 1 of 1 ("fully used")
  - Products 1 of 5
- **Counting rule:** "1 agent reply = 1 count, regardless of how many messages the customer sends. Resets at the start of each month and on a new plan's start day." Limits are checked when you create a page or product.
- **Reply usage history:** a daily chart and a 6-month table (period, plan, limit, used, %).

**Change plan modal** (no purchase was made). Each plan also includes Leads & follow-up list, Sales report and Priority support.

| Plan | Price | Agent replies/mo | Pages | Products | WhatsApp numbers |
|---|---|---|---|---|---|
| Free | 0৳ | 300 | 1 | 5 | Not included |
| Starter | 999৳/mo | 2,000 | 1 | 25 | 1 |
| Growth ("most popular") | 1,999৳/mo | 4,000 | 2 | 40 | 2 |
| Business | Contact us ("I want this plan") | 10,000 | 5 | 80 | Negotiable |

- Free is labelled "Messenger" only. Paid plans are "WhatsApp + Messenger".
- Paid buttons read "**Upgrade with EPS** · ৳".
- There is an "Offer code?" link.
- `/onboarding/plan` shows the same picker after signup with "Later (start free)".

### 2.15 Profile (`/profile`), not screenshotted because it shows the owner's personal data

**Profile header:** avatar ("Add photo"), name, email, plan, page count, member since.

**Personal block:**
- Full name
- Email (read-only; "contact support to change")
- Phone (`01XXXXXXXXX`)
- WhatsApp ("Same as phone" checkbox)

**Business block** ("the agent uses this"):
- Business name, Address, Website
- Account ID with copy button
- "Save changes"

**Password block:**
- New password and repeat. **The old password is not required** ("the old one is not needed"). Minimum 8 characters, any composition.

**Devices block:**
- Device types are listed (browser and OS, first seen, "this device"). "We don't store IP addresses."
- "Sign out all other devices" button.

**Delete account:** "I want to delete my account". Deleted data is recoverable through support for 30 days.

`/account/team` and `/account/security` both redirect to `/profile`. **There is no Team section.**

### 2.16 Settings (per page, `/settings`): `17-settings-page-level.jpeg`

Page selector header ("Page: …").

**Where the AI replies** (switches that save instantly):
- "AI replies on Messenger": On
- "AI replies on WhatsApp": On, but disabled because no number is connected
- Note: channels that are switched off disappear from the dashboard inbox.

**Office hours:**
- "Respect office hours" switch
- Open time and close time
- Weekly days off (Sun to Sat chips)
- Closed message
- Current state: "Agent replies 24h"

**Delivery:**
- Inside Dhaka ৳ (60) and Outside Dhaka ৳ (120)
- **Delivery zones (optional)**, through the "Add zone" dialog:
  - Zone name
  - Address keywords (comma-separated place names matched against the customer's address)
  - Charge ৳
  - Free above ৳
  - Days to deliver
  - "Use this if no zone matches" switch
  - Cancel or Save

**Handover:**
- Contact number
- "How many minutes the agent stays silent" (30) after a human reply

**Welcome message** (switch, off):
- Fixed first reply that **costs no AI usage**
- Text up to 1,000 characters
- Optional image chosen from a product's main image
- Optional audio file (mp3, m4a, ogg or opus, 5 MB, 30–60 s recommended)
- Sent only once. If the customer's first message is only a greeting, nothing more is sent.

**Customer follow-up** (switch, **paid plans only**; the upsell is shown):
- Delay: 1, 2, 3, 6, 12 or 20 hours after the agent's last reply
- Frequency is fixed: once per customer per 3 days
- Text up to 300 characters with a `{নাম}` (name) token
- Live preview
- Fixed rules:
  - Only customers who asked about price or product; never after a bare "hi"
  - Never when the shop is closed
  - Never to customers who ordered, chats a human is handling, or customers who said "stop"
  - Never 22:00–08:00 Dhaka time
  - Never beyond the 24-hour window

**Orders:** "Order taking on" switch. Note: every product needs a numeric price or the bot cannot take orders.

Footer: a single "Save" button.

**Not present in Settings:** comment automation, coupons, courier (Steadfast), Instagram.

### 2.17 Notifications (`/notifications`)

- Tabs: All, Unread (n).
- **Type filter:** Page disconnected, Limit reached, Near limit, New order, New lead, Needs reply, Out of stock, Page approved, Page not approved, Business offer.
- "Mark all read" button.
- **More menu:** "Delete read ones". Unread items cannot be bulk-deleted.
- **"Notifications on this phone"** web-push switch: new orders and leads, even when SSFlows is closed.
- Rows link to the related object. Each has a per-item delete.

### 2.18 Video guide (`/video-guide`)

Three videos: setup (connect page, teach, test) as an embedded YouTube player, "How to add products" and "How to train AI".

### 2.19 Support (`/help/support`) and Setup guide (`/setup`)

**Support page:**
- **"Send message" dialog:** name, reply email, phone (optional), description. Replies go by email within 24 hours.
- Links to the FB page and YouTube channel.
- "View guide" link to `/setup`.
- Privacy and Terms links.
- 4-item FAQ accordion.
- Live support hours: Sat–Thu, 10:00–22:00 Dhaka time.

**Setup guide (`/setup`):**
- Seven connection steps, the last being "wait for our team's approval, usually within a few hours".
- A Business-Info template.
- Troubleshooting section: agent silent, wrong answers, images not sent, cannot take orders, nobody got a reply.

### 2.20 Hidden or blocked routes (from the bundle route table)

| Route | Result for this account |
|---|---|
| `/coupons`, `/coupons/new` | **Redirect to /dashboard.** Coupons are hidden. The nav key `nav.coupons` exists but is not shown. |
| `/automation/my-automations`, `/automation/workflows`, `/automation/executions`, `/automation/ai-usage` | **Redirect to /dashboard.** Not available to clients. |
| `/channels/instagram`, `/channels/email`, `/channels/api-connections`, `/channels/whatsapp` | **Redirect to /pages** |
| `/account/team`, `/account/security` | **Redirect to /profile** |
| `/billing/invoices`, `/billing/subscription`, `/billing/history`, `/billing/payments` | Redirect to `/billing` (merged into tabs) |
| `/health`, `/admin` (and `/admin/*`) | "Access denied — admins only" |
| `/plans` | Works (same as the billing plan tab) |
| Courier (`/admin/couriers`) | Admin-only. Steadfast is assigned per page by the SSFlows team, so there is no client courier settings screen. |

---

## 3. Answers to "Questions to verify after login" (from 02-ssflows.md)

| Question | Answer |
|---|---|
| Page approval time / rejection reasons | **About 4 minutes** for this account (signup 10:51, "Page approved" 10:55). The setup guide still says "usually within a few hours". Rejection reasons were not visible. A "Page not approved" notification type exists. |
| FB connect one-click? | Could not test, because the page cap is reached and the only button is "Reconnect". The guide describes Facebook Login and page picking. |
| Instagram DM connectable? | **No.** There is no UI anywhere, and the route redirects. |
| Comment auto-reply available to a new account? AI? | **Not visible at all** for this Free account. There is no comment menu, setting or route. It is still gated. |
| WhatsApp approval time / who pays Meta / coexistence | **Merchant pays Meta directly** ("add your own card in Meta"). **Coexistence is offered** as the second path. Activation is manual after signup ("we'll review and switch on"). The timing could not be tested. WhatsApp is not on Free. |
| Inbox shows WA media, comments, story replies? Real time? | The composer supports image, voice, video and file attachments plus voice recording. Comments are not in the inbox. Story replies could not be verified. The real-time claim ("appears instantly") is in the copy only. |
| Banglish accuracy, latency, photo match, voice | Not tested, because that would mean sending messages. The owner's test shows a Banglish reply. |
| Instruction / Business Info limits; doc upload? | **Instructions 10,000 characters, Business Info 20,000, product description 4,000, welcome message 1,000, follow-up 300. Text only; no document or URL upload.** |
| Nightly "couldn't answer" loop | **Confirmed:** a "Teach" tab, nightly mining, one-click answer appended to Business Info. Empty for this account. |
| Hallucination tests | Not tested. The UI and guide claim the bot "never makes things up" and that prices and delivery come from the database. |
| Handoff and notification | A handover contact number plus a "silent N minutes after human reply" setting (default 30). Per-chat agent switch. Web-push and PWA notifications for orders, leads and needs-reply. No WhatsApp or SMS owner alert was seen. |
| Full Messenger order flow, carousel | Settings confirm the "Show many products at once" carousel with Order buttons and variation prompts. Not exercised live. |
| Steadfast sync back? | Unknown. There is no client courier UI, and it is admin-assigned. |
| bKash advance collected or recorded? | **Recorded only.** The manual order has a payment-method select plus a "Money received" switch. There is no payment link or gateway for end customers. |
| Product import limits | **500 rows, .xlsx or CSV**, variations by repeated name rows, existing products untouched. Images by URL could not be verified (the template was not downloaded). |
| Team Members still "coming soon"? | **Removed entirely.** There is no menu item, and the route redirects to Profile. |
| Labels user-definable? Segment/export? | **Fixed labels** (Incomplete, Complaint, Marked). Customer and lead CSV export exist. There is no segmentation or broadcast. |
| "My Automations" run for clients? n8n visible? | **No.** All `/automation/*` routes redirect to the dashboard. |
| Conversion rate and peak-hours on dashboard? | **No.** There is lead-to-order % on Leads only and no peak-hours chart. |
| Per-channel / per-page analytics; AI vs human share | Per-page selectors exist. There is a per-channel health card (24 hours) and an "AI and you" share panel (empty). |
| Top-up rate and packs | **0.55৳ per message**, valid 3 months, paid plans only. Pack sizes are not shown on Free. |
| Business plan pricing | "Contact us": 10,000 replies, 5 pages, 80 products. |
| At limit: hard stop? | Not observable. There are "Limit reached" and "Near limit" notification types, and the bot-connect page shows "Plan limit reached" for pages. |
| Carry-over / Free resets monthly | Usage **resets monthly and on a new plan start**. The 6-month history table supports a monthly cycle. Carry-over of plan messages is not shown; only top-ups last 3 months. |
| EPS payment UX | Buttons read "Upgrade with EPS · ৳". The payment flow was not started. |

---

## 4. Verified vs public/bundle claims

| Claim (02-ssflows.md) | Status | Evidence |
|---|---|---|
| Multiple FB pages per account, plan-limited (1/1/2/5) | **Confirmed** | Plan modal; "Plan limit reached" |
| Manual page approval (Pending, Approved, Rejected) | **Confirmed**, but fast | Filter chips; approved in about 4 minutes |
| Unified inbox for Messenger and WhatsApp | **Confirmed (structure)** | Chat screen; per-channel AI switches |
| Disabled channel hidden from inbox | **Confirmed** | Settings note |
| Instagram DM placeholder | **Contradicted / stronger:** not even a placeholder | Route redirects; no UI |
| Comment auto-reply / comment-to-DM | **Still unknown / not available** to this account | No UI or route |
| "My Automations" rule builder | **Contradicted for clients** | Redirects to dashboard |
| Coupons (fixed or %, limits, dates) | **Contradicted for this account** (hidden) | `/coupons` redirects |
| Steadfast courier | **Still unknown.** Admin-only assignment. | No client UI |
| Team Members "coming soon" | **Contradicted:** removed | Route redirects to `/profile` |
| Chat tags: Awaiting reply, Ordered, Incomplete, Complaint, Marked | **Confirmed** as filters. Labels are fixed. | More menu, Label menu |
| Customer CSV export | **Confirmed** | `/customers` |
| Leads with stages New, Contacted, Ordered, Not buying, plus CSV | **Confirmed.** Available on Free per the plan modal. | `/leads` |
| Welcome message: text, photo, audio, no AI cost | **Confirmed** | Settings |
| Single follow-up (paid) with fixed rules | **Confirmed** | Settings |
| Delivery Inside/Outside Dhaka plus keyword zones | **Confirmed** | Settings, zone dialog |
| Incomplete-order recovery (3 asks) | **Confirmed** | `/incomplete-orders` |
| Stock ledger and out-of-stock auto-stop | **Confirmed** | Product edit |
| Excel import | **Confirmed** (500 rows) | Import dialog |
| Nightly "could not answer" learning | **Confirmed** | Teach tab |
| Formal Bangla / Banglish / English language modes | **Confirmed** | Instructions tab |
| Carousel ("many products") | **Confirmed** (setting) | Instructions tab, product preview |
| Per-product Messenger ref link | **New (not in public report)** | Product edit |
| Business-type and "purchase word" (order, admission, booking) | **New** | Instructions tab |
| Order-form builder with bilingual labels and custom fields | **Confirmed / new detail** | Order form tab |
| Top-up pricing | **New: 0.55৳ per message, 3-month validity, paid only** | Billing |
| Plan prices 0 / 999 / 1,999 / contact | **Confirmed** | Plan modal |
| WhatsApp coexistence | **Confirmed** | WhatsApp page |
| Merchant pays Meta conversation fees | **Confirmed** | WhatsApp checklist |
| EPS payment | **Confirmed (label)** | Plan modal |
| Dashboard conversion-rate and peak-hours charts | **Contradicted** | Not on the dashboard |
| "AI and you" share | **Confirmed** (panel) | Dashboard rail |
| PWA / app install and web push | **Confirmed** | Banner, notifications switch |
| English UI | **Confirmed (exists)**, not switched | Language menu |
| BD-only (phone format, BDT, Dhaka delivery) | **Confirmed** | Forms everywhere |
| Gemini / n8n backend | **Still unknown** from the UI | Nothing client-visible |

---

## 5. UX/UI weaknesses observed

1. **Too much copy, too little density.** Nearly every control has a two-line Bangla explanation. This works for first-time sellers, but daily operators must scroll through it. On mobile the KPIs sit below three banners.
2. **Duplicate and fragmented configuration:**
   - The page editor exists at both `/train-ai` and `/pages/:id/edit`.
   - The agent ON switch appears in four places: bot-connect, page detail, the editor and Settings.
   - Settings mixes instant-save switches with a form-level "Save", and the order-form block has its own Save.
3. **Thin inbox.** No customer profile panel, no notes, no custom tags, no saved replies and no assignment. Once 24 hours pass the composer simply locks, with no HUMAN_AGENT tag or "send WhatsApp instead" path.
4. **Features hidden by redirect.** Coupons, automations and Instagram silently bounce to the dashboard. There is no "available on X plan" or "coming soon" explanation, so merchants cannot discover them.
5. **No knowledge ingestion.** Text boxes only, with no website crawl, PDF or FAQ import. The "training %" is admittedly a word-count guess.
6. **No in-app test console.** Testing means messaging your own page from Facebook.
7. **Security gaps:**
   - Password change does not ask for the current password.
   - No MFA was found in Profile, although a `/mfa` route exists in the bundle.
   - Email changes go through support.
8. **Polish issues:**
   - Untranslated i18n key `cmsg.role.bot` in Message History.
   - Stock ledger math is inconsistent ("0 − 0 = 10").
   - The "Setup 4/6" header button disappears on some loads.
9. **Analytics are commerce-only.** No response time, no resolution or handoff rate, no conversion funnel and no peak hours.
10. **Variations are single-axis** (for example colour only; no size × colour matrix).
11. **Bangladesh-locked.** Phone format `01XXXXXXXXX`, Dhaka-centric delivery, and only BD payment methods are hard-coded.

## 6. What Ecom AI Chat should do better (not copy)

1. **Operator-grade inbox:** a customer side panel (orders, lifetime value, notes, custom tags), saved replies, assignment and seats from day one. After the 24-hour window, offer the HUMAN_AGENT tag (7 days), "switch to WhatsApp template" and "call" actions instead of a dead composer.
2. **Comments as a first-class channel in the inbox:** AI-drafted public replies plus private-reply DMs, with moderation (hide or spam). SSFlows does not ship this to normal accounts.
3. **Instagram DM live at launch.** This is a clear gap for SSFlows.
4. **Knowledge ingestion:**
   - URL crawl, PDF/DOC upload and FAQ CSV.
   - A *real* coverage score based on test questions answered, not word count.
   - A built-in **test chat sandbox** with "why did the AI say this" source citations.
5. **Keep SSFlows' good guardrail idea but make it structural.** Price, stock and delivery come only from data. Show a visible "facts the AI will use" panel rather than warnings about what not to type.
6. **Progressive disclosure:**
   - Compact "pro" density with help in tooltips and drawers.
   - One canonical place per setting.
   - Consistent autosave or a sticky save bar.
   - Visible locked-feature states with plan badges instead of silent redirects.
7. **Richer catalog:**
   - Multi-axis variants.
   - Shopify, WooCommerce and Daraz sync.
   - Image import by URL.
   - Keep and extend the **per-product m.me / ig.me / wa.me ref links**, which are a nice idea.
8. **Courier:** multi-courier (Steadfast, Pathao, RedX, Paperfly) that clients configure themselves, with status sync back into order and chat notifications.
9. **Payments:** bKash/Nagad/SSLCommerz payment links for advance or partial payment *collected* in chat, not just recorded.
10. **Analytics:**
    - Conversation-to-order funnel, AI resolution rate, handoff rate, first-response time and peak-hour heatmap.
    - Per-channel and per-page breakdowns.
    - Message-credit forecasting ("you'll run out on the 23rd").
11. **Retention tools:** segments, opt-in broadcasts and WhatsApp template campaigns, and multi-step follow-ups. SSFlows' single fixed follow-up rule set is a good safety baseline to keep as the default.
12. **Security:** current password required for changes, 2FA, team roles and audit log.
13. **International-ready:** E.164 phone input, multi-currency, delivery zones that are not Dhaka-hard-coded, and full English parity.
14. **Keep the ideas that work for BD merchants, built our own way:**
    - "Is my AI working" health card
    - 24-hour-window countdown
    - Incomplete-order recovery queue
    - Bilingual order-form preview
    - Free welcome message with voice note
    - Lead pipeline

---

## 7. Element inventory (Page > Section > Element > Type > What it does)

| Page | Section | Element | Type | What it does |
|---|---|---|---|---|
| Global | Sidebar | Collapse menu (Ctrl+B) | Button | Narrows the sidebar |
| Global | Sidebar | Plan widget "Free 0/300", "Upgrade plan" | Meter + button | Shows usage; opens the plan modal |
| Global | Top bar | Setup n/6 | Popover | 6-step checklist with a CTA to the current step |
| Global | Top bar | Notifications | Menu | Recent items, Mark all read, See all |
| Global | Top bar | Theme | Menu | Light, Dark, System |
| Global | Top bar | Language | Menu | English, বাংলা |
| Global | Top bar | Account | Menu | Profile, Settings, Visit website, Logout |
| Global | Banner | Install app, QR code, Hide | Buttons | PWA install for push alerts |
| Dashboard | Alert | "AI in starter mode", Train AI | Alert + link | Warns that Business Info is empty |
| Dashboard | Health | "Is my AI working" | Card | 24-hour status per page and channel |
| Dashboard | Onboarding | Progress ring and step stepper | Card | Current step CTA, video, WhatsApp help |
| Dashboard | Sales | Today / 7-day bar chart | Chart | ৳ sales |
| Dashboard | KPIs | Pending orders, Needs reply, Total orders, Customers, Agent replies (7 days) | Linked tiles | Deep-link to filtered lists |
| Dashboard | Stock | Tracked, Low, Out, product list | Linked chips | Filter products by stock |
| Dashboard | Lists | Recent orders, Waiting chats | Cards | Previews with "See all" |
| Dashboard | Report rail | Today, 7 days, 30 days | Tabs | Messages this month, Time running out, AI and you, New leads, Order status, Best sellers |
| Agent Connect | Header | Plan limit reached, See plans | Alert + link | Page cap |
| Agent Connect | Filter | All, Pending, Approved, Rejected | Chips | Filter pages by approval |
| Agent Connect | Page card | Agent switch; KPIs; Edit, Products, Orders, Chat, Settings; Reconnect | Switch, links, button | Per-page hub |
| Train AI / Page edit | Score | Training %, topic chips | Widget | Word-count heuristic |
| Train AI | Tabs | Instructions, Business info, Order form, Teach | Tabs | Sections |
| Train AI | Instructions | Page name, Page ID (read-only), Business name | Inputs | Identity |
| Train AI | Instructions | Business type | Select (8 options) | Tunes the agent |
| Train AI | Instructions | Purchase word | Select (Order, Admission, Booking, Appointment, Other) | Vocabulary |
| Train AI | Instructions | Reply language | Select (3 options) | Match customer, Bangla, or English |
| Train AI | Instructions | Formal Bangla | Switch | Register |
| Train AI | Instructions | Show many products at once | Switch | Carousel |
| Train AI | Instructions | Instructions (10k), Write with AI, 5 preset rule chips | Textarea + buttons | Persona and rules |
| Train AI | Business info | 6 topic cards with "Add" | Buttons | Append structured facts |
| Train AI | Business info | Business Information (20k), Write with AI | Textarea | Knowledge base |
| Train AI | Order form | 5 default fields: Active, Required, BN label, EN label | Switches + inputs | Order data capture |
| Train AI | Order form | Add custom field, Reset form | Buttons | Extend form |
| Train AI | Order form | Confirmation last line (Standard, None, Custom), Save | Radio + button | Closing text |
| Train AI | Order form | Live preview with BN/EN toggle | Preview | Messenger mock |
| Train AI | Teach | Unanswered questions list | List | Nightly mined; answer to add to knowledge |
| Train AI | Footer | Active switch, Cancel, Update | Switch, buttons | Save |
| Orders | Header | Page select, New order, Excel, CSV | Combobox, link, buttons | Scope and export |
| Orders | KPIs | Today orders and sales, Pending, This month | Stats | |
| Orders | Filters | Status tabs (6), date chips (5), search, source (All, AI, Manual), Reset | Filters | |
| New order | Product | Search and Add | Search + button | Add line items |
| New order | Customer | Phone, Name, Address, Inside/Outside Dhaka | Inputs, toggle | |
| New order | Payment | Method (COD, bKash, Nagad, Rocket, Bank, Cash), Money received, Note | Select, switch, textarea | Records payment |
| New order | Summary | Subtotal, Delivery, Total; Create, Cancel | Calc + buttons | |
| Incomplete orders | List | Complete order (per row) | Button | Promote to order |
| Leads | KPIs | Awaiting call, Call today, Ordered, Lead→order % | Stats | |
| Leads | Tabs | New, Contacted, Ordered, Won't buy | Tabs | Pipeline |
| Leads | Tools | Search, CSV download | Input, button | |
| Products | Header | Table/Card, Import Excel, Add product | Toggle, buttons | |
| Products | Chips | Total, Out of stock, Low stock | Filter chips | |
| Products | Row | Inline stock, Active switch, Edit, Duplicate | Inputs, buttons | |
| Products | Import dialog | Download template, Choose file (xlsx/csv, 500 rows), Import | Dialog | Bulk create |
| Product form | Type | Physical / Digital-Service | Radio | |
| Product form | Basics | Name, Slug, Messenger link + Copy (edit only) | Inputs, button | Ref link for ads |
| Product form | Price | Regular, Sale | Inputs | |
| Product form | Variations | Toggle, dimension name, rows (name, price, discount, stock, image), Add | Table editor | Single axis |
| Product form | Content | Description (4k), Active | Textarea, switch | |
| Product form | Media | Main image (required, 5 MB), Gallery (5), Video URL | Uploads, input | |
| Product form | Preview | Single / Many products | Tabs | Messenger mock |
| Product form | Stock | Track stock switch, quantity, sort order | Switch, inputs | |
| Product edit | Ledger | Opening − sold = now; movement list | Read-only | Stock audit |
| Customers | Header | Page, search, CSV export | Inputs, button | |
| Sales | Filters | Pages, range (7d, 30d, This month, All), Year/Month/Day, Quick range | Selects, buttons | |
| Sales | Export | Excel, CSV | Buttons | |
| FB Pages | List | Page card (status, products, orders, unread) | Link | |
| FB Page detail | Health | Connection, Token, Webhook, Approval | Status grid | |
| FB Page detail | Controls | Agent switch, Office hours (read-only), Settings link | Switch, link | |
| FB Page detail | Lists | Last 5 orders, Last 5 chats | Lists | |
| WhatsApp | Connect | Connect WhatsApp (new number) | Button (Embedded Signup) | Not clicked |
| WhatsApp | Connect | "My number is on WA Business app" | Button (coexistence) | Not clicked |
| WhatsApp | Help | Know before you start (5 points), WhatsApp us | Expander, link | |
| Chat | Tabs | Chat, Message History | Tabs | |
| Chat | Filters | Search; date (All, Today, Yesterday, Date, Custom); All, Needs attention, Gave phone; More (Agent on/off, Marked, Incomplete, Complaint, Order) | Filters | |
| Chat | Thread | Search in messages, Mark, Label (Incomplete, Complaint), Order, Agent switch | Buttons, switch | |
| Chat | Composer | Attach, Voice record, Text, Send (locked after 24 hours) | Inputs | |
| Message History | Filters | Pages, text search, sender (All, Customer, Agent, You), range (7, 30, 90 days, All) | Filters | Read-only audit |
| Billing | Balance | Total, Plan, Top-up; "See paid plans"; Top-up rules | Card | 0.55৳ per message, 3 months, paid only |
| Billing | Tabs | Plan & usage, Payment history | Tabs | |
| Billing | Plan | Current plan, Change plan, usage meters, daily chart, 6-month table | Cards | |
| Plan modal | Plans | Free, Starter, Growth, Business; Offer code; Upgrade with EPS; "I want this plan" | Dialog | Not clicked |
| Profile | Personal | Photo, Name, Email (read-only), Phone, WhatsApp (Same as phone) | Inputs | |
| Profile | Business | Business name, Address, Website, Account ID copy, Save | Inputs | |
| Profile | Password | New and repeat (no old password), Show, Change | Inputs | |
| Profile | Devices | Device list, Sign out other devices | List, button | |
| Profile | Danger | Delete account | Button | Not clicked |
| Settings | Channels | AI on Messenger; AI on WhatsApp | Switches (instant save) | |
| Settings | Office hours | Respect hours, open/close time, days off, closed message | Switch, time, chips, textarea | |
| Settings | Delivery | Inside/Outside Dhaka ৳; Add zone (name, keywords, charge, free-above, days, fallback) | Inputs, dialog | |
| Settings | Handover | Contact number; silent minutes | Inputs | |
| Settings | Welcome | Switch, text (1k), image from product, audio upload | Switch, textarea, select, file | |
| Settings | Follow-up | Switch (paid), delay (1–20 hours), fixed 3-day cap, text (300) with {নাম}, preview | Switch, select, textarea | |
| Settings | Orders | Order taking switch; Save | Switch, button | |
| Notifications | Filters | All, Unread; type (10 types); Mark all read; More → Delete read | Tabs, select, menu | |
| Notifications | Push | "Notifications on this phone" | Switch | Web push |
| Video guide | Videos | 3 videos, YouTube link | Embeds | |
| Support | Contact | Send message dialog (name, email, phone, message) | Dialog | Not sent |
| Support | Links | FB page, YouTube, Guide (`/setup`), Privacy, Terms | Links | |
| Support | FAQ | 4-item accordion | Accordion | |
| Setup guide | Content | 7 steps, Business-Info template, troubleshooting | Static | |

## 8. Coverage checklist

| Sidebar item | Visited | Notes |
|---|---|---|
| Dashboard | ✅ | Plus the Setup popover and report tabs |
| Agent Page (bot-connect) | ✅ | Reconnect not clicked |
| AI Training | ✅ | All 4 tabs |
| Orders | ✅ | Plus New order and the source filter |
| Incomplete Orders | ✅ | Empty |
| Leads | ✅ | Empty |
| Products | ✅ | List, import dialog, new form (variation toggle), edit with ledger |
| Customers | ✅ | Empty, so no detail view |
| Sales | ✅ | Empty; range options captured |
| Facebook Page | ✅ | List and detail |
| WhatsApp | ✅ | Connect buttons not clicked |
| Chat | ✅ | Both tabs and all menus |
| Billing | ✅ | Both tabs and the plan modal |
| Profile | ✅ | Not screenshotted (personal data) |
| Settings | ✅ | Plus the zone dialog and option lists |
| Notifications | ✅ | Filters and more menu |
| Video Guide | ✅ | |
| Support | ✅ | Plus the contact dialog and FAQ |
| WhatsApp Support / Visit Website | Link only | External links, not opened |
| Header menus | ✅ | Notifications, Theme, Language, Account (Logout not clicked) |
| Hidden routes | ✅ | See §2.20 |

**Could not open or observe, and why:**
- Order detail, status change and courier send: 0 orders.
- Customer detail: 0 customers.
- Lead detail: 0 leads.
- Unanswered-question list: no data.
- Facebook connect flow: plan cap reached, and connecting is forbidden in this audit.
- WhatsApp Embedded Signup: connecting is forbidden.
- EPS payment and top-up purchase: forbidden.
- English UI: not switched, because the preference may be saved server-side.
- AI quality tests (Banglish, photo, voice, hallucination): would require sending messages.
- Comment automation, coupons, automations, Instagram, team and courier: not exposed to this account (redirects or admin-only).
