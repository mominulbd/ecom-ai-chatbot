import {
  BookOpen,
  Bot,
  Brain,
  FlaskConical,
  Home,
  Inbox,
  type LucideIcon,
  MessageSquareText,
  Package,
  Plug,
  Settings,
  ShoppingBag,
  Sparkles,
  UserRound,
  Users,
  Workflow,
} from "lucide-react";

/** Translation key under `common.nav`. */
export type NavLabelKey =
  | "home"
  | "inbox"
  | "comments"
  | "ai"
  | "aiPersona"
  | "aiKnowledge"
  | "aiTestLab"
  | "aiPlaybooks"
  | "products"
  | "orders"
  | "customers"
  | "channels"
  | "team"
  | "settings"
  | "tutorials";

export interface NavItem {
  key: NavLabelKey;
  href: string;
  icon: LucideIcon;
  /** Live counter source. */
  badge?: "inboxUnread" | "waitingOnHuman";
  /** AI features use the violet accent. */
  ai?: boolean;
  children?: NavItem[];
}

export interface NavSection {
  key: "main" | "ai" | "business";
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    key: "main",
    items: [
      { key: "home", href: "/home", icon: Home },
      { key: "inbox", href: "/inbox", icon: Inbox, badge: "inboxUnread" },
      { key: "comments", href: "/comments", icon: MessageSquareText },
    ],
  },
  {
    key: "ai",
    items: [
      {
        key: "ai",
        href: "/ai/persona",
        icon: Bot,
        ai: true,
        children: [
          { key: "aiPersona", href: "/ai/persona", icon: Sparkles, ai: true },
          { key: "aiKnowledge", href: "/ai/knowledge", icon: Brain, ai: true },
          { key: "aiTestLab", href: "/ai/test-lab", icon: FlaskConical, ai: true },
          { key: "aiPlaybooks", href: "/ai/playbooks", icon: Workflow, ai: true },
        ],
      },
    ],
  },
  {
    key: "business",
    items: [
      { key: "products", href: "/products", icon: Package },
      { key: "orders", href: "/orders", icon: ShoppingBag },
      { key: "customers", href: "/customers", icon: UserRound },
      { key: "channels", href: "/channels", icon: Plug },
      { key: "team", href: "/team", icon: Users },
      { key: "settings", href: "/settings", icon: Settings },
    ],
  },
];

export const NAV_FOOTER: NavItem[] = [{ key: "tutorials", href: "/tutorials", icon: BookOpen }];

/** Active when the path is the item or a child route of it. `/ai/*` activates the AI group. */
export function isActivePath(pathname: string, href: string): boolean {
  if (pathname === href) return true;
  return pathname.startsWith(`${href}/`);
}

export function isGroupActive(pathname: string, item: NavItem): boolean {
  if (item.children) return item.children.some((c) => isActivePath(pathname, c.href)) || pathname.startsWith("/ai");
  return isActivePath(pathname, item.href);
}
