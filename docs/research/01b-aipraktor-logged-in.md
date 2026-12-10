# Competitor Research 01b — AiPraktor, logged-in audit

> Audit date: 2026-12-10. This was a **read-only** walk-through of a real AiPraktor account (business "Mudho Store", owner login, **free trial with ৳50 credit and 7 days left**).
> The account is nearly empty: the Facebook Page is **added but never connected**, there is one website-chat channel, one test conversation, and no products, orders, teammates or knowledge.
> That means most screens were seen in their **empty state**. Behaviour with live data (inbox thread view, order detail, invoice print and so on) is mostly inferred from on-page copy.
> Nothing was saved, submitted, connected, paid or sent. Dialogs were opened and then cancelled.
> Screenshots are in `docs/research/screens/aipraktor/` (files 00–30). Screens that show end-customer data were skipped (Activity log, the per-page chat list).
> Companion doc (public research): `01-aipraktor.md`.

---

## 0. TL;DR (what logging in changed)

1. **The product is far bigger than its marketing suggests.** The sidebar has 29 items, and there are hidden routes such as `/dashboard/leads`, `/bookings`, `/groups`, `/me` and `/device`. Many screens have 5–8 tabs. It is a full **f-commerce ERP plus a support desk** (Tickets with SLAs and departments, Call Desk, inventory with FIFO profit, suppliers, expenses, multi-warehouse) wrapped around an AI agent.
2. **Hard prices are now confirmed:**
   - WhatsApp costs **৳1,000/month per number**.
   - The minimum top-up is **৳1,000**, with presets of 1k/2k/5k/10k.
   - Product "preparation" (indexing) costs **about ৳0.79 per product**.
   - Voice replies cost **about 3× a text reply**.
   - The default low-balance alert is **৳10**.
   - Per-request costs seen in the ledger are **৳0.05–0.11**.
3. **Several key features are gated behind the vendor ("ask your account manager"):**
   - **Agent Desk** (the AI instruction editor and test chat): "isn't set up for this page yet — Contact your account manager".
   - **Follow-up reminders and offers** per channel: "Off. Ask your account manager to switch on".
   - **Website voice call** is globally disabled: "AiPraktor has turned off voice calls on all websites right now".

   The product is self-serve on paper, but **managed onboarding in practice**.
4. **The UI is mixed English and Bangla on a per-screen basis.** About half the screens default to English (Inbox, Orders, Analytics, Billing, Team, Tickets…), and the other half default to Bangla (Delivery, Channels, Business Details, Agent Desk, Website Chat, Help, Announcements, Video Guide). Each screen has its own `বাংলা / EN` toggle. The result is inconsistent rather than bilingual.
5. **The copy and UX writing are excellent.** Every toggle explains its consequence in plain language. Costs are disclosed inline at the point of action. Empty states teach the user. Destructive or irreversible behaviour is spelled out. This is the strongest thing about the product.
6. **The biggest UX weakness is the sheer density and length of copy.** Paragraph-long explanations sit on every screen. A permanent notice banner and a PWA install banner take up the top of every page. There are 29 nav items with no grouping beyond 4 headers.

---

## 1. Global shell & navigation

**Layout:** a desktop left sidebar about 220px wide on a light, warm cream background with a lime-green accent. The main canvas is max-width. Labels use a monospace "eyebrow" style (e.g. `GOOD AFTERNOON · SIGNED IN AS CLIENT ADMIN`). A Light/Dark switch sits top right. The default is a **light** theme, which contradicts the dark marketing mocks.

**Complete sidebar menu (verified by DOM enumeration; the nav scrolls, sh=1489/ch=530; there are no collapsed groups):**

| Group | Item | Route |
|---|---|---|
| — | সেটআপ গাইড ০/১ (setup guide, progress counter) | /dashboard/setup |
| WORK | Overview | /dashboard |
| | Inbox | /dashboard/inbox |
| | Notifications | /dashboard/notifications |
| | Comments | /dashboard/comments |
| | Saved Replies (⚡ Auto badge) | /dashboard/saved-replies |
| | Orders | /dashboard/orders |
| | Analytics | /dashboard/analytics |
| | Call Desk | /dashboard/calls |
| | Tickets | /dashboard/tickets |
| | Activity | /dashboard/activity |
| | Announcements | /dashboard/announcements |
| GROW | Follow-ups | /dashboard/followups |
| | Broadcasts | /dashboard/broadcasts |
| | Products | /dashboard/products |
| | Inventory | /dashboard/inventory |
| | Delivery | /dashboard/delivery |
| | Posts | /dashboard/posts |
| | Knowledge | /dashboard/knowledge |
| | Website Chat | /dashboard/website |
| | Agent Desk | /dashboard/agent-desk |
| SET UP | Channels | /dashboard/pages |
| | Business Details | /dashboard/business |
| | Billing | /dashboard/billing |
| | Team | /dashboard/submasters |
| | Developers | /dashboard/developers |
| | Video Guide | /dashboard/videos |
| HELP | Help | /dashboard/help |
| | Feedback | /dashboard/feedback |
| Footer | "Signed in · Business owner" + email; **On duty** switch ("hand-overs ring your phone"); **This device**; Sign out | /dashboard/device |

**Routes not in the sidebar but reachable:**
- `/dashboard/leads`: hidden because Leads are toggled off for this account.
- `/dashboard/bookings`: hidden because the business type is "products".
- `/dashboard/groups`: linked from Team.
- `/dashboard/me` ("My Numbers").
- `/dashboard/knowledge/learned`.
- `/dashboard/orders/{customers,scan,handover,returns,incomplete,report,discounts}`.
- `/dashboard/pages/<pageId>`.

The **menu adapts** to switches and to business type.

**Global elements on every page:**
- A dismissible **Terms/Privacy change notice** (a long paragraph).
- An "Install as an app" PWA banner with Install / Don't show again / Not now ("back in a week").
- A top-right **"দেখে নিন · N টি ভিডিও"** button that opens context videos for that screen (2–9 per screen).
- A Light/Dark toggle.
- A floating **"AiPraktor এজেন্ট"** button (bottom right). It opens a copilot panel with New chat / Previous chats / What I can do, a 9-minute intro video, and suggested prompts: "Give today's summary", "Check if my AI is replying correctly", "Add a product by link", "Why did AI hand over the chat". This is an **in-product AI ops copilot**. It costs credit: the ledger shows "AiPraktor Agent · in the dashboard" at ৳0.05–0.11 per request.

**There is no workspace switcher in the shell.** Multi-business is added from Business Details → "আরেকটি ব্যবসা যোগ করুন". No profile menu or language switch exists at the global level. Language is per screen.

**Mobile (390×844 emulation):**
- The sidebar is hidden.
- A **bottom tab bar** appears: Inbox · Overview · Notices · Analytics · More.
- There is no horizontal overflow.
- The floating agent button stays.
- The PWA banner takes about a quarter of the first screen.
- Inbox tabs are **named differently on mobile** (Needs you / Chats / Unread / Done) than on desktop (Waiting / Unread / Open / Done), which is an inconsistency.

Screenshot: `30-mobile-inbox.jpeg`.

---

## 2. Section-by-section findings

### 2.1 Setup guide (`/setup`) — `02-setup-wizard-connect-page.jpeg`
- A 3-step wizard. "Step 3/3" shows only "Connect your Facebook page". Steps 1–2 (business info) were evidently done at signup.
- The screen is Bangla-first with an EN toggle. It shows a mock of the Facebook consent screen ("1 · tick your page, 2 · Continue") so the user knows what Meta will show.
- There is a checkbox "Also ask for Instagram permission", with advice to untick it if the user has no IG.
- Fallback actions:
  - **"আমাকে সাহায্য করুন"** (Help me): AiPraktor calls the user back to connect the page.
  - "পরে করব" (Do it later): go to the dashboard.
- A 12-minute "full setup in one video" is embedded at the top.

### 2.2 Overview (`/dashboard`) — `01-overview-dashboard.jpeg`
- **The hero is a video card**, "পুরো সেটআপ, এক ভিডিওতে" (12 min), with chapter chips: page connect, learn from old chats, product, business info, delivery, test, first few days. It disappears once setup is done.
- **"সেটআপ শেষ করুন" checklist:** connect FB page → add products (locked until the page is connected) → business info → delivery charge. Each step explains *why* (e.g. "without delivery charges the AI can't say the total, so orders get stuck").
- **"Your control room":**
  - A summary line ("2 pages · 1 conversation · your AI is handling 0%").
  - A 7d/14d/30d switch.
  - 3 KPI tiles: Conversations, Handled by AI %, Waiting on a human.
  - Quick links: Inbox, Follow-ups, Your pages, Your team, Analytics, Activity log.
- **Widgets:**
  - Live queue.
  - Your pages (per page: chats, channel, open leads, connection dot).
  - Live activity.
  - Traffic & routing: handoffs vs auto-returned to AI; AI/Human/Reverting split; avg/median first reply; answered-late %.
  - **"Why the AI handed over"**, a reason breakdown that is empty here.
  - Your team.
- There was **no "morning advice card"** and no proactive insight card. The closest thing is the copilot's "আজকের সারাংশ দাও" (give today's summary) prompt.

