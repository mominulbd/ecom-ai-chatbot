import * as React from "react";
import { cn } from "@/lib/utils";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  elevation?: "flat" | "raised";
  /** Hover lift for clickable cards. */
  interactive?: boolean;
  /** Subtle tinted surface for hero/insight cards. */
  tint?: "none" | "brand" | "ai";
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(function Card(
  { className, elevation = "raised", interactive, tint = "none", ...props },
  ref,
) {
  return (
    <div
      ref={ref}
      className={cn(
        "relative rounded-xl border border-line bg-surface text-fg",
        elevation === "raised" && "shadow-xs",
        interactive && "transition-[box-shadow,border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-line-hover hover:shadow-md",
        tint === "brand" && "border-brand/15 bg-[linear-gradient(135deg,var(--brand-primary-subtle),var(--bg-surface)_60%)]",
        tint === "ai" && "border-ai/15 bg-[linear-gradient(135deg,var(--brand-accent-subtle),var(--bg-surface)_60%)]",
        className,
      )}
      {...props}
    />
  );
});

export function CardHeader({
  className,
  title,
  description,
  actions,
  icon,
  children,
  ...props
}: Omit<React.HTMLAttributes<HTMLDivElement>, "title"> & {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className={cn("flex items-start gap-3 px-5 pt-5 pb-3", className)} {...props}>
      {icon ? (
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand-text [&_svg]:size-[18px]">{icon}</div>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {title ? <CardTitle>{title}</CardTitle> : null}
        {description ? <CardDescription>{description}</CardDescription> : null}
        {children}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn("text-base font-semibold text-fg", className)} {...props} />;
}

export function CardDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-13 text-fg-secondary", className)} {...props} />;
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 pb-5", className)} {...props} />;
}

export function CardFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex items-center justify-end gap-2 rounded-b-xl border-t border-line bg-subtle px-5 py-3", className)}
      {...props}
    />
  );
}
