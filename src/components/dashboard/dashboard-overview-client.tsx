"use client";

import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  FileText,
  Headphones,
  HelpCircle,
  Layers,
  MessageSquare,
  Sparkles,
  Star,
  Upload,
} from "lucide-react";
import { useAppLanguage } from "@/components/providers";
import { formatHours, formatRelativeDate } from "@/lib/utils/format";

export interface DashboardOverviewProps {
  firstName: string;
  totalDocuments: number;
  questionsAsked: number;
  totalReadingSeconds: number;
  totalPagesRead: number;
  quizzesCompleted: number;
  averageQuizScore: number;
  overallProgressPercent: number;
  flashcardsKnown: number;
  flashcardsTotal: number;
  audioCount: number;
  recentActivity: Array<{
    id: string;
    documentId: string;
    documentTitle: string;
    summary: string;
    createdAt: string;
  }>;
}

function CircularProgressRing({ percent }: { percent: number }) {
  const safe = Math.max(0, Math.min(100, percent));
  const r = 40;
  const circumference = 2 * Math.PI * r;
  const offset = circumference - (safe / 100) * circumference;

  return (
    <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
      <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
        <circle cx="48" cy="48" r={r} fill="none" stroke="#E5EAF2" strokeWidth="9" />
        <circle
          cx="48"
          cy="48"
          r={r}
          fill="none"
          stroke="#178F78"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="absolute text-lg font-bold tracking-tight text-foreground">
        {safe}%
      </span>
    </div>
  );
}