### 2.3 Inbox (`/inbox`) — `03-inbox-empty-waiting.jpeg`
- A two-pane layout: conversation list on the left, "Choose a conversation — the chat opens here, with the customer's details beside it" on the right. That implies a three-column thread view with a customer panel.
- Header elements:
  - **Alerts** button (enable browser notifications).
  - **Search every conversation**, with the `/` hotkey.
  - Tabs: **Waiting** ("Chats waiting on a person"), **Unread**, **Open (1)** ("a Done chat comes back by itself when its customer writes"), **Done**.
  - Sort: "longest wait first".
- **Filters** is a dialog. Only "Channel: All" appeared, probably because only one channel exists. No assignee, tag or status filter was visible in this state.
- Keyboard hints: ↑↓ move · Enter open · E done · / search.
- **The thread view was not opened.** Opening it would change the "Unread" state of a real chat. From the video titles and announcements, the thread supports:
  - take over / give back to AI;
  - Done / Later / labels;
  - assign to a teammate;
  - images, voice notes, speech-to-text, one-message reply;
  - "Not a customer" marking;
  - sending products and orders from chat;
  - **👍/👎 on every AI reply**. 👎 opens a "what should it have said" card; the agent then locates the faulty instruction, fixes it and re-runs the question.
- **Per-page chat list** (`/dashboard/pages/<id>`, Bangla):
  - Counters: total, AI watching, team watching, returning to AI, waiting.
  - Filter chips: All / AI / Team / Returning / Waiting.
  - Search box "by name, ID, message or note".
  - Per-row actions: **AI-কে দিন** (give to AI), **টাইমার** (timer), **ছেড়ে দিন** (release), read, note.
  - A bulk-select checkbox.

### 2.4 Notifications (`/notifications`) — `04-notifications.jpeg`
- Purpose: "The record of every handover, AI alert and handed-back follow-up — kept until a person clears it. A phone alert can be missed; this list cannot."
- Period options: 7d/30d/60d/All time.
- KPIs: Waiting for someone, Past its target, Never answered, Done·60d.
- Status tabs: Needs attention / Done / All.
- Type filters: Everything, Handovers, AI alerts, Follow-ups, Calls, Bookings, Payments, Website leads, Requests, Given to me, Tickets.
- This works as a task queue, not a bell icon. That is a good idea.

### 2.5 Comments (`/comments`) — `05-comments.jpeg`, `06-comment-rules-dialog.jpeg`
- Tabs: Comments / Posts, plus a Period select (7/30/90 days) and a **Rules** button.
- KPI filter tiles: To check, All, Needs you, Unanswered, Complaints, Removed. There is also a Search box.
- "Done only clears it from this list — nothing changes on Facebook."
- The Posts tab lists posts that got comments, with answered/removed counts and "the orders that followed". It was empty here.
- **Comment rules dialog** (one set per business):
  - **Junk** (ad, scam link, abuse): Delete or Hide.
  - **Unsure**: always hide and notify.
  - **Attacks on the business** ("calls it fake/fraud, mocks it"): always hide and notify; the AI never answers. The owner decides under Complaints: delete, block or restore.
  - **Customer complaint**:
    - either hide it and have a person answer;
    - or let the AI answer publicly and privately while it also waits under Complaints.
  - **Blessing/praise/emoji** ("Mashallah", "Amin", ❤️): either a full AI answer (which costs an AI reply plus a DM) or a **free canned thank-you** ("আমিন 🤲", "জাযাকাল্লাহু খাইরান 🤲", "ধন্যবাদ ❤️").
  - **Prices in public replies**: OFF means the price goes to the inbox only. ON means the price is stated publicly when the AI is sure which product the post shows.
  - **Phone number in a comment**: ON hides the comment and saves the number to the lead, "so other sellers cannot copy it".
  - **Like every good comment**: ON (FB only).
  - **Blocked words**: up to 50, case-insensitive. Action is Hide or Delete. Comments containing them are never answered.
  - **Blocked people** list (FB only).
  - Save rules / Close.
- This is the best-thought-out comment moderation I have seen for the BD market. Religious-phrase handling and phone-number protection from competitors are very locally specific.

### 2.6 Saved Replies ⚡ Auto (`/saved-replies`) — `07-saved-replies.jpeg`, `08-saved-reply-editor-dialog.jpeg`
- **"Build automatic replies"**: the agent scans recent chats, finds repeated Q&A and drafts replies. It shows a list and nothing goes live until Confirm. The cost is about one AI chat per scan.
- **Welcome message** (free, sent automatically):
  - Separate messages for new and returning customers.
  - "Send again after N days/hours of no messages".
  - Channels: Messenger & Instagram / WhatsApp.
  - A tip suggests recording a 15–20s voice note in the owner's own voice.
  - Exclusions: chats a teammate has taken, "Not a customer" contacts, customers with an order in progress.
  - It never counts as an answer.
- **AI helpers** (each has a toggle and costs credit):
  - "Suggest the fitting reply" above the reply box.
  - "Adapt with AI", which rewrites a saved reply for the current customer and never changes prices, numbers or links.
- **New reply editor fields:**
  - Name, `/shortcut`, Folder.
  - Visibility: Shared with team / Only me.
  - **Trigger phrases**, one per line. Spacing, punctuation and Bangla/English digits are ignored.
  - Up to N messages, each with text (2,000 chars) and blanks/variables. A message can carry a photo, video, **product cards**, an audio file (MP3/M4A/WAV up to 5 min) or a recorded **voice note**.
  - A live preview.
  - **Answer automatically**: an exact match goes out free with no AI. A close match is answered by the AI, which "learns this reply".
  - "More ways to match: word rules".
  - **Answer comments with this**: a free public reply plus a DM with the post's product buttons. Variables: `{post_price}`, `{post_product}`, `{customer_name}`, `{delivery_inside}`, `{delivery_outside}`.
  - **"Other wordings so Facebook never sees the same sentence again and again"**, i.e. spintax for anti-spam.
  - Keep at top. Cancel / Save.
  - Archived replies.

### 2.7 Orders (`/orders`) — `09-orders-empty.jpeg`, `10-orders-discounts.jpeg`
- Sub-tabs: **Orders · Customers · Scan · Courier · Returns · To chase · Report · Discounts**.
- Filters: page selector, source (AiPraktor / Store), "Show test orders", Filters, **Export**, **New order**.
- **Status tabs:** All, Pending, On Hold, Exported, Approved, Processing, Ready to Ship, In-Transit, Delivered, Flagged, Cancelled, Store. "Orders are never deleted, only cancelled."
- **New order dialog fields:**
  - Page.
  - Customer name, phone (`01…`), delivery address, city/district.
  - Payment method: COD / bKash / Nagad / Bank transfer / Other.
  - Catalogue search plus custom line.
  - Delivery charge, discount, coupon code (Apply), advance paid.
  - Live totals: subtotal, delivery, discount, total, advance, **Cash to collect**.
  - Note (for packer/rider) and **Team note** (never on the invoice).
- **Customers:** search plus filters (ordered between, bought product code, city, min orders, "no order since"). This is the de-facto CRM list.
- **Scan:** scan the QR on a printed invoice (with camera) or type the order number.
- **Courier (handover):** "Money with the couriers" for the last 45 days. **Handover sheet** per day and courier (Steadfast, Pathao, RedX, eCourier, Paperfly, CarryBee), with Print.
- **Returns:** "courier says handed back → check the shelf, mark received", on the way back, to claim from courier, "shipped, no news for 7+ days". "Only your tap marks received."
- **To chase:** interested people who didn't order (To chase / Contacted / All).
- **Report:** period plus page. It was empty.
- **Discounts:**
  - **AI's discount for a customer who keeps asking.** Off by default. Settings: up to %, minimum order, monthly cap, not on sale items. Given once per customer per 30 days and valid 48h.
  - Free delivery above a set amount (inside/outside Dhaka).
  - **Quantity offers** ("2 pieces for ৳999").
  - **Combo offers**.
  - Free delivery from N pieces.
  - **Coupons**: % / ৳ / free delivery, with min order, total uses and last day. Each customer can use a code once.
  - Log of "Discounts the AI gave".

### 2.8 Analytics (`/analytics`) — `11-analytics.jpeg`
- Tabs: **Results · Ads · Conversations · People**.
- Periods: Today, Yesterday, 7/14/30 days, This month, Last month, Custom. There is a **PDF report** export.
- **Results:**
  - People who messaged.
  - Orders (from chat only).
  - **Spent on the AI**.
  - **Cost per customer**.
  - Who ordered.
  - A daily chart of customers vs spend.
  - "What the AI did for you".
  - Waiting now.
- **Ads:** per-ad attribution with no connection needed. It uses the ad referral when a customer taps an ad and writes. Metrics: came from ads, ordered, orders from ads, ads vs the rest. Attribution is last ad tapped within 7 days, and profit is shown only for delivered orders with known cost.
- **Conversations:** typical first answer, answered late %, waiting now, longest wait, follow-up stats. The page notes "reminders run only on pages AiPraktor has switched follow-ups on for", which is vendor gating.
- **People:** per-teammate work, speed, results and dropped work.
- Not seen: CSAT, an explicit "AI resolution rate" chart (Overview has "Handled by AI %"), and CSV export from analytics (PDF only).

