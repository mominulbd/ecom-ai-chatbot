# apps/web — developer guide

Next.js 16 (App Router, Turbopack, `output: "standalone"`), React 19, Tailwind v4, next-intl 4, React Query 5,
Better Auth client, Centrifuge realtime. Bangla is the default UI language.

```bash
pnpm --filter @ecom/web dev          # http://localhost:3000 (proxies /api/v1 + /api/auth to API_INTERNAL_URL)
pnpm --filter @ecom/web exec tsc --noEmit
pnpm --filter @ecom/web build        # .next/standalone for the Docker image
```

## Environment

| Variable | Where | Default | Purpose |
| --- | --- | --- | --- |
| `API_INTERNAL_URL` | server | `http://localhost:4000` | apps/api base URL reachable from the Next server (Docker: `http://api:4000`). Used for SSR calls and the dev rewrites. |
| `AUTH_COOKIE_PREFIX` | server | `ecom` | Must match the API's Better Auth `advanced.cookiePrefix`. Used by `proxy.ts`. |
| `APP_ENV` | server | `NODE_ENV` | Shown as the environment badge in the admin console. |
| `APP_VERSION` | server | `dev` | Reported by `GET /api/health`. |
| `NEXT_PUBLIC_APP_URL` | build | `http://localhost:3000` | Canonical public URL (metadata, absolute links). |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | build | `support@ecomaichat.com` | Support address in footer / error states. |
| `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED` | build | `true` | Hides the Google button when `false`. |

In production the browser talks to one origin: the reverse proxy sends `/api/v1/*` and `/api/auth/*` to apps/api and
everything else (including `/api/health`) to apps/web. The Next rewrites are only a dev convenience.

## Route groups and folder ownership

| Folder | Layout | Owner |
| --- | --- | --- |
| `app/(public)` | Marketing header/footer. `/` landing, `/privacy`, `/terms`, `/data-deletion` | web foundation (landing); legal pages: legal/compliance |
| `app/(auth)` | Split brand panel. `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`, `/invite/[id]` | web foundation |
| `app/(onboarding)/onboarding` | Focused wizard, no sidebar | web foundation |
| `app/(app)` | Merchant shell (always-dark sidebar, top bar, realtime). Requires session + workspace | shell: web foundation; each page folder: its feature owner |
| `app/(app)/home` | Home dashboard | web foundation |
| `app/(app)/ai/{persona,knowledge,test-lab,playbooks}` | | AI feature |
| `app/(app)/products`, `orders` | `components/commerce` | commerce feature |
| `app/(app)/inbox`, `comments`, `customers` | `components/inbox` (customers UI in `components/inbox/customers`, strings under `inbox.customers`) | inbox feature |
| `app/(app)/channels` | | channels feature |
| `app/(app)/team`, `settings`, `tutorials` | | workspace/settings feature |
| `app/(admin)/admin` | English-only admin console, platform role required | shell + overview: web foundation; sub-pages: admin feature |

Placeholder pages contain only `<PageHeader>` and a comment naming the owner; the owner replaces the file entirely.
Put feature components under `components/<feature>/` (e.g. `components/inbox/`), not in `components/ui`.

## Adding a page

```tsx
// app/(app)/orders/page.tsx
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageContainer } from "@/components/shell/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { OrdersTable } from "@/components/orders/orders-table"; // "use client"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("orders");
  return { title: t("title") };
}

export default async function OrdersPage() {
  const t = await getTranslations("orders");
  return (
    <PageContainer>
      <PageHeader title={t("title")} description={t("description")} />
      <OrdersTable />
    </PageContainer>
  );
}
```

- Auth: `proxy.ts` redirects requests without a session cookie to `/login?next=…` (fast path). The `(app)`,
  `(onboarding)` and `(admin)` layouts validate the session with `GET /api/v1/me`. Pages under `(app)` can assume a
  signed-in user with a workspace; use `useSession()` for `me`, `workspace`, `role`, `can("owner","admin")`.
- New top-level protected path? Add its prefix to `PROTECTED_PREFIXES` in `proxy.ts` and an entry in
  `components/shell/nav-config.ts`.
- Every page needs loading, empty and error states (`Skeleton*`, `EmptyState`, `ErrorState`).
- Server Components must not call functions or read constants exported from a `"use client"` module (they become
  client references). Shared constants live in `lib/constants.ts` / `lib/theme.ts`; use
  `@/components/ui/button-variants` to style a server-rendered `<Link>` as a button.

## Calling the API

