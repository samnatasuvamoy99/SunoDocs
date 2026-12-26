import Link from "next/link";
import { BrandLogo } from "@/components/ui/brand-logo";
import { APP_TAGLINE } from "@/constants";

const SOCIAL_LINKS = {
  twitter: "https://x.com/SuvamoyBuilds",
  github: "https://github.com/samnatasuvamoy99",
} as const;

export function MarketingFooter() {
  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-12">
          {/* Brand summary */}
          <div className="md:col-span-4">
            <BrandLogo href="/" />
            <p className="mt-3.5 max-w-xs text-sm leading-relaxed text-muted">
              {APP_TAGLINE} Turn textbooks, lecture notes, and PDFs into cited
              explanations, audio lessons, quizzes, and flashcards.
            </p>
          </div>

          {/* Columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4 md:col-span-8">
            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-foreground">
                Study Tools
              </h3>
              <ul className="mt-3.5 space-y-2.5 text-sm text-muted">
                <li>
                  <Link href="/dashboard/library" className="hover:text-foreground">
                    PDF Library
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard/chat" className="hover:text-foreground">
                    AI Study Chat
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard/audio" className="hover:text-foreground">
                    Audio Learning
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard/voice" className="hover:text-foreground">
                    Voice Questions
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard/quizzes" className="hover:text-foreground">
                    Quizzes &amp; Flashcards
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard/exams" className="hover:text-foreground">
                    AI Mock Exam &amp; Viva
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard/research" className="hover:text-foreground">
                    Web Research
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard/analytics" className="hover:text-foreground">
                    360° Analytics
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-foreground">
                Languages
              </h3>
              <ul className="mt-3.5 space-y-2.5 text-sm text-muted">
                <li>
                  <Link href="/#languages" className="hover:text-foreground">
                    English (en-IN)
                  </Link>
                </li>
                <li>
                  <Link href="/#languages" className="hover:text-foreground">
                    বাংলা (bn-IN)
                  </Link>
                </li>
                <li>
                  <Link href="/#languages" className="hover:text-foreground">
                    हिन्दी (hi-IN)
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-foreground">
                Product
              </h3>
              <ul className="mt-3.5 space-y-2.5 text-sm text-muted">
                <li>
                  <Link href="/#features" className="hover:text-foreground">
                    Features
                  </Link>
                </li>
                <li>
                  <Link href="/#how-it-works" className="hover:text-foreground">
                    How it works
                  </Link>
                </li>
                <li>
                  <Link href="/#workflow" className="hover:text-foreground">
                    Learning loop
                  </Link>
                </li>
                <li>
                  <Link href="/#faqs" className="hover:text-foreground">
                    FAQs
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-foreground">
                Account
              </h3>
              <ul className="mt-3.5 space-y-2.5 text-sm text-muted">
                <li>
                  <Link href="/register" className="hover:text-foreground">
                    Create account
                  </Link>
                </li>
                <li>
                  <Link href="/login" className="hover:text-foreground">
                    Log in
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard" className="hover:text-foreground">
                    Dashboard
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard/settings" className="hover:text-foreground">
                    Settings
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Powered-by strip */}
        <div className="mt-12 border-t border-border py-5 text-xs text-muted">
          <span className="font-semibold text-foreground">Powered by:</span>{" "}
          Sarvam 105B · Sarvam Document AI · Bulbul v4-flash · Saaras v4 ·
          Tavily Web Search · Gemini Flash-Lite Fallback · Neon PostgreSQL &amp;
          pgvector · Cloudinary
        </div>

        {/* Bottom bar + Social links */}
        <div className="flex flex-col items-start justify-between gap-4 border-t border-border pt-6 text-xs text-muted sm:flex-row sm:items-center">
          <p>© 2026 SunoDocs. Built for deeper multilingual learning.</p>

          <div className="flex items-center gap-2">
            <a
              href={SOCIAL_LINKS.twitter}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="X (Twitter)"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-background text-foreground transition-colors hover:border-primary/40 hover:text-primary"
            >
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
            </a>
            <a
              href={SOCIAL_LINKS.github}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-background text-foreground transition-colors hover:border-primary/40 hover:text-primary"
            >
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path d="M12 .5C5.648.5.5 5.648.5 12c0 5.084 3.292 9.395 7.865 10.916.575.106.785-.25.785-.556 0-.274-.01-1-.016-1.962-3.2.695-3.875-1.543-3.875-1.543-.523-1.328-1.277-1.682-1.277-1.682-1.044-.714.079-.7.079-.7 1.154.081 1.761 1.185 1.761 1.185 1.026 1.758 2.692 1.25 3.348.956.104-.743.401-1.25.73-1.538-2.555-.29-5.242-1.278-5.242-5.687 0-1.256.449-2.283 1.184-3.088-.119-.291-.513-1.46.112-3.043 0 0 .966-.309 3.165 1.18a10.99 10.99 0 0 1 2.881-.388c.978.005 1.962.132 2.881.388 2.198-1.489 3.162-1.18 3.162-1.18.627 1.583.233 2.752.114 3.043.737.805 1.183 1.832 1.183 3.088 0 4.42-2.692 5.394-5.255 5.678.413.356.781 1.058.781 2.132 0 1.539-.014 2.78-.014 3.158 0 .309.207.668.791.555C20.212 21.391 23.5 17.082 23.5 12 23.5 5.648 18.352.5 12 .5Z" />
              </svg>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
