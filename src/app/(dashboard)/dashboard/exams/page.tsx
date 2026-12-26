"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ClipboardList,
  Clock,
  History,
  Mic,
  PenLine,
  Play,
  Sparkles,
  Trash2,
  Award,
  Layers,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { LoadingState } from "@/components/ui/loading-state";
import { useAppLanguage } from "@/components/providers";
import { cn } from "@/lib/utils/cn";
import type { LanguageCode } from "@/types";

interface ReadyDoc {
  id: string;
  title: string;
  pageCount: number;
}

interface ExamSummary {
  id: string;
  title: string;
  subject: string;
  mode: "WRITTEN" | "AUDIO_VIVA" | "MIXED";
  difficulty: "EASY" | "MEDIUM" | "HARD";
  language: string;
  durationMinutes: number;
  totalMarks: number;
  questionCount: number;
  createdAt: string;
  attempts: Array<{
    id: string;
    status: string;
    percentage: number;
    marksObtained: number;
    totalMarks: number;
  }>;
  _count: { questions: number; attempts: number };
}

interface HistoryStats {
  summary: {
    totalAttempts: number;
    completedCount: number;
    averagePercentage: number;
    bestPercentage: number;
  };
}

const QUESTION_TYPES = [
  { id: "MCQ", label: "MCQ" },
  { id: "TRUE_FALSE", label: "True / False" },
  { id: "SHORT_ANSWER", label: "Short Answer" },
  { id: "LONG_ANSWER", label: "Long Answer" },
  { id: "CONCEPTUAL", label: "Conceptual" },
  { id: "NUMERICAL", label: "Numerical" },
  { id: "APPLICATION", label: "Application" },
  { id: "SCENARIO", label: "Scenario" },
] as const;

function ExamsDashboardInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { language: appLang } = useAppLanguage();
  const queryClient = useQueryClient();

  const weakFromQuery = searchParams.get("weakTopics");
  const docsFromQuery = searchParams.get("docs");

  const [selectedDocIds, setSelectedDocIds] = React.useState<string[]>(() =>
    docsFromQuery ? docsFromQuery.split(",").filter(Boolean) : []
  );
  const [title, setTitle] = React.useState("");
  const [subject, setSubject] = React.useState("Computer Science");
  const [chapterTopic, setChapterTopic] = React.useState(() =>
    weakFromQuery ? weakFromQuery.replace(/,/g, ", ") : ""
  );
  const [mode, setMode] = React.useState<"WRITTEN" | "AUDIO_VIVA" | "MIXED">("WRITTEN");
  const [difficulty, setDifficulty] = React.useState<"EASY" | "MEDIUM" | "HARD">("MEDIUM");
  const [examLang, setExamLang] = React.useState<LanguageCode>(appLang);
  const [questionCount, setQuestionCount] = React.useState("5");
  const [durationMinutes, setDurationMinutes] = React.useState("20");
  const [totalMarks, setTotalMarks] = React.useState("20");
  const [negativeMarking, setNegativeMarking] = React.useState("0");
  const [questionTypes, setQuestionTypes] = React.useState<string[]>([
    "MCQ",
    "SHORT_ANSWER",
    "CONCEPTUAL",
  ]);
  const [preserveTechTerms, setPreserveTechTerms] = React.useState(true);
  const [includeExternal, setIncludeExternal] = React.useState(false);

  const { data: docsRes } = useQuery<{
    success: true;
    data: { items: ReadyDoc[] };
  }>({
    queryKey: ["documents-ready-exams"],
    queryFn: async () => {
      const res = await fetch("/api/documents?status=COMPLETED&limit=50");
      if (!res.ok) throw new Error("Failed to load documents.");
      return res.json();
    },
  });

  const { data: examsRes } = useQuery<{ success: true; data: ExamSummary[] }>({
    queryKey: ["exams-list"],
    queryFn: async () => {
      const res = await fetch("/api/exams");
      if (!res.ok) throw new Error("Failed to load exams.");
      return res.json();
    },
  });

  const { data: historyRes } = useQuery<{ success: true; data: HistoryStats }>({
    queryKey: ["exams-history-summary"],
    queryFn: async () => {
      const res = await fetch("/api/exams/history");
      if (!res.ok) throw new Error("Failed to load stats.");
      return res.json();
    },
  });

  const readyDocs = React.useMemo(() => docsRes?.data.items ?? [], [docsRes]);
  const effectiveDocIds =
    selectedDocIds.length > 0
      ? selectedDocIds
      : readyDocs[0]
        ? [readyDocs[0].id]
        : [];
  const exams = examsRes?.data ?? [];
  const stats = historyRes?.data.summary ?? {
    totalAttempts: 0,
    completedCount: 0,
    averagePercentage: 0,
    bestPercentage: 0,
  };

  const toggleDoc = (id: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleType = (id: string) => {
    setQuestionTypes((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((x) => x !== id)
          : prev
        : [...prev, id]
    );
  };

  const generateMutation = useMutation({
    mutationFn: async () => {
      if (effectiveDocIds.length === 0) {
        throw new Error("Upload and process at least one PDF first.");
      }
      const res = await fetch("/api/exams/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || undefined,
          subject: subject.trim() || "General",
          documentIds: effectiveDocIds,
          chapterTopic: chapterTopic.trim() || undefined,
          mode,
          difficulty,
          language: examLang,
          questionCount: Number(questionCount),
          durationMinutes: Number(durationMinutes),
          totalMarks: Number(totalMarks),
          negativeMarking: Number(negativeMarking),
          questionTypes,
          preserveTechTerms,
          includeExternal,
          ...(weakFromQuery
            ? { weakTopics: weakFromQuery.split(",").filter(Boolean) }
            : {}),
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: { message?: string };
        data?: { id: string };
      } | null;
      if (!res.ok || !json?.success || !json.data) {
        throw new Error(json?.error?.message ?? "Failed to generate exam.");
      }
      return json.data;
    },
    onSuccess: async (exam) => {
      toast.success("Exam paper generated! Starting your session…");
      queryClient.invalidateQueries({ queryKey: ["exams-list"] });
      const startRes = await fetch(`/api/exams/${exam.id}/start`, {
        method: "POST",
      });
      const startJson = (await startRes.json().catch(() => null)) as {
        data?: { id: string };
      } | null;
      if (startRes.ok && startJson?.data?.id) {
        router.push(`/dashboard/exams/attempt/${startJson.data.id}`);
      }
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const startExam = async (examId: string) => {
    try {
      const res = await fetch(`/api/exams/${examId}/start`, { method: "POST" });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: { id: string };
      } | null;
      if (!res.ok || !json?.success || !json.data) {
        throw new Error("Could not start exam.");
      }
      router.push(`/dashboard/exams/attempt/${json.data.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Start failed.");
    }
  };

  const deleteMutation = useMutation({
    mutationFn: async (examId: string) => {
      const res = await fetch(`/api/exams/${examId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete exam.");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["exams-list"] });
      toast.success("Exam deleted.");
    },
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-foreground">
            AI Mock Exam &amp; Viva Studio
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            Create realistic written, audio/viva, or mixed examinations grounded in your PDFs.
          </p>
        </div>
        <Link href="/dashboard/exams/history">
          <Button variant="secondary" size="sm">
            <History className="h-4 w-4" />
            Exam History
          </Button>
        </Link>
      </div>

      {/* KPI Row */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Exams Taken", value: stats.totalAttempts, icon: ClipboardList, tint: "bg-primary-soft text-primary" },
          { label: "Evaluated", value: stats.completedCount, icon: Layers, tint: "bg-teal-soft text-teal" },
          { label: "Average Score", value: `${stats.averagePercentage}%`, icon: Award, tint: "bg-peach text-orange" },
          { label: "Best Score", value: `${stats.bestPercentage}%`, icon: Sparkles, tint: "bg-primary-soft text-primary" },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="flex items-center gap-3.5 rounded-2xl border border-border bg-surface p-4 shadow-subtle"
            >
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${kpi.tint}`}>
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs text-muted">{kpi.label}</p>
                <p className="text-xl font-bold text-foreground">{kpi.value}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create Examination Studio */}
      <div className="rounded-3xl border border-border bg-surface p-4 sm:p-6 shadow-subtle space-y-5">
        <div>
          <h2 className="text-lg font-bold text-foreground">Create Examination</h2>
          <p className="text-xs text-muted">
            {weakFromQuery
              ? `Targeted practice mode pre-loaded for weak topics: ${weakFromQuery}`
              : "Questions are grounded strictly in your selected PDFs with server-verified page references."}
          </p>
        </div>

        {/* Mode Selector */}
        <div className="grid gap-3 sm:grid-cols-3">
          {(
            [
              { id: "WRITTEN", title: "Written Exam", desc: "MCQs, short, long & numerical answers with timer", icon: PenLine },
              { id: "AUDIO_VIVA", title: "Audio / Viva Exam", desc: "AI examiner speaks; answer using your mic", icon: Mic },
              { id: "MIXED", title: "Mixed Mode", desc: "Combine written & spoken viva questions", icon: Layers },
            ] as const
          ).map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={cn(
                  "rounded-2xl border p-4 text-left transition-all cursor-pointer",
                  active
                    ? "border-primary bg-primary-soft/65 shadow-subtle"
                    : "border-border bg-background hover:border-primary/40"
                )}
              >
                <div className="flex items-center gap-2 font-semibold text-sm text-foreground">
                  <Icon className={cn("h-4 w-4", active ? "text-primary" : "text-muted")} />
                  {m.title}
                </div>
                <p className="mt-1 text-xs text-muted">{m.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Study Materials Multi-Select */}
        <div>
          <label className="mb-2 block text-xs font-semibold text-foreground">
            Study Materials ({effectiveDocIds.length} selected)
          </label>
          {readyDocs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border-strong bg-background p-4 text-xs text-muted">
              No ready PDFs found.{" "}
              <Link href="/dashboard/library" className="text-primary font-semibold underline">
                Upload a PDF
              </Link>{" "}
              first to generate an exam.
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {readyDocs.map((doc) => {
                const selected = effectiveDocIds.includes(doc.id);
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => toggleDoc(doc.id)}
                    className={cn(
                      "rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                      selected
                        ? "border-primary bg-primary text-white"
                        : "border-border bg-background text-foreground hover:border-primary/40"
                    )}
                  >
                    {doc.title} ({doc.pageCount}p)
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Configuration Fields */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            placeholder="Exam title (optional)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Input
            placeholder="Subject (e.g., DBMS)"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
          <Input
            placeholder="Chapter / Topic focus (optional)"
            value={chapterTopic}
            onChange={(e) => setChapterTopic(e.target.value)}
          />
          <Select
            aria-label="Exam language"
            value={examLang}
            onChange={(v) => setExamLang(v as LanguageCode)}
            options={[
              { value: "en-IN", label: "English (en-IN)" },
              { value: "bn-IN", label: "বাংলা (bn-IN)" },
              { value: "hi-IN", label: "हिन्दी (hi-IN)" },
            ]}
          />
          <Select
            aria-label="Difficulty"
            value={difficulty}
            onChange={(v) => setDifficulty(v as "EASY" | "MEDIUM" | "HARD")}
            options={[
              { value: "EASY", label: "Easy" },
              { value: "MEDIUM", label: "Medium" },
              { value: "HARD", label: "Hard" },
            ]}
          />
          <Select
            aria-label="Question count"
            value={questionCount}
            onChange={setQuestionCount}
            options={[
              { value: "3", label: "3 Questions" },
              { value: "5", label: "5 Questions" },
              { value: "8", label: "8 Questions" },
              { value: "10", label: "10 Questions" },
              { value: "15", label: "15 Questions" },
            ]}
          />
          <Input
            type="number"
            min={5}
            max={180}
            placeholder="Duration (minutes)"
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="number"
              min={3}
              max={200}
              placeholder="Total marks"
              value={totalMarks}
              onChange={(e) => setTotalMarks(e.target.value)}
            />
            <Input
              type="number"
              min={0}
              max={5}
              step={0.25}
              placeholder="-Neg"
              value={negativeMarking}
              onChange={(e) => setNegativeMarking(e.target.value)}
            />
          </div>
        </div>

        {/* Question Types */}
        {mode !== "AUDIO_VIVA" && (
          <div>
            <label className="mb-2 block text-xs font-semibold text-foreground">
              Question Types
            </label>
            <div className="flex flex-wrap gap-2">
              {QUESTION_TYPES.map((qt) => {
                const on = questionTypes.includes(qt.id);
                return (
                  <button
                    key={qt.id}
                    type="button"
                    onClick={() => toggleType(qt.id)}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                      on
                        ? "border-primary bg-primary-soft text-primary"
                        : "border-border bg-background text-muted hover:text-foreground"
                    )}
                  >
                    {qt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Toggles + Submit */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
          <div className="flex flex-wrap gap-4 text-xs text-foreground">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={preserveTechTerms}
                onChange={(e) => setPreserveTechTerms(e.target.checked)}
                className="accent-primary"
              />
              Preserve English technical terms
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeExternal}
                onChange={(e) => setIncludeExternal(e.target.checked)}
                className="accent-primary"
              />
              Allow closely related curriculum knowledge
            </label>
          </div>

          <Button
            variant="orange"
            size="lg"
            disabled={effectiveDocIds.length === 0}
            isLoading={generateMutation.isPending}
            onClick={() => generateMutation.mutate()}
          >
            <Sparkles className="h-4 w-4" />
            Generate &amp; Start Exam
          </Button>
        </div>
      </div>

      {/* Saved Exams */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-foreground">
          Your Generated Examinations ({exams.length})
        </h2>
        {exams.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border-strong bg-surface p-8 text-center text-xs text-muted">
            No examinations generated yet. Configure one above to start practicing.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {exams.map((exam) => {
              const latest = exam.attempts[0];
              return (
                <div
                  key={exam.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-surface p-5 shadow-subtle"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-foreground">
                        {exam.title}
                      </h3>
                      <Badge variant={exam.mode === "AUDIO_VIVA" ? "peach" : "violet"}>
                        {exam.mode.replace("_", " ")}
                      </Badge>
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span>{exam.subject}</span>·
                      <span>{exam.questionCount}Q</span>·
                      <span>{exam.totalMarks} marks</span>·
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {exam.durationMinutes}m
                      </span>
                      · <span>{exam.language}</span>
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => startExam(exam.id)}>
                        <Play className="h-3.5 w-3.5" />
                        {latest?.status === "IN_PROGRESS" ? "Resume" : "Start"}
                      </Button>
                      {latest?.status === "EVALUATED" && (
                        <Link href={`/dashboard/exams/results/${latest.id}`}>
                          <Button variant="secondary" size="sm">
                            Result ({latest.percentage}%)
                          </Button>
                        </Link>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteMutation.mutate(exam.id)}
                      aria-label="Delete exam"
                      className="rounded-lg p-1.5 text-muted hover:bg-error/50 hover:text-error-foreground cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default function ExamsDashboardPage() {
  return (
    <React.Suspense fallback={<LoadingState label="Loading Exam Studio…" />}>
      <ExamsDashboardInner />
    </React.Suspense>
  );
}