### 2.9 Call Desk (`/calls`) — `12-call-desk.jpeg`
- Tabs: **Call list · Results · Settings**, plus Download.
- **Team today** strip: calls, reached, interested, orders.
- Queues: To call / Call-backs / Later / Done. Actions: Next person, Add a person, Add a list. "New people join by themselves as they write."
- **Results:** period, Download CSV, "On a call now".
- **Settings:**
  - Add people X hours after their last message (2h–3d).
  - Reach back window (7d–everyone).
  - Calling hours in Dhaka time.
  - Distribution: one shared list, or even split.
  - **Confirmation calls for new orders**.
  - **Reorder calls** at 7–90 days after delivery.
  - Daily call target.
  - Country: **Bangladesh / India**. Time zone: **Dhaka / Kolkata**.
  - Include past buyers.
  - Max calls per number per day.
  - Call-back expiry.
  - Opening lines script.
  - The message sent when there is no answer.
  - The message sent when a chat is moved to Call Desk.
- Calls are dialled from the caller's own phone. There is no VoIP.

### 2.10 Tickets (`/tickets`) — `13-tickets-setup.jpeg`
- This was **not mentioned anywhere in the public research.** It is a helpdesk layer: "Complaints, requests and support questions that a department must handle — each with a reference number the customer was told, a deadline, and a history. The chat itself stays with the AI."
- Tabs: Tickets / Report / Setup.
- Queues: Mine, Queue, Overdue, Open, Waiting (clock paused), Closed.
- Filters: Kind, Department. There is a **New ticket** button.
- **Setup:**
  - Tickets on/off.
  - **Departments**: people in that group see *only* their department's tickets.
  - **Kinds**: Complaint, Request, Support, Enquiry, each with an EN + Bangla name. Each kind has:
    - a target department;
    - mode "Track until solved" or "Pass it on only";
    - **take within N minutes / solve within N working hours** (defaults: complaint 30 min / 8 h; request 60 / 24; enquiry 120 / 48);
    - a solved-message to the customer;
    - up to 3 questions the AI asks once (phone is always asked).
  - **Working hours** per weekday (default 10:00–19:00).
  - Auto-assign to the least busy on-duty person.
- **Report:** opened, solved, open now, overdue, not-a-ticket, plus a per-department table with median time to solve.
- **New ticket dialog:** Kind (bilingual), "What is it about?", customer name, phone, product, order/invoice number, area.

### 2.11 Activity (`/activity`)
- "AUDIT TRAIL — every mode change, from every source, including each automatic reversion."
- Filters: All Sources / Dashboard / AI / Auto-Revert / Bulk / Answered. **Export CSV**. A STREAMING (live) indicator.
- Rows show the conversation ID, AI→HUMAN, page, actor email and relative time. No screenshot was taken because rows contain customer IDs.

### 2.12 Announcements (`/announcements`) — `14-announcements-changelog-bangla.jpeg`
- An in-app changelog, Bangla-first with an EN toggle. Each post has a date, a deep-link CTA, embedded videos and an **"এ বিষয়ে প্রশ্ন"** (ask about this) button.
- Recent posts:
  - 8 Dec: delivery **zones** by area.
  - 3 Dec: Ads analytics.
  - 2 Dec: Inventory.
  - 1 Dec: API/webhooks; WooCommerce sync via Products → Sync.
  - 20 Nov: Call Desk.
  - 16 Nov: auto-built saved replies.
  - 11 Nov: 👍/👎 teaching in the inbox.
- They ship weekly and announce well.

### 2.13 Follow-ups (`/followups`) — `15-followups.jpeg`
- A customer is "judged" 3 quiet hours after their last message:
  - **Hot** customers asked about product plus delivery/address/qty. They get reminders at 3h and 20h.
  - **Warm** customers asked about product or price. They get one reminder at 20h.
  - No more than 2 reminders, never past the 24h window, never in a human-owned chat.
- KPIs: Watching now, Planned, Sent·14d, Replied·14d, Ordered after·14d.
- Per page there is an ON switch plus a Both / Hot only / Warm only choice.
- **Offer with the last reminder** (edit panel):
  - For which customers.
  - Kind: % / ৳ / free delivery / custom.
  - Amount.
  - Valid for 2/6/12/24/48h.
  - Code prefix (`OFFA1B2C3`, one per customer).
  - The sentence used.
- Lists: Watching / Upcoming / Sent / Skipped (with the reason it chose silence) / For the team / All.
- Note: the channel-settings screen says reminders and offers need the **account manager** to enable them. This screen showed the page as ON. The two screens are inconsistent.

### 2.14 Broadcasts (`/broadcasts`) — `16-broadcast-composer.jpeg`
- "Only people who messaged within the last 23 hours (Meta's rule); nothing goes out before a test lands on your own phone."
- Per-page ON switch. Tabs: New / Drafts & scheduled / Sent.
- **1 · WHO:**
  - Name.
  - Messaged in the last 1–23h.
  - Channel: Both/Messenger/Instagram.
  - Interest: hot/warm/none.
  - Bought before: any / yes / no.
  - Skip anyone broadcast in the last 6–168h.
  - **Live audience count** ("… people would receive this right now").
- **2 · WHAT:** Text, Text + quick replies, Message with buttons (up to 3), One product card, Product carousel (2–10), **Discount card** (offer plus end time plus a "নিতে চাই" button), Photo.
- **3 · OFFER the AI will honour:** none, %, ৳, free delivery, special price on products, custom, plus an expiry.
- A live phone preview. Save as draft → test to self → Send now / Schedule.

### 2.15 Products (`/products`) — `17-products-empty.jpeg`, `18-add-product-dialog.jpeg`
- Tabs: **Catalog · Sync · Photos · Stock · Offers · Numbers**.
- **Catalog:**
  - KPI filters: products live, with photo, featured, hidden from AI, edited in panel (not in source yet), deleted (restorable).
  - A filter select that adds "Not ready for the assistant" and "No photo at all".
- **Add product dialog:**
  - Main photo (camera/gallery, client-side compressed, or a photo URL) plus up to 10 more.
  - Name (required). Price in BDT ("0 = no price, the AI never quotes 0").
  - Code (auto-generated from the name if empty). Category.
  - **Options & stock**: size/colour etc., with "copy options from another product".
  - **Details** chips: Length/Width/Height/Material/Weight/custom.
  - **Size chart photo**.
  - **"Ask the customer before ordering"**: Body length / Name to print / Chest size / custom.
  - Packed weight in grams (sent to the courier).
  - Description. Available toggle.
  - Saving prepares the product for the AI at **about ৳0.79 credit, once**.
- **Sync:**
  - Source: "Uploaded here" or **WooCommerce**. No Shopify.
  - XLSX/CSV upload with column-name detection (English or Bangla headers).
  - Mode: add & update, or replace the whole list (the preview names what will be removed).
  - Download template; Export my products.
  - A long "optional columns" spec: regular_price, product_link, options with `|` and `=price`, `(out)` marker, up to 5 option axes, details, ask_customer, photo_2–6.
  - Currency field (BDT).
  - Sync now (preview first). A history of the last 20 syncs.
  - Bulk video/product-link import.
- **Photos:**
  - A **recognition test bench**: upload a picture plus caption → "Which product is this?". Text query → "What would we offer?".
  - 30-day stats: pictures looked at, matched, asked (showed nearest), not ours, no answer.
- **Stock:** moved to Inventory. Stock counting is ON. "Uncounted = unlimited". Low-or-out filter (≤5).
- **Offers:** product code, label, start/end date, one-line note for the AI.
- **Numbers:** product-page views → Buy Now → orders.

### 2.16 Inventory (`/inventory`) — `19-inventory.jpeg`
- Tabs: **Stock · Buying list · Purchases · Suppliers · Expenses · Profit · Places**.
- KPIs: items counted, units on shelf/available, to buy, low, **stock value at cost**.
- Actions: Download Excel, Settings, **Count the shelf**, **Add stock**.
- Filters: All/Low/To buy/No cost/Slow (not sold in 30d)/Not counted.
- **Settings:** "Take orders without stock" (ON means missing items go to the Buying list); global low-stock level.
- **Add stock:** supplier, date, paid now, note, a per-item quantity × cost grid, or a bulk sheet download/upload with a "Kept at" column.
- Expenses and Profit have date ranges and Excel export. Profit counts on the delivered date and excludes delivery charges.
- Places offer multi-location with "Move stock".

### 2.17 Delivery (`/delivery`, Bangla default) — `20-delivery-couriers.jpeg`
- Vertical tabs: **ডেলিভারি চার্জ ও সময় · গ্রাহককে মেসেজ · কুরিয়ার · অর্ডার নাম্বার · অর্ডার স্ট্যাটাস**.
- **Charges & time:**
  - Market: **Bangladesh (৳, inside/outside Dhaka)** or **India: West Bengal (₹)**.
  - Home district: all 64 districts.
  - Zones: inside home city / a one-click "around Dhaka" zone (Savar, Ashulia, Keraniganj, Gazipur, Narayanganj…) / custom zones / outside.
  - Each zone has a charge and a min–max days.
  - **"Type an address, see what the customer pays"** tester.
  - Same-day cut-off hour. Closed weekdays.