export function DashboardOverviewClient(props: DashboardOverviewProps) {
  const { t } = useAppLanguage();

  const quickActions = [
    { label: t.overview.summarize, href: "/dashboard/library", icon: FileText, tint: "bg-primary-soft text-primary" },
    { label: t.overview.generateQuiz, href: "/dashboard/quizzes", icon: HelpCircle, tint: "bg-surface-muted text-foreground" },
    { label: t.overview.flashcards, href: "/dashboard/flashcards", icon: Layers, tint: "bg-primary-soft text-primary" },
    { label: t.overview.listenAudio, href: "/dashboard/audio", icon: Headphones, tint: "bg-peach text-[#d4692b]" },
  ];

  const kpis = [
    {
      label: t.overview.documents,
      value: String(props.totalDocuments),
      sub: props.totalDocuments === 0 ? t.overview.uploadFirstPdf : t.overview.inYourLibrary,
      icon: BookOpen,
      cardBg: "bg-[#F4F6FD] border-[#E3E8F8]",
      iconBg: "bg-primary-soft text-primary",
    },
    {
      label: t.overview.questionsAsked,
      value: String(props.questionsAsked),
      sub: t.overview.last30Days,
      icon: MessageSquare,
      cardBg: "bg-[#EFFAF7] border-[#D8EFE9]",
      iconBg: "bg-teal-soft text-teal",
    },
    {
      label: t.overview.learningTime,
      value: formatHours(props.totalReadingSeconds),
      sub: t.overview.pagesRead(props.totalPagesRead),
      icon: Headphones,
      cardBg: "bg-[#F5F3FE] border-[#E6E2F9]",
      iconBg: "bg-[#ECE7FD] text-[#5B4BD5]",
    },
    {
      label: t.overview.accuracy,
      value: props.quizzesCompleted > 0 ? `${props.averageQuizScore}%` : "—",
      sub: props.quizzesCompleted > 0 ? t.overview.quizzesTaken(props.quizzesCompleted) : t.overview.takeQuizYet,
      icon: Star,
      cardBg: "bg-[#FFF6F0] border-[#F8E4D5]",
      iconBg: "bg-peach text-orange",
    },
  ];

  return (
    <div className="mx-auto w-full min-w-0 max-w-6xl space-y-5">
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="min-w-0 space-y-5 lg:col-span-8">
          <div className="flex items-start justify-between gap-4 pt-1">
            <div className="min-w-0">
              <h1 className="break-words text-2xl sm:text-[30px] font-bold tracking-tight text-foreground">
                {t.overview.welcomeBack(props.firstName)}
              </h1>
              <p className="mt-1 text-sm text-muted">{t.overview.subtitle}</p>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-3xl border border-[#DCE3F5] bg-gradient-to-br from-[#EEF2FC] via-[#F7F9FE] to-[#FFFFFF] p-5 sm:p-8 shadow-subtle">
            <div className="relative z-10 flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
              <div className="max-w-md space-y-3">
                <h2 className="text-xl sm:text-[26px] font-bold leading-[1.2] tracking-tight text-foreground">
                  {t.overview.heroTitle}
                </h2>
                <p className="text-sm font-medium text-muted">
                  {t.overview.heroTagline}
                </p>
                <div className="pt-1">
                  <Link
                    href="/dashboard/library"
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-orange px-6 text-sm font-semibold text-white shadow-subtle transition-all hover:bg-orange-hover active:scale-[0.99]"
                  >
                    <Upload className="h-4 w-4" />
                    {t.overview.uploadPdf}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>

              <div className="hidden sm:flex shrink-0 items-center justify-center pr-2">
                <svg width="156" height="132" viewBox="0 0 156 132" fill="none" aria-hidden="true">
                  <ellipse cx="78" cy="116" rx="58" ry="10" fill="#DCE4F6" />
                  <rect x="26" y="88" width="104" height="22" rx="7" fill="#E9864A" />
                  <rect x="30" y="92" width="96" height="6" rx="3" fill="#F8C6A3" opacity="0.7" />
                  <rect x="34" y="64" width="92" height="22" rx="7" fill="#4656C8" />
                  <rect x="38" y="68" width="84" height="6" rx="3" fill="#A5B0EE" opacity="0.65" />
                  <rect x="52" y="16" width="54" height="64" rx="10" transform="rotate(-6 52 16)" fill="#FFFFFF" stroke="#D5DDE9" strokeWidth="2" />
                  <rect x="61" y="28" width="32" height="5" rx="2.5" transform="rotate(-6 61 28)" fill="#4656C8" opacity="0.85" />
                  <rect x="62" y="40" width="36" height="4" rx="2" transform="rotate(-6 62 40)" fill="#CBD5E1" />
                  <rect x="63" y="50" width="28" height="4" rx="2" transform="rotate(-6 63 50)" fill="#CBD5E1" />
                  <rect x="64" y="60" width="24" height="4" rx="2" transform="rotate(-6 64 60)" fill="#178F78" opacity="0.75" />
                  <circle cx="122" cy="30" r="8" fill="#178F78" opacity="0.18" />
                  <circle cx="122" cy="30" r="3.5" fill="#178F78" />
                </svg>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 min-[340px]:grid-cols-2 sm:grid-cols-4 sm:gap-3.5">
            {kpis.map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div key={kpi.label} className={`min-w-0 rounded-2xl border p-3.5 sm:p-4 shadow-subtle ${kpi.cardBg}`}>
                  <div className={`mb-3 flex h-9 w-9 items-center justify-center rounded-xl ${kpi.iconBg}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="text-2xl font-bold tracking-tight text-foreground">
                    {kpi.value}
                  </div>
                  <div className="mt-0.5 text-xs font-medium text-foreground">
                    {kpi.label}
                  </div>
                  <div className="mt-1 text-[11px] font-medium text-teal">
                    {kpi.sub}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="min-w-0 space-y-5 lg:col-span-4">
          <div className="rounded-2xl border border-border bg-surface p-5 shadow-subtle">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-foreground">
                {t.overview.yourProgress}
              </h2>
              <Link href="/dashboard/analytics" className="text-xs font-semibold text-primary hover:underline">
                {t.overview.viewDetails}
              </Link>
            </div>
            <div className="mt-4 flex items-center gap-4">
              <CircularProgressRing percent={props.overallProgressPercent} />
              <div className="space-y-1">
                <p className="text-base font-bold leading-snug text-foreground">
                  {t.overview.learningProgress}
                </p>
                <p className="text-xs font-medium text-teal">
                  {t.overview.cardsMastered(props.flashcardsKnown, props.flashcardsTotal)}
                </p>
                <p className="text-[11px] text-muted">
                  {t.overview.audioSaved(props.audioCount)}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-5 shadow-subtle">
            <h2 className="text-sm font-bold text-foreground">
              {t.overview.quickActions}
            </h2>
            <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-2">
              {quickActions.map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.href + action.label}
                    href={action.href}
                    className="group flex flex-col items-center gap-1.5 text-center"
                  >
                    <span className={`flex h-11 w-11 items-center justify-center rounded-2xl transition-transform group-hover:-translate-y-0.5 ${action.tint}`}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-[11px] font-medium leading-tight text-foreground">
                      {action.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-5 shadow-subtle">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-foreground">
                {t.overview.recentActivity}
              </h2>
              <Link href="/dashboard/chat" className="text-xs font-semibold text-primary hover:underline">
                {t.overview.viewAll}
              </Link>
            </div>
            <div className="mt-3.5 space-y-2.5">
              {props.recentActivity.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border-strong bg-background px-3 py-5 text-center text-xs text-muted">
                  <Sparkles className="mx-auto mb-1.5 h-4 w-4 text-primary" />
                  {t.overview.noActivity}
                </div>
              ) : (
                props.recentActivity.map((item) => (
                  <Link
                    key={item.id}
                    href={`/dashboard/reader/${item.documentId}`}
                    className="flex items-start gap-3 rounded-xl bg-background p-2.5 hover:bg-primary-soft/50 transition-colors"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-error text-error-foreground text-[10px] font-bold">
                      PDF
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-semibold text-foreground">
                          {item.documentTitle}
                        </p>
                        <span className="shrink-0 text-[10px] text-muted">
                          {formatRelativeDate(item.createdAt)}
                        </span>
                      </div>
                      <p className="truncate text-[11px] text-muted">
                        {item.summary}
                      </p>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
