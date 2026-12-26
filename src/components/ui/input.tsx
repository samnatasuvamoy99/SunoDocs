import * as React from "react";
import { cn } from "@/lib/utils/cn";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", hasError, ...props }, ref) => {
    return (
      <input
        type={type}
        ref={ref}
        className={cn(
          "flex h-10 w-full min-w-0 rounded-xl border bg-surface px-3.5 py-2 text-sm text-foreground placeholder:text-muted/75 transition-colors",
          "disabled:cursor-not-allowed disabled:opacity-50",
          hasError
            ? "border-[#e6a4a4] focus-visible:shadow-[0_0_0_3px_rgba(166,52,52,0.12)]"
            : "border-border hover:border-border-strong focus-visible:border-primary",
          className
        )}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & { hasError?: boolean }
>(({ className, hasError, ...props }, ref) => {
  return (
    <textarea
      ref={ref}
      className={cn(
        "flex min-h-[88px] w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted/75 transition-colors resize-y",
        "disabled:cursor-not-allowed disabled:opacity-50",
        hasError
          ? "border-[#e6a4a4] focus-visible:shadow-[0_0_0_3px_rgba(166,52,52,0.12)]"
          : "border-border hover:border-border-strong focus-visible:border-primary",
        className
      )}
      {...props}
    />
  );
});
Textarea.displayName = "Textarea";
