"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Award,
  CheckCircle2,
  Clock,
  FileText,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LoadingState } from "@/components/ui/loading-state";
import { formatDuration } from "@/lib/utils/format";

interface ResultPayload {
  id: string;
  marksObtained: number;
  totalMarks: number;
  percentage: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  timeTakenSeconds: number;
  improvementNotes: {
    weakTopics?: string[];
    recommendations?: string[];
  } | null;
  exam: {
    id: string;
    title: string;
    subject: string;
    mode: string;
    documentIds: string[];
    questions: Array<{
      id: string;
      orderIndex: number;
      questionType: string;
      answerMethod: string;
      prompt: string;
      topic: string;
      difficulty: string;
      marks: number;
      expectedAnswer: string;
      sourceDocumentId: string | null;
      sourcePage: number | null;
    }>;
  };
  answers: Array<{
    questionId: string;
    selectedOption: string | null;
    writtenAnswer: string | null;
    audioTranscript: string | null;
  }>;
  evaluations: Array<{
    questionId: string;
    marksAwarded: number;
    maximumMarks: number;
    correctness: string;
    feedback: string;
    missingConcepts: string[];
    suggestedAnswer: string;
  }>;
}

export default function ExamResultsPage() {
  const params = useParams<{ attemptId: string }>();
  const attemptId = params?.attemptId ?? "";

  const { data: res, isLoading } = useQuery<{
    success: true;
    data: ResultPayload;
  }>({
    queryKey: ["exam-result", attemptId],
    enabled: Boolean(attemptId),
    queryFn: async () => {
      const r = await fetch(`/api/exams/attempts/${attemptId}/result`);
      if (!r.ok) throw new Error("Could not load result.");
      return r.json();
    },
  });

  if (isLoading || !res?.data) {
    return <LoadingState label="Loading detailed result analysis…" />;
  }

  const data = res.data;
  const answerMap = new Map(data.answers.map((a) => [a.questionId, a]));
  const evalMap = new Map(data.evaluations.map((e) => [e.questionId, e]));
  const weakTopics = data.improvementNotes?.weakTopics ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-primary/15 bg-gradient-to-r from-[#EEF0FB] via-[#FFFFFF] to-[#FFF0E6] p-6 shadow-subtle">
        <div>
          <Badge variant="violet" className="mb-2">
            {data.exam.mode.replace("_", " ")} · {data.exam.subject}
          </Badge>
          <h1 className="text-2xl font-bold text-foreground">{data.exam.title}</h1>
          <p className="mt-1 flex items-center gap-3 text-xs text-muted">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              Time taken: {formatDuration(data.timeTakenSeconds)}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-xs font-medium text-muted">Final Score</p>
            <p className="text-3xl font-extrabold text-primary">
              {data.marksObtained} / {data.totalMarks}
            </p>
            <p className="text-sm font-semibold text-teal">{data.percentage}%</p>
          </div>
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface text-orange shadow-subtle">
            <Award className="h-7 w-7" />
          </span>
        </div>
      </div>

      {/* Breakdown Metrics */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-surface p-4 text-center shadow-subtle">
          <p className="text-xs text-muted">Correct</p>
          <p className="text-2xl font-bold text-teal">{data.correctCount}</p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4 text-center shadow-subtle">
          <p className="text-xs text-muted">Incorrect</p>
          <p className="text-2xl font-bold text-error-foreground">{data.incorrectCount}</p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4 text-center shadow-subtle">
          <p className="text-xs text-muted">Unanswered</p>
          <p className="text-2xl font-bold text-foreground">{data.unansweredCount}</p>
        </div>
      </div>

      {/* AI Improvement Suggestions */}
      <div className="rounded-2xl border border-border bg-surface p-5 shadow-subtle space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
            <Sparkles className="h-4 w-4 text-primary" />
            AI Improvement Suggestions
          </h2>
          {weakTopics.length > 0 && (
            <Link
              href={`/dashboard/exams?weakTopics=${encodeURIComponent(weakTopics.join(","))}&docs=${encodeURIComponent(data.exam.documentIds.join(","))}`}
            >
              <Button variant="orange" size="sm">
                Generate Practice Exam
              </Button>
            </Link>
          )}
        </div>
        <ul className="list-disc pl-5 space-y-1 text-sm text-muted">
          {(data.improvementNotes?.recommendations ?? []).map((rec) => (
            <li key={rec}>{rec}</li>
          ))}
        </ul>
      </div>

      {/* Answer Review */}
      <div className="space-y-4">
        <h2 className="text-sm font-bold text-foreground">Detailed Answer Review</h2>
        {data.exam.questions.map((q, idx) => {
          const ans = answerMap.get(q.id);
          const ev = evalMap.get(q.id);
          const studentText =
            ans?.selectedOption || ans?.audioTranscript || ans?.writtenAnswer || "(No answer)";
          const good = (ev?.marksAwarded ?? 0) >= q.marks * 0.65;

          return (
            <div
              key={q.id}
              className="rounded-2xl border border-border bg-surface p-5 shadow-subtle space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {good ? (
                    <CheckCircle2 className="h-4 w-4 text-teal" />
                  ) : (
                    <XCircle className="h-4 w-4 text-error-foreground" />
                  )}
                  <span className="text-sm font-bold text-foreground">
                    Q{idx + 1}. {q.topic}
                  </span>
                  <Badge variant="neutral">{q.answerMethod}</Badge>
                </div>
                <Badge variant={good ? "success" : "peach"}>
                  {ev?.marksAwarded ?? 0} / {q.marks} marks ({ev?.correctness ?? "UNANSWERED"})
                </Badge>
              </div>

              <p className="text-sm font-medium text-foreground">{q.prompt}</p>

              <div className="grid gap-3 md:grid-cols-2 text-xs">
                <div className="rounded-xl border border-border bg-background p-3">
                  <p className="font-semibold text-muted mb-1">Your Answer</p>
                  <p className="whitespace-pre-wrap text-foreground">{studentText}</p>
                </div>
                <div className="rounded-xl border border-teal/20 bg-teal-soft/45 p-3">
                  <p className="font-semibold text-teal mb-1">Expected Answer</p>
                  <p className="whitespace-pre-wrap text-foreground">
                    {ev?.suggestedAnswer || q.expectedAnswer}
                  </p>
                </div>
              </div>

              {ev?.feedback && (
                <p className="text-xs leading-relaxed text-muted">
                  <strong className="text-foreground">Feedback:</strong> {ev.feedback}
                </p>
              )}

              {q.sourceDocumentId && q.sourcePage && (
                <Link
                  href={`/dashboard/reader/${q.sourceDocumentId}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-primary-soft px-2.5 py-1 text-[11px] font-medium text-primary"
                >
                  <FileText className="h-3 w-3" />
                  Source: Page {q.sourcePage}
                </Link>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex gap-2">
        <Link href="/dashboard/exams">
          <Button variant="secondary">Back to Exam Studio</Button>
        </Link>
        <Link href="/dashboard/exams/history">
          <Button variant="ghost">View Full History</Button>
        </Link>
      </div>
    </div>
  );
}