All endpoints come from the typed map in `@ecom/contracts` (`endpoints`). Params, query and body are validated with the
endpoint's zod schemas before the request and the response is parsed on return. The `x-workspace-id` header is added
automatically for `access: "workspace"` endpoints.

```tsx
"use client";
import { useApiQuery, useApiMutation, useInvalidate } from "@/lib/query";

const orders = useApiQuery("listOrders", { query: { status: "pending", limit: 25 } });
const update = useApiMutation("updateOrderStatus", {
  onSuccess: () => invalidate("listOrders"),
});
await update.mutateAsync({ params: { orderId }, body: { status: "confirmed" } });
```

- Query keys are `[endpointKey, workspaceId, params, query]`, so caches never leak across workspaces; switching
  workspace clears them.
- Errors are `ApiError` (`lib/api-error.ts`) with `code`, `kind`, `fields`. Show them with
  `useErrorMessage()(error)` / `<ErrorState error={…} />` — messages come from `common.errorCodes.<CODE>`.
- A 401 anywhere redirects to `/login?next=…`.
- Server Components: `serverApi.call("getWorkspace")` / `getMe()` from `lib/api-server.ts` (forwards cookies).
- Realtime: `useRealtimeChannel(RT_CHANNELS.inbox(workspaceId), InboxEvent, onEvent, { onResync })` from
  `lib/realtime.tsx`. The shell's `RealtimeBridge` already invalidates conversation counts/lists on inbox events.

## UI kit (`components/ui`)

Import from `@/components/ui/<name>` (or the `@/components/ui` barrel in client code).

Button, IconButton, Input/PasswordInput, Textarea, Select, Checkbox, Switch, Field/Label, Badge, Avatar/AvatarGroup,
Card (+Header/Content/Footer), Dialog, Sheet/Drawer, DropdownMenu, Popover, Tabs, Tooltip, Table, Skeleton
(+SkeletonText/SkeletonListItem/PageSkeleton), EmptyState, ErrorState, Toast (`toast.success/error`), Kbd,
ChannelIcon, StatTile, PageHeader, SearchInput, Pagination/CursorPagination, Stepper, FileDrop, CountdownBadge,
Alert, Progress, Separator, ScrollArea, SegmentedControl, Spinner.

Design rules (see `docs/design`):

- Colors only through semantic tokens (`bg-surface`, `text-fg-secondary`, `border-line`, `bg-brand`, `text-ai-text`,
  `bg-danger-subtle`, `text-ch-whatsapp` …) defined in `app/globals.css`. Light/dark is `[data-theme]` on `<html>`.
- Indigo = brand/primary actions. Violet (`ai` tokens, `variant="ai"`) is only for AI features. Red/green only for
  semantic status, never decoration.
- The app sidebar is always dark (`data-theme="dark"` on the sidebar).
- Use logical spacing (`ps-`, `me-`, `start-`), `text-13`/`text-11` for dense UI, `.tabular` for numbers.

## i18n

- Locales: `bn` (default) and `en`, chosen by the `NEXT_LOCALE` cookie (no URL prefix). `useLocaleSwitcher()` changes
  it and also saves it to the user profile.
- Messages live in `messages/{bn,en}/<namespace>.json` and are merged per request (`i18n/messages.ts`); a key missing
  in one locale falls back to the other. Namespaces: `common, landing, auth, onboarding, home, inbox, comments, ai,
  knowledge, testlab, catalog, orders, channels, team, settings, tutorials, admin, legal`. Add a namespace to
  `i18n/config.ts` and create both JSON files.
- Each feature owns its namespace file(s); `common` holds shared nav/actions/errors/page titles.
- Always add both `bn` and `en` strings. Write natural Bangla (not literal translation); keep product terms people
  already use in Latin script (AI, Messenger, WhatsApp, COD).
- Numbers, money and dates go through `useFormat()` (client) or `lib/format.ts` (server):
  `fmt.number`, `fmt.bdt(minor)` (money is integer poisha), `fmt.percent`, `fmt.time` ("৩:১২ PM"), `fmt.date`,
  `fmt.relative`, `fmt.duration`, `fmt.digits`. Digits follow the UI language; technical IDs, phone numbers,
  order numbers and codes stay Latin (`font-mono`).
- The admin console is English-only: use `getTranslations({ locale: "en", namespace })`.

## Theming

`ecom_theme` cookie (`light | dark | system`) — `useTheme()` / `<ThemeToggle />`. A `<head>` script resolves `system`
before first paint.
