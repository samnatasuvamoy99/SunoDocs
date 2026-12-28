"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Award,
  BookOpen,
  ClipboardList,
  Globe2,
  Headphones,
  HelpCircle,
  Layers,
  MessageSquare,
  Sparkles,
  Star,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useAppLanguage } from "@/components/providers";
import { formatDuration, formatHours, formatRelativeDate } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

type RangeKey = "7D" | "30D" | "3M" | "1Y";

const DONUT_COLORS = ["#178F78", "#4656C8", "#E9864A", "#94A3B8"];

interface FullAnalytics {
  knowledge?: { total: number; assessed: number; sufficientEvidence: number; unassessed: number; estimate: number | null; weak: number; strong: number } | null;
  range: RangeKey;
  overview: {
    totalDocuments: number;
    totalReadingSeconds: number;
    totalPagesRead: number;
    completedChapters: number;
    overallProgressPercent: number;
    questionsAsked: number;
    quizzesCompleted: number;
    averageQuizScore: number;
    learningStreak: number;
  };
  reading: {
    totalDocuments: number;
    readyDocuments: number;
    totalPagesRead: number;
    totalReadingSeconds: number;
    completedChapters: number;
    bookmarksCount: number;
    overallProgressPercent: number;
  };
  chatAndSummaries: {
    questionsAsked: number;
    conversationsCount: number;
    savedAnswersCount: number;
    summariesCount: number;
  };
  audio: {
    audioCount: number;
    totalSeconds: number;
    byLanguage: { EN_IN: number; BN_IN: number; HI_IN: number };
  };
  quizzes: {
    quizzesCreated: number;
    completedCount: number;
    averageScore: number;
    bestScore: number;
  };
  flashcards: {
    total: number;
    known: number;
    learning: number;
    revision: number;
    newCount: number;
    dueNow: number;
    reviewsInRange: number;
    masteryPercent: number;
  };
  exams: {
    examsCreated: number;
    attemptsTotal: number;
    evaluatedCount: number;
    averageScore: number;
    bestScore: number;
    byMode: { WRITTEN: number; AUDIO_VIVA: number; MIXED: number };
    weakTopics: Array<{ topic: string; count: number }>;
    recentAttempts: Array<{
      id: string;
      status: string;
      marksObtained: number;
      totalMarks: number;
      percentage: number;
      startedAt: string;
      exam: { title: string; subject: string; mode: string; language: string };
    }>;
  };
  research: {
    sessionsCount: number;
    savedCount: number;
    totalSources: number;
    documentSourcesCount: number;
    webSourcesCount: number;
    byMode: Record<string, number>;
  };
  languageUsage: { EN_IN: number; BN_IN: number; HI_IN: number };
  insights: Array<{
    tone: "primary" | "teal" | "orange";
    title: string;
    description: string;
    href: string;
    cta: string;
  }>;
}

interface ActivityData {
  buckets: Array<{
    label: string;
    questions: number;
    quizzes: number;
    exams: number;
    research: number;
    progress: number;
  }>;
}

interface DocumentsData {
  documents: Array<{
    id: string;
    title: string;
    pageCount: number;
    status: string;
    readingProgress: Array<{
      progressPercent: number;
      pagesRead: number[];
      readingSeconds: number;
      currentPage: number;
    }>;
    _count: {
      pages: number;
      conversations: number;
      quizzes: number;
      flashcards: number;
    };
  }>;
  distribution: Array<{
    id: string;
    title: string;
    sharePercent: number;
    progressPercent: number;
    pagesRead: number;
    pageCount: number;
  }>;
}

