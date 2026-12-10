"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

/** Side drawer built on Radix Dialog (focus trap, Esc to close, scroll lock). */
export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

const sideClasses = {
  right: "inset-y-0 end-0 h-full w-full border-s data-[state=open]:animate-slide-in-right",
  left: "inset-y-0 start-0 h-full w-full border-e data-[state=open]:animate-slide-in-left",
  bottom: "inset-x-0 bottom-0 max-h-[90dvh] w-full rounded-t-2xl border-t data-[state=open]:animate-slide-up",
} as const;

const widths = { sm: "sm:max-w-sm", md: "sm:max-w-md", lg: "sm:max-w-xl", xl: "sm:max-w-3xl" } as const;

export interface SheetContentProps extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  side?: keyof typeof sideClasses;
  width?: keyof typeof widths;
  closeLabel?: string;
  hideClose?: boolean;
  /** Force a theme inside the sheet (e.g. "dark" for the mobile app sidebar). */
  theme?: "light" | "dark";
}

export const SheetContent = React.forwardRef<React.ComponentRef<typeof DialogPrimitive.Content>, SheetContentProps>(
  function SheetContent({ className, children, side = "right", width = "md", closeLabel = "Close", hideClose, theme, ...props }, ref) {
    return (
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
        <DialogPrimitive.Content
          ref={ref}
          data-theme={theme}
          className={cn(
            "fixed z-50 flex flex-col border-line bg-surface-raised text-fg shadow-lg focus-visible:outline-none",
            sideClasses[side],
            side !== "bottom" && widths[width],
            className,
          )}
          {...props}
        >
          {children}
          {hideClose ? null : (
            <DialogPrimitive.Close
              aria-label={closeLabel}
              className="absolute end-3 top-3.5 rounded-md p-1.5 text-fg-tertiary hover:bg-hover hover:text-fg focus-visible:shadow-focus focus-visible:outline-none"
            >
              <X className="size-4" />
            </DialogPrimitive.Close>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    );
  },
);

export function SheetHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-1 border-b border-line px-5 py-4 pe-12", className)} {...props} />;
}

export function SheetBody({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("min-h-0 flex-1 overflow-y-auto px-5 py-4", className)} {...props} />;
}

export function SheetFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex items-center justify-end gap-2 border-t border-line bg-subtle px-5 py-3", className)} {...props} />;
}

export const SheetTitle = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(function SheetTitle({ className, ...props }, ref) {
  return <DialogPrimitive.Title ref={ref} className={cn("text-base font-semibold", className)} {...props} />;
});

export const SheetDescription = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(function SheetDescription({ className, ...props }, ref) {
  return <DialogPrimitive.Description ref={ref} className={cn("text-13 text-fg-secondary", className)} {...props} />;
});

/** Alias: the design system calls this component "Drawer". */
export { Sheet as Drawer, SheetContent as DrawerContent, SheetHeader as DrawerHeader, SheetBody as DrawerBody, SheetFooter as DrawerFooter, SheetTitle as DrawerTitle };
