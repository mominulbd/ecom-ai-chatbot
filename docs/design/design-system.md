# Ecom AI Chat — Design System (Figma) v0.1

- **Figma file:** `Ecom-AI-Chat` — fileKey `5FCKdVz7FCYwF4648lm4BA` — https://www.figma.com/design/5FCKdVz7FCYwF4648lm4BA
- **Date:** 2026-12-10 · **Status:** In design · **Owner:** Product Design
- **Scope:** foundation only (tokens, styles, components, patterns). Screen pages are empty and ready for screen work.

---

## 1. Pages

| Page | ID | Contents |
|---|---|---|
| 🟣 Cover | `0:1` | Cover frame `26:2`: name, BN/EN tagline, version, date, status |
| 📖 Readme | `3:2` | Frame `26:2152`: page index, naming conventions, tokens and modes, rules |
| 🎨 Foundations | `3:3` | Header `23:2` · Semantic Light/Dark `23:5` · Primitives `23:538` · Typography `25:2` · Spacing & Radius `25:111` · Elevation & Icons `25:207` · Accessibility `25:463` |
| 🧩 Components | `3:4` | One section per category (see §5) |
| 📐 Patterns | `3:5` | See §6 |
| 01 Auth | `3:6` | Screen page (empty) |
| 02 Onboarding | `3:7` | Screen page (empty) |
| 03 Dashboard | `3:8` | Screen page (empty) |
| 04 Inbox | `3:9` | Screen page (empty) |
| 05 Comments | `3:10` | Screen page (empty) |
| 06 AI Agent | `3:11` | Screen page (empty) |
| 07 Knowledge Base | `3:12` | Screen page (empty) |
| 08 Automations | `3:13` | Screen page (empty) |
| 09 Contacts CRM | `3:14` | Screen page (empty) |
| 10 Orders & Catalog | `3:15` | Screen page (empty) |
| 11 Channels | `3:16` | Screen page (empty) |
| 12 Analytics | `3:17` | Screen page (empty) |
| 13 Team | `3:18` | Screen page (empty) |
| 14 Billing | `3:19` | Screen page (empty) |
| 15 Settings | `3:20` | Screen page (empty) |
| 16 Video Tutorials | `3:21` | Screen page (empty) |
| 17 Notifications & States | `3:22` | Screen page (empty) |
| 18 Mobile Inbox | `3:23` | Screen page (empty) |
| 19 Admin Console | `3:24` | Screen page (empty) |
| 🔗 Prototypes | `3:25` | Screen page (empty) |
| 🗄 Archive | `3:26` | Screen page (empty) |

---

## 2. Variables

There are 175 variables (171 + `color/slate/450`, `color/slate/550`, `border/control`, `border/control-hover` added in the library-fix pass). Every variable has a WEB code syntax of the form `var(--group-name)`; for example, `bg/surface` becomes `var(--bg-surface)`. No variable uses `ALL_SCOPES`.

### Primitives — `VariableCollectionId:4:2`

There is a single mode, **Value** (`4:0`). The colour variables are hidden from pickers (scopes `[]`). Don't bind them directly in UI; bind Semantic variables instead.

