"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Layers,
  RotateCw,
  Shuffle,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/empty-state";
import { useAppLanguage } from "@/components/providers";
import { cn } from "@/lib/utils/cn";
import type { FlashcardStatus, QuizDifficulty } from "@/types";

interface ReadyDoc {
  id: string;
  title: string;
}

interface FlashcardItem {
  id: string;
  question: string;
  answer: string;
  topic: string;
  sourcePage: number | null;
  difficulty: QuizDifficulty;
  status: FlashcardStatus;
  intervalDays: number;
  document: { id: string; title: string };
}

export default function FlashcardsPage() {
  const { language } = useAppLanguage();
  const queryClient = useQueryClient();

  const [docId, setDocId] = React.useState("");
  const [filterStatus, setFilterStatus] = React.useState("ALL");
  const [count, setCount] = React.useState("8");
  const [difficulty, setDifficulty] = React.useState<QuizDifficulty>("MEDIUM");
  const [idx, setIdx] = React.useState(0);
  const [flipped, setFlipped] = React.useState(false);

  const { data: docsRes } = useQuery<{ success: true; data: { items: ReadyDoc[] } }>({
    queryKey: ["documents-ready-fc"],
    queryFn: async () => {
      const res = await fetch("/api/documents?status=COMPLETED&limit=50");
      if (!res.ok) throw new Error("Failed to load docs.");
      return res.json();
    },
  });

  const { data: cardsRes, isLoading } = useQuery<{
    success: true;
    data: FlashcardItem[];
  }>({
    queryKey: ["flashcards", filterStatus],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (filterStatus !== "ALL") params.set("status", filterStatus);
      const res = await fetch(`/api/flashcards?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load flashcards.");
      return res.json();
    },
  });

  const docs = React.useMemo(() => docsRes?.data.items ?? [], [docsRes]);
  const effectiveDocId = docId || docs[0]?.id || "";
  const cards = cardsRes?.data ?? [];
  const active = cards[idx % Math.max(1, cards.length)] ?? null;

  const generateMutation = useMutation({
    mutationFn: async () => {
      if (!effectiveDocId) throw new Error("Select a processed document first.");
      const res = await fetch("/api/flashcards/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: effectiveDocId,
          count: Number(count),
          difficulty,
          language,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: { message?: string };
      } | null;
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message ?? "Failed to generate flashcards.");
      }
    },
    onSuccess: () => {
      setIdx(0);
      setFlipped(false);
      queryClient.invalidateQueries({ queryKey: ["flashcards"] });
      toast.success("New flashcards ready!");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const reviewMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: FlashcardStatus }) => {
      const res = await fetch(`/api/flashcards/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Failed to save review.");
    },
    onSuccess: (_, vars) => {
      toast.success(
        vars.status === "KNOWN" ? "Marked known (SM-2 updated)." : "Scheduled for revision."
      );
      setFlipped(false);
      setIdx((i) => i + 1);
      queryClient.invalidateQueries({ queryKey: ["flashcards"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/flashcards/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete card.");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["flashcards"] });
      toast.success("Flashcard deleted.");
    },
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Badge variant="violet" className="mb-2">
          SM-2 Spaced Repetition
        </Badge>
        <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-foreground">
          Flashcards Studio
        </h1>
        <p className="mt-1 text-sm text-muted">
          Flip, shuffle, and track known vs. revision cards with SM-2 scheduling.
        </p>
      </div>

      {/* Generator Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-border bg-surface p-4 shadow-subtle">
        <Select
          aria-label="Select document"
          value={effectiveDocId}
          onChange={setDocId}
          placeholder={docs.length ? "Select document" : "No ready PDFs"}
          className="flex-1 min-w-[200px]"
          options={docs.map((d) => ({ value: d.id, label: d.title }))}
        />
        <Select
          aria-label="Card count"
          value={count}
          onChange={setCount}
          className="w-28"
          options={[
            { value: "5", label: "5 cards" },
            { value: "8", label: "8 cards" },
            { value: "12", label: "12 cards" },
          ]}
        />
        <Select
          aria-label="Difficulty"
          value={difficulty}
          onChange={(v) => setDifficulty(v as QuizDifficulty)}
          className="w-28"
          options={[
            { value: "EASY", label: "Easy" },
            { value: "MEDIUM", label: "Medium" },
            { value: "HARD", label: "Hard" },
          ]}
        />
        <Button
          disabled={!effectiveDocId}
          isLoading={generateMutation.isPending}
          onClick={() => generateMutation.mutate()}
        >
          <Sparkles className="h-4 w-4" />
          Generate ({language})
        </Button>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {["ALL", "NEW", "REVISION", "LEARNING", "KNOWN"].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => {
              setFilterStatus(st);
              setIdx(0);
              setFlipped(false);
            }}
            className={cn(
              "rounded-full px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
              filterStatus === st
                ? "bg-primary text-white"
                : "bg-surface border border-border text-muted hover:text-foreground"
            )}
          >
            {st === "ALL" ? "All Cards" : st}
          </button>
        ))}
      </div>

      {!isLoading && !active ? (
        <EmptyState
          icon={<Layers className="h-5 w-5" />}
          title="No flashcards here yet"
          description="Generate a deck above from any indexed PDF document."
        />
      ) : active ? (
        <div className="space-y-4">
          <div
            role="button"
            tabIndex={0}
            onClick={() => setFlipped((f) => !f)}
            onKeyDown={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                setFlipped((f) => !f);
              }
            }}
            className="flex min-h-[290px] cursor-pointer flex-col items-center justify-center rounded-3xl border border-border bg-surface p-8 text-center shadow-card transition-all hover:border-primary/40"
          >
            <div className="mb-4 flex items-center gap-2">
              <Badge variant="violet">{active.topic}</Badge>
              {active.sourcePage && (
                <Badge variant="neutral">Page {active.sourcePage}</Badge>
              )}
              <Badge variant={active.status === "KNOWN" ? "success" : "peach"}>
                {active.status}
              </Badge>
            </div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted mb-2">
              {flipped ? "Answer" : "Question"}
            </p>
            <p className={cn("max-w-xl leading-relaxed text-foreground", flipped ? "text-lg" : "text-2xl font-bold")}>
              {flipped ? active.answer : active.question}
            </p>
            <span className="mt-6 inline-flex items-center gap-1.5 text-xs text-muted">
              <RotateCw className="h-3.5 w-3.5" />
              Click or press Space to flip
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setFlipped(false);
                  setIdx((i) => (i - 1 + cards.length) % cards.length);
                }}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Previous
              </Button>
              <span className="px-2 text-xs font-semibold text-foreground">
                {(idx % cards.length) + 1} / {cards.length}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setFlipped(false);
                  setIdx((i) => (i + 1) % cards.length);
                }}
              >
                Next
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Shuffle deck"
                onClick={() => {
                  setFlipped(false);
                  setIdx((i) => (i + Math.max(1, Math.floor(cards.length / 2))) % cards.length);
                }}
              >
                <Shuffle className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="peach"
                size="sm"
                onClick={() =>
                  reviewMutation.mutate({ id: active.id, status: "REVISION" })
                }
              >
                Mark for Revision
              </Button>
              <Button
                size="sm"
                className="bg-teal hover:bg-[#137b67]"
                onClick={() =>
                  reviewMutation.mutate({ id: active.id, status: "KNOWN" })
                }
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Known
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Delete flashcard"
                onClick={() => deleteMutation.mutate(active.id)}
              >
                <Trash2 className="h-4 w-4 text-muted hover:text-error-foreground" />
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
