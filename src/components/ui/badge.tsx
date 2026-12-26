import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils/cn";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap transition-colors",
  {
    variants: {
      variant: {
        neutral: "bg-surface-muted text-muted border border-border",
        violet: "bg-primary-soft text-primary",
        peach: "bg-peach text-[#b85823]",
        success: "bg-success text-success-foreground",
        error: "bg-error text-error-foreground",
        warning: "bg-warning text-warning-foreground",
        outline: "border border-border text-foreground bg-surface",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
