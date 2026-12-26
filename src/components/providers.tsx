"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import type { LanguageCode } from "@/types";
import { DEFAULT_LANGUAGE_CODE } from "@/constants";
import { MESSAGES, type UiMessages } from "@/lib/i18n/messages";

interface LanguageContextValue {
  language: LanguageCode;
  setLanguage: (lang: LanguageCode, persist?: boolean) => void;
  t: UiMessages;
}

const LanguageContext = React.createContext<LanguageContextValue | null>(null);

export function useAppLanguage(): LanguageContextValue {
  const ctx = React.useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useAppLanguage must be used within Providers");
  }
  return ctx;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            gcTime: 5 * 60_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      })
  );

  const [language, setLanguageState] = React.useState<LanguageCode>(
    DEFAULT_LANGUAGE_CODE
  );

  const setLanguage = React.useCallback((next: LanguageCode, persist = true) => {
    setLanguageState(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("sunodocs_lang", next);
      } catch {
        // ignore storage restrictions
      }
      if (persist) {
        // Best-effort sync to profile (ignored silently on public unauthenticated pages)
        fetch("/api/user/me", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ preferredLanguage: next }),
        }).catch(() => {});
      }
    }
  }, []);

  const value = React.useMemo(
    () => ({ language, setLanguage, t: MESSAGES[language] }),
    [language, setLanguage]
  );

  return (
    <QueryClientProvider client={queryClient}>
      <LanguageContext.Provider value={value}>
        {children}
        <Toaster
          position="bottom-right"
          toastOptions={{
            style: {
              background: "#FFFFFF",
              color: "#17243A",
              border: "1px solid #E5EAF2",
              boxShadow: "0 8px 24px rgba(23, 36, 58, 0.08)",
              borderRadius: "12px",
              fontSize: "14px",
            },
          }}
        />
      </LanguageContext.Provider>
    </QueryClientProvider>
  );
}