- **Customer messages per stage:** Approved, Processing, Ready to ship, Handed to courier (+tracking), Out for delivery today (+amount to keep ready), Failed delivery (asks when to resend), Delivered (thanks + review request), Cancelled. The wording is **AiPraktor's own and the same for every business**. The owner only toggles which stages send.
- **Courier:** "I book myself" or one of 6 couriers. Each has a 2-step connect: API keys → webhook URL so tracking flows. Fields:
  - Pathao: Client ID/Secret.
  - Steadfast: API key/Secret.
  - RedX: production token.
  - Paperfly: merchant username/password/store name.
  - CarryBee: ID/Secret/Context.
  - eCourier: USER-ID/API-KEY/API-SECRET (it polls).
  - **RedX, Paperfly, CarryBee and eCourier carry a "New: no real parcel has been booked with this courier yet — verify your first parcel in the courier's own panel" warning.** That is honest, but it shows only Pathao and Steadfast are proven.
- **Order number:** next number (minimum 1001) plus a 1–4 letter prefix.
- **Order statuses:** fixed core stages (Pending, Approved, Processing, Ready to Ship, In-Transit, Delivered…). Users can rename them and **add custom sub-statuses** inside each one (e.g. "at the tailor"), which become their own tabs.

### 2.18 Posts (`/posts`)
- Each FB/IG post that receives a comment is read once. The AI maps each photo to catalogue products.
- **Fix** lets the user type a code, browse look-alikes, pick several, or choose "None of our products". The mapping is remembered across reposts.
- Tip: caption each photo with name and code for certainty at no cost. It was empty here.

### 2.19 Knowledge (`/knowledge`) — `21-knowledge-add-form.jpeg`
- "The long tail": fees, requirements, packages, rules. Hours, address and payment numbers stay in Business Details.
- **Add:** a Title, type (**Text / document** or **Questions & answers**), and **Load a file**.
  - Accepted files: **`.txt, .md, .csv` only**, so no PDF, DOCX or URL crawl. This confirms the public finding.
  - Or paste text. "Headings (a short line ending with a colon) become sections."
  - A character counter. Add & index.
- **"Ask a test question — the same door the AI uses"**: a retrieval test box.
- **"পুরনো চ্যাট থেকে শেখা"** (learn from old chats), 3 steps:
  1. Import the last year of chats (free).
  2. The AI reads them (the cost is shown first).
  3. The owner reviews (free).

  The review page `/knowledge/learned` lets the owner tick, edit or reject each learned fact. Nothing is added until "আমার AI-কে শেখাও" (teach my AI) is pressed. Here the chats were imported but not processed.
- Not seen: chunk display, size limits.

### 2.20 Website Chat (`/website`, Bangla default) — `22-website-chat-widget.jpeg`
- One support button on the site: live chat and voice call first, then WhatsApp, Messenger and phone links.
- Every visitor gives a name and mobile number first, so every chat is a lead.
- **Live chat:** Off / Test / On.
- **Voice call:** Off / Test / On. It requires live chat. **"AiPraktor has currently turned off voice calls on all websites."** Voice replies cost **about 3× text**.
- **Design & contacts:** display name, logo URL (https, square), colour picker (hex), WhatsApp number, Messenger link, call number.
- **Daily limit** of AI replies (empty = unlimited). Over the limit, chats go to the team. Each visitor gets at most 200 AI replies per day.
- **Embed:** an allowed-domains list, one per line. The script only runs on those domains to protect credit. Saving generates the embed line.

### 2.21 Agent Desk (`/agent-desk`, Bangla default) — `23-agent-desk.jpeg`
- **Blocked: "Agent Desk isn't set up for this page yet. Contact your account manager and we'll connect it for you."**
- The layout is three-column:
  - The AiPraktor Agent chat on the left. Suggested prompts: show my AI's tone, test delivery answers, paste a policy to teach, why it handed over. It accepts screenshots and files.
  - "Questions the AI didn't know" (last 30 days).
- **Instructions editor:**
  - Business name and opening hours.
  - Five structured blocks, each with a guide and a "লিখুন" (write) button: **About the shop**, **Delivery** (cost / time / hand-over cut-off), **Your voice**, **Your exact words** (verbatim answers), **Anything else**.
  - "Add a new instruction".
- **Status / versioning:**
  - Last test answer; tests in the last 24h.
  - **Published version**, with "even the first publish can be rolled back".
  - **"শেষ প্রকাশ ফিরিয়ে নিন"** (roll back last publish), disabled because no versions exist.
  - A change log "AiPraktor এজেন্ট যা বদলেছে" (what the AiPraktor agent changed).
- **Test chat** (tab "পরীক্ষা"): write as a customer, send a photo or voice note. It hits the *real* AI with *published* instructions. Test media is deleted after 8 days.

### 2.22 Channels (`/pages`, Bangla default) — `24-channels.jpeg`, `25-add-channel-dialog-whatsapp-fee.jpeg`
- Cards per channel:
  - Website chat: ON, with counts for AI / team / total / waiting.
  - Facebook page: **"এখনো কানেক্ট হয়নি"** (not connected yet) + Connect.
