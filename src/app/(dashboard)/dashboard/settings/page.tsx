"use client";

import * as React from "react";
import { CheckCircle2, Globe2 } from "lucide-react";
import { toast } from "sonner";
import { SUPPORTED_LANGUAGES } from "@/constants";
import { useAppLanguage } from "@/components/providers";
import type { LanguageCode } from "@/types";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils/cn";

export default function SettingsPage() {
  const { language, setLanguage, t } = useAppLanguage();
  const [saving, setSaving] = React.useState(false);

  const handleSelectLanguage = async (code: LanguageCode) => {
    if (saving || code === language) return;
    const previous = language;
    setLanguage(code, false);
    setSaving(true);
    try {
      const response = await fetch("/api/user/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferredLanguage: code }),
      });
      if (!response.ok) {
        setLanguage(previous);
        toast.error("Could not save language preference.");
        return;
      }
      toast.success("Preferred learning language saved.");
    } catch {
      setLanguage(previous);
      toast.error("Network error while saving preference.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {t.settings.title}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {t.settings.subtitle}
        </p>
      </div>

      {/* Language Preferences */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-primary" />
            <CardTitle>{t.settings.langCardTitle}</CardTitle>
          </div>
          <CardDescription>
            {t.settings.langCardDesc}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const active = lang.code === language;
            return (
              <button
                key={lang.code}
                type="button"
                disabled={saving}
                onClick={() => handleSelectLanguage(lang.code)}
                className={cn(
                  "rounded-2xl border p-4 text-left transition-all cursor-pointer disabled:opacity-70",
                  active
                    ? "border-primary bg-primary-soft/55 shadow-subtle"
                    : "border-border bg-background hover:border-border-strong"
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-lg font-semibold text-foreground">
                    {lang.nativeLabel}
                  </span>
                  {active && (
                    <CheckCircle2 className="h-4 w-4 text-primary" />
                  )}
                </div>
                <div className="mt-0.5 text-xs font-medium text-muted">
                  {lang.label} · {lang.code}
                </div>
                <p className="mt-2 text-xs text-muted leading-relaxed">
                  {lang.description}
                </p>
              </button>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
