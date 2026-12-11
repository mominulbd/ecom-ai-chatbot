# Frontend core

What the frontend core provides and how feature code should use it. Stack: Inertia 3 + React 19 + TS + Tailwind v4 + Radix. Design source: Figma file `5FCKdVz7FCYwF4648lm4BA` (see `docs/design/design-system.md`).

Visual reference for every component: `/dev/kitchen-sink` (local only, registered in `routes/web/dev.php`).

## 1. Design tokens (`resources/css/app.css`)

The tokens are layered the same way as the Figma variable collections:

| Layer           | Where           | Count        | Notes                                                                                                                                           |
| --------------- | --------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Primitives      | `:root`         | 123          | Named after Figma variables (`color/indigo/600` becomes `--color-indigo-600`). Don't use them in feature code.                                  |
| Semantic, Light | `:root, .light` | 61           | `--bg-surface`, `--text-secondary`, `--border-default`, `--brand-primary`, `--status-*`, `--channel-*`, `--control-*`, `--sidebar-*`, `--nav-*` |
| Semantic, Dark  | `.dark`         | 52 overrides | Applies to any subtree with `.dark`. The app sidebar is always `.dark`.                                                                         |
| Scale           | `@theme`        | 92           | Type styles, radius, shadow, spacing, fonts. Tailwind's default colour palette is disabled.                                                     |

Utilities follow the Figma group names:

- **Backgrounds:** `bg-canvas`, `bg-surface`, `bg-surface-raised`, `bg-subtle`, `bg-muted`, `bg-hover`, `bg-inverse`, `bg-overlay`, `bg-brand`, `bg-brand-subtle`, `bg-success-subtle`, …
- **Text:** `text-primary`, `text-secondary`, `text-tertiary`, `text-disabled`, `text-on-brand`, `text-link`, `text-success-text`, …
- **Borders:** `border-default`, `border-subtle`, `border-strong`, `border-focus`, `border-control`
- **Type styles** (size, line height and weight together): `text-display`, `text-h1`…`text-h4`, `text-title`, `text-body-lg`, `text-body`, `text-body-sm`, `text-label-lg`, `text-label`, `text-label-sm`, `text-caption`, `text-overline` (plus `text-overline-case`). Bengali text uses the same styles, and Noto Sans Bengali is picked up by `unicode-range`.
- **Helpers:** `tabular` (tabular numerals), `font-mono-id` (order ids), `shadow-focus` / `shadow-focus-danger`, `skeleton-shimmer`, `scrollbar-none`, `bg-ai-meter`.

`cn()` in `lib/utils.ts` uses a twMerge that knows the custom type and colour groups, so `cn('text-body text-secondary', 'text-label')` merges correctly.

**Fonts** are self-hosted through `@fontsource` (`resources/css/fonts.css`): Inter variable, Noto Sans Bengali variable and JetBrains Mono 400/500. Nothing is loaded from a CDN.

**Theme:** `light`, `dark` or `system`. It is stored in the `appearance` cookie and localStorage. `app.blade.php` applies it before first paint, and `ThemeSwitcher` changes it.

## 2. i18n (`resources/js/i18n`)

- Strings live in Laravel lang files: `lang/{bn,en}/<group>.php`. A Vite plugin (`i18n/vite-plugin.ts`) loads every group through the PHP CLI into `virtual:ecom-lang`, with HMR when a lang file changes. You don't need a JSON export step.
- Usage:
    - In components: `const t = useT(); t('core.nav.inbox')`. It re-renders when the locale changes.
    - Outside React: `t()` from `@/i18n`.
- Laravel syntax is supported:
    - params: `t('core.onboarding.step_of', { current: 1, total: 7 })`, where `:name`, `:Name` and `:NAME` are cased automatically. Numeric params are rendered in Bengali digits when the locale is `bn`.
    - plurals: `trans_choice`-style `{0} …|{1} …|[2,*] …` with `t(key, { count })`.
- A missing key falls back to `en`, then to the key itself, and logs a console warning in dev. Use `hasTranslation(key)` to check for a key first.
- `bn` is the default locale.
    - The server-side locale comes from the `locale` shared prop, which `app.tsx` applies on every visit.
    - `switchLocale(locale)` in `components/shell/locale-switcher.tsx` applies the locale instantly and then saves it with `POST /locale`.