- **Business-wide AI settings:**
  - AI replies ON.
  - **"Remember the conversation while AI is off"**: when re-enabled, the AI knows what the customer and team said, including text, voice and images.
  - **Wait before answering**: 0–15s, default 15. The screen warns that each extra reply costs credit.
  - **Leads**: OFF here (the AI doesn't record leads).
  - **"Meta-কে বিক্রির খবর"** (sales reported to Meta / Conversions API): ON. It reports confirmed Messenger orders' amounts only.
- **Add channel dialog:**
  - Facebook page (Messenger + comments + linked IG).
  - **WhatsApp number: ৳1,000/month** ("API cost to keep the number connected, not AI credit"). The flow is pay → then add the number. The link goes to `/billing?tab=add&for=whatsapp`. A 6-minute "why the separate payment" video is attached.
  - **TikTok account** (comment replies; "TikTok messages coming soon").
  - Website chat.
  - "Instagram doesn't need to be added separately."
- **Per-channel settings** (`/pages/<id>` → সেটিংস):
  - Channel name.
  - **Auto-return to AI after a teammate takes a chat**: 30m–24h or custom; default 1h.
  - **Turn the chat red after the customer waits**: 5m–1h or custom; default 15m.
  - "Reminders and offers: Off. Ask your account manager to switch on."
  - Remove/delete channel.

### 2.23 Business Details (`/business`, Bangla default) — `26-business-details.jpeg`
- Banner: "Run another shop or brand? Each gets its own instructions, products, inbox and team, under the same login." The **Add another business** action was not clicked because it may create a business.
- Cross-links: Products / Delivery / Knowledge / Channels.
- **Tabs:**
  - **ব্যবসা** (business): name; how customers buy (**Products & delivery / Services & bookings / Both**); what you sell; opening hours; phone given when a customer wants a human; address.
  - **পেমেন্ট ও ফেরত** (payment & returns): extra delivery notes (free threshold, advance outside Dhaka, weight-based); how customers pay (COD, bKash/Nagad, personal vs merchant, advance); returns/exchange policy. If the policy is empty, such questions go to the team.
  - **AI কীভাবে কথা বলবে** (how the AI talks): reply language Bangla / English / Both (follows the customer); tone; form of address **Sir/Ma'am vs Bhaiya/Apu**, with or without the name; first message.
  - **আপনার সাথে যোগাযোগ** (contact with you): owner name and mobile for AiPraktor to contact.
  - **SMS:** "not available yet".
  - **সাপোর্ট অ্যাক্সেস** (support access): off by default. Grant for 24h / 7 days / until revoked. Includes an audit list "who on our side saw or changed what".
  - **ব্যবসা বন্ধ করুন** (close business, "nothing is deleted"): the panel rendered empty, so it was not inspected. It suggests a **self-serve pause/close exists**.

### 2.24 Billing (`/billing`) — `27-billing.jpeg` (captured while loading; numbers below come from text)
- Tabs: **Overview · Make a payment · History**.
- **Overview:**
  - AI credit, "Free trial · 7 days left · Healthy", balance ৳50.
  - "Prices include AiPraktor's service. Every top-up is added in full."
  - **Credit alerts** at ৳10 by default (Change → inline number field).
  - "Where your money went" by period, split into customers / team AI tools / other.
  - "See every AI request".
  - **Setup service** ("ask; our agent calls you with a price"; no fixed price).
- **Make a payment:**
  - Pay for: AI credit, or **WhatsApp ৳1,000/month**.
  - Amounts ৳1,000 / 2,000 / 5,000 / 10,000 or other (**minimum ৳1,000**).
  - A terms checkbox.
  - Pay with **Bangla QR (recommended)** or Internet banking, via SSLCommerz.
  - "Credit does not expire; not refundable once used."
  - **Send a payment link**: a third party pays without logging in (bKash / Nagad / card / bank), with credit plus WhatsApp months 1/3/6/12. Limited to 5 links per day.
- **History:**
  - Statement (30/90/365d, CSV). AI usage is grouped into one line per day.
  - **Per-request ledger**: when, what it was for (Inbox assistant / AiPraktor Agent in dashboard / …), customer short-code, cost to 3 decimals. Filters for date-time range, purpose and succeeded/failed. A chart and a "where it went" split. CSV export.
  - **The model name is NOT shown** in the UI ledger. Costs are shown "AiPraktor's service included".
- Observed costs:
  - Copilot requests: ৳0.054–0.106.
  - One inbox-assistant reply: ৳0.048.
- No VAT/TIN or invoice/receipt download was visible apart from the statement CSV.

### 2.25 Team (`/submasters`) and Groups (`/groups`) — `28-group-permissions-matrix.jpeg`
- **Account owners: up to 3.** Add an owner / Remove me. There is a handover-of-account procedure.
- **Invite teammate** (by email; they set their own password):
  - Name.
  - Email.
  - Can see: **the whole business / only some pages**.
  - Role: Manager / Inbox / Orders and delivery / Products / Accounts.
- Team has a Record of changes.
- **Groups:**
  - 5 ready-made groups (Manager, Inbox, Orders and delivery, Products, Accounts), each with a Bangla name.
  - 5 optional groups to add (Sales, Bookings, Marketing, Viewer, Call team).
  - New group / Copy.
  - "Most generous group wins."
  - Ready-made groups gain new features automatically until edited.
- **Permission matrix:** 13 areas × **No access / Can see / Can do**. The areas are Inbox, Leads, Orders, Products, Bookings, Follow-ups & broadcasts, AI instructions & knowledge, Reports (see only), Team, Billing, Connections & settings, Call Desk, Tickets.
- **Sensitive actions** checkboxes: cancel an order, export data, send a broadcast, see courier money.
- **Row-level scoping:** chats / leads / orders "only their own and unassigned".
- **Hand-over routing per group:** asked for discount, complaint, refund, asked for a person, outside knowledge, angry customer, ready to close, other. These ring that group's phones.
- Members can have an optional **expiry date** ("until").

### 2.26 Developers (`/developers`)
- Base URL `https://www.aipraktor.com/api/v1`, plus Read the docs.
- **API keys** (test keys: "test orders message nobody"). Create key was not clicked.
- **Webhooks** (Add webhook dialog): https URL, Live/Test mode, events.
- Events:
  - `order.created`, `order.status_changed`, `order.updated`, `order.cancelled`, `order.payment_changed`
  - `product.created`, `product.updated`, `product.deleted`, `inventory.updated`
  - `lead.created`, `lead.updated`
  - `booking.created`, `booking.updated`
  - `conversation.handed_to_human`, `conversation.returned_to_ai`
  - `product_batch.completed`
- **Recent requests** log with Refresh.
- Key scopes and webhook delivery logs were not seen because nothing exists yet.

### 2.27 Video Guide (`/videos`)
- **62 videos** in Bangla, grouped by screen. Most are 1 minute; the deep dives run 9–23 minutes. There is search, a watched-progress counter ("1/62 watched") and share buttons. Videos play in a corner while the user keeps working.
- The video groups reveal features not visible in this empty account: Leads ("switch, daily tasks, results, export"), Bookings ("confirm, add, search, print"), Team ("On duty/Off duty, **View as**, who changed what"), "My numbers", and "Analytics: businesses side by side".

### 2.28 Help (`/help`) and Feedback (`/feedback`)
- **Help** is a ticket-style thread with the AiPraktor Agent; a human joins if needed.
  - Status: "We are here now — usually reply within a few hours".
  - Topic radio: AI not answering/wrong, FB/WA connect, recharge & credit, products, orders, setup, other.
  - Inputs: text, speech-to-text, screenshot (paste with Ctrl+V), voice message up to 3 minutes.
  - It auto-captures the page and device.
- **Feedback** types: new feature / hard to use / something broken. Inputs: text, up to 4 screenshots, voice. "We read every one and reply here."

### 2.29 This device (`/device`) and My Numbers (`/me`)
- **This device:**
  - Push notifications (per device).
  - Inbox sound.
  - Install the PWA.
  - **Two-step sign-in (TOTP)**.
  - **Sign out everywhere**.
- **My Numbers:** a personal scorecard for 7/30/90 days:
  - Workload: taken over, given, answered, replies.
  - Speed: typical reply, in time.
  - Results: leads won/lost, orders taken/approved, bookings.
  - Dropped work: dropped, not opened.
  - ▲▼ vs the previous period.

---

## 3. Answers to the "Questions to verify after login" checklist (from 01-aipraktor.md)

| Question | Answer |
|---|---|
| Signup → connect → first AI reply time; Meta dialogs | **Not testable.** The page is not connected, and connecting was not allowed. The wizard pre-shows a mock of the Meta "tick your page → Continue" screen and has an "include Instagram permission" checkbox. A "Help me" button gets a human to connect it for you. |
| Setup wizard questions / templates per business type | Business kind is **Products / Services & bookings / Both**. Then name, what you sell, hours, phone and address. No per-vertical templates were seen. Agent Desk has 5 fixed instruction blocks. |
| Does ৳50 trial arrive instantly? How far does it go? | **Yes.** "Free trial credit +৳50" was posted at signup (12:15 am), with 7 days left. At about ৳0.05 per inbox reply it covers roughly 1,000 text replies, but product indexing at ৳0.79 each eats it fast (about 60 products uses it all). |
| Onboarding checklist contents; video guides | Checklist: connect FB → add products (locked) → business info → delivery charge. There are **62 Bangla videos** plus per-screen video menus and a 12-minute master video. |
| Menu areas, density, PWA vs desktop | 29 sidebar items in 4 groups plus hidden routes. Mobile uses a 5-item bottom bar. The PWA install banner is on every page. |
| Analytics charts, filters, export, AI resolution, CSAT | Results/Ads/Conversations/People tabs; 8 period presets; **PDF export**; "Handled by AI %" on Overview. **No CSAT** seen (the public 1–5★ rating card's results were not surfaced). |
| Morning advice card | **Not present.** The copilot has a "today's summary" prompt instead. |
| WhatsApp 30-day fee, verification, consent text | **৳1,000 per number per month.** Paid from Billing; "it switches on once the payment is confirmed"; 1/3/6/12-month options via payment link. Verification time and consent text were not reached. |
| Unified inbox filters/search | One inbox with Waiting/Unread/Open/Done, full-text search and a Channel filter. Assignee/label filters were not visible in the empty state; videos mention labels and assign. |
| Comment automation | Fully documented in §2.5: rules, word block (50 words), complaint handling, praise handling, price-in-public toggle, phone hiding, auto-like. "Per-post AI notes" equals the **Posts** photo→product mapping. |
| TikTok, widget customisation, voice quality | TikTok: comment replies only, added from Add channel. Widget: name, logo, colour, contact links, domains, daily cap. **Voice is globally disabled by AiPraktor right now.** |
| Multi-page / multi-business switching | Pages are listed in Channels and Overview. Adding a business is under Business Details. No visible business switcher in the shell (there is only one business, so the switcher may be hidden). |
| Model(s) used; per-action costs | **The model is not shown** in the ledger UI. Costs seen: ৳0.048 per inbox reply, ৳0.054–0.106 per copilot call, about ৳0.79 per product index, voice about 3× text. |
| Bangla quality / hallucination | Not testable (Agent Desk test chat is locked; no live traffic). |
| Agent Desk activation, editability, versioning | **Activated by the account manager** (blocked here). Five structured, editable blocks; publish with rollback, a change log, and a test chat. |
| Knowledge base limits, file types, retrieval test, chunks | Files: **.txt/.md/.csv only**, or paste text or Q&A. There is a retrieval test box. Size limits and chunk view were not seen. Learn-from-old-chats has a review step. |
| Saved replies auto-answer, suggestion mining | Exact-match auto-answer is free. Near-match goes to the AI. "Build automatic replies" mines chats. Suggest and Adapt-with-AI are toggles (§2.6). |
| Visual flow builder? | **None.** It is an agent plus rules plus settings throughout. |
| Assignment, labels, notes, collision, canned per user | Assign, labels and notes are mentioned (videos, per-row "note" icon). Saved replies can be "Only me". Collision detection was not seen. |
| Handoff latency, Claim flow, timers | Auto-return to AI after 30m–24h (default 1h). Red after 5m–1h (default 15m). A per-chat **Timer** button. On-duty phones ring. Group-based handoff routing by reason. |
| 50-entry history cap | Not testable (the thread was not opened). |
| Order form, order page, bill image, invoice/QR | Order form fields are in §2.7. Invoices carry a QR (the Scan tab). The customer-facing page and bill image were not seen. |
| Courier connection UX; fraud score | 2-step key + webhook per courier (§2.17); 4 of 6 are flagged "no real parcel booked yet". Fraud score was not seen (it needs an order). |
| Coupons; qty/combo offers | Coupons: % / ৳ / free delivery, min order, uses, end date, once per customer. Quantity and combo offers exist; how they look in chat was not seen. |
| Follow-up samples; broadcast composer & audience count | Follow-up wording was not seen. The broadcast composer has a live audience count and 7 message formats (§2.14). |
| Lead pipeline stages; Call Desk UI | Leads are switched off, so stages were not visible. Call Desk is fully documented (§2.9). |
| WooCommerce depth; Shopify bulk import | WooCommerce is a sync source (not connected). Shopify: **not supported** (only Uploaded or WooCommerce). |
| Permission groups & per-page scoping | **Fully documented** (§2.25): 13 areas × 3 levels, 4 sensitive actions, own-only row scoping, page scoping at invite, handover routing, expiry dates. |
| Billing ledger granularity, minimum recharge, low-balance threshold, receipts, VAT | Per-request ledger at 3 decimals with CSV. Minimum ৳1,000. Alert ৳10, editable. Receipts only via the payment-link page. **No VAT/TIN** seen. |
| Setup service price; partner dashboard | Setup service is "price on call". No partner dashboard was seen. |
| Developer key scopes, request logs, webhook logs | A request log exists. Webhook events listed. Key scopes and delivery logs were not seen (no key created). |
| Support access UX and audit log | **Confirmed**: off by default; grant for 24h / 7 days / indefinite; audit list of what support saw or changed. |
| Account deletion / business pause self-serve | A "ব্যবসা বন্ধ করুন — কিছু মুছে যায় না" (close business, nothing is deleted) tab **exists**, but the panel rendered empty. A per-channel AI off switch exists. |

---

## 4. Verified vs public claims

| Public claim (01-aipraktor.md) | Status | Evidence |
|---|---|---|
| No monthly fee; prepaid BDT credit | **Confirmed** | Billing: "No monthly fee — you only pay for what your assistant does." |
| ৳50 free trial for 7 days, no card | **Confirmed** | "Free trial · 7 days left"; +৳50 statement line |
| Minimum top-up 1,000/2,000 presets | **Confirmed and extended** | Presets 1k/2k/5k/10k; "Minimum ৳1,000" |
| WhatsApp paid separately per 30 days (amount unknown) | **Confirmed, amount found** | ৳1,000/month per number |
| SSLCommerz (bKash/Nagad/card/QR) | **Confirmed** | Bangla QR recommended, internet banking; payment link supports bKash/Nagad/card/bank |
| Dashboard mostly English-only | **Partly contradicted** | About half the screens default to Bangla, with per-screen toggles. Global chrome is English. |
| Dark UI (theme-color #08090A) | **Contradicted** | Default is a light cream theme; Dark is optional |
| PWA only, no native app | **Confirmed** | Install banner; mobile bottom nav |
| Inbox Open/Later/Done; "Needs you" sorted by longest wait | **Mostly confirmed** | Desktop: Waiting/Unread/Open/Done, "longest wait first"; mobile: Needs you/Chats/Unread/Done. "Later" is in a video title. |
| Notifications as a persistent task list | **Confirmed** | §2.4 |
| Leads 6-stage pipeline | **Unknown** | Leads are toggled off in this account |
| Orders: stage tabs, Report, Discounts, Courier, Scan, Export | **Confirmed** | Plus Customers, Returns, To chase; 12 status tabs |
| Inventory: Stock, Buying list, Purchases, Profit, Suppliers, Places, Expenses | **Confirmed** | Exactly 7 tabs |
| 6 BD couriers | **Confirmed, with caveat** | 4 of 6 are flagged "no real parcel booked yet" |
| Analytics 7/14/30 days, AI vs team, peak hours, handoff reasons | **Partly confirmed** | Periods are broader. Handoff reasons are on Overview. Peak hours were not seen (no data). |
| Billing ledger with "model" field | **Contradicted in the UI** | The ledger shows purpose, customer code and cost only, with no model name |
| ~15s debounce, configurable 0–15s | **Confirmed** | Channels → wait before answering, default 15 |
| Onboarding checklist card on dashboard | **Confirmed** | §2.2 |
| Morning advice card | **Not found** | — |
| Comment-to-DM, spam auto-delete, hide uncertain | **Confirmed** | Comment rules dialog |
| TikTok comments; TikTok DM "coming soon" | **Confirmed** | Add channel dialog |
| Website widget with voice call | **Contradicted (currently)** | Voice is globally disabled by AiPraktor |
| Per-visitor daily AI reply cap | **Confirmed** | 200 per visitor per day, plus a business-wide daily limit |
| IG can't connect without a FB Page | **Confirmed** | "Instagram runs on this page's Facebook connection" |
| Up to 50 businesses per login | **Unknown** | The add-business button was not clicked |
| Sales reported to Meta, on by default | **Confirmed** | Channels toggle ON |
| No PDF/URL knowledge ingestion | **Confirmed** | File input accepts .txt/.md/.csv |
| Shopify not supported | **Confirmed** | Sync sources: Uploaded / WooCommerce |
| Only Bangla + English | **Confirmed** for AI language; **new:** an India/West Bengal (₹) market and Kolkata time zone exist |
| No account-level "pause all AI" | **Contradicted / unclear** | Channels copy mentions "even when you pause the whole business's AI"; a "close business" tab exists |
| Agent Desk self-serve | **Contradicted** | Needs the account manager to set up |
| Image recognition with a "Preparing" cost | **Confirmed** | About ৳0.79 per product; Photos test bench |
| Learning from old chats | **Confirmed** | 3-step import → process (cost previewed) → review |
| Public API + webhooks | **Confirmed** | 16 webhook events, test/live keys |
| MCP server | **Unknown** | Not surfaced in the dashboard |
| Support access request/grant | **Confirmed** | 24h / 7d / indefinite, with audit |
| Up to 3 account owners | **New** | Team screen |
| Tickets/helpdesk with SLAs | **New (not in public research)** | §2.10 |
| 2FA (TOTP), sign out everywhere | **New** | This device |
| Ads attribution without connecting an ad account | **New** | Analytics → Ads |

---

## 5. Inventory table (Page > Section > Element > Type > What it does)

Condensed. Repeated period pickers and search boxes are listed once per page.

| Page | Section | Element | Type | What it does |
|---|---|---|---|---|
| Shell | Sidebar | 29 nav links in 4 groups + setup guide counter | nav | Primary navigation; adapts to toggles and business type |
| Shell | Sidebar footer | On duty | switch | When on, hand-overs ring this user's phone |
| Shell | Sidebar footer | This device / Sign out | link/button | Device settings / log out (not clicked) |
| Shell | Top bar | দেখে নিন · N টি ভিডিও | menu button | Context videos for the current screen |
| Shell | Top bar | Light / Dark | radio | Theme |
| Shell | Banners | Terms change notice | dismissible status | Legal change notice |
| Shell | Banners | Install as an app: Install / Don't show again / Not now | buttons | PWA install prompt |
| Shell | Floating | AiPraktor এজেন্ট | button → panel | AI copilot: New chat, Previous chats, What I can do, 4 suggested prompts (costs credit) |
| Shell (mobile) | Bottom bar | Inbox / Overview / Notices / Analytics / More | tab bar | Mobile navigation |
| Setup | Connect | Include Instagram permission | checkbox | Adds IG scopes to FB login |
| Setup | Connect | Facebook দিয়ে কানেক্ট করুন | button | FB Login (not clicked) |
| Setup | Fallback | আমাকে সাহায্য করুন / পরে করব | buttons | Request human help / skip |
| Overview | Header | 7d / 14d / 30d | toggle | Period |
| Overview | KPIs | Conversations / Handled by AI / Waiting on a human | link tiles | Drill into Inbox or Analytics |
| Overview | Jump to | Inbox, Follow-ups, Your pages, Your team, Analytics, Activity log | chips | Shortcuts |
| Overview | Widgets | Live queue, Your pages, Live activity, Traffic & routing, Why the AI handed over, Your team | cards | Status overview |
| Overview | Setup card | 4 checklist steps | links | Onboarding |
| Inbox | Header | Alerts | button | Enable browser notifications |
| Inbox | Header | Search every conversation (/) | input | Full-text search |
| Inbox | Tabs | Waiting / Unread / Open / Done | tabs | Queue views |
| Inbox | Filters | Channel: All | dialog | Filter by channel |
| Inbox | Footer | ↑↓ / Enter / E / / | hotkeys | Keyboard triage |
| Page chats | List | All / AI / Team / Returning / Waiting | chips | Filter by owner |
| Page chats | Row | AI-কে দিন / টাইমার / ছেড়ে দিন / read / note / select | buttons | Hand back to AI, set timer, release, mark read, internal note, bulk (not clicked) |
| Notifications | Filters | 7d/30d/60d/All; Needs attention/Done/All; 11 type chips | toggles | Task-queue filtering |
| Comments | Header | Comments / Posts; Period; Rules | tabs/select/button | Views and settings |
| Comments | KPIs | To check, All, Needs you, Unanswered, Complaints, Removed | filter tiles | Filter list |
| Comments | Rules | Junk: Delete/Hide; Complaint: Hide / AI answers; Praise: AI / free thank-you | radio | Moderation policy |
| Comments | Rules | Prices in public replies; Hide phone numbers; Like good comments | toggles | Public-reply behaviour |
| Comments | Rules | Blocked words (0/50) + Hide/Delete | list + radio | Keyword block |
| Comments | Rules | Blocked people | list | FB block list |
| Saved Replies | Top | Build automatic replies | button | Agent mines chats into replies (preview → confirm) |
| Saved Replies | Welcome | New / returning customer reply, resend gap, channels | selects/switch | Free greeting |
| Saved Replies | AI helpers | Suggest the fitting reply / Adapt with AI | switches | Credit-using composer helpers |
| Saved Replies | Editor | Name, /shortcut, Folder, Shared/Only me | inputs/toggle | Reply metadata |
| Saved Replies | Editor | Trigger phrases | textarea | Exact-match auto-answer |
| Saved Replies | Editor | Messages: text, blank, photo, video, products, audio, voice note | builder | Multi-part reply |
| Saved Replies | Editor | Answer automatically / word rules / Answer comments with this / alternate wordings / keep at top | toggles/fields | Automation and anti-spam |
| Orders | Sub-nav | Orders, Customers, Scan, Courier, Returns, To chase, Report, Discounts | tabs | Order back office |
| Orders | Toolbar | Page, Source, Show test orders, Filters, Export, New order | controls | List control |
| Orders | Status | 12 status tabs | tabs | Pipeline |
| Orders | New order | Page, name, phone, address, city, payment method, catalogue, custom line, delivery, discount, coupon, advance, note, team note | form | Manual order (cancelled) |
| Customers | Filters | Ordered between, product code, city, min orders, no order since | inputs | Customer segmentation |
| Scan | — | Order number / Use camera | input/button | Invoice QR lookup |
| Courier | — | Courier filter, day, page, Refresh, Print | controls | Cash with couriers; daily handover sheet |
| Returns | — | To receive / To claim / No news | tabs | Return reconciliation |
| To chase | — | To chase / Contacted / All; period | tabs | Abandoned-intent list |
| Discounts | AI discount | Up to %, min order, monthly cap, exclude sale items | inputs/switch | Negotiation discount |
| Discounts | Free delivery | Amount threshold, where | input/select | Free delivery rule |
| Discounts | Qty / Combo / Piece offers | Product pickers, price | builders | Bundle pricing |
| Discounts | Coupons | Code, kind, %, min order, total uses, last day | form | Coupon creation |
| Analytics | Tabs | Results / Ads / Conversations / People | tabs | Reports |
| Analytics | Period | Today … Custom; PDF report | buttons | Range and export |
| Call Desk | Tabs | Call list / Results / Settings; Download | tabs | Outbound calling |
| Call Desk | Call list | To call / Call-backs / Later / Done; Next person; Add person / list | queue | Calling workflow |
| Call Desk | Settings | ~15 settings (add delay, window, hours, sharing, confirmation calls, reorder calls, target, country, TZ, past buyers, max/day, call-back expiry, scripts, messages) | selects/inputs | Call policy |
| Tickets | Tabs | Tickets / Report / Setup | tabs | Helpdesk |
| Tickets | Queues | Mine, Queue, Overdue, Open, Waiting, Closed; Kind, Department; New ticket | tabs/selects | Ticket triage |
| Tickets | Setup | Switch off; Departments; Kinds (dept, mode, take-within, solve-within, solved message, 3 questions EN/BN); working hours; auto-assign | form | SLA configuration |
| Activity | Filters | All Sources / Dashboard / AI / Auto-Revert / Bulk / Answered; Export CSV | buttons | Mode-change audit trail |
| Announcements | Lang | বাংলা / English | toggle | Changelog language |
| Announcements | Post | CTA link, video, এ বিষয়ে প্রশ্ন | buttons | Feature adoption |
| Follow-ups | Per page | ON switch; Both / Hot only / Warm only | switch/segmented | Reminder targeting |
| Follow-ups | Offer | Customers, kind, value, valid hours, code prefix, sentence | form | Time-boxed reminder offer |
| Follow-ups | Lists | Watching / Upcoming / Sent / Skipped / For the team / All | tabs | Reminder log |
| Broadcasts | Tabs | New / Drafts & scheduled / Sent; page ON switch | tabs/switch | Broadcast desk |
| Broadcasts | Who | Window 1–23h, channel, interest, bought before, skip-recent; live count | selects | Audience |
| Broadcasts | What | 7 formats; message; preview | segmented/textarea | Content |
| Broadcasts | Offer | Kind and expiry | select | AI-honoured offer |
| Products | Tabs | Catalog / Sync / Photos / Stock / Offers / Numbers | tabs | Catalog management |
| Products | Add | Photo(s), name, price, code, category, options, details, size chart, ask-before-order, weight, description, available | form | Manual product (about ৳0.79 index cost) |
| Products | Sync | Uploaded here / WooCommerce; add-update vs replace; upload; template; export; currency; Sync now; bulk links | controls | Bulk import |
| Products | Photos | Choose a picture + text → Which product is this? / text → What would we offer? | test bench | Vision and search QA |
| Products | Offers | Code, label, start, end, note; Add offer | form | Time-boxed promotions |
| Inventory | Tabs | Stock, Buying list, Purchases, Suppliers, Expenses, Profit, Places | tabs | ERP-lite |
| Inventory | Stock | Download Excel, Settings, Count the shelf, Add stock; 6 filters | buttons | Stock ops |
| Inventory | Settings | Take orders without stock; low-stock level | switch/input | Stock policy |
| Delivery | Tabs | Charges & time / Customer messages / Courier / Order number / Order status | vertical tabs | Fulfilment config |
| Delivery | Charges | Market (BD / West Bengal), home district, zones, charges, days, address tester, cut-off hour, closed days | form | Shipping rules |
| Delivery | Messages | 8 stage toggles | switches | Order status notifications |
| Delivery | Courier | Self-book + 6 couriers; keys; Save & verify; webhook step | tabs/form | Courier integration (not saved) |
| Delivery | Order no. | Next number, prefix | inputs | Numbering |
| Delivery | Statuses | Rename stage, add custom status | buttons | Custom sub-statuses |
| Posts | Per photo | Fix / Browse products / None of our products | actions | Post photo → product mapping |
| Knowledge | Add | Title, type (Text / Q&A), Load a file (.txt/.md/.csv), paste, Add & index | form | KB entry |
| Knowledge | Test | Ask | input | Retrieval test |
| Knowledge | Learn from old chats | Cost preview → review learned facts | flow | Bootstraps from history |
| Website Chat | Toggles | Live chat Off/Test/On; Voice Off/Test/On | radio | Widget state |
| Website Chat | Design | Name, logo URL, colour, WhatsApp, Messenger, phone | inputs | Branding and contact links |
| Website Chat | Limits | Daily AI reply limit | number | Spend cap |
| Website Chat | Install | Allowed domains → embed line | textarea | Domain-locked embed |
| Agent Desk | Left | AiPraktor Agent chat + 4 prompts + file attach | chat | Natural-language config changes |
| Agent Desk | Middle | Business name, hours; 5 instruction blocks; Add instruction | editors | AI prompt config (locked) |
| Agent Desk | Right | Status, last test, published version, Roll back last publish, Test chat (text/photo/voice) | panel | Versioned publish and sandbox |
| Channels | Cards | Per channel: switch, counts, Settings, Connect | cards | Channel management |
| Channels | Global | AI replies; remember while off; wait 0–15s; Leads; Sales to Meta | switches/input | Business-wide AI behaviour |
| Channels | Add | FB page / WhatsApp ৳1,000/mo / TikTok / Website | dialog | Add channel (closed) |
| Channel settings | — | Name; return-to-AI after; red after; reminders (account manager); remove | segmented | Per-channel SLAs |
| Business Details | Tabs | Business / Payment & returns / AI voice / Contact / SMS / Support access / Close business | tabs | Business profile |
| Business Details | AI voice | Language, tone, Sir/Ma'am vs Bhaiya/Apu, with name, first message | select/radio | Persona |
| Business Details | Support access | 24h / 7 days / until I stop; audit list | buttons | Vendor data access |
| Business Details | Header | Add another business | button | Multi-business (not clicked) |
| Billing | Tabs | Overview / Make a payment / History | tabs | Wallet |
| Billing | Overview | Add credit; Credit alerts Change; spend by period; See every AI request; setup service | buttons | Wallet overview |
| Billing | Pay | AI credit vs WhatsApp; amount presets; other; terms; Bangla QR / Internet banking; Pay | form | Top-up (not paid) |
| Billing | Payment link | Credit amount; WhatsApp months; Make payment link (5/day) | form | Third-party payment |
| Billing | History | Statement CSV; per-request ledger with filters and CSV | table | Usage transparency |
| Team | Owners | Add an owner (max 3) / Remove me | buttons | Ownership |
| Team | Invite | Name, email, whole business / some pages, role; Send invitation | form | Invite (cancelled) |
| Team | — | Record of changes | button | Team audit |
| Groups | List | 5 ready-made + 5 optional; New group; Open; Copy; Add | cards | Role templates |
| Groups | Editor | 13 areas × No access / Can see / Can do; 4 sensitive actions; 3 own-only scopes; 8 handover reasons; members with expiry | matrix | RBAC |
| Developers | — | Base URL Copy; Read the docs; Create key; Add webhook (URL, Live/Test, 16 events); Recent requests | controls | API |
| Video Guide | — | Search; 62 videos; share | list | Training |
| Help | — | Topic radio; text, STT, screenshot, voice; Send | form | Support thread |
| Feedback | — | Type radio; text, 4 screenshots, voice; Send | form | Product feedback |
| This device | — | Notifications, inbox sound, install, 2-step sign-in, sign out everywhere | buttons | Device and security |
| My Numbers | — | 7d/30d/90d; workload, speed, results, dropped | KPIs | Personal scorecard |
| Leads (hidden) | — | Leads switch | switch | Enable lead capture |
| Bookings (hidden) | — | Excel, Print, Closed days, Booking settings, Add booking; 10 KPI filters; Filters; Save this view; search | controls | Service bookings |

---

## 6. UX/UI strengths (worth learning from, not copying)

1. **Consequence-first microcopy.** Every switch states what will and won't happen, who is affected and what it costs. Examples: "Done only clears it from this list — nothing changes on Facebook", "Switching a kind off cancels the reminders already planned, within a minute".
2. **Cost transparency at the point of action:** ~৳0.79 per product, voice ≈3× text, debounce cost warning, per-request ledger to 3 decimals, cost per customer in Analytics.
3. **Preview-before-commit everywhere:** catalogue sync, auto-built replies, learned facts, broadcast test-to-self, publish with rollback.
4. **Built for the BD context:**
   - Bhaiya/Apu honorifics.
   - Religious-praise auto-replies.
   - Hiding phone numbers from competitor sellers.
   - Dhaka-periphery zone presets.
   - COD "cash to collect".
   - Courier cash and returns reconciliation.
   - Bangla QR payments.
   - Payment links for "someone else pays".
5. **Human-in-the-loop operations:** On-duty ringing, group-based handover routing by reason, red-after-N-minutes, auto-return to AI, Notifications as a durable task list, My Numbers scorecards.
6. **Learning loops:** 👍/👎 on replies, "questions the AI didn't know", handover-reason analytics, learning from a year of old chats.
7. **Trust and security:** support access is off by default with time-boxed grants and an audit list; TOTP 2FA; sign out everywhere; domain-locked widget; up to 3 owners.

## 7. UX/UI weaknesses

1. **Overload.** 29 sidebar items plus hidden routes. Screens with 6–8 tabs. Paragraph-heavy copy on every control. For a small f-commerce seller on a phone this is a lot. There is no "simple mode" and no progressive disclosure by business maturity.
2. **Inconsistent language.** Some screens default to Bangla and others to English, and each has its own toggle (no global language setting). Bangla and English labels sit next to each other in one view, e.g. Business Details tabs in Bangla next to an English page title.
3. **Persistent banner clutter.** The legal-change notice plus the PWA install banner take about 25% of the first mobile viewport on every screen.
4. **Vendor gating hidden behind self-serve UI.** Agent Desk, follow-up offers and reminders, and voice calls are all "ask your account manager" or globally off. The user discovers this only after navigating there. There are also contradictions: Follow-ups shows ON while channel settings says reminders are off.
5. **Naming inconsistencies.**
   - Inbox tabs differ between desktop and mobile.
   - The Team route is `/submasters`.
   - Inventory stock appears both in Products → Stock (now a redirect notice) and in Inventory.
   - "Pages" vs "Channels".
6. **Knowledge base is primitive.** Only .txt/.md/.csv; no PDF, DOCX or URL crawl; no visible chunk inspection.
7. **Fixed customer-facing order-status wording** ("AiPraktor's sentences, same for every business"). Brands cannot set their own voice for these.
8. **No flow builder.** All automation is settings and agent instructions. That is powerful for experts and opaque for anyone who wants deterministic sequences.
9. **Limited reach.** No Shopify. 4 of 6 couriers are unproven. WhatsApp is unofficial (per the public research) at ৳1,000/mo. SMS is "not available yet". Voice is disabled.
10. **Analytics export is PDF only** (CSV exists only in Billing, Activity and Call Desk). No CSAT.
11. **The empty states are good but text-heavy.** Few illustrations or sample data. A demo-data mode would help in evaluation.

## 8. What Ecom AI Chat should do better (not copy)

1. **Progressive navigation.**
   - Start with about 6 items: Inbox, Orders, Products, AI Agent, Channels, Billing.
   - Unlock Call Desk, Tickets, Inventory, Broadcasts and so on as modules, either by toggle or when usage triggers them.
   - Offer a command palette (⌘K) instead of 29 links.
2. **One global language setting** (Bangla / English / Banglish UI) with per-user preference and consistent labels. Never mix languages within one view.
3. **True self-serve AI setup.** No "contact your account manager" gates. The prompt editor and test sandbox should be available from minute one. A managed setup service can be an *upsell*, not a blocker.
4. **Visual flow builder plus agent.** Let sellers build deterministic flows (comment → DM → product carousel → order form) in a canvas, with the AI agent as a node. This is the clearest gap.
5. **Official WhatsApp Cloud API** (no ban risk) with transparent per-conversation Meta pricing passed through. This beats a ৳1,000/mo unofficial link on both trust and compliance.
6. **Richer knowledge ingestion:** PDF, DOCX, URL/sitemap crawl, Google Sheets; chunk viewer; retrieval scoring; a "what the AI will answer" preview per document.
7. **Brand-editable customer notifications** (order-stage messages, follow-ups) with variables and Bangla/English variants.
8. **Shopify plus WooCommerce plus a native storefront**, two-way sync, and **courier integrations verified before launch** (or clearly labelled beta).
9. **CSAT and resolution analytics** with CSV export, scheduled email/WhatsApp reports, and a genuine proactive "daily brief" card on the dashboard.
10. **Cleaner first-run UX.** One dismissible notification centre for legal and PWA prompts, not stacked banners. Sample data and a guided demo store for trial users.
11. **Keep the good ideas, rethought:**
    - cost-at-action disclosure;
    - preview-before-commit;
    - time-boxed support access with audit;
    - handover routing by reason;
    - BD-specific comment moderation (praise, phone hiding, complaints) as **templates** instead of a single global rule set;
    - per-post rules where needed.
12. **Pricing clarity for international users:** multi-currency (USD and BDT), card billing, VAT invoices. AiPraktor shows no VAT/TIN or invoice receipts in-app.

---

## 9. Coverage checklist

| Sidebar item | Visited | Tabs / dialogs opened | Notes |
|---|---|---|---|
| সেটআপ গাইড | ✅ | — | Connect not clicked |
| Overview | ✅ | — | — |
| Inbox | ✅ | Filters dialog | **Thread view not opened** (would mark a real chat read) |
| Notifications | ✅ | — | — |
| Comments | ✅ | Posts tab, Rules dialog | — |
| Saved Replies | ✅ | New reply dialog | "Build automatic replies" not run (costs credit) |
| Orders | ✅ | All 8 sub-tabs, New order dialog | Report and Export not run |
| Analytics | ✅ | All 4 tabs | PDF not generated |
| Call Desk | ✅ | All 3 tabs | — |
| Tickets | ✅ | All 3 tabs, New ticket dialog | — |
| Activity | ✅ | — | No screenshot (customer IDs) |
| Announcements | ✅ | — | — |
| Follow-ups | ✅ | Offer edit panel (closed) | — |
| Broadcasts | ✅ | Composer viewed | Drafts and Sent tabs not opened (both 0) |
| Products | ✅ | All 6 tabs, Add product dialog | WooCommerce source not selected |
| Inventory | ✅ | All 7 tabs, Settings, Add stock | Count the shelf, Add supplier and Add expense dialogs not opened |
| Delivery | ✅ | All 5 sections, all 6 courier tabs | — |
| Posts | ✅ | — | Empty |
| Knowledge | ✅ | Add form; learned page | Cost-preview step not started |
| Website Chat | ✅ | — | — |
| Agent Desk | ✅ | — | **Locked by vendor**; test chat not used |
| Channels | ✅ | Add channel dialog; FB and website channel settings | Connect / delete not clicked |
| Business Details | ✅ | All 7 tabs | "Close business" panel rendered empty; "Add another business" not clicked; booking settings not visible (product business) |
| Billing | ✅ | All 3 tabs, alert edit (cancelled) | No payment made |
| Team | ✅ | Invite dialog (cancelled); Groups page; Manager group editor | "Record of changes" not opened |
| Developers | ✅ | Add webhook dialog (cancelled) | Create key not clicked (would create a key) |
| Video Guide | ✅ | — | Videos not played |
| Help | ✅ | New question form | Not sent |
| Feedback | ✅ | — | Not sent |
| This device | ✅ | — | 2FA / notifications not enabled |
| Hidden: Leads, Bookings, Groups, My Numbers | ✅ | — | Leads off, so no pipeline visible |
| Global: video menu, theme, copilot panel, mobile layout | ✅ | Copilot opened; mobile emulated | Video menu did not render a `role=menu` (likely a popover) |