- **Colour scales:** `color/{indigo,violet,slate,emerald,red,amber,sky}/{50,100,…,900,950}`, plus two in-between slate steps: `color/slate/450` #8191A6 `41:1962` (control borders) and `color/slate/550` #5F6F86 `41:1963` (tertiary text)
- **Base and alpha:** `color/base/white`, `color/base/black`, `color/alpha/scrim` (#020617 at 64%), `color/alpha/white-12`
- **Channel colours:** `color/channel/{messenger,facebook,instagram,whatsapp,tiktok,tiktok-red,tiktok-cyan}`
- **Spacing:** `space/{0,2,4,8,12,…,96}` (every multiple of 4 up to 96, plus 2), scopes GAP and WIDTH_HEIGHT. There are no tokens for 6 or 10.
- **Radius:** `radius/{none 0, xs 4, sm 6, md 8, lg 12, xl 16, full 9999}`, scope CORNER_RADIUS

### Semantic — `VariableCollectionId:4:124`

There are two modes: **Light** (`4:1`) and **Dark** (`4:2`). Each Semantic variable aliases a Primitive.

To switch theme, set the explicit variable mode for the Semantic collection on the top-level frame. Don't hard-code dark colours.

| Group | Variables (ID) |
|---|---|
| bg | canvas `4:125`, surface `4:126`, surface-raised `4:127`, subtle `4:128`, muted `4:129`, hover `4:130`, inverse `4:131`, overlay `4:132` |
| text | primary `4:133`, secondary `4:134`, tertiary `4:135` (Light → slate/550, 4.67:1 on bg/subtle), disabled `4:136`, on-brand `4:137`, inverse `4:138`, link `4:139` |
| border | default `4:140`, subtle `4:141`, strong `4:142`, focus `4:143`, hover `9:2`, **control `41:1964`** (form-control borders; Light slate/450 = 3.21:1 on surface, Dark slate/500 = 3.75:1), **control-hover `41:66918`** (Light slate/500, Dark slate/400) |
| brand | primary `4:144` (indigo/600 in both modes), primary-hover `4:145`, primary-pressed `4:146`, primary-subtle `4:147`, primary-text `4:148`, accent `4:149` (violet, AI only), accent-subtle `4:150`, accent-text `4:151` |
| status | success `4:152`, success-subtle `4:153`, success-text `4:154`, warning `4:155`, warning-subtle `4:156`, warning-text `4:157`, danger `4:158`, danger-hover `4:159`, danger-subtle `4:160`, danger-text `4:161`, info `4:162`, info-subtle `4:163`, info-text `4:164` |
| channel | messenger `4:165`, facebook `4:166`, instagram `4:167`, whatsapp `4:168`, tiktok `4:169` (slate/50 in Dark), tiktok-red `4:170`, tiktok-cyan `4:171` |
| control | track-off `9:3`, knob `9:4` |

---

## 3. Text styles (30)

English styles use **Inter**. Bangla styles use **Noto Sans Bengali** at the same size and weight, with a taller line-height of about 1.6–1.7.

| Style | EN size/line-height (weight) | BN size/line-height |
|---|---|---|
| Display | 36/44 Bold | 36/60 |
| H1 | 30/38 Semi Bold | 30/50 |
| H2 | 24/32 Semi Bold | 24/40 |
| H3 | 20/28 Semi Bold | 20/34 |
| H4 | 18/26 Semi Bold | 18/30 |
| Title | 16/24 Semi Bold | 16/26 |
| Body/Large | 16/24 Regular | 16/26 |
| Body/Medium | 14/20 Regular | 14/24 |
| Body/Small | 13/18 Regular | 13/22 |
| Label/Large | 14/20 Medium | 14/24 |
| Label/Medium | 13/16 Medium | 13/22 |
| Label/Small | 12/16 Medium | 12/20 |
| Caption | 12/16 Regular | 12/20 |
| Overline | 11/16 Semi Bold, uppercase, +6% tracking | 11/18 |

Each row exists as both `EN/<name>` and `BN/<name>`. Two styles are EN-only:

- `EN/Mono` — JetBrains Mono Regular 13/20
- `EN/Mono/Small` — JetBrains Mono Medium 12/16

## 4. Effect styles (6)

- `Elevation/xs`
- `Elevation/sm`
- `Elevation/md`
- `Elevation/lg`
- `Focus/Ring` — indigo, 3px spread
- `Focus/Ring Danger`

---

## 5. Components (page `3:4`)

Variant names follow `Property=Value`. In the property lists below:

- **T** = text property
- **B** = boolean property
- **I** = instance swap property

### Icons (section `6:2`)

There are 79 components named `Icon/<name>`. They are 24px, Lucide-style outline icons with a 2px stroke bound to `text/primary`. They include:

- plus, minus, x, check, check-check, chevron-*, arrow-*, search, loader, sparkles
- message-circle, message-square, send, paperclip, smile, mic, image, user, users, inbox
- settings, bell, dashboard, bot, zap, shopping-bag, package, truck, bar-chart, calendar, upload
- info, alert-triangle, alert-circle, check-circle, x-circle, more, filter, clock, sun, moon, globe, languages
- play, **pause** (`41:79610`), video, file-text, tag, credit-card, book-open, workflow, split, timer, stop
- trending-up, trending-down, menu, copy, trash, pencil, star, eye, shield, log-out, note, reply, grip, sidebar, circle, megaphone, home
- thumbs-up, thumbs-down, bookmark, brain

### Actions (section `8:2`)

| Component | ID | Variants | Properties |
|---|---|---|---|
| Button | `8:580` (48) | Variant=Primary\|Secondary\|Ghost\|Danger; Size=Sm\|Md\|Lg; State=Default\|Hover\|Disabled\|Loading | Label T, Show leading icon B, Leading icon I, Show trailing icon B, Trailing icon I |
| Icon Button | `8:771` (27) | Variant=Primary\|Secondary\|Ghost; Size=Sm\|Md\|Lg; State=Default\|Hover\|Disabled | Icon I |

### Forms & Inputs (section `10:173`)

| Component | ID | Variants | Properties |
|---|---|---|---|
| Input | `10:297` | Size=Md\|Sm; State=Default\|Filled\|Hover\|Focus\|Error\|Disabled | Label T, Value T, Helper text T, Show label B, Show helper B, Show leading icon B, Leading icon I |
| Textarea | `10:333` | Size=Md; State=Default\|Filled\|Focus\|Error\|Disabled | Label T, Value T, Helper text T, Show label B, Show helper B |
| Select | `10:467` | Size=Md\|Sm; State=Default\|Filled\|Focus\|Error\|Disabled | Label T, Value T, Helper text T, Show label B, Show helper B, Show leading icon B, Leading icon I |
| Search | `10:505` | Size=Md\|Sm; State=Default\|Focus | Placeholder T, Show shortcut B |
| Checkbox | `10:541` | Checked=False\|True\|Indeterminate; State=Default\|Disabled | Label T, Show label B |
| Radio | `10:555` | Selected=False\|True; State=Default\|Disabled | Label T, Show label B |
| Toggle | `10:589` | Size=Md\|Sm; On=False\|True; State=Default\|Disabled | Label T, Show label B |
| Date Range Trigger | `10:621` | State=Default\|Open | Range T, Preset T, Show preset B |
| File Upload Dropzone | `10:667` | State=Default\|Drag over\|Uploading | Title T, Hint T |
| Language Switch | `10:679` | Active=BN\|EN | — |
| Theme Switch | `10:719` | Mode=Light\|Dark | — |

Input, Textarea and Select: **State=Default** shows the placeholder in `text/tertiary`. **State=Filled** shows a typed value in `text/primary`, so use Filled whenever the field has a value. Default and Filled borders (and Search, unchecked Checkbox and unselected Radio) use `border/control`. Hover uses `border/control-hover`.

**Property bindings (fixed 2026-12-10):** every variant in Input, Textarea, Select, Progress Bar and KPI Stat Card binds the same layers to the same properties, with identical layer names and paths. Switching State (incl. Filled), Size, Tone, Percent, Trend or Lower is better keeps an instance's Label / Value / Helper text / Delta / Comparison text, its Show label / Show helper / Show leading icon / Show header / Show icon booleans and its Leading icon / Icon swap. Because the text property is shared, the Filled main components now show the set default "Placeholder" (in `text/primary`) instead of a sample value; on screens the value comes from the instance's Value property.

### Data Display (section `11:318`)

| Component | ID | Variants | Properties |
|---|---|---|---|
| Badge | `11:432` | Tone=Neutral\|Brand\|Success\|Warning\|Danger\|Info\|AI; Size=Sm\|Md | Label T, Show dot B, Removable B |
| Status Pill | `11:479` | Status=Open\|Pending\|Resolved\|Snoozed\|AI\|Human; Language=EN\|BN (খোলা, অপেক্ষমাণ, সমাধান হয়েছে, স্নুজড, এআই, মানুষ) | — |
| Channel Logo | `11:511` | Channel=Messenger\|Facebook\|Instagram\|WhatsApp\|TikTok\|FB Comment | — (official marks, scale on resize) |
| Channel Badge | `11:555` | Channel=same as Channel Logo | — |
| Avatar | `11:647` | Size=XS\|Sm\|Md\|Lg\|XL; Type=Initials\|Icon | Initials T, Show channel B, Channel I, Show status B |
| Avatar Group | `11:649` | — | Overflow count T, Show overflow B |
| Order Status Chip | `11:719` | Status=Draft\|Pending\|Confirmed\|Processing\|Packed\|Shipped\|Delivered\|Returned\|Cancelled; Language=EN\|BN (খসড়া, নতুন, কনফার্মড, প্রসেসিং, প্যাকড, শিপড, ডেলিভারড, রিটার্ন, বাতিল) | — |
| Progress Bar | `11:745` (44) | Tone=Brand\|Success\|Warning\|Danger; Percent=0\|10\|…\|100 (default 70) | Label T, Value T, Show header B. Percent sets the Fill width. Fill has a SCALE constraint, so it stays proportional when the bar is resized |
| Skeleton | `11:755` | Shape=Line\|Circle\|Block\|List item | — |

### Cards & Tables (section `13:431`)

| Component | ID | Variants | Properties |
|---|---|---|---|
| KPI Stat Card | `13:486` | Trend=Up\|Down\|Neutral; Lower is better=False\|True (a toggle that flips the colours: a decrease shows green, an increase red) | Label T, Value T, **Delta T**, Comparison T, Icon I, Show icon B |
| Card | `13:576` | Elevation=Flat\|Raised | Title T, Description T, Show header B, Show footer B |
| Table Header | `13:578` | — | — |
| Table Row | `13:716` | State=Default\|Hover\|Selected | Name T, Meta T, Amount T, Date T |
| Product Card | `13:753` | Layout=Grid\|Compact | Name T, Price T, Compare price T, Show compare price B, Stock T |

### Navigation (section `15:547`)

| Component | ID | Variants | Properties |
|---|---|---|---|
| Tab | `17:960` | Style=Underline\|Pill\|Contained; State=Active\|Hover\|Inactive | Label T, Show icon B, Icon I, Show count B, Count T |
| Tabs | `17:1139` | Style=Underline\|Pill\|Contained | — |
| Segmented Control/Option | `15:585` | Selected=True\|False | Label T |
| Segmented Control | `15:587` | — | — |
| Sidebar Nav Item | `15:643` | Collapsed=False\|True; State=Default\|Hover\|Active | Label T, Icon I, Show count B, Count T |
| Breadcrumb | `15:645` | — | Level 1 T, Level 2 T, Current T, Show level 2 B, Show separator 2 B. Each level hugs its text up to a max width (160 / 200 / 280), then truncates to one line with an ellipsis |
| Top Bar | `15:658` | — | Show search B, Show unread dot B (contains User Menu Trigger) |
| Pagination/Page | `15:740` | State=Default\|Active\|Hover | Number T |
| Pagination | `15:742` | — | Summary T. Nested **Page 1–5** are exposed, so you can edit Number/State from the parent |
| Stepper/Step | `15:797` | Status=Complete\|Current\|Upcoming | Title T, Hint T, Number T, Show hint B |
| Stepper | `15:799` | — | Nested **Step 1–3** are exposed, so you can edit Title, Hint, Number and Status from the parent |

### Feedback & Overlays (section `16:680`)

| Component | ID | Variants | Properties |
|---|---|---|---|
| Tooltip | `16:702` | Placement=Top\|Bottom\|Left\|Right | Label T |
| Menu Item | `16:758` | Type=Default\|Destructive; State=Default\|Hover\|Selected\|Disabled | Label T, Leading icon I, Show icon B, Show shortcut B, Shortcut T |
| Dropdown Menu | `16:768` | — | — |
| Modal | `16:976` | Size=Sm\|Md\|Lg | Title T, Description T, Show description B, Show footer B, **Content I** (slot) |
| Scrim | `16:978` | — | — |
| Drawer | `16:980` | — | Title T, Show footer B, **Content I** (slot) |
| Toast | `16:1084` | Type=Success\|Error\|Warning\|Info | Show description B, Show action B, Action T |
| Alert Banner | `16:1149` | Type=Success\|Error\|Warning\|Info | Show action B, Dismissible B |
| Empty State | `16:1151` | — | Title T, Description T, Icon I, Show actions B |
| Slot/Placeholder | `41:70454` | — | Default content of the Modal and Drawer slots |

**Custom content in a Modal or Drawer:**

1. Build the body as a local component on your screen page, with auto-layout and width Fill.
2. In the Modal or Drawer instance, set **Content** to that component. Don't detach the instance.

The Modal slot hugs the height of the swapped content. The Drawer slot fills the panel.

### Chat — Messages (section `18:1020`)

| Component | ID | Variants | Properties |
|---|---|---|---|
| Chat Message Bubble | `18:1400` (15) | Sender=Incoming\|Outgoing (Content=Text\|Image\|Voice\|Product\|Order), Sender=AI (Content=Text\|Product\|Order), Sender=Internal note\|System (Content=Text) | Time T, Show meta B, Show AI feedback B |
| AI Reply Feedback | `21:1840` | State=Default\|Liked\|Saved\|Disliked; Language=EN\|BN | — (like, then "save as answer pattern" for admins) |
| AI Answer Pattern Dialog | `21:1841` | — | — (saves a liked AI reply as the answer for similar questions) |
| Typing Indicator | `24:2042` | Sender=Customer\|AI; Frame=1\|2\|3 | — (Smart Animate loop, 250ms per frame) |
| Message Appear | `24:2155` | Sender=Outgoing\|Incoming\|AI; Step=Start\|End | — (Smart Animate, 240ms ease-out) |
| Motion spec (frame) | `24:2159` | — | Documentation |

### Inbox & Account (section `20:1198`)

| Component | ID | Variants | Properties |
|---|---|---|---|
| Conversation List Item | `20:1362` | State=Default\|Unread\|Selected\|Assigned\|AI handled\|SLA warning | — |
| Composer | `20:2012` | Mode=Reply (Window=Open\|Expiring\|Closed), Mode=Note (Window=Open) | — (24h messaging window states). Spacer bug fixed: Reply is 720×251, Note is 720×167 |
| User Menu Trigger | `20:2091` | Style=Full\|Compact; State=Default\|Hover\|Open | Name T, Role T |
| User Menu | `20:2093` | — | Show workspace B, Show availability B (avatar dropdown) |

### Automation — Flow Builder (section `22:1835`)

| Component | ID | Variants | Properties |
|---|---|---|---|
| Connector Port | `22:1840` | State=Default\|Hover\|Connected | — |
| Flow Node | `22:2114` | Type=Trigger\|Condition\|Action\|AI\|Delay\|**Wait**\|**Branch**\|End; State=Default\|Selected | — (Wait waits for a customer reply, with outputs Replied / No reply. Branch is a multi-way split, with outputs A / B) |
| Flow Edge | `22:2140` | Label=None\|Yes\|No; Direction=Vertical\|Horizontal | — (resize along the direction and the lines stretch) |
| Flow Edge/Curve | `41:79601` | — | Label T, Show label B. S-bend with an arrow. Resize freely, and flip or rotate it for other directions |

### App Shell & Admin (section `41:79935`, promoted from screen pages)

These are copies of local components that several screens reuse. The originals on the screen pages were left unchanged. New screens should use these copies.

| Component | ID | Variants | Properties / notes |
|---|---|---|---|
| App Top Bar | `41:79949` | — | Merchant top bar (Bangla), 1184 wide. From 03 Dashboard `33:5716` |
| App/Usage Chip | `41:79936` | — | Used inside App Top Bar |
| App/Workspace Switcher | `41:79942` | — | Used inside App Sidebar |
| App Sidebar | `41:79961` | State=Expanded\|Collapsed; Plan=Growth\|Free | Merchant sidebar (Bangla). From 03 Dashboard `33:13019` |
| Insight Card | `41:80012` | — | Title T, Description T, Action T. From `33:5669` |
| Mobile Tab Bar | `41:80021` | — | 375 wide. From `33:13121` |
| Health Chip | `41:80045` | Status=Healthy\|At risk\|Broken\|Degraded\|Unknown | From 19 Admin Console `33:561` |
| Approval Chip | `41:80061` | Status=Pending\|Approved\|Rejected | From 19 Admin Console `33:587` |
| Impersonation Banner | `41:80071` | State=Active\|Expiring\|Ended | Tenant T. Override the ticket number per use. From 19 Admin Console `33:712` |

---

## 6. Patterns (page `3:5`)

These are compositions of component instances. They are not screens.

| Pattern | Node |
|---|---|
| App Shell — Desktop 1440 (sidebar 256 + Top Bar + content slot) | `27:90` |
| Page Header + Filter Bar | `27:480` |
| Inbox List Pane (360) | `28:556` |
| Conversation Thread (header, bubbles, typing, composer) | `28:814` |
| Settings Section (label column + controls) | `28:1252` |
| Empty · Loading · Error states | `28:1307` |

---

## 7. Rules for screen work

1. Use component instances and don't detach them. If a component is missing, add it to 🧩 Components first.
2. Bind colours to **Semantic** variables only, and use the Semantic mode to switch Light/Dark.
3. Use `BN/*` styles for any Bangla string, `EN/*` for English, and `EN/Mono` for IDs, phone numbers and order numbers.
4. Brand colour is Indigo. Red and green are for status only. Violet (`brand/accent`) is reserved for AI features.
5. Channel logos are official marks (from Simple Icons paths). Don't recolour them or put text on channel colours.
6. Use `space/*` for spacing and `radius/*` for corners.
7. Desktop is 1440×900 (sidebar 256, collapsed 72, top bar 64). Mobile is 390×844.

## 8. Known caveats

- **Tertiary text on `bg/subtle`:** Fixed. `text/tertiary` in Light is now slate/550 #5F6F86: 4.67:1 on bg/subtle and 5.12:1 on surface.
- **Input borders:** Fixed. Form controls use `border/control`: 3.21:1 in Light and 3.75:1 in Dark, on surface.
- **Typed values on existing screens:** Screen instances that show a typed value in State=Default still render grey. Switch them to State=Filled the next time the screen is edited. The library binding defect that blocked this is fixed (see screens-log "Library binding fix"), so switching to Filled, to any Progress Bar Percent, or to KPI Lower is better=True now keeps the instance's text.
- **Uniform text defaults:** Pagination/Page and Stepper/Step still share one text default per set. Edit them through the exposed nested instances on Pagination and Stepper.
- **Bangla font:** Noto Sans Bengali replaced Hind Siliguri at the user's request.