- Each domain adds its own group, for example `lang/bn/inbox.php`, and calls `t('inbox.…')`. Keep the `bn` and `en` keys identical.

## 3. Formatting (`resources/js/lib/format.ts`)

All helpers take an optional `locale` (default: current). Dates use the workspace timezone (`setTimeZone`, default `Asia/Dhaka`).

| Helper                                                                                                                                                   | Example output                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `formatNumber`, `formatCompact`, `formatPercent`                                                                                                         | `১২,৪৫০`, `১২.৪K`, `৭৮.৬%`                                                      |
| `formatBDT(minor)`                                                                                                                                       | `৳৩,৪৫০`. Money is always integer poisha. `parseTakaToMinor` parses user input. |
| `formatDate`, `formatTime`, `formatDateTime`, `formatRelative`, `formatRelativeShort`, `formatDuration`, `formatCountdown(date)`, `formatClock(seconds)` |                                                                                 |
| `toBanglaDigits`, `toLatinDigits`, `localizeDigits`                                                                                                      |                                                                                 |

Tests: `lib/format.test.ts` and `i18n/translator.test.ts`, run with `npx vp test run resources/js`.

## 4. UI kit (`resources/js/components/ui`, barrel `@/components/ui`)

- **Actions:** `Button` (variants `primary`, `secondary`, `ghost`, `danger`, `danger-ghost`, `ai`, `ai-subtle`, `brand-subtle`, `link`; sizes `xs`/`sm`/`md`/`lg`/`icon`; `loading`, `leadingIcon`, `trailingIcon`, `block`, `asChild`), `IconButton` (requires `label`, which also becomes the tooltip), `Spinner`.
- **Forms:**
    - `Field`: label, hint, error, `labelAside` and `reserveMessage`. It wires `id` and `aria-*` into its child control.
    - Controls: `Input` (`leadingIcon`, `prefix`, `trailing`, `invalid`), `PasswordInput`, `Textarea` (`autoResize`, `showCount`), `SearchInput` (⌘K), `Select`, `Checkbox`, `RadioGroup`, `Switch`, `SegmentedControl`, `TagInput`, `Combobox`, `InputOTP`, `DatePicker`, `DateRangePicker` (Bengali locale and numerals, week starts Saturday), `FileDropzone`, `FileUploadRow`.
- **Data display:** `Badge`, `CountBadge`, `StatusPill` (conversation status), `OrderStatusChip`, `Avatar` (channel overlay, status dot), `AvatarGroup`, `ChannelLogo`, `ChannelIcon`, `ChannelBadge` (Messenger, Facebook, Instagram, WhatsApp, TikTok), `Card` and its parts, `KpiCard`, the `Table` family with `useRowSelection` and sortable `TableHead`, `Pagination`, `LoadMore`, `Progress`, `Stepper`, `Kbd`, `Separator`, `OrDivider`.
- **Overlays:** `Dialog` (`sm`/`md`/`lg`/`xl`), `Sheet` / `Drawer`, `Popover`, `DropdownMenu`, `Tooltip`, `CommandDialog`.
- **Feedback:** `Alert` (`success`/`error`/`warning`/`info`/`ai`/`neutral`), `toast` (sonner styled per Figma), `Skeleton`, `SkeletonListItem`, `LoadingRegion`, `EmptyState`, `ErrorState`.
- **Page structure:** `PageHeader`, `SectionHeader`, `Breadcrumbs`, `Tabs` (`underline`/`pill`/`contained`), `ScrollArea`.

## 5. Layouts and shell

`app.tsx` picks the layout by page name:

| Page name                              | Layout                        |
| -------------------------------------- | ----------------------------- |
| `auth/*`                               | `AuthLayout`                  |
| `admin/*`                              | `AdminLayout`                 |
| `onboarding/*`, `workspace/onboarding` | `OnboardingLayout`            |
| `settings/*`                           | `[AppLayout, SettingsLayout]` |
| `welcome`                              | none                          |
| anything else                          | `AppLayout`                   |

To pass layout props from a page:

```tsx
Orders.layout = () => ({
    breadcrumbs: [{ title: t('core.nav.orders'), href: '/orders' }],
    content: 'wide',
});
```

Props by layout:

- **AppLayout:** `breadcrumbs`, `topBarActions`, and `content` (`default` = Figma frame, max 1120 / `wide` / `full` for split views like the inbox).
- **AuthLayout:** `aside` (`{ text, linkLabel, href, method? }`, the top-right prompt) and `hideBrand`.
- **AdminLayout:** `breadcrumbs`, `environment`, `build`, `sessionNote`. It is English-only and has its own nav in `components/shell/admin-nav-items.ts`.
- **OnboardingLayout:** `step`, `totalSteps`, `stepLabel`, `skipHref`, `width` (`wide` 1080 / `narrow` 640).

What the app shell includes:

- Dark sidebar, 256 px wide or 72 px collapsed. The collapse state is kept in the `sidebar_state` cookie and toggled with ⌘\.
- Workspace switcher (⌘⇧W).
- Top bar with breadcrumbs, a command palette (⌘K), the usage chip, language switch, notifications and user menu.
- Below `md`: a mobile header, a bottom tab bar (Inbox, Orders, Home, Notifications, More) and a "More" sheet.
- An impersonation banner.

### Adding navigation (domains do this, not the core)

```ts
import { registerNavItem } from '@/components/shell/nav-items';
registerNavItem({
    key: 'broadcasts',
    labelKey: 'broadcasts.nav',
    href: '/broadcasts',
    icon: Megaphone,
    section: 'main',
    order: 35,
    feature: 'broadcasts',
    roles: ['owner', 'admin'],
});
```

- `navItems` already lists the planned modules (home, inbox, comments, orders, products, customers, AI with persona / knowledge / playbooks / test lab, channels, team, settings, tutorials). Edit `href` or `match` there when your routes land.
- `counter: 'inbox'` reads `props.counters.inbox`.
- `mobileTab` sets the position in the mobile tab bar.
- For settings, push onto `settingsNavItems` (`layouts/settings/layout.tsx`) with `group: 'workspace'`.

### Optional shared props the shell reads

If a prop is absent, the matching element is hidden.

| Prop            | Used by                                                                              |
| --------------- | ------------------------------------------------------------------------------------ |
| `counters`      | Sidebar count pills, e.g. `{ inbox: 12 }`. `counters.notifications` drives the bell. |
| `usage`         | Top-bar usage chip: `{ used, limit }` (AI replies)                                   |
| `impersonation` | Banner: `{ workspace_name, ticket?, stop_url? }` (see `types/shared.ts`)             |

Flash messages:

- `flash.toast` (`{ type, message, code? }`) is shown as a toast on the first load and after every Inertia visit (`hooks/use-flash-toast.ts`).
- On the server side, use `Inertia::flash('toast', ['type' => 'success', 'message' => …])`.

## 6. Realtime (`lib/echo.ts`)

- `app.tsx` calls `configureRealtime(page.props.reverb)` once.
- Use the `@laravel/echo-react` hooks re-exported from `@/lib/echo` (`useEcho`, `useEchoPresence`, `useEchoModel`, …).
- When `reverb` is null, Echo is not configured, so guard on that before you subscribe.

## 7. Auth screens (Figma 01)

`pages/auth/*`:

- login, register, forgot-password (form and "sent" state), reset-password, verify-email, confirm-password, two-factor-challenge.
- Bengali by default, with a Google button (`/auth/google/redirect`), a 4-segment password strength meter and reserved helper rows so errors don't shift the layout.

Where they differ from Figma:

- **verify-email** uses Fortify's email link, not the 6-digit code in Figma.
- **register:**
    - Figma has no confirm-password field, so the form copies the password into `password_confirmation`.
    - Phone and terms are only enforced on the client (the phone is sent as `+880…`). The backend ignores them today.
- **Passkey sign-in** is an extra compact link under the prompt. It is not in Figma but is kept because the starter's passkey backend exists.

## 8. Checks

```bash
pnpm types:check                # tsc
npx vp test run resources/js    # unit tests
pnpm check                      # vp lint + fmt (docs/*.md formatting is owned by their authors)
```
