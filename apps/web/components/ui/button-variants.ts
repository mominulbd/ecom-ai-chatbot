import { cva, type VariantProps } from "class-variance-authority";

/**
 * Button class recipe. Kept in a module without "use client" so Server Components can style links as buttons:
 *   <Link className={buttonVariants({ size: "sm" })} />
 */
export const buttonVariants = cva(
  [
    "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap font-medium",
    "transition-[background-color,border-color,color,box-shadow,transform] duration-150",
    "focus-visible:outline-none focus-visible:shadow-focus active:translate-y-px",
    "disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        primary:
          "bg-brand text-fg-on-brand shadow-xs hover:bg-brand-hover active:bg-brand-pressed [box-shadow:inset_0_1px_0_rgb(255_255_255/0.12),var(--elevation-xs)]",
        secondary: "border border-line bg-surface text-fg shadow-xs hover:border-line-hover hover:bg-hover",
        ghost: "text-fg-secondary hover:bg-hover hover:text-fg",
        danger: "bg-danger text-white shadow-xs hover:bg-danger-hover focus-visible:shadow-focus-danger",
        "danger-ghost": "text-danger-text hover:bg-danger-subtle",
        ai: "bg-ai text-white shadow-xs hover:brightness-110",
        "ai-subtle": "bg-ai-subtle text-ai-text hover:brightness-95 dark:hover:brightness-125",
        "brand-subtle": "bg-brand-subtle text-brand-text hover:brightness-95 dark:hover:brightness-125",
        link: "h-auto px-0 text-fg-link underline-offset-4 hover:underline active:translate-y-0",
      },
      size: {
        xs: "h-7 rounded-sm px-2.5 text-xs [&_svg]:size-3.5",
        sm: "h-8 rounded-md px-3 text-13 [&_svg]:size-4",
        md: "h-9 rounded-md px-3.5 text-sm [&_svg]:size-4",
        lg: "h-11 rounded-lg px-5 text-base [&_svg]:size-5",
      },
      block: { true: "w-full" },
    },
    compoundVariants: [{ variant: "link", className: "h-auto px-0" }],
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonVariantProps = VariantProps<typeof buttonVariants>;
