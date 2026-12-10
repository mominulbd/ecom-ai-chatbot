# Shared brief for screen-design agents — Ecom AI Chat (Figma)

Product: **Ecom AI Chat** — Bangla-first AI omnichannel customer-communication SaaS for **Bangladesh** f-commerce sellers (Messenger, Instagram DM, WhatsApp, TikTok comments/DMs, FB/IG comments; AI agent; automations; CRM; products & COD orders; courier; analytics; team; BDT billing; video tutorials; platform Admin console).

## Figma
- fileKey `5FCKdVz7FCYwF4648lm4BA` (file name "Ecom-AI-Chat" — never rename). Use sessionId `87642f18-7c0e-4543-8667-09835fde75d7` on every Figma tool call.
- Before any use_figma call, read MCP resources (server "claude.ai Figma", via ReadMcpResourceTool): `skill://figma/figma-use/SKILL.md` and `skill://figma/figma-generate-design/SKILL.md` (+ the references they point to as needed). Pass skillNames "resource:figma-use,resource:figma-generate-design".
- Load tool schemas with ToolSearch: "select:ReadMcpResourceTool,mcp__claude_ai_Figma__use_figma,mcp__claude_ai_Figma__get_screenshot,mcp__claude_ai_Figma__get_metadata,mcp__claude_ai_Figma__search_design_system,mcp__claude_ai_Figma__send_feedback".
- The design system already exists: read `/Volumes/Development/Sites/ecom-ai-chatbot/docs/design/design-system.md` first (page IDs, variable collections & modes, text styles, components with node IDs & variant props, patterns such as App shell / page header / inbox list / thread / settings section / states).
- **Work ONLY on your assigned page(s).** Other agents are building other pages in parallel. Never modify Foundations/Components/Patterns pages or any other page. If a component you need is missing, build it locally on your page as a component in a "Local components" section at the far right and note it in your report (do not edit the library).
- Switch page once per use_figma call (`await figma.setCurrentPageAsync(page)` by page ID).

## Design rules
- Use **instances of existing components** and **bind every color/spacing/radius to Semantic variables**; use the existing **text styles** (BN/* for Bangla, EN/* for English) — never raw hex or raw font settings. (A Bangla font swap may happen later via the text styles, so never hard-set fonts.)
- Desktop frames 1440×(auto) using the App shell pattern (sidebar + top bar) unless the screen is outside the app (auth, public site). Mobile frames 375 wide where the inventory marks **M**.
- Default language Bangla (realistic Bangladeshi content: names like রাকিব হাসান, নুসরাত জাহান; products like জামদানি শাড়ি, পাঞ্জাবি; prices ৳১,২৫০ / ৳1,250 with lakh grouping; districts ঢাকা, চট্টগ্রাম; couriers Steadfast/Pathao). Use English UI copy only where the inventory says EN (e.g., Admin console). Realistic, dense, believable data — no lorem ipsum.
- For each main screen produce **Light** (default) and, where marked **D** or for the key screen of your module, a **Dark** variant by setting the Semantic collection mode on the frame (setExplicitVariableModeForCollection) — not by re-colouring.
- Include the **key states** listed in the inventory (empty, loading skeleton, error, special states) as separate smaller frames next to the main screen.
- Contrast fixes: never put `text/tertiary` on `bg/subtle` (use `text/secondary`); use `border/strong` for input borders where contrast matters.
- Premium, clean SaaS feel; high information density; consistent 4px spacing grid; no decorative gradients. Each module's layout should fit its job (don't make every screen identical).
- Layout on canvas: arrange frames in rows per flow, left→right, 120px gaps, with a Section per flow and a small label above each frame ("Inbox / Default / Light"). Name frames clearly.
- Build in retry-safe batches (one screen or a few per call), screenshot each finished screen, fix clipped text / overlaps, then move on.

## Source of truth for what to design
`/Volumes/Development/Sites/ecom-ai-chatbot/docs/01-product-plan-v2.md` §11 "Screen inventory" (and module specs: §6 Admin console, §7 Video tutorials). Design **all L1 screens fully**; L2/P2 screens at least as one representative frame each. Respect Meta/TikTok constraints from the plan (24-hour window chip, HUMAN_AGENT 7-day, WhatsApp template-only outside window, TikTok DM "pending review", no comment-to-DM on TikTok).

## Report
When done, append a section for your page(s) to `/Volumes/Development/Sites/ecom-ai-chatbot/docs/design/screens-log.md` (create if missing; append, don't overwrite others): frames with node IDs, states covered, local components created, open issues. Return a ~150-word summary.

## Founder direction (added): PREMIUM + USER-FRIENDLY, NOT MINIMAL
The founder explicitly does not want a bare/minimal layout. Every screen must feel rich, polished and premium while staying easy to use:
- Rich, purposeful content: real data, avatars, product thumbnails (image placeholders with subtle tinted fills), charts/sparklines, status chips, progress indicators, helpful secondary info — no large empty voids.
- Clear visual hierarchy with layered surfaces: page background vs raised cards, subtle borders + soft elevation styles, section headers with descriptions, grouped cards.
- Friendly guidance built in: inline tips, "watch how" video links, contextual empty states with illustration-style icon compositions + primary CTA, helpful microcopy in Bangla, smart suggestions (AI insight cards).
- Polished details: hover/selected states shown, icon + label buttons, consistent iconography, badges with counts, tooltips, keyboard-shortcut hints, breadcrumbs, filter chips, avatar groups, skeletons.
- Use brand Indigo tastefully for emphasis (active nav, primary CTAs, key highlights, subtle brand-tinted header/insight cards); semantic colours for status. Still avoid loud gradients — a very subtle tinted surface for hero/insight cards is fine.
- Comfortable but information-dense layouts (8–12 column grids, 24px gutters), generous yet efficient whitespace — think Linear / Intercom / Shopify Polaris / Stripe dashboard quality.

## Founder decisions (added): font + digits
- Bangla font: **Noto Sans Bengali** (confirmed by founder; Hind Siliguri NOT used). English: Inter.
- **Digits follow the selected language**: Bangla UI → Bangla digits everywhere (৳১,২৫০ · ১৮ দিন বাকি · ২৪ ঘণ্টা · dates ১০ ডিসেম্বর ২০২৬, times ১০:৩০); English UI → Latin digits (৳1,250). Exceptions that stay Latin in both: phone numbers' country code prefix +880 is fine either way but keep consistent with language; order/invoice IDs, codes, API keys, OTP inputs, URLs, and monospace technical IDs stay Latin. Admin console is English → Latin digits.
- Time format on Bangla screens: "৩:১২ PM" (Bangla digits + Latin AM/PM) — founder confirmed.
