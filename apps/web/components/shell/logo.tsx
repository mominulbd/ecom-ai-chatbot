import { cn } from "@/lib/utils";

/** Ecom AI Chat mark: chat bubble with a spark — indigo, with a violet AI accent. */
export function LogoMark({ className, size = 32 }: { className?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden className={cn("shrink-0", className)}>
      <rect width="32" height="32" rx="9" fill="url(#ecom-logo-bg)" />
      <path
        d="M9 11.5A3.5 3.5 0 0 1 12.5 8h7A3.5 3.5 0 0 1 23 11.5v5a3.5 3.5 0 0 1-3.5 3.5H15l-4.2 3.2a.5.5 0 0 1-.8-.4V20.6A3.5 3.5 0 0 1 9 17.5v-6Z"
        fill="#fff"
      />
      <path d="M16 10.8l.9 2.2 2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9.9-2.2Z" fill="#7c3aed" />
      <defs>
        <linearGradient id="ecom-logo-bg" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6366f1" />
          <stop offset="1" stopColor="#4338ca" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function Logo({ className, onDark, compact }: { className?: string; onDark?: boolean; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {compact ? null : (
        <span className={cn("text-[15px] font-semibold tracking-tight", onDark ? "text-white" : "text-fg")}>
          Ecom <span className={onDark ? "text-indigo-300" : "text-brand-text"}>AI</span> Chat
        </span>
      )}
    </span>
  );
}