function ProgressLineChart({ buckets }: { buckets: ActivityData["buckets"] }) {
  const width = 560;
  const height = 210;
  const padX = 42;
  const padY = 24;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const maxVal = Math.max(
    100,
    ...buckets.map((b) => Math.max(b.progress, (b.questions + b.exams * 3 + b.research * 2) * 10))
  );

  const pts = buckets.map((b, i) => {
    const val = b.progress || Math.min(100, (b.questions + b.exams * 3 + b.research * 2) * 10);
    const x =
      padX + (buckets.length <= 1 ? plotW / 2 : (i / (buckets.length - 1)) * plotW);
    const y = padY + plotH - (val / maxVal) * plotH;
    return { x, y, val, label: b.label };
  });

  const linePath = pts
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const areaPath =
    pts.length > 0
      ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padY + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padY + plotH).toFixed(1)} Z`
      : "";

  const last = pts[pts.length - 1];

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-[220px] w-full">
      <defs>
        <linearGradient id="sunoLineArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4656C8" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#4656C8" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 25, 50, 75, 100].map((tick) => {
        const y = padY + plotH - (tick / 100) * plotH;
        return (
          <g key={tick}>
            <line
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="#E5EAF2"
              strokeDasharray="3 4"
            />
            <text x={padX - 8} y={y + 4} textAnchor="end" fill="#64748B" fontSize="11">
              {tick}%
            </text>
          </g>
        );
      })}
      {areaPath && <path d={areaPath} fill="url(#sunoLineArea)" />}
      {linePath && (
        <path
          d={linePath}
          fill="none"
          stroke="#4656C8"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {pts.map((p) => (
        <g key={p.label}>
          <circle cx={p.x} cy={p.y} r="4.5" fill="#FFFFFF" stroke="#4656C8" strokeWidth="2.5" />
          <text x={p.x} y={height - 4} textAnchor="middle" fill="#64748B" fontSize="11">
            {p.label}
          </text>
        </g>
      ))}
      {last && (
        <g>
          <rect x={last.x - 20} y={Math.max(4, last.y - 30)} width="40" height="20" rx="10" fill="#4656C8" />
          <text x={last.x} y={Math.max(17, last.y - 17)} textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700">
            {last.val}%
          </text>
        </g>
      )}
    </svg>
  );
}

function SubjectDonutChart({ items }: { items: DocumentsData["distribution"] }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const total = Math.max(1, items.reduce((s, d) => s + Math.max(1, d.sharePercent), 0));

  const slices = items.reduce<
    Array<DocumentsData["distribution"][number] & { color: string; dash: number; offset: number }>
  >((acc, item, i) => {
    const prevOffset = acc.length > 0 ? acc[acc.length - 1].offset + acc[acc.length - 1].dash : 0;
    const dash = (Math.max(1, item.sharePercent) / total) * c;
    acc.push({ ...item, color: DONUT_COLORS[i % DONUT_COLORS.length], dash, offset: prevOffset });
    return acc;
  }, []);

  if (items.length === 0) {
    return (
      <div className="flex h-[180px] items-center justify-center text-xs text-muted">
        Upload PDFs to see document distribution.
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:justify-between">
      <div className="space-y-3 flex-1 min-w-0 w-full">
        {slices.map((item) => (
          <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
              <span className="truncate font-medium text-foreground">{item.title}</span>
            </div>
            <span className="shrink-0 font-bold text-foreground">{item.sharePercent}%</span>
          </div>
        ))}
      </div>

      <svg width="144" height="144" viewBox="0 0 144 144" className="shrink-0 -rotate-90">
        {slices.map((slice) => (
          <circle
            key={slice.id}
            cx="72"
            cy="72"
            r={r}
            fill="none"
            stroke={slice.color}
            strokeWidth="22"
            strokeDasharray={`${slice.dash} ${c - slice.dash}`}
            strokeDashoffset={-slice.offset}
          />
        ))}
      </svg>
    </div>
  );
}

export default function AnalyticsPage() {
  const { t } = useAppLanguage();
  const [range, setRange] = React.useState<RangeKey>("30D");

  const { data: fullRes, isLoading: loadingFull } = useQuery<{ data: FullAnalytics }>({
    queryKey: ["analytics-full", range],
    queryFn: async () => {
      const res = await fetch(`/api/analytics/full?range=${range}`);
      if (!res.ok) throw new Error("Failed to load full analytics.");
      return res.json();
    },
  });

  const { data: activityRes, isLoading: loadingAct } = useQuery<{ data: ActivityData }>({
    queryKey: ["analytics-activity", range],
    queryFn: async () => {
      const res = await fetch(`/api/analytics/activity?range=${range}`);
      if (!res.ok) throw new Error("Failed to load activity.");
      return res.json();
    },
  });

  const { data: docsRes } = useQuery<{ data: DocumentsData }>({
    queryKey: ["analytics-documents"],
    queryFn: async () => {
      const res = await fetch("/api/analytics/documents");
      if (!res.ok) throw new Error("Failed to load documents breakdown.");
      return res.json();
    },
  });

  const full = fullRes?.data;
  const ov = full?.overview;

  const langTotal = Math.max(
    1,
    (full?.languageUsage.EN_IN ?? 0) +
      (full?.languageUsage.BN_IN ?? 0) +
      (full?.languageUsage.HI_IN ?? 0)
  );
  const langRows = [
    { label: "English (en-IN)", count: full?.languageUsage.EN_IN ?? 0, color: "bg-primary" },
    { label: "বাংলা (bn-IN)", count: full?.languageUsage.BN_IN ?? 0, color: "bg-orange" },
    { label: "हिन्दी (hi-IN)", count: full?.languageUsage.HI_IN ?? 0, color: "bg-teal" },
  ];

  const kpis = [
    {
      label: t.analytics.docsRead,
      value: String(ov?.totalDocuments ?? 0),
      sub: `${ov?.totalPagesRead ?? 0} pages read`,
      icon: BookOpen,
      cardBg: "bg-[#F4F6FD] border-[#E3E8F8]",
      iconBg: "bg-primary-soft text-primary",
    },
    {
      label: t.analytics.questionsAsked,
      value: String(ov?.questionsAsked ?? 0),
      sub: `${full?.research.sessionsCount ?? 0} web research sessions`,
      icon: MessageSquare,
      cardBg: "bg-[#EFFAF7] border-[#D8EFE9]",
      iconBg: "bg-teal-soft text-teal",
    },
    {
      label: t.analytics.learningTime,
      value: formatHours((ov?.totalReadingSeconds ?? 0) + (full?.audio.totalSeconds ?? 0)),
      sub: `Streak: ${ov?.learningStreak ?? 0}d · ${full?.audio.audioCount ?? 0} clips`,
      icon: Headphones,
      cardBg: "bg-[#F5F3FE] border-[#E6E2F9]",
      iconBg: "bg-[#ECE7FD] text-[#5B4BD5]",
    },
    {
      label: t.analytics.accuracy,
      value:
        (full?.exams.evaluatedCount ?? 0) > 0
          ? `${full?.exams.averageScore ?? 0}%`
          : (ov?.quizzesCompleted ?? 0) > 0
            ? `${ov?.averageQuizScore ?? 0}%`
            : "—",
      sub: `${ov?.quizzesCompleted ?? 0} quizzes · ${full?.exams.evaluatedCount ?? 0} exams`,
      icon: Star,
      cardBg: "bg-[#FFF6F0] border-[#F8E4D5]",
      iconBg: "bg-peach text-orange",
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header + Range Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-foreground">
            {t.analytics.title}
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            {t.analytics.subtitle} — live performance across every SunoDocs section.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-full border border-border bg-surface p-1 shadow-subtle">
          {(["7D", "30D", "3M", "1Y"] as RangeKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                range === key
                  ? "bg-primary text-white shadow-subtle"
                  : "text-muted hover:text-foreground"
              )}
            >
              {key}
            </button>
          ))}
        </div>
      </div>

      {full?.knowledge && <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-surface p-5">
        <div><h2 className="font-semibold">Adaptive knowledge profile</h2><p className="mt-1 text-sm text-muted">{full.knowledge.estimate === null ? "Not assessed" : `${Math.round(full.knowledge.estimate * 100)}% model-estimated mastery`} · {full.knowledge.sufficientEvidence}/{full.knowledge.total} concepts with sufficient evidence · {full.knowledge.unassessed} unassessed · {full.knowledge.weak} need practice</p><p className="mt-1 text-xs text-muted">Across PDF and subject learning. Unknown concepts are not scored as zero.</p></div>
        <Link href="/dashboard/adaptive-learning" className="text-sm font-medium text-primary underline">Open Adaptive Learning</Link>
      </section>}
      {/* 4 Top KPIs */}
      {loadingFull ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {kpis.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div
                key={kpi.label}
                className={`flex items-center gap-4 rounded-2xl border p-5 shadow-subtle ${kpi.cardBg}`}
              >
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${kpi.iconBg}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <div className="text-2xl font-bold tracking-tight text-foreground">{kpi.value}</div>
                  <div className="text-xs font-semibold text-foreground">{kpi.label}</div>
                  <div className="text-[11px] font-medium text-teal">{kpi.sub}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Personalized Actionable Insights */}
      {full && full.insights.length > 0 && (
        <div className="grid gap-3 md:grid-cols-3">
          {full.insights.map((ins) => (
            <div
              key={ins.title}
              className={cn(
                "flex flex-col justify-between gap-3 rounded-2xl border bg-surface p-4 shadow-subtle",
                ins.tone === "orange"
                  ? "border-orange/25"
                  : ins.tone === "teal"
                    ? "border-teal/25"
                    : "border-primary/20"
              )}
            >
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <Sparkles
                    className={cn(
                      "h-3.5 w-3.5",
                      ins.tone === "orange"
                        ? "text-orange"
                        : ins.tone === "teal"
                          ? "text-teal"
                          : "text-primary"
                    )}
                  />
                  {ins.title}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted">{ins.description}</p>
              </div>
              <Link
                href={ins.href}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                {ins.cta} <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          ))}
        </div>
      )}

      {/* Charts Row */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-3xl border border-border bg-surface p-6 shadow-subtle lg:col-span-7">
          <h2 className="text-base font-bold text-foreground mb-3">
            {t.analytics.progressOverview}
          </h2>
          {loadingAct ? (
            <Skeleton className="h-[220px] w-full rounded-2xl" />
          ) : (
            <ProgressLineChart buckets={activityRes?.data.buckets ?? []} />
          )}
        </div>

        <div className="rounded-3xl border border-border bg-surface p-6 shadow-subtle lg:col-span-5">
          <h2 className="text-base font-bold text-foreground mb-4">
            {t.analytics.topSubjects}
          </h2>
          <SubjectDonutChart items={docsRes?.data.distribution ?? []} />
        </div>
      </div>

      {/* All-Sections Performance Grid */}
      {full && (
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-foreground">
            Section-by-Section Performance
          </h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {/* 1. Reading & Library */}
            <Link
              href="/dashboard/library"
              className="rounded-2xl border border-border bg-surface p-5 shadow-subtle hover:border-primary/30 transition-colors space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-foreground">
                  <BookOpen className="h-4 w-4 text-primary" /> Reading &amp; Library
                </span>
                <Badge variant="violet">{full.reading.overallProgressPercent}%</Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-muted">
                <span>Ready PDFs: <strong className="text-foreground">{full.reading.readyDocuments}/{full.reading.totalDocuments}</strong></span>
                <span>Pages Read: <strong className="text-foreground">{full.reading.totalPagesRead}</strong></span>
                <span>Bookmarks: <strong className="text-foreground">{full.reading.bookmarksCount}</strong></span>
                <span>Chapters: <strong className="text-foreground">{full.reading.completedChapters}</strong></span>
              </div>
              <div className="h-1.5 rounded-full bg-background overflow-hidden">
                <div className="h-full rounded-full bg-primary" style={{ width: `${full.reading.overallProgressPercent}%` }} />
              </div>
            </Link>

            {/* 2. AI Chat & Summaries */}
            <Link
              href="/dashboard/chat"
              className="rounded-2xl border border-border bg-surface p-5 shadow-subtle hover:border-primary/30 transition-colors space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-foreground">
                  <MessageSquare className="h-4 w-4 text-teal" /> AI Chat &amp; Summaries
                </span>
                <Badge variant="success">{full.chatAndSummaries.questionsAsked} Qs</Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-muted">
                <span>Conversations: <strong className="text-foreground">{full.chatAndSummaries.conversationsCount}</strong></span>
                <span>Saved Answers: <strong className="text-foreground">{full.chatAndSummaries.savedAnswersCount}</strong></span>
                <span>Summaries: <strong className="text-foreground">{full.chatAndSummaries.summariesCount}</strong></span>
                <span>Window: <strong className="text-foreground">{range}</strong></span>
              </div>
            </Link>

            {/* 3. Audio Learning */}
            <Link
              href="/dashboard/audio"
              className="rounded-2xl border border-border bg-surface p-5 shadow-subtle hover:border-orange/40 transition-colors space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-foreground">
                  <Headphones className="h-4 w-4 text-orange" /> Audio Learning
                </span>
                <Badge variant="peach">{formatDuration(full.audio.totalSeconds)}</Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-muted">
                <span>Saved Clips: <strong className="text-foreground">{full.audio.audioCount}</strong></span>
                <span>English: <strong className="text-foreground">{full.audio.byLanguage.EN_IN}</strong></span>
                <span>বাংলা: <strong className="text-foreground">{full.audio.byLanguage.BN_IN}</strong></span>
                <span>हिन्दी: <strong className="text-foreground">{full.audio.byLanguage.HI_IN}</strong></span>
              </div>
            </Link>

            {/* 4. Quizzes */}
            <Link
              href="/dashboard/quizzes"
              className="rounded-2xl border border-border bg-surface p-5 shadow-subtle hover:border-primary/30 transition-colors space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-foreground">
                  <HelpCircle className="h-4 w-4 text-primary" /> Quizzes
                </span>
                <Badge variant="violet">Avg {full.quizzes.averageScore}%</Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-muted">
                <span>Created: <strong className="text-foreground">{full.quizzes.quizzesCreated}</strong></span>
                <span>Completed: <strong className="text-foreground">{full.quizzes.completedCount}</strong></span>
                <span>Best Score: <strong className="text-teal">{full.quizzes.bestScore}%</strong></span>
                <span>Range: <strong className="text-foreground">All time</strong></span>
              </div>
              <div className="h-1.5 rounded-full bg-background overflow-hidden">
                <div className="h-full rounded-full bg-teal" style={{ width: `${full.quizzes.averageScore}%` }} />
              </div>
            </Link>

            {/* 5. Flashcards SM-2 */}
            <Link
              href="/dashboard/flashcards"
              className="rounded-2xl border border-border bg-surface p-5 shadow-subtle hover:border-teal/40 transition-colors space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-foreground">
                  <Layers className="h-4 w-4 text-teal" /> Flashcards (SM-2)
                </span>
                <Badge variant="success">{full.flashcards.masteryPercent}% mastered</Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-muted">
                <span>Known: <strong className="text-teal">{full.flashcards.known}</strong></span>
                <span>Learning: <strong className="text-primary">{full.flashcards.learning}</strong></span>
                <span>Revision: <strong className="text-orange">{full.flashcards.revision}</strong></span>
                <span>Due Now: <strong className="text-foreground">{full.flashcards.dueNow}</strong></span>
              </div>
              <div className="h-1.5 rounded-full bg-background overflow-hidden">
                <div className="h-full rounded-full bg-teal" style={{ width: `${full.flashcards.masteryPercent}%` }} />
              </div>
            </Link>

            {/* 6. AI Mock Exams & Viva */}
            <Link
              href="/dashboard/exams"
              className="rounded-2xl border border-border bg-surface p-5 shadow-subtle hover:border-orange/40 transition-colors space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-foreground">
                  <ClipboardList className="h-4 w-4 text-orange" /> Mock Exams &amp; Viva
                </span>
                <Badge variant="peach">Avg {full.exams.averageScore}%</Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-muted">
                <span>Evaluated: <strong className="text-foreground">{full.exams.evaluatedCount}</strong></span>
                <span>Best Score: <strong className="text-teal">{full.exams.bestScore}%</strong></span>
                <span>Written: <strong className="text-foreground">{full.exams.byMode.WRITTEN}</strong></span>
                <span>Audio Viva: <strong className="text-foreground">{full.exams.byMode.AUDIO_VIVA}</strong></span>
              </div>
              <div className="h-1.5 rounded-full bg-background overflow-hidden">
                <div className="h-full rounded-full bg-orange" style={{ width: `${full.exams.averageScore}%` }} />
              </div>
            </Link>
          </div>

          {/* 7. Web Research + Language Usage Row */}
          <div className="grid gap-4 lg:grid-cols-12">
            <Link
              href="/dashboard/research"
              className="rounded-2xl border border-border bg-surface p-5 shadow-subtle hover:border-primary/30 transition-colors lg:col-span-6 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-foreground">
                  <Globe2 className="h-4 w-4 text-primary" /> AI Web Research
                </span>
                <Badge variant="violet">{full.research.sessionsCount} sessions</Badge>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-muted">
                <div><p className="font-bold text-lg text-foreground">{full.research.savedCount}</p>Saved</div>
                <div><p className="font-bold text-lg text-foreground">{full.research.totalSources}</p>Citations</div>
                <div><p className="font-bold text-lg text-primary">{full.research.webSourcesCount}</p>Web Sources</div>
                <div><p className="font-bold text-lg text-teal">{full.research.documentSourcesCount}</p>PDF Sources</div>
              </div>
            </Link>

            <div className="rounded-2xl border border-border bg-surface p-5 shadow-subtle lg:col-span-6 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-foreground">Language Usage Across Sections</span>
                <span className="text-xs text-muted">Total AI items</span>
              </div>
              <div className="space-y-2.5">
                {langRows.map((row) => {
                  const pct = Math.round((row.count / langTotal) * 100);
                  return (
                    <div key={row.label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-foreground">{row.label}</span>
                        <span className="text-muted font-semibold">{row.count} ({pct}%)</span>
                      </div>
                      <div className="h-2 rounded-full bg-background overflow-hidden">
                        <div className={`h-full rounded-full ${row.color}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Weak Topics & Recent Mock Exams */}
      {full && (full.exams.recentAttempts.length > 0 || full.exams.weakTopics.length > 0) && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="rounded-3xl border border-border bg-surface p-6 shadow-subtle lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
                <Award className="h-4 w-4 text-primary" /> Recent Mock Exam Attempts
              </h2>
              <Link href="/dashboard/exams/history" className="text-xs font-semibold text-primary hover:underline">
                View All →
              </Link>
            </div>
            <div className="divide-y divide-border text-xs">
              {full.exams.recentAttempts.map((att) => (
                <div key={att.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-foreground">{att.exam.title}</p>
                    <p className="text-[11px] text-muted">
                      {att.exam.mode.replace("_", " ")} · {att.exam.language} · {formatRelativeDate(att.startedAt)}
                    </p>
                  </div>
                  <Link href={att.status === "EVALUATED" ? `/dashboard/exams/results/${att.id}` : `/dashboard/exams/attempt/${att.id}`}>
                    <Badge variant={att.percentage >= 70 ? "success" : "peach"}>
                      {att.status === "EVALUATED" ? `${att.percentage}%` : "Resume"}
                    </Badge>
                  </Link>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-border bg-surface p-6 shadow-subtle lg:col-span-5 space-y-3">
            <h2 className="text-sm font-bold text-foreground">Weak Topics to Revise</h2>
            {full.exams.weakTopics.length === 0 ? (
              <p className="py-4 text-xs text-muted">Complete a mock exam to surface targeted weak topics here.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {full.exams.weakTopics.map((wt) => (
                  <Link
                    key={wt.topic}
                    href={`/dashboard/exams?weakTopics=${encodeURIComponent(wt.topic)}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-orange/30 bg-peach px-3 py-1.5 text-xs font-semibold text-orange hover:bg-orange hover:text-white transition-colors"
                  >
                    {wt.topic} · {wt.count}×
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Per-Document Performance Table */}
      {docsRes && docsRes.data.documents.length > 0 && (
        <div className="rounded-3xl border border-border bg-surface p-6 shadow-subtle space-y-3">
          <h2 className="text-sm font-bold text-foreground">Document-Level Study Progress</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-muted">
                <tr>
                  <th className="pb-2.5 pr-4 font-semibold">Document</th>
                  <th className="pb-2.5 px-3 font-semibold">Pages Read</th>
                  <th className="pb-2.5 px-3 font-semibold">Time</th>
                  <th className="pb-2.5 px-3 font-semibold">Chats</th>
                  <th className="pb-2.5 px-3 font-semibold">Quizzes</th>
                  <th className="pb-2.5 px-3 font-semibold">Cards</th>
                  <th className="pb-2.5 pl-3 font-semibold text-right">Progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {docsRes.data.documents.map((d) => {
                  const prog = d.readingProgress[0];
                  const pct = Math.round(prog?.progressPercent ?? 0);
                  return (
                    <tr key={d.id}>
                      <td className="py-3 pr-4 font-semibold text-foreground max-w-[240px] truncate">
                        <Link href={`/dashboard/reader/${d.id}`} className="hover:text-primary">
                          {d.title}
                        </Link>
                      </td>
                      <td className="py-3 px-3 text-muted">
                        {prog?.pagesRead.length ?? 0} / {d.pageCount}
                      </td>
                      <td className="py-3 px-3 text-muted">{formatHours(prog?.readingSeconds ?? 0)}</td>
                      <td className="py-3 px-3 text-muted">{d._count.conversations}</td>
                      <td className="py-3 px-3 text-muted">{d._count.quizzes}</td>
                      <td className="py-3 px-3 text-muted">{d._count.flashcards}</td>
                      <td className="py-3 pl-3 text-right">
                        <span className="inline-flex items-center gap-2">
                          <span className="hidden sm:inline-block h-1.5 w-16 rounded-full bg-background overflow-hidden">
                            <span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                          </span>
                          <strong className="text-foreground">{pct}%</strong>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
