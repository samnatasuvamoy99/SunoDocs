"use client";

import * as React from "react";
import { cn } from "@/lib/utils/cn";

interface TooltipProps {
  content: string;
  children: React.ReactNode;
  side?: "top" | "bottom" | "right";
  className?: string;
}

export function Tooltip({
  content,
  children,
  side = "top",
  className,
}: TooltipProps) {
  const positionClass =
    side === "bottom"
      ? "top-full left-1/2 -translate-x-1/2 mt-1.5"
      : side === "right"
        ? "left-full top-1/2 -translate-y-1/2 ml-2"
        : "bottom-full left-1/2 -translate-x-1/2 mb-1.5";

  return (
    <span className="group/tooltip relative inline-flex">
      {children}
      <span
        role="tooltip"
        className={cn(
          "pointer-events-none absolute z-50 whitespace-nowrap rounded-lg bg-foreground px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-subtle transition-opacity duration-150 group-hover/tooltip:opacity-100 group-focus-within/tooltip:opacity-100",
          positionClass,
          className
        )}
      >
        {content}
      </span>
    </span>
  );
}
