"use client";

import * as TabsPrimitive from "@radix-ui/react-tabs";
import * as React from "react";
import { cn } from "@/lib/utils";

type TabsStyle = "underline" | "pill" | "contained";
const TabsStyleContext = React.createContext<TabsStyle>("underline");

export function Tabs({
  variant = "underline",
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof TabsPrimitive.Root> & { variant?: TabsStyle }) {
  return (
    <TabsStyleContext.Provider value={variant}>
      <TabsPrimitive.Root className={cn("flex flex-col gap-4", className)} {...props} />
    </TabsStyleContext.Provider>
  );
}

export const TabsList = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(function TabsList({ className, ...props }, ref) {
  const variant = React.useContext(TabsStyleContext);
  return (
    <TabsPrimitive.List
      ref={ref}
      className={cn(
        "scrollbar-none flex items-center overflow-x-auto",
        variant === "underline" && "gap-5 border-b border-line",
        variant === "pill" && "gap-1",
        variant === "contained" && "w-fit gap-1 rounded-lg border border-line bg-muted p-1",
        className,
      )}
      {...props}
    />
  );
});

export const TabsTrigger = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger> & { icon?: React.ReactNode; count?: React.ReactNode }
>(function TabsTrigger({ className, icon, count, children, ...props }, ref) {
  const variant = React.useContext(TabsStyleContext);
  return (
    <TabsPrimitive.Trigger
      ref={ref}
      className={cn(
        "group inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-sm font-medium text-fg-secondary transition-colors",
        "hover:text-fg focus-visible:shadow-focus focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4",
        variant === "underline" &&
          "relative -mb-px h-10 border-b-2 border-transparent px-0.5 data-[state=active]:border-brand data-[state=active]:text-fg",
        variant === "pill" && "h-8 rounded-full px-3 hover:bg-hover data-[state=active]:bg-brand-subtle data-[state=active]:text-brand-text",
        variant === "contained" &&
          "h-8 rounded-md px-3 data-[state=active]:bg-surface data-[state=active]:text-fg data-[state=active]:shadow-sm",
        className,
      )}
      {...props}
    >
      {icon}
      {children}
      {count !== undefined && count !== null ? (
        <span className="rounded-full bg-muted px-1.5 text-11 font-semibold text-fg-secondary tabular group-data-[state=active]:bg-brand-subtle group-data-[state=active]:text-brand-text">
          {count}
        </span>
      ) : null}
    </TabsPrimitive.Trigger>
  );
});

export const TabsContent = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(function TabsContent({ className, ...props }, ref) {
  return <TabsPrimitive.Content ref={ref} className={cn("focus-visible:outline-none data-[state=active]:animate-fade-in", className)} {...props} />;
});
