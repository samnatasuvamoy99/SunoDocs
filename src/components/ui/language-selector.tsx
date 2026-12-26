"use client";

import { Check, ChevronDown, Globe } from "lucide-react";
import { SUPPORTED_LANGUAGES } from "@/constants";
import { useAppLanguage } from "@/components/providers";
import { Dropdown } from "./dropdown";
import { cn } from "@/lib/utils/cn";

interface LanguageSelectorProps {
  compact?: boolean;
  className?: string;
}

export function LanguageSelector({
  compact = false,
  className,
}: LanguageSelectorProps) {
  const { language, setLanguage, t } = useAppLanguage();
  const current =
    SUPPORTED_LANGUAGES.find((l) => l.code === language) ??
    SUPPORTED_LANGUAGES[0];

  return (
    <Dropdown
      align="right"
      trigger={
        <button
          type="button"
          aria-label="Select learning language"
          className={cn(
            "inline-flex h-9 items-center gap-1 sm:gap-1.5 rounded-xl border border-border bg-surface px-2 sm:px-3 text-xs sm:text-sm font-medium text-foreground transition-colors hover:bg-surface-muted hover:border-border-strong cursor-pointer",
            className
          )}
        >
          <Globe className="h-4 w-4 text-primary shrink-0" />
          <span>{compact ? current.shortLabel : current.nativeLabel}</span>
          <ChevronDown className="hidden sm:block h-3.5 w-3.5 text-muted" />
        </button>
      }
    >
      <div className="px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">
        {t.nav.languageMenuTitle}
      </div>
      {SUPPORTED_LANGUAGES.map((lang) => {
        const active = lang.code === language;
        return (
          <button
            key={lang.code}
            type="button"
            onClick={() => setLanguage(lang.code)}
            className={cn(
              "flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left text-sm transition-colors cursor-pointer",
              active
                ? "bg-primary-soft text-primary font-medium"
                : "text-foreground hover:bg-surface-muted"
            )}
          >
            <div>
              <div className="leading-snug">
                {lang.nativeLabel}{" "}
                <span className="text-xs font-normal text-muted">
                  ({lang.label})
                </span>
              </div>
              <div className="text-[11px] font-normal text-muted">
                {lang.description}
              </div>
            </div>
            {active && <Check className="h-4 w-4 shrink-0 text-primary" />}
          </button>
        );
      })}
    </Dropdown>
  );
}
