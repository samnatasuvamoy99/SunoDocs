"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Award, Calendar, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LoadingState } from "@/components/ui/loading-state";
import { formatRelativeDate } from "@/lib/utils/format";

interface HistoryResponse {
  attempts: Array<{
    id: string;
    status: string;
    percentage: number;
    marksObtained: number;
    totalMarks: number;
    startedAt: string;
    exam: {
      id: string;
      title: string;
      subject: string;
      mode: string;
      difficulty: string;
    };
  }>;
  summary: {
    totalAttempts: number;
    completedCount: number;
    averagePercentage: number;
    bestPercentage: number;
  };
  trend: Array<{ label: string; percentage: number; date: string }>;
}

export default function ExamHistoryPage() {
  const { data: res, isLoading } = useQuery<{
    success: true;
    data: HistoryResponse;
  }>({
    queryKey: ["exams-history-full"],
    queryFn: async () => {
      const r = await fetch("/api/exams/history");
      if (!r.ok) throw new Error("Failed to load exam history.");
      return r.json();
    },
  });

  if (isLoading || !res?.data) {
    return <LoadingState label="Loading examination history…" />;
  }

  const { attempts, summary, trend } = res.data;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Exam History</h1>
          <p className="text-sm text-muted">
            Compare past attempts and track score growth over time.
          </p>
        </div>
        <Link href="/dashboard/exams">
          <Button variant="secondary" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" />
            Exam Studio
          </Button>
        </Link>
      </div>

      {/* Score Trend Bars */}
      {trend.length > 0 && (
        <div className="rounded-3xl border border-border bg-surface p-6 shadow-subtle">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-foreground">
            <Award className="h-4 w-4 text-primary" />
            Performance Trend (Avg {summary.averagePercentage}% · Best {summary.bestPercentage}%)
          </h2>
          <div className="flex h-40 items-end gap-3">
            {trend.map((pt, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
                <span className="text-[10px] font-bold text-primary">
                  {pt.percentage}%
                </span>
                <div className="w-full rounded-t-xl bg-primary-soft overflow-hidden h-28 flex items-end">
                  <div
                    className="w-full rounded-t-xl bg-primary transition-all"
                    style={{ height: `${Math.max(8, pt.percentage)}%` }}
                  />
                </div>
                <span className="max-w-full truncate text-[10px] text-muted">
                  {pt.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Attempts List */}
      <div className="space-y-3">
        {attempts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border-strong bg-surface p-10 text-center text-sm text-muted">
            No attempts recorded yet.
          </div>
        ) : (
          attempts.map((a) => (
            <div
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4 shadow-subtle"
            >
              <div>
                <p className="text-sm font-bold text-foreground">{a.exam.title}</p>
                <p className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                  <span>{a.exam.subject}</span>·
                  <span>{a.exam.mode.replace("_", " ")}</span>·
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    {formatRelativeDate(a.startedAt)}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                {a.status === "EVALUATED" ? (
                  <>
                    <Badge variant={a.percentage >= 70 ? "success" : "peach"}>
                      {a.marksObtained}/{a.totalMarks} ({a.percentage}%)
                    </Badge>
                    <Link href={`/dashboard/exams/results/${a.id}`}>
                      <Button variant="secondary" size="sm">
                        Review <ExternalLink className="h-3 w-3" />
                      </Button>
                    </Link>
                  </>
                ) : (
                  <Link href={`/dashboard/exams/attempt/${a.id}`}>
                    <Button size="sm">Resume</Button>
                  </Link>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
