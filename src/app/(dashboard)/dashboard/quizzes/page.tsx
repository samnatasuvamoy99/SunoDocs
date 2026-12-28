"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ClipboardCheck,
  Shuffle,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { useAppLanguage } from "@/components/providers";
import { cn } from "@/lib/utils/cn";
import type { FlashcardStatus, QuizDifficulty, QuizQuestionType } from "@/types";

interface ReadyDoc {
  id: string;
  title: string;
  pageCount: number;
}

interface QuizQuestion {
  id: string;
  orderIndex: number;
  questionType: QuizQuestionType;
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  sourcePage: number | null;
}

interface QuizRecord {
  id: string;
  title: string;
  difficulty: QuizDifficulty;
  language: string;
  questionCount: number;
  document: { id: string; title: string } | null;
  questions?: QuizQuestion[];
  _count?: { questions: number; attempts: number };
}

interface FlashcardItem {
  id: string;
  question: string;
  answer: string;
  topic: string;
  sourcePage: number | null;
  status: FlashcardStatus;
  document: { id: string; title: string };
}

interface QuizResultItem {
  questionId: string;
  selectedAnswer: string;
  isCorrect: boolean;
  correctAnswer: string;
  explanation: string;
  sourcePage: number | null;
}

export default function QuizzesPage() {
  const { language, t } = useAppLanguage();
  const queryClient = useQueryClient();

  const [docId, setDocId] = React.useState("");
  const [questionType, setQuestionType] = React.useState<QuizQuestionType>("MCQ");
  const [difficulty, setDifficulty] = React.useState<QuizDifficulty>("MEDIUM");
  const [questionCount, setQuestionCount] = React.useState("5");

  const [activeQuiz, setActiveQuiz] = React.useState<QuizRecord | null>(null);
  const [answers, setAnswers] = React.useState<Record<string, string>>({});
  const submissionKey = React.useRef("");
  const openedFromUrl = React.useRef(false);
  const [results, setResults] = React.useState<{
    score: number;
    totalQuestions: number;
    percentage: number;
    results: QuizResultItem[];
  } | null>(null);

  // Flashcard widget state (right column matching reference image)
  const [cardIndex, setCardIndex] = React.useState(0);
  const [flipped, setFlipped] = React.useState(false);

  const { data: docsRes } = useQuery<{
    success: true;
    data: { items: ReadyDoc[] };
  }>({
    queryKey: ["documents-ready-quiz"],
    queryFn: async () => {
      const res = await fetch("/api/documents?status=COMPLETED&limit=50");
      if (!res.ok) throw new Error("Failed to load documents.");
      return res.json();
    },
  });

  const { data: quizzesRes } = useQuery<{ success: true; data: QuizRecord[] }>({
    queryKey: ["quizzes"],
    queryFn: async () => {
      const res = await fetch("/api/quizzes");
      if (!res.ok) throw new Error("Failed to load quizzes.");
      return res.json();
    },
  });

  const { data: cardsRes } = useQuery<{
    success: true;
    data: FlashcardItem[];
  }>({
    queryKey: ["flashcards"],
    queryFn: async () => {
      const res = await fetch("/api/flashcards");
      if (!res.ok) throw new Error("Failed to load flashcards.");
      return res.json();
    },
  });

  const readyDocs = React.useMemo(() => docsRes?.data.items ?? [], [docsRes]);
  const effectiveDocId = docId || readyDocs[0]?.id || "";
  const quizzes = quizzesRes?.data ?? [];
  const cards = React.useMemo(() => cardsRes?.data ?? [], [cardsRes]);
  const activeCard = cards[cardIndex % Math.max(1, cards.length)] ?? null;

  const generateQuizMutation = useMutation({
    mutationFn: async () => {
      if (!effectiveDocId) throw new Error("Upload and process a PDF first.");
      const res = await fetch("/api/quizzes/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: effectiveDocId,
          questionCount: Number(questionCount),
          difficulty,
          questionTypes: [questionType],
          language,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: { message?: string };
        data?: QuizRecord;
      } | null;
      if (!res.ok || !json?.success || !json.data) {
        throw new Error(json?.error?.message ?? "Quiz generation failed.");
      }
      return json.data;
    },
    onSuccess: (quiz) => {
      setActiveQuiz(quiz);
      submissionKey.current = crypto.randomUUID();
      setAnswers({});
      setResults(null);
      queryClient.invalidateQueries({ queryKey: ["quizzes"] });
      toast.success(`Generated ${quiz.questionCount} validated questions!`);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const openQuiz = async (quizId: string) => {
    try {
      const res = await fetch(`/api/quizzes/${quizId}`);
      if (!res.ok) throw new Error("Could not load quiz.");
      const json = (await res.json()) as { data: QuizRecord };
      setActiveQuiz(json.data);
      submissionKey.current = crypto.randomUUID();
      setAnswers({});
      setResults(null);
    } catch {
      toast.error("Failed to open quiz.");
    }
  };

  React.useEffect(() => {
    const quizId = new URLSearchParams(window.location.search).get("quiz");
    if (!quizId || openedFromUrl.current) return;
    openedFromUrl.current = true;
    let cancelled = false;
    fetch(`/api/quizzes/${encodeURIComponent(quizId)}`)
      .then(async response => {
        const json = await response.json();
        if (!response.ok) throw new Error(json.error?.message ?? "Could not load assessment.");
        if (!cancelled) {
          setActiveQuiz(json.data);
          submissionKey.current = crypto.randomUUID();
          setAnswers({}); setResults(null);
        }
      }).catch((error: Error) => toast.error(error.message));
    return () => { cancelled = true; openedFromUrl.current = false; };
  }, []);

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!activeQuiz?.questions) return;
      const payload = activeQuiz.questions.map((q) => ({
        questionId: q.id,
        selectedAnswer: answers[q.id] ?? "",
      }));
      const res = await fetch(`/api/quizzes/${activeQuiz.id}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: payload, submissionKey: submissionKey.current || (submissionKey.current = crypto.randomUUID()) }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: { message?: string };
        data?: typeof results;
      } | null;
      if (!res.ok || !json?.success || !json.data) {
        throw new Error(json?.error?.message ?? "Submission failed.");
      }
      return json.data;
    },
    onSuccess: (res) => {
      if (res) {
        setResults(res);
        toast.success(`Score: ${res.score}/${res.totalQuestions} (${res.percentage}%)`);
        queryClient.invalidateQueries({ queryKey: ["quizzes"] });
      }
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const generateCardsMutation = useMutation({
    mutationFn: async () => {
      if (!effectiveDocId) throw new Error("Upload and process a PDF first.");
      const res = await fetch("/api/flashcards/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: effectiveDocId,
          count: 6,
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
      setCardIndex(0);
      setFlipped(false);
      queryClient.invalidateQueries({ queryKey: ["flashcards"] });
      toast.success("Flashcard deck generated!");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const reviewCardMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: FlashcardStatus }) => {
      const res = await fetch(`/api/flashcards/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Failed to save review.");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["flashcards"] });
      setFlipped(false);
      setCardIndex((i) => i + 1);
    },
  });

  const deleteQuizMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/quizzes/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete quiz.");
    },
    onSuccess: (_, id) => {
      if (activeQuiz?.id === id) setActiveQuiz(null);
      queryClient.invalidateQueries({ queryKey: ["quizzes"] });
      toast.success("Quiz deleted.");
    },
  });

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Side-by-side 2-column layout matching reference image */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* LEFT: Quiz Generator */}
        <div className="rounded-3xl border border-border bg-surface p-6 shadow-subtle lg:col-span-6 space-y-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {t.quizzes.title}
            </h1>
            <p className="mt-0.5 text-sm text-muted">
              {t.quizzes.subtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Select
              aria-label="Select document"
              value={effectiveDocId}
              onChange={setDocId}
              placeholder={readyDocs.length ? "Select document" : "No ready PDFs"}
              options={readyDocs.map((d) => ({ value: d.id, label: d.title }))}
            />
            <Select
              aria-label="Question type"
              value={questionType}
              onChange={(v) => setQuestionType(v as QuizQuestionType)}
              options={[
                { value: "MCQ", label: "Multiple Choice" },
                { value: "TRUE_FALSE", label: "True or False" },
                { value: "CONCEPTUAL", label: "Conceptual" },
              ]}
            />
            <Select
              aria-label="Difficulty"
              value={difficulty}
              onChange={(v) => setDifficulty(v as QuizDifficulty)}
              options={[
                { value: "EASY", label: "Easy" },
                { value: "MEDIUM", label: "Medium" },
                { value: "HARD", label: "Hard" },
              ]}
            />
            <Select
              aria-label="Number of questions"
              value={questionCount}
              onChange={setQuestionCount}
              options={[
                { value: "3", label: "3 Questions" },
                { value: "5", label: "5 Questions" },
                { value: "10", label: "10 Questions" },
              ]}
            />
          </div>

          <button
            type="button"
            disabled={!effectiveDocId || generateQuizMutation.isPending}
            onClick={() => generateQuizMutation.mutate()}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-semibold text-white shadow-subtle transition-all hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
          >
            {generateQuizMutation.isPending ? (
              <span className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {generateQuizMutation.isPending
              ? t.quizzes.generating
              : `${t.quizzes.generateQuiz} (${language})`}
          </button>

          {/* Active Interactive Quiz */}
          {activeQuiz?.questions ? (
            <div className="space-y-4 border-t border-border pt-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-foreground">
                  {activeQuiz.title}
                </h2>
                {results && (
                  <Badge variant="success">
                    {results.score}/{results.totalQuestions} ({results.percentage}%)
                  </Badge>
                )}
              </div>

              <div className="space-y-4 max-h-[420px] overflow-y-auto pr-1">
                {activeQuiz.questions.map((q, qIdx) => {
                  const resItem = results?.results.find(
                    (r) => r.questionId === q.id
                  );
                  const opts = Array.isArray(q.options) ? q.options : [];
                  return (
                    <div
                      key={q.id}
                      className="rounded-2xl border border-border bg-background p-4 space-y-2.5"
                    >
                      <p className="text-sm font-semibold text-foreground">
                        {qIdx + 1}. {q.prompt}
                      </p>

                      {q.questionType === "CONCEPTUAL" ? (
                        <input
                          value={answers[q.id] ?? ""}
                          disabled={Boolean(results)}
                          onChange={(e) =>
                            setAnswers((prev) => ({
                              ...prev,
                              [q.id]: e.target.value,
                            }))
                          }
                          placeholder="Write your brief answer..."
                          className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground"
                        />
                      ) : (
                        <div className="space-y-1.5">
                          {opts.map((opt, optIdx) => {
                            const letter = String.fromCharCode(65 + optIdx);
                            const selected = answers[q.id] === opt;
                            const isCorrectOpt =
                              Boolean(results) && opt === resItem?.correctAnswer;
                            const isWrongSelected =
                              Boolean(results) && selected && !resItem?.isCorrect;
                            return (
                              <button
                                key={opt}
                                type="button"
                                disabled={Boolean(results)}
                                onClick={() =>
                                  setAnswers((prev) => ({
                                    ...prev,
                                    [q.id]: opt,
                                  }))
                                }
                                className={cn(
                                  "flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs sm:text-sm transition-colors cursor-pointer",
                                  isCorrectOpt
                                    ? "border-teal bg-teal-soft text-teal font-semibold"
                                    : isWrongSelected
                                      ? "border-[#e6a4a4] bg-error text-error-foreground"
                                      : selected
                                        ? "border-primary bg-primary-soft text-primary font-medium"
                                        : "border-border bg-surface text-foreground hover:border-primary/40"
                                )}
                              >
                                <span
                                  className={cn(
                                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                                    selected
                                      ? "bg-primary text-white"
                                      : "bg-surface-muted text-muted"
                                  )}
                                >
                                  {letter}
                                </span>
                                <span className="flex-1">{opt}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {resItem && (
                        <div className="rounded-xl bg-surface p-2.5 text-xs text-muted border border-border">
                          <div className="flex items-center gap-1.5 font-semibold text-foreground mb-1">
                            {resItem.isCorrect ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-teal" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5 text-error-foreground" />
                            )}
                            {resItem.isCorrect
                              ? "Correct!"
                              : `Answer: ${resItem.correctAnswer}`}
                            {resItem.sourcePage && (
                              <span className="ml-auto text-[10px] font-medium text-primary">
                                Page {resItem.sourcePage}
                              </span>
                            )}
                          </div>
                          {resItem.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {!results && (
                <Button
                  className="w-full"
                  variant="orange"
                  isLoading={submitMutation.isPending}
                  onClick={() => submitMutation.mutate()}
                >
                  <ClipboardCheck className="h-4 w-4" />
                  {t.quizzes.submitQuiz}
                </Button>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-border-strong bg-background px-4 py-8 text-center text-xs text-muted">
              {t.quizzes.emptyQuizHint}
            </div>
          )}

          {/* Recent Saved Quizzes */}
          {quizzes.length > 0 && (
            <div className="border-t border-border pt-3 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Saved Quizzes ({quizzes.length})
              </p>
              {quizzes.slice(0, 4).map((q) => (
                <div
                  key={q.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 py-2"
                >
                  <button
                    type="button"
                    onClick={() => openQuiz(q.id)}
                    className="min-w-0 flex-1 text-left text-xs font-semibold text-foreground hover:text-primary truncate cursor-pointer"
                  >
                    {q.title}{" "}
                    <span className="font-normal text-muted">
                      ({q.questionCount}Q · {q.difficulty})
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label="Delete quiz"
                    onClick={() => deleteQuizMutation.mutate(q.id)}
                    className="text-muted hover:text-error-foreground cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* RIGHT: Flashcards Preview/Study matching reference image */}
        <div className="rounded-3xl border border-border bg-surface p-6 shadow-subtle lg:col-span-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-foreground">
                {t.quizzes.flashcardsTitle}
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                {t.quizzes.flashcardsSubtitle}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="soft"
                size="sm"
                disabled={!effectiveDocId}
                isLoading={generateCardsMutation.isPending}
                onClick={() => generateCardsMutation.mutate()}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {t.quizzes.generate}
              </Button>
              <Link href="/dashboard/flashcards">
                <Button variant="ghost" size="sm">
                  {t.quizzes.fullDeck}
                </Button>
              </Link>
            </div>
          </div>

          {activeCard ? (
            <>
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
                className="relative flex min-h-[280px] flex-1 cursor-pointer flex-col items-center justify-center rounded-2xl border border-border bg-[#F4F6FB] p-8 text-center shadow-subtle transition-all hover:border-primary/40"
              >
                <Bookmark
                  className={cn(
                    "absolute right-4 top-4 h-4 w-4",
                    activeCard.status === "KNOWN"
                      ? "fill-teal text-teal"
                      : "text-muted"
                  )}
                />
                <span className="mb-3 rounded-full bg-surface px-2.5 py-0.5 text-[11px] font-medium text-primary border border-border">
                  {activeCard.topic}
                  {activeCard.sourcePage ? ` · p.${activeCard.sourcePage}` : ""}
                </span>

                {!flipped ? (
                  <>
                    <p className="text-2xl font-bold tracking-tight text-foreground leading-snug">
                      {activeCard.question}
                    </p>
                    <p className="mt-4 text-xs text-muted">
                      {t.quizzes.clickToFlip}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-xs font-semibold uppercase tracking-wider text-teal mb-2">
                      {t.quizzes.answer}
                    </p>
                    <p className="text-base leading-relaxed text-foreground">
                      {activeCard.answer}
                    </p>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setFlipped(false);
                    setCardIndex((i) => (i - 1 + cards.length) % cards.length);
                  }}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {t.quizzes.previous}
                </Button>

                <span className="text-xs font-semibold text-foreground">
                  {(cardIndex % cards.length) + 1} / {cards.length}
                </span>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setFlipped(false);
                    setCardIndex((i) => (i + 1) % cards.length);
                  }}
                >
                  {t.quizzes.next}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>

              <div className="flex items-center justify-center gap-2 pt-1">
                <Button
                  variant="peach"
                  size="sm"
                  onClick={() =>
                    reviewCardMutation.mutate({
                      id: activeCard.id,
                      status: "REVISION",
                    })
                  }
                >
                  {t.quizzes.needsRevision}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="bg-teal-soft text-teal border-teal/20 hover:bg-[#d2efe8]"
                  onClick={() =>
                    reviewCardMutation.mutate({
                      id: activeCard.id,
                      status: "KNOWN",
                    })
                  }
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {t.quizzes.markKnown}
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Shuffle card"
                  onClick={() => {
                    setFlipped(false);
                    setCardIndex((i) => (i + Math.max(1, Math.floor(cards.length / 2))) % cards.length);
                  }}
                >
                  <Shuffle className="h-3.5 w-3.5" />
                </Button>
              </div>
            </>
          ) : (
            <div className="flex flex-1 min-h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong bg-background p-8 text-center">
              <p className="text-base font-semibold text-foreground">
                {t.quizzes.noCardsTitle}
              </p>
              <p className="mt-1.5 max-w-xs text-xs text-muted">
                {t.quizzes.noCardsDesc}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
