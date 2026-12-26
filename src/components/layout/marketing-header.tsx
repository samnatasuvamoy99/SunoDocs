"use client";

import * as React from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";
import { cn } from "@/lib/utils/cn";

const NAV_LINKS = [
  { href: "/#features", label: "Features" },
  { href: "/#how-it-works", label: "How It Works" },
  { href: "/#languages", label: "Languages" },
  { href: "/#workflow", label: "Workflow" },
  { href: "/#faqs", label: "FAQs" },
];

export function MarketingHeader() {
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-surface/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <BrandLogo href="/" />

        <div className="hidden md:flex items-center gap-7">
          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-6"
          >
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-sm font-medium text-foreground/80 transition-colors hover:text-primary"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <Link
            href="/login"
            className={cn(
              "inline-flex h-10 items-center justify-center rounded-xl bg-orange px-5 text-sm font-semibold text-white transition-all",
              "shadow-[0_6px_18px_rgba(233,134,74,0.28)] hover:bg-orange-hover hover:shadow-[0_8px_22px_rgba(233,134,74,0.34)] active:scale-[0.98]"
            )}
          >
            Log in
          </Link>
        </div>

        <button
          type="button"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          onClick={() => setMobileOpen((o) => !o)}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface text-foreground md:hidden cursor-pointer"
        >
          {mobileOpen ? (
            <X className="h-4 w-4" />
          ) : (
            <Menu className="h-4 w-4" />
          )}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-border bg-surface px-4 py-4 md:hidden">
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3.5 py-2.5 text-sm font-medium text-foreground hover:bg-surface-muted"
              >
                {link.label}
              </Link>
            ))}
          </div>
          <div className="mt-4 flex flex-col gap-2 border-t border-border pt-4">
            <Link
              href="/login"
              onClick={() => setMobileOpen(false)}
              className="inline-flex h-10 items-center justify-center rounded-xl bg-orange text-sm font-semibold text-white hover:bg-orange-hover"
            >
              Log in
            </Link>
            <Link
              href="/register"
              onClick={() => setMobileOpen(false)}
              className="inline-flex h-10 items-center justify-center rounded-xl border border-border bg-surface text-sm font-semibold text-foreground hover:border-primary/40"
            >
              Start Learning
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
