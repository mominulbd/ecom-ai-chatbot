# Final polish pass — Ecom AI Chat Figma

The founder explicitly approved (2026-12-10) this polish pass on all 20 screen pages (00–19), including 03, 05, 08, 11 and 12.

Figma: fileKey `5FCKdVz7FCYwF4648lm4BA`, sessionId `87642f18-7c0e-4543-8667-09835fde75d7` (pass on every Figma call).
Load schemas via ToolSearch: "select:mcp__claude_ai_Figma__use_figma,mcp__claude_ai_Figma__get_screenshot,mcp__claude_ai_Figma__get_metadata,mcp__claude_ai_Figma__get_figma_skill,mcp__claude_ai_Figma__send_feedback".
Load the figma-use skill first (get_figma_skill, or ReadMcpResourceTool skill://figma/figma-use/SKILL.md). Follow its rules: one page switch per call, load fonts (Noto Sans Bengali / Inter / JetBrains Mono — read each node's fonts) before editing text, return mutated IDs. Retry Figma rate limits up to 5 times with growing gaps.
Read first: docs/design/design-system.md (updated library: Progress Bar `Percent` variant, Input/Textarea/Select `State=Filled`, Order Status Chip / Status Pill / AI Reply Feedback `Language=EN|BN`, KPI `Lower is better`) and the "Library fixes" and "Digit localisation pass" sections of docs/design/screens-log.md.

Edit ONLY screen frames on your assigned pages. Never edit Foundations/Components/Patterns or main components. Do not restructure layouts. Dry-run count first per page, then apply; screenshot 1–2 representative frames per page afterwards.

Tasks per page:
1. Leftover Latin digits in Bangla contexts → Bangla digits (০–৯), including inside component instances (e.g., sidebar counts "সব (6)"). Protect: IDs (#ORD-…, SKUs, ticket IDs), version labels (v13), URLs, emails, IPs, error codes, USSD (*247#), OTP boxes, monospace text, phone status bar, English/Banglish sentences, CSV sample rows, "Phase 2". Admin Console (19) English UI stays Latin. Times use the "৩:১২ PM" format.
2. Short duration abbreviations on Bangla screens: "2m"→"২ মি", "1h"→"১ ঘ", "2m 14s"→"২ মি ১৪ সে", "3d"→"৩ দিন".
3. Inputs/Textareas/Selects showing a real typed value (not a placeholder) → variant State=Filled (remove manual colour overrides). Leave placeholders as Default.
4. Progress Bar instances → set Percent to the nearest 10 matching the displayed value/label; reset hand-resized fill overrides so the variant controls it.
5. Order Status Chip, Status Pill, AI Reply Feedback instances: Bangla screens → Language=BN (drop manual Bangla text overrides when the BN label matches); English screens/admin → Language=EN.
6. Text nodes inside instances containing Bangla but using an EN/* text style → apply the matching BN/* style (same size/weight role).
7. KPI cards where a decrease is good (unanswered questions, response time, failed sends, returns, cost spikes) → set "Lower is better" so the delta shows green.

Log a "Final polish pass" section per page in docs/design/screens-log.md (append; counts per task; anything skipped). Return a ~150-word summary with per-page totals.
