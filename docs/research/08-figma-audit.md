# 08 — Figma File Audit: "Ecom-AI-Chat"

- **File:** https://www.figma.com/design/5FCKdVz7FCYwF4648lm4BA/Ecom-AI-Chat
- **fileKey:** `5FCKdVz7FCYwF4648lm4BA`
- **Audit date:** 2026-12-10
- **Mode:** Read-only (Figma MCP: `create_session`, `get_metadata`, `get_screenshot`, `get_variable_defs`, `get_libraries`, `search_design_system`). No writes, nodes or comments were made.

## TL;DR

The file can be opened, but **it is blank**. It has one page ("Page 1", `0:1`) with no frames, no layers, no local variables, no styles and no components. One team library ("Mominul team library") is linked, but searches return no components, variables or styles from it, so it looks empty or unpublished. **Smart AI Chat has to be built from scratch here.** There is nothing to reuse and nothing that is inconsistent.

## 1. Pages and frame inventory

| Page | Node ID | Contents |
|---|---|---|
| Page 1 | `0:1` | **Empty.** `get_metadata` returns `<canvas id="0:1" name="Page 1" width="0" height="0" />` with no children. |

- **Frames:** none.
- **Screenshot of `0:1`:** a 1x1 px image (original size 0x0), which confirms the canvas is empty.
- **Prototype flows:** none, since there are no frames.

## 2. Existing screens

None.

## 3. Design system state

| Area | Finding |
|---|---|
| Color variables | None found. `get_variable_defs` on `0:1` returned *"You currently have nothing selected. You need to select a layer first"* because there are no layers to read from. `search_design_system` for "color" and "primary", run both scoped to the team library and unscoped, returned 0 results. **No red or green tokens exist.** |
| Typography | No text styles found (searches for "text" and "heading" returned 0). **Hind Siliguri is not set up**: there are no text nodes or styles that use it. |
| Spacing / radius | No variables found (search for "spacing" returned 0). |
| Components and variants | None, either local or in the library ("button" returned 0). |
| Light/dark modes | No variable collections, so no modes. |
| Libraries linked | `Mominul team library` (team source). It is subscribed but no published assets showed up in search. Also available to add: Material 3 Design Kit, Simple Design System, and Apple iOS/macOS/watchOS/visionOS 26/27 kits. The Apple kits need EULA acceptance. |

**Errors seen (verbatim):**
- `get_variable_defs(0:1)`: `You currently have nothing selected. You need to select a layer first before using this tool.` (Figma Debug UUID `d33abaa6-85d2-4dfa-842c-b050bc1b382a`). This happened because the canvas has nothing in it. Access was not denied.

There were no permission errors. The file opened without problems.

## 4. Design direction, quality and inconsistencies

There is not yet a visual direction to judge and there are no inconsistencies. The file name "Ecom-AI-Chat" also differs from the product name "Smart AI Chat". You may want to rename the file when work starts.

## 5. Gap analysis against the required screens

| Module | Exists? |
|---|---|
| Auth (sign in/up, forgot/reset, OTP, invite accept) | Missing |
| Onboarding / workspace setup (business info, channel connect, bot persona, import catalog) | Missing |
| Dashboard (KPIs, AI resolution rate, conversations, revenue attribution) | Missing |
| Unified inbox (list, filters, assignment, channel badges) | Missing |
| Conversation details (thread, AI/human handoff, customer side panel, order context) | Missing |
| AI bot config (persona, tone, language BN/EN, guardrails, test playground) | Missing |
| Knowledge base (sources, docs, URLs, FAQs, sync status) | Missing |
| Automation builder (flow canvas, triggers, conditions, actions) | Missing |
| FB/IG comment management (comment feed, auto-reply rules, hide/delete, DM-from-comment) | Missing |
| WhatsApp management (numbers, templates, broadcasts, opt-ins) | Missing |
| CRM (contacts list, profile, tags, segments, pipeline) | Missing |
| Product catalog (list, detail, sync, AI recommendations) | Missing |
| Analytics (channels, AI performance, agents, sales funnel) | Missing |
| Team (members, roles/permissions, invites, shifts) | Missing |
| Integrations (Meta, WhatsApp, Shopify/WooCommerce, payment, courier) | Missing |
| Billing (plans, usage/credits, invoices, payment methods) | Missing |
| Settings (workspace, profile, notifications, language, API keys, security) | Missing |

All 17 modules are missing, as are all foundations.

## 6. Recommended file structure

Use one file with these pages. Prefix them with emoji or numbers so they sort in order:

1. **Cover**: product name, version, status, owner, last updated. Use a 1920x1080 thumbnail frame.
2. **Readme / Changelog**: how to use the file, naming conventions, status legend (WIP / Review / Ready for dev).
3. **Foundations**
   - Variable collections:
     - `Primitives`: color ramps for brand, neutral, red, green, amber and blue, plus channel colors for FB, IG, WhatsApp and Messenger.
     - `Semantic`: bg, surface, text, border, and success/danger/warning/info, with **Light and Dark modes**.
     - `Spacing`: 4-pt scale.
     - `Radius`.
     - `Elevation`.
   - Text styles in **Hind Siliguri** (Bangla and Latin) with a Latin UI fallback if needed: Display, H1–H4, Body L/M/S, Label and Caption. Check Bangla line-height, roughly 1.5–1.6.
   - Icons, grid/layout (1440 desktop, 1280, 768 tablet, 375 mobile) and motion notes.
4. **Components** (local, or better, publish to the team library). Each should have variants and states:
   - Basics: Button, Input, Select, Checkbox/Radio/Switch, Badge/Tag, Avatar.
   - Navigation and structure: Tabs, Sidebar nav, Topbar.
   - Data and feedback: Table, Card/KPI tile, Modal/Drawer, Toast, Empty state, Skeleton, Chart wrappers.
   - Chat-specific: Message bubble (customer/AI/agent/system/note), Composer, Channel badge, Conversation list item, Flow-builder node/edge.
5. **Patterns / Templates**: app shell (sidebar + topbar + content), list-detail layout, settings layout, wizard layout.
6. **Screens**, one page per module or a numbered section per module on a few pages:
   - 01 Auth
   - 02 Onboarding
   - 03 Dashboard
   - 04 Inbox
   - 05 Conversation
   - 06 AI Bot
   - 07 Knowledge Base
   - 08 Automations
   - 09 FB/IG Comments
   - 10 WhatsApp
   - 11 CRM
   - 12 Catalog
   - 13 Analytics
   - 14 Team
   - 15 Integrations
   - 16 Billing
   - 17 Settings

   Each should include its empty, loading and error states, and dark-mode variants of the key screens.
7. **Prototypes**: wired flows for onboarding, inbox reply with AI handoff, and building an automation.
8. **Archive / Playground**: explorations, kept out of the dev handoff.

Two further options:
- Later, split Foundations and Components into a separate published "Smart AI Chat DS" library file. Replace or fill the empty "Mominul team library" with it.
- Use Material 3 or Simple Design System only as a reference, not as the base, so the product does not look generic.
