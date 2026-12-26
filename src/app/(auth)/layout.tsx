import Link from "next/link";
import { BookOpenCheck, CheckCircle2, Globe2, Headphones } from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-2">
      {/* Left column — calm brand panel */}
      <div className="hidden lg:flex flex-col justify-between border-r border-border bg-primary-soft/55 p-12">
        <BrandLogo href="/" variant="stacked" size="md" />

        <div className="max-w-md space-y-6">
          <h1 className="text-3xl font-bold tracking-tight text-foreground leading-snug">
            Read smarter. Understand deeper. Learn in your language.
          </h1>
          <p className="text-sm leading-relaxed text-muted">
            Upload textbooks, lecture slides, or research papers and turn every
            chapter into cited Q&amp;A, audio explanations, quizzes, and
            flashcards.
          </p>

          <ul className="space-y-3 text-sm text-foreground">
            <li className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-surface text-primary shadow-subtle">
                <BookOpenCheck className="h-4 w-4" />
              </span>
              Page-cited answers grounded in your actual PDF
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-surface text-[#b85823] shadow-subtle">
                <Globe2 className="h-4 w-4" />
              </span>
              Switch between English, বাংলা, and हिन्दी anytime
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-surface text-success-foreground shadow-subtle">
                <Headphones className="h-4 w-4" />
              </span>
              Listen to summaries and explanations on the go
            </li>
          </ul>
        </div>

        <div className="flex items-center gap-2 text-xs text-muted">
          <CheckCircle2 className="h-4 w-4 text-primary" />
          Private libraries · User-isolated vector search · Powered by Sarvam AI
        </div>
      </div>

      {/* Right column — form */}
      <div className="flex flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="mb-8 lg:hidden">
          <BrandLogo href="/" variant="stacked" size="sm" />
        </div>
        <div className="w-full max-w-md">{children}</div>
        <p className="mt-8 text-xs text-muted">
          <Link href="/" className="hover:text-foreground">
            ← Back to home
          </Link>
        </p>
      </div>
    </div>
  );
}
