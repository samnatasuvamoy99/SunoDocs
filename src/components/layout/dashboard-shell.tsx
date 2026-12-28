"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BrainCircuit,
  Bell,
  Bookmark,
  BookOpen,
  ClipboardList,
  Globe2,
  Headphones,
  HelpCircle,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/ui/brand-logo";
import { LanguageSelector } from "@/components/ui/language-selector";
import { Dropdown } from "@/components/ui/dropdown";
import { Tooltip } from "@/components/ui/tooltip";
import { useAppLanguage } from "@/components/providers";
import { signOut } from "@/lib/auth/auth-client";
import type { LanguageCode } from "@/types";
import { cn } from "@/lib/utils/cn";

export interface ShellUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  languageCode: LanguageCode;
}

interface NavItem {
  labelKey:
    | "dashboard"
    | "library"
    | "reader"
    | "audio"
    | "quizFlashcards"
    | "mockExam"
    | "webResearch"
    | "voice"
    | "aiChat"
    | "bookmarks"
    | "analytics"
    | "adaptiveLearning"
    | "settings";
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  matchPrefix?: string;
  warmActive?: boolean;
}

const SIDEBAR_ITEMS: NavItem[] = [
  { labelKey: "dashboard", href: "/dashboard", icon: LayoutDashboard },
  { labelKey: "adaptiveLearning", href: "/dashboard/adaptive-learning", icon: BrainCircuit, matchPrefix: "/dashboard/adaptive-learning" },
  {
    labelKey: "library",
    href: "/dashboard/library",
    icon: Library,
    matchPrefix: "/dashboard/library",
    warmActive: true,
  },
  {
    labelKey: "reader",
    href: "/dashboard/reader/workspace",
    icon: BookOpen,
    matchPrefix: "/dashboard/reader",
    warmActive: true,
  },
  {
    labelKey: "audio",
    href: "/dashboard/audio",
    icon: Headphones,
    matchPrefix: "/dashboard/audio",
    warmActive: true,
  },
  {
    labelKey: "quizFlashcards",
    href: "/dashboard/quizzes",
    icon: HelpCircle,
    matchPrefix: "/dashboard/quizzes",
  },
  {
    labelKey: "mockExam",
    href: "/dashboard/exams",
    icon: ClipboardList,
    matchPrefix: "/dashboard/exams",
  },
  {
    labelKey: "webResearch",
    href: "/dashboard/research",
    icon: Globe2,
    matchPrefix: "/dashboard/research",
  },
  {
    labelKey: "voice",
    href: "/dashboard/voice",
    icon: Mic,
    matchPrefix: "/dashboard/voice",
  },
  {
    labelKey: "aiChat",
    href: "/dashboard/chat",
    icon: Sparkles,
    matchPrefix: "/dashboard/chat",
  },
  {
    labelKey: "bookmarks",
    href: "/dashboard/bookmarks",
    icon: Bookmark,
    matchPrefix: "/dashboard/bookmarks",
  },
  {
    labelKey: "analytics",
    href: "/dashboard/analytics",
    icon: BarChart3,
    matchPrefix: "/dashboard/analytics",
  },
  {
    labelKey: "settings",
    href: "/dashboard/settings",
    icon: Settings,
    matchPrefix: "/dashboard/settings",
  },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function DashboardShell({
  user,
  children,
}: {
  user: ShellUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { setLanguage, t } = useAppLanguage();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [signingOut, setSigningOut] = React.useState(false);
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  const syncedRef = React.useRef(false);
  React.useEffect(() => {
    if (!syncedRef.current) {
      syncedRef.current = true;
      setLanguage(user.languageCode, false);
    }
  }, [user.languageCode, setLanguage]);

  // Cmd/Ctrl+K shortcut focuses global search
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    router.push(
      q ? `/dashboard/library?search=${encodeURIComponent(q)}` : "/dashboard/library"
    );
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const result = await signOut();
      if (result.error) throw new Error(result.error.message || "Could not sign out. Please try again.");
      toast.success("Signed out safely.");
      window.location.replace("/login");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not sign out. Please try again.");
      setSigningOut(false);
    }
  };

  const isNavActive = (item: NavItem) => {
    if (item.href === "/dashboard") return pathname === "/dashboard";
    if (item.matchPrefix === "/dashboard/quizzes") {
      return (
        pathname.startsWith("/dashboard/quizzes") ||
        pathname.startsWith("/dashboard/flashcards")
      );
    }
    return item.matchPrefix ? pathname.startsWith(item.matchPrefix) : false;
  };

  const initials = getInitials(user.name);

  const renderNavLinks = (isCollapsed: boolean, closeDrawer?: () => void) => (
    <nav
      aria-label="Dashboard navigation"
      className="flex-1 space-y-1 px-3 py-3 overflow-y-auto"
    >
      {SIDEBAR_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = isNavActive(item);
        const label = t.nav[item.labelKey];
        const link = (
          <Link
            key={item.href}
            href={item.href}
            onClick={closeDrawer}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all",
              active
                ? item.warmActive
                  ? "bg-peach text-[#c46026] font-semibold"
                  : "bg-primary text-white shadow-subtle font-semibold"
                : "text-muted hover:bg-surface-muted hover:text-foreground",
              isCollapsed && "justify-center px-2"
            )}
          >
            <Icon className="h-[17px] w-[17px] shrink-0" />
            {!isCollapsed && <span className="truncate">{label}</span>}
          </Link>
        );

        if (isCollapsed) {
          return (
            <Tooltip key={item.href} content={label} side="right">
              {link}
            </Tooltip>
          );
        }
        return link;
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen w-full max-w-full overflow-x-clip bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex flex-col shrink-0 border-r border-border bg-surface transition-[width] duration-200 sticky top-0 h-screen",
          collapsed ? "w-[74px]" : "w-[236px]"
        )}
      >
        <div
          className={cn(
            "flex h-16 items-center px-4",
            collapsed ? "justify-center px-2" : "justify-between"
          )}
        >
          <BrandLogo href="/dashboard" collapsed={collapsed} />
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:bg-surface-muted hover:text-foreground transition-colors cursor-pointer"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        {renderNavLinks(collapsed)}

        {/* User profile row at bottom (matching reference layout) */}
        <div className="border-t border-border p-3">
          {collapsed ? (
            <Tooltip content="Expand sidebar" side="right">
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                aria-label="Expand sidebar"
                className="flex h-10 w-full items-center justify-center rounded-xl text-muted hover:bg-surface-muted hover:text-foreground transition-colors cursor-pointer"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            </Tooltip>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-xl px-2 py-1.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary">
                  {initials}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-foreground">
                    {user.name}
                  </p>
                  <p className="truncate text-[11px] text-muted">{t.nav.studentRole}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={signingOut}
                onClick={handleSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-error/60 hover:text-error-foreground transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-[#17243a]/30 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 flex w-[264px] flex-col bg-surface shadow-card">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <BrandLogo href="/dashboard" />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface-muted cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderNavLinks(false, () => setMobileOpen(false))}
            <div className="border-t border-border p-3">
              <button
                type="button"
                disabled={signingOut}
                onClick={handleSignOut}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-error-foreground hover:bg-error/60 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex w-full min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 w-full min-w-0 items-center justify-between gap-2 border-b border-border/80 bg-background/90 px-3 backdrop-blur-md sm:gap-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-foreground hover:bg-surface-muted lg:hidden cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>

            <form
              onSubmit={handleGlobalSearchSubmit}
              className="relative min-w-0 flex-1 max-w-xl"
            >
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted sm:left-3.5"
              />
              <input
                ref={searchInputRef}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.nav.searchPlaceholder}
                aria-label="Global document search"
                className="flex h-10 w-full min-w-0 rounded-full border border-border bg-surface pl-9 pr-3 text-sm text-foreground placeholder:text-muted/80 shadow-subtle transition-colors hover:border-border-strong focus-visible:border-primary sm:pl-10 sm:pr-14"
              />
              <kbd className="pointer-events-none hidden sm:inline-flex items-center rounded-md border border-border bg-background px-1.5 py-0.5 text-[10px] font-medium text-muted absolute right-3 top-1/2 -translate-y-1/2">
                ⌘K
              </kbd>
            </form>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            <LanguageSelector compact />

            <Dropdown
              align="right"
              className="hidden sm:block"
              trigger={
                <button
                  type="button"
                  aria-label="Notifications"
                  className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface text-foreground hover:bg-surface-muted transition-colors cursor-pointer"
                >
                  <Bell className="h-4 w-4" />
                </button>
              }
            >
              <div className="px-3 py-2 text-xs font-semibold text-foreground border-b border-border">
                {t.nav.notifications}
              </div>
              <div className="px-3 py-6 text-center text-xs text-muted">
                {t.nav.notificationsEmpty}
              </div>
            </Dropdown>

            <Dropdown
              align="right"
              trigger={
                <button
                  type="button"
                  aria-label="User menu"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-xs font-bold text-white shadow-subtle hover:bg-primary-hover transition-colors cursor-pointer"
                >
                  {initials}
                </button>
              }
            >
              <div className="px-3 py-2 border-b border-border">
                <p className="truncate text-xs font-semibold text-foreground">
                  {user.name}
                </p>
                <p className="truncate text-[11px] text-muted">{user.email}</p>
              </div>
              <Link
                href="/dashboard/settings"
                className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-foreground hover:bg-surface-muted"
              >
                <Settings className="h-4 w-4 text-muted" />
                {t.nav.settings}
              </Link>
              <button
                type="button"
                disabled={signingOut}
                onClick={handleSignOut}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-error-foreground hover:bg-error/50 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                {signingOut ? "Signing out…" : t.nav.signOut}
              </button>
            </Dropdown>
          </div>
        </header>

        <main className="w-full min-w-0 flex-1 px-3 py-4 pb-[calc(4.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-5 lg:px-8 lg:pb-6">
          {children}
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Mobile quick navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          <div className="grid h-16 grid-cols-5 items-center px-1">
            {(
              [
                { label: t.nav.dashboard, href: "/dashboard", icon: LayoutDashboard, active: pathname === "/dashboard" },
                { label: t.nav.library, href: "/dashboard/library", icon: Library, active: pathname.startsWith("/dashboard/library") },
                { label: t.nav.reader, href: "/dashboard/reader/workspace", icon: BookOpen, active: pathname.startsWith("/dashboard/reader") },
                { label: t.nav.mockExam, href: "/dashboard/exams", icon: ClipboardList, active: pathname.startsWith("/dashboard/exams") },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={cn(
                    "flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium transition-colors",
                    tab.active ? "text-primary font-semibold" : "text-muted hover:text-foreground"
                  )}
                >
                  <Icon className={cn("h-5 w-5", tab.active && "stroke-[2.25]")} />
                  <span className="max-w-[64px] truncate">{tab.label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open full navigation menu"
              className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium text-muted hover:text-foreground cursor-pointer"
            >
              <Menu className="h-5 w-5" />
              <span>More</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}
