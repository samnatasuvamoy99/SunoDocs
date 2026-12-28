"use client";

import * as React from "react";
import Link from "next/link";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
} from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  FileText,
  Globe2,
  Headphones,
  Lock,
  MessageSquare,
  Mic,
  Play,
  RotateCcw,
  Sparkles,
  Upload,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { BrandLogo } from "@/components/ui/brand-logo";
import styles from "./landing-depth.module.css";

interface ShowcaseSlide {
  id: string;
  label: string;
  urlPath: string;
  leftTag: string;
  leftTitle: string;
  leftMeta: string;
  rightHeading: string;
  rightIcon: React.ComponentType<{ className?: string }>;
  ctaLabel: string;
  renderLeft: () => React.ReactNode;
  renderRight: () => React.ReactNode;
}

const SLIDES: ShowcaseSlide[] = [
  {
    id: "upload",
    label: "PDF Upload",
    urlPath: "sunodocs.app/dashboard/library",
    leftTag: "My Library",
    leftTitle: "DBMS_Unit3_Notes.pdf",
    leftMeta: "10 pages · 4.2 MB · Private storage",
    rightHeading: "Document AI",
    rightIcon: Upload,
    ctaLabel: "Open in Reader",
    renderLeft: () => (
      <div className="space-y-3">
        <div className="rounded-xl border border-dashed border-primary/30 bg-primary-soft/50 p-4 text-center">
          <Upload className="mx-auto h-5 w-5 text-primary" />
          <p className="mt-1.5 text-xs font-semibold text-foreground">
            DBMS_Unit3_Notes.pdf uploaded
          </p>
          <p className="mt-0.5 text-[11px] text-muted">
            Validated %PDF- signature · Encrypted in Cloudinary
          </p>
        </div>
        <div className="space-y-2 rounded-xl bg-background p-3 border border-border/80">
          {[
            { label: "Pages extracted", pct: 100, note: "10 / 10" },
            { label: "Vector embeddings (768-dim)", pct: 100, note: "35 chunks" },
          ].map((bar) => (
            <div key={bar.label}>
              <div className="flex justify-between text-[11px] font-medium text-foreground mb-1">
                <span>{bar.label}</span>
                <span className="text-teal">{bar.note}</span>
              </div>
              <div className="h-1.5 rounded-full bg-border overflow-hidden">
                <div
                  className="h-full rounded-full bg-teal"
                  style={{ width: `${bar.pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
    renderRight: () => (
      <div className="space-y-3 text-xs leading-relaxed text-muted">
        <p className="text-foreground font-medium">
          Your PDF is ready for cited AI study.
        </p>
        <div className="rounded-xl bg-primary-soft/65 p-3 text-foreground/90">
          Sarvam Document AI preserved every heading, table, and page boundary
          so answers link back to the exact textbook page.
        </div>
        <p className="text-[11px] text-muted">Status · Completed &amp; indexed</p>
      </div>
    ),
  },
  {
    id: "chat",
    label: "Page-Cited Chat",
    urlPath: "sunodocs.app/dashboard/reader",
    leftTag: "Page 12 of 48",
    leftTitle: "3.2 Second Normal Form",
    leftMeta: "Normalization · Highlighted passage",
    rightHeading: "AI Chat",
    rightIcon: MessageSquare,
    ctaLabel: "Jump to Page 12",
    renderLeft: () => (
      <div className="space-y-2.5">
        <div className="h-2.5 w-11/12 rounded-full bg-surface-muted" />
        <div className="h-2.5 w-4/5 rounded-full bg-surface-muted" />
        <div className="rounded-xl border border-primary/25 bg-primary-soft/70 p-3 text-xs leading-relaxed text-foreground">
          <strong>2NF Rule:</strong> Every non-key attribute must depend on the
          entire composite primary key — eliminating partial functional
          dependencies.
        </div>
        <div className="h-2.5 w-5/6 rounded-full bg-surface-muted" />
        <div className="h-2.5 w-2/3 rounded-full bg-surface-muted" />
      </div>
    ),
    renderRight: () => (
      <div className="space-y-2.5 text-xs">
        <p className="font-medium text-foreground">
          How do I spot a partial dependency?
        </p>
        <div className="rounded-xl bg-primary-soft/65 p-3 leading-relaxed text-foreground/90">
          Look for columns that depend on only one part of a composite key like
          (StudentID, CourseID). Move StudentName into a Students table.
        </div>
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-primary">
          <FileText className="h-3.5 w-3.5" />
          Source: Page 12 · Chunk #24
        </div>
      </div>
    ),
  },
  {
    id: "multilingual",
    label: "Multilingual",
    urlPath: "sunodocs.app/dashboard/reader?lang=bn",
    leftTag: "বাংলা (Bengali)",
    leftTitle: "তৃতীয় নরমাল ফর্ম (3NF)",
    leftMeta: "Technical terms preserved intact",
    rightHeading: "Language Switch",
    rightIcon: Sparkles,
    ctaLabel: "Switch to हिन्दी",
    renderLeft: () => (
      <div className="space-y-2.5">
        <div className="flex gap-1.5">
          {["English", "বাংলা", "हिन्दी"].map((label, i) => (
            <span
              key={label}
              className={cn(
                "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                i === 1
                  ? "bg-primary text-white"
                  : "border border-border bg-background text-muted"
              )}
            >
              {label}
            </span>
          ))}
        </div>
        <div className="rounded-xl bg-peach/70 border border-orange/20 p-3 text-xs leading-relaxed text-foreground">
          3NF-এ কোনো non-key attribute অন্য একটি non-key attribute-এর ওপর নির্ভর
          করতে পারে না। এতে transitive dependency দূর হয়।
        </div>
      </div>
    ),
    renderRight: () => (
      <div className="space-y-2.5 text-xs">
        <p className="font-medium text-foreground">
          Natural explanations without awkward translation
        </p>
        <div className="rounded-xl bg-primary-soft/65 p-3 leading-relaxed text-foreground/90">
          Switch UI, answers, summaries, quizzes, flashcards, and audio between
          English, বাংলা, and हिन्दी while keeping formulas and terms clear.
        </div>
        <p className="text-[11px] text-muted">Active model · Sarvam 105B</p>
      </div>
    ),
  },
  {
    id: "audio",
    label: "Audio Learning",
    urlPath: "sunodocs.app/dashboard/audio",
    leftTag: "Bulbul v4-flash",
    leftTitle: "Chapter 12 Audio Summary",
    leftMeta: "roopa_bn_conversational · BN_IN · 0:59",
    rightHeading: "Listen & Revise",
    rightIcon: Headphones,
    ctaLabel: "Play Explanation",
    renderLeft: () => (
      <div className="flex flex-col items-center justify-center gap-4 rounded-xl bg-gradient-to-b from-background to-primary-soft/45 p-5 border border-border/80">
        <div className="flex h-12 w-full items-center justify-center gap-1">
          {[24, 48, 72, 42, 88, 60, 38, 92, 66, 52, 84, 44, 70, 36, 58, 78, 30].map(
            (h, i) => (
              <span
                key={i}
                style={{
                  height: `${h}%`,
                  animationDelay: `${(i % 6) * 0.14}s`,
                }}
                className={cn(
                  "w-1.5 rounded-full suno-wave-bar",
                  i >= 9 ? "bg-orange/85" : "bg-primary/70"
                )}
              />
            )
          )}
        </div>
        <div className="flex w-full items-center justify-between text-[11px] text-muted">
          <span className="inline-flex items-center gap-1 font-medium text-foreground">
            <Play className="h-3 w-3 fill-primary text-primary" />
            Playing · 1.25×
          </span>
          <span>0:24 / 0:59</span>
        </div>
      </div>
    ),
    renderRight: () => (
      <div className="space-y-2.5 text-xs">
        <p className="font-medium text-foreground">
          Turn summaries and chat replies into spoken lessons.
        </p>
        <div className="rounded-xl bg-primary-soft/65 p-3 leading-relaxed text-foreground/90">
          Generated audio is cached privately in Cloudinary so switching back to
          Bengali, Hindi, or English replays instantly without regenerating.
        </div>
        <p className="text-[11px] text-muted">Cached · Private Range stream</p>
      </div>
    ),
  },
  {
    id: "voice",
    label: "Voice Questions",
    urlPath: "sunodocs.app/dashboard/voice",
    leftTag: "Saaras v4 STT",
    leftTitle: "Auto-detected: हिन्दी (hi-IN)",
    leftMeta: "Spoken question · 0:06 clip",
    rightHeading: "Voice Tutor",
    rightIcon: Mic,
    ctaLabel: "Ask by Voice",
    renderLeft: () => (
      <div className="space-y-3">
        <div className="flex items-center gap-3 rounded-xl bg-background p-3 border border-border/80">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-white shadow-subtle">
            <Mic className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground">
              “Database normalization क्या होता है?”
            </p>
            <p className="text-[11px] text-teal font-medium">
              Auto-detected Hindi · 100% confidence
            </p>
          </div>
        </div>
        <div className="rounded-xl bg-teal-soft/80 border border-teal/20 p-3 text-xs leading-relaxed text-foreground">
          Normalization डेटा की redundancy को कम करने और integrity बनाए रखने की
          प्रक्रिया है। (Page 11)
        </div>
      </div>
    ),
    renderRight: () => (
      <div className="space-y-2.5 text-xs">
        <p className="font-medium text-foreground">
          Speak naturally in your preferred language.
        </p>
        <div className="rounded-xl bg-primary-soft/65 p-3 leading-relaxed text-foreground/90">
          SunoDocs detects the spoken language automatically and replies in that
          same language — both as cited text and optional spoken audio.
        </div>
        <p className="text-[11px] text-muted">EN · বাংলা · हिन्दी auto-detect</p>
      </div>
    ),
  },
  {
    id: "quizzes",
    label: "Quizzes & Flashcards",
    urlPath: "sunodocs.app/dashboard/quizzes",
    leftTag: "Active Recall",
    leftTitle: "MCQ · Normalization Check",
    leftMeta: "Zod-validated · Source Page 12",
    rightHeading: "Quiz & Deck",
    rightIcon: CheckCircle2,
    ctaLabel: "Practice Now",
    renderLeft: () => (
      <div className="space-y-2">
        <p className="text-xs font-semibold text-foreground">
          Which normal form removes transitive dependencies?
        </p>
        {[
          { opt: "A. First Normal Form (1NF)", correct: false },
          { opt: "B. Third Normal Form (3NF)", correct: true },
          { opt: "C. Unnormalized Form (UNF)", correct: false },
        ].map((item) => (
          <div
            key={item.opt}
            className={cn(
              "flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium",
              item.correct
                ? "border-teal bg-teal-soft text-teal"
                : "border-border bg-background text-muted"
            )}
          >
            <span>{item.opt}</span>
            {item.correct && <CheckCircle2 className="h-3.5 w-3.5" />}
          </div>
        ))}
      </div>
    ),
    renderRight: () => (
      <div className="space-y-2.5 text-xs">
        <p className="font-medium text-foreground">
          Revise faster before exams with SM-2 decks.
        </p>
        <div className="rounded-xl bg-primary-soft/65 p-3 leading-relaxed text-foreground/90">
          Generate quizzes and 3D flip flashcards from any page range, track
          scores, and spot weak topics inside Learning Analytics.
        </div>
        <p className="text-[11px] text-muted">Score tracking · Spaced repetition</p>
      </div>
    ),
  },
  {
    id: "mock-exam",
    label: "AI Mock Exam & Viva",
    urlPath: "sunodocs.app/dashboard/exams",
    leftTag: "Mixed / Audio Viva",
    leftTitle: "DBMS Mid-Sem Mock Exam",
    leftMeta: "Timer 18:42 · 8 question types · Negative marking",
    rightHeading: "AI Examiner",
    rightIcon: ClipboardList,
    ctaLabel: "Open Exam Studio",
    renderLeft: () => (
      <div className="space-y-2.5 text-xs">
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-[10px] font-bold text-primary">
            Written
          </span>
          <span className="rounded-full bg-peach px-2.5 py-0.5 text-[10px] font-bold text-orange">
            Audio / Viva
          </span>
          <span className="rounded-full bg-teal-soft px-2.5 py-0.5 text-[10px] font-bold text-teal">
            EN · বাংলা · हिन्दी
          </span>
        </div>
        <div className="rounded-xl border border-border bg-background p-3 space-y-1.5">
          <p className="font-semibold text-foreground">
            Q3 (Viva): Why is Database Normalization needed?
          </p>
          <p className="text-[11px] text-muted">
            Spoken transcript confirmed via Saaras v4 · Evaluated on rubric
          </p>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-teal/25 bg-teal-soft/60 px-3 py-2 font-semibold text-teal">
          <span>Rubric Score: GOOD</span>
          <span>4.5 / 5 marks</span>
        </div>
      </div>
    ),
    renderRight: () => (
      <div className="space-y-2.5 text-xs">
        <p className="font-medium text-foreground">
          Realistic written tests and conversational voice vivas.
        </p>
        <div className="rounded-xl bg-primary-soft/65 p-3 leading-relaxed text-foreground/90">
          Bulbul speaks each question aloud, Saaras transcribes your answer,
          and Sarvam 105B grades meaning with missing concepts and targeted
          practice exams.
        </div>
        <p className="text-[11px] text-muted">Auto-save · Auto-submit · History</p>
      </div>
    ),
  },
  {
    id: "web-research",
    label: "Web Research",
    urlPath: "sunodocs.app/dashboard/research",
    leftTag: "With My Documents",
    leftTitle: "PostgreSQL B-Tree Indexing",
    leftMeta: "Tavily Live Search · Sarvam 105B + Gemini Fallback",
    rightHeading: "Compare Sources",
    rightIcon: Globe2,
    ctaLabel: "Open Web Research",
    renderLeft: () => (
      <div className="space-y-2.5 text-xs">
        <div className="rounded-xl border border-teal/25 bg-teal-soft/50 p-3">
          <span className="text-[10px] font-bold uppercase tracking-wider text-teal">
            My Document · DBMS Notes (p. 12)
          </span>
          <p className="mt-1 text-[11px] text-foreground">
            Explains balanced tree height and faster range lookups conceptually.
          </p>
        </div>
        <div className="rounded-xl border border-primary/20 bg-primary-soft/50 p-3">
          <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
            Web Source · postgresql.org (Official Docs)
          </span>
          <p className="mt-1 text-[11px] text-foreground">
            Covers equality/range operators, NULL handling, and composite key order.
          </p>
        </div>
      </div>
    ),
    renderRight: () => (
      <div className="space-y-2.5 text-xs">
        <p className="font-medium text-foreground">
          Compare live web documentation against your uploaded PDFs.
        </p>
        <div className="rounded-xl bg-primary-soft/65 p-3 leading-relaxed text-foreground/90">
          Clearly separates your PDF from web sources, supports 5 research
          modes, follow-up Q&amp;A, Markdown export, and automatic Gemini
          Flash-Lite failover.
        </div>
        <p className="text-[11px] text-muted">Tavily verified · Zero fake URLs</p>
      </div>
    ),
  },
  {
    id: "analytics",
    label: "360° Analytics",
    urlPath: "sunodocs.app/dashboard/analytics",
    leftTag: "All Sections Live",
    leftTitle: "Your Learning Performance",
    leftMeta: "Reading · Chat · Audio · Quizzes · Exams · Research",
    rightHeading: "Smart Insights",
    rightIcon: BarChart3,
    ctaLabel: "Explore Analytics",
    renderLeft: () => (
      <div className="space-y-2.5 text-xs">
        {[
          { label: "Reading Progress", pct: 78, color: "bg-primary" },
          { label: "Flashcards (SM-2 Mastery)", pct: 64, color: "bg-teal" },
          { label: "Mock Exam Avg", pct: 86, color: "bg-orange" },
        ].map((row) => (
          <div key={row.label} className="space-y-1">
            <div className="flex justify-between font-medium text-foreground">
              <span>{row.label}</span>
              <span>{row.pct}%</span>
            </div>
            <div className="h-2 rounded-full bg-background overflow-hidden border border-border/60">
              <div
                className={`h-full rounded-full ${row.color}`}
                style={{ width: `${row.pct}%` }}
              />
            </div>
          </div>
        ))}
        <div className="flex gap-2 pt-1 text-[10px] font-semibold">
          <span className="rounded-full bg-primary-soft px-2 py-0.5 text-primary">
            EN 52%
          </span>
          <span className="rounded-full bg-peach px-2 py-0.5 text-orange">
            বাংলা 31%
          </span>
          <span className="rounded-full bg-teal-soft px-2 py-0.5 text-teal">
            हिन्दी 17%
          </span>
        </div>
      </div>
    ),
    renderRight: () => (
      <div className="space-y-2.5 text-xs">
        <p className="font-medium text-foreground">
          Spot weak topics before exam day with real DB metrics.
        </p>
        <div className="rounded-xl bg-primary-soft/65 p-3 leading-relaxed text-foreground/90">
          Every chat, summary, audio clip, quiz, flashcard review, mock exam,
          and web research session rolls into one live analytics hub with
          actionable recommendations.
        </div>
        <p className="text-[11px] text-muted">7D · 30D · 3M · 1Y tracking</p>
      </div>
    ),
  },
];

export function HeroPreview() {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const previewRef = React.useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const reducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: containerRef, offset: ["start 96px", "end end"] });

  React.useEffect(() => {
    const preview = previewRef.current;
    if (!preview) return;
    // A tall preview can stick above the viewport's top so its controls remain
    // reachable in short windows, browser zoom, and stacked mobile layouts.
    const updateHeight = () => preview.style.setProperty("--showcase-height", `${preview.offsetHeight}px`);
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(preview);
    return () => observer.disconnect();
  }, []);

  useMotionValueEvent(scrollYProgress, "change", progress => {
    setActiveIndex(Math.min(SLIDES.length - 1, Math.max(0, Math.round(progress * (SLIDES.length - 1)))));
  });

  const slide = SLIDES[activeIndex];
  const RightIcon = slide.rightIcon;

  const goTo = (next: number) => {
    const wrapped = (next + SLIDES.length) % SLIDES.length;
    setActiveIndex(wrapped);
    const container = containerRef.current;
    if (container) {
      // Keep manual selection and scroll progress at the same slide, so the
      // next wheel movement continues from the selected feature.
      const start = container.getBoundingClientRect().top + window.scrollY - 96;
      const distance = container.offsetHeight - window.innerHeight + 96;
      window.scrollTo({ top: start + distance * wrapped / (SLIDES.length - 1), behavior: "instant" });
    }
  };

  return (
    <div ref={containerRef} className={`${styles.scrollShowcase} relative mx-auto mt-10 max-w-5xl`}>
      <div ref={previewRef} className={styles.showcaseSticky}>
        {/* Deep Indigo Browser Showcase Frame */}
        <div className="rounded-[28px] border border-[#7971bb] bg-gradient-to-br from-[#7971bb] via-[#5b5296] to-[#3b3769] p-2.5 shadow-[0_7px_0_#302c55,0_30px_65px_#51426b26] sm:p-3.5">
          {/* Inner Browser Window */}
          <div className="overflow-hidden rounded-[20px] bg-surface shadow-card">
            {/* Browser Chrome */}
            <div className="flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-2.5">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#28C840]" />
              </div>

              <div className="hidden sm:flex items-center gap-1.5 rounded-lg border border-border bg-background px-4 py-1 text-[11px] font-medium text-muted min-w-[260px] justify-center">
                <Lock className="h-3 w-3 text-muted" />
                {slide.urlPath}
              </div>

              <span className="text-[11px] font-medium text-muted">
                Product Preview
              </span>
            </div>

            {/* Slide Content Viewport */}
            <div className="min-h-[340px] sm:min-h-[360px]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={slide.id}
                  initial={{ opacity: 0, y: reducedMotion ? 0 : 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: reducedMotion ? 0 : -12 }}
                  transition={{ duration: reducedMotion ? 0 : 0.2, ease: "easeOut" }}
                  className="grid h-full sm:grid-cols-12"
                >
                  {/* Left Pane */}
                  <div className="border-b border-border bg-[#F7F8FC] p-4 sm:col-span-7 sm:border-b-0 sm:border-r sm:p-6 text-left">
                    <div className="mb-4 flex items-center justify-between text-xs text-muted">
                      <span className="font-medium text-foreground">
                        {slide.leftTag}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-teal-soft px-2 py-0.5 text-[10px] font-semibold text-teal">
                        <CheckCircle2 className="h-3 w-3" />
                        Verified
                      </span>
                    </div>

                    <div className="rounded-2xl border border-border bg-surface p-5 shadow-subtle space-y-3">
                      <div>
                        <h3 className="text-lg font-bold tracking-tight text-foreground">
                          {slide.leftTitle}
                        </h3>
                        <p className="text-xs text-muted mt-0.5">
                          {slide.leftMeta}
                        </p>
                      </div>
                      {slide.renderLeft()}
                    </div>
                  </div>

                  {/* Right Pane */}
                  <div className="flex flex-col justify-between bg-surface p-5 sm:col-span-5 sm:p-6 text-left">
                    <div>
                      <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
                        <BrandLogo href="" size="sm" />
                        <span className="h-2.5 w-2.5 rounded-full bg-teal" />
                      </div>

                      <div className="mb-3 inline-flex items-center gap-2 text-sm font-bold text-foreground">
                        <RightIcon className="h-4 w-4 text-primary" />
                        {slide.rightHeading}
                      </div>

                      {slide.renderRight()}
                    </div>

                    <Link href={`/${slide.urlPath.split("/").slice(1).join("/")}`} className="mt-5 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-primary text-xs font-semibold text-white shadow-subtle hover:bg-primary-hover">
                      {slide.ctaLabel}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Manual controls stay synchronized with the scroll tour. */}
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 sm:gap-3 py-1 text-white">
            <button
              type="button"
              onClick={() => goTo(activeIndex - 1)}
              aria-label="Previous feature"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => goTo(0)}
              aria-label="Restart showcase"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <div className="flex flex-col items-center gap-1.5 min-w-[156px]">
              <span className="text-center text-xs font-semibold tracking-wide">
                {activeIndex + 1} / {SLIDES.length} · {slide.label}
              </span>
              <div className="flex items-center gap-1.5">
                {SLIDES.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`View ${s.label}`}
                    aria-pressed={idx === activeIndex}
                    onClick={() => goTo(idx)}
                    className={cn(
                      "relative flex h-8 min-w-8 items-center justify-center rounded-lg text-white transition-colors duration-200 cursor-pointer after:h-1 after:rounded-full",
                      idx === activeIndex
                        ? "bg-white/15 after:w-5 after:bg-orange"
                        : idx < activeIndex
                          ? "after:w-2 after:bg-white/75 hover:bg-white/10"
                          : "after:w-2 after:bg-white/30 hover:bg-white/10"
                    )}
                  />
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => goTo(activeIndex + 1)}
              aria-label="Next feature"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 transition-colors cursor-pointer"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <p className="mt-5 text-[11px] font-medium text-muted">
          Scroll to explore all {SLIDES.length} features, or use the arrows. Illustrated product preview.
        </p>
      </div>
    </div>
  );
}
