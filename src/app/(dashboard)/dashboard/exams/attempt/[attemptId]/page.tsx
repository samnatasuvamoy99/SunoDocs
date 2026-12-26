"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flag,
  Mic,
  Pause,
  Play,
  Send,
  Square,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LoadingState } from "@/components/ui/loading-state";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { cn } from "@/lib/utils/cn";

interface AttemptQuestion {
  id: string;
  orderIndex: number;
  questionType: string;
  answerMethod: "MCQ" | "WRITTEN" | "AUDIO";
  prompt: string;
  topic: string;
  difficulty: string;
  marks: number;
  options: string[];
  sourcePage: number | null;
}

interface AttemptAnswer {
  questionId: string;
  selectedOption: string | null;
  writtenAnswer: string | null;
  audioTranscript: string | null;
  visitStatus:
    | "NOT_VISITED"
    | "NOT_ANSWERED"
    | "ANSWERED"
    | "MARKED_FOR_REVIEW"
    | "ANSWERED_AND_MARKED";
  isConfirmed: boolean;
}

interface InstantEval {
  marksAwarded: number;
  maximumMarks: number;
  correctness: string;
  feedback: string;
  missingConcepts: string[];
  suggestedAnswer: string;
}

interface AttemptPayload {
  id: string;
  status: "IN_PROGRESS" | "SUBMITTED" | "EVALUATED";
  expiresAt: string;
  exam: {
    id: string;
    title: string;
    subject: string;
    mode: string;
    language: string;
    durationMinutes: number;
    totalMarks: number;
    questions: AttemptQuestion[];
  };
  answers: AttemptAnswer[];
  evaluations: Array<InstantEval & { questionId: string }>;
}

function formatClock(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export default function ExamAttemptPage() {
  const params = useParams<{ attemptId: string }>();
  const router = useRouter();
  const attemptId = params?.attemptId ?? "";

  const [currentIdx, setCurrentIdx] = React.useState(0);
  const [answerOverrides, setAnswerOverrides] = React.useState<
    Record<string, AttemptAnswer>
  >({});
  const [evalOverrides, setEvalOverrides] = React.useState<
    Record<string, InstantEval>
  >({});
  const [nowMs, setNowMs] = React.useState<number | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  // Audio viva controls
  const audioRef = React.useRef<HTMLAudioElement>(null);
  const questionAudioCacheRef = React.useRef<Record<string, string>>({});
  const [playingQuestion, setPlayingQuestion] = React.useState(false);
  const [ttsLoading, setTtsLoading] = React.useState(false);
  const [recording, setRecording] = React.useState(false);
  const [recSec, setRecSec] = React.useState(0);
  const [transcribing, setTranscribing] = React.useState(false);
  const [evaluatingQ, setEvaluatingQ] = React.useState(false);
  const recorderRef = React.useRef<MediaRecorder | null>(null);
  const chunksRef = React.useRef<Blob[]>([]);
  const recTimerRef = React.useRef<ReturnType<typeof setInterval> | null>(null);

  const autoSubmittedRef = React.useRef(false);

  const { data: res, isLoading } = useQuery<{
    success: true;
    data: AttemptPayload;
  }>({
    queryKey: ["exam-attempt", attemptId],
    enabled: Boolean(attemptId),
    queryFn: async () => {
      const r = await fetch(`/api/exams/attempts/${attemptId}`);
      if (!r.ok) throw new Error("Failed to load exam attempt.");
      return r.json();
    },
  });

  const attempt = res?.data;

  // Derived maps merging server snapshot with instant local edits
  const answers = React.useMemo(() => {
    const map: Record<string, AttemptAnswer> = {};
    for (const a of attempt?.answers ?? []) map[a.questionId] = a;
    return { ...map, ...answerOverrides };
  }, [attempt, answerOverrides]);

  const evals = React.useMemo(() => {
    const map: Record<string, InstantEval> = {};
    for (const e of attempt?.evaluations ?? []) map[e.questionId] = e;
    return { ...map, ...evalOverrides };
  }, [attempt, evalOverrides]);

  const remainingSec = React.useMemo(() => {
    if (!attempt || nowMs === null) return null;
    return Math.max(
      0,
      Math.round((new Date(attempt.expiresAt).getTime() - nowMs) / 1000)
    );
  }, [attempt, nowMs]);

  React.useEffect(() => {
    if (attempt?.status === "EVALUATED") {
      router.replace(`/dashboard/exams/results/${attempt.id}`);
    }
  }, [attempt, router]);

  const handleSubmit = React.useCallback(async () => {
    if (submitting || autoSubmittedRef.current) return;
    autoSubmittedRef.current = true;
    setSubmitting(true);
    try {
      const r = await fetch(`/api/exams/attempts/${attemptId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idempotencyKey: `submit-${attemptId}` }),
      });
      if (!r.ok) throw new Error("Submission failed.");
      toast.success("Examination submitted and evaluated!");
      router.push(`/dashboard/exams/results/${attemptId}`);
    } catch (err) {
      autoSubmittedRef.current = false;
      setSubmitting(false);
      toast.error(err instanceof Error ? err.message : "Submit error.");
    }
  }, [attemptId, router, submitting]);

  // Drift-free countdown timer with automatic submit triggered inside interval callback
  React.useEffect(() => {
    if (!attempt || attempt.status !== "IN_PROGRESS" || submitting) return;
    const expiresMs = new Date(attempt.expiresAt).getTime();
    const timer = setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (t >= expiresMs) {
        clearInterval(timer);
        void handleSubmit();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [attempt, submitting, handleSubmit]);

  const persistAnswer = async (
    questionId: string,
    patch: Partial<AttemptAnswer>
  ) => {
    setAnswerOverrides((prev) => {
      const existing = answers[questionId] ??
        prev[questionId] ?? {
          questionId,
          selectedOption: null,
          writtenAnswer: null,
          audioTranscript: null,
          visitStatus: "NOT_ANSWERED" as const,
          isConfirmed: false,
        };
      return { ...prev, [questionId]: { ...existing, ...patch } };
    });

    await fetch(`/api/exams/attempts/${attemptId}/answers`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId, ...patch }),
    }).catch(() => {});
  };

  if (isLoading || !attempt) {
    return <LoadingState label="Loading examination workspace…" />;
  }

  const questions = attempt.exam.questions;
  const q = questions[currentIdx];
  const ans = q ? answers[q.id] : undefined;
  const qEval = q ? evals[q.id] : undefined;

  const speakQuestion = async () => {
    if (!q || ttsLoading) return;
    if (playingQuestion && audioRef.current) {
      audioRef.current.pause();
      setPlayingQuestion(false);
      return;
    }
    const cachedUrl = questionAudioCacheRef.current[q.id];
    if (cachedUrl && audioRef.current) {
      audioRef.current.src = cachedUrl;
      await audioRef.current.play();
      setPlayingQuestion(true);
      return;
    }
    setTtsLoading(true);
    try {
      const r = await fetch(
        `/api/exams/attempts/${attemptId}/audio/speak-question`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ questionId: q.id }),
        }
      );
      const json = (await r.json().catch(() => null)) as {
        success?: boolean;
        data?: { audioBase64: string; mimeType: string; provider: string };
      } | null;
      if (!r.ok || !json?.success || !json.data) {
        throw new Error("Could not synthesize examiner voice.");
      }
      const dataUrl = `data:${json.data.mimeType};base64,${json.data.audioBase64}`;
      questionAudioCacheRef.current[q.id] = dataUrl;
      if (audioRef.current) {
        audioRef.current.src = dataUrl;
        await audioRef.current.play();
        setPlayingQuestion(true);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Audio error.");
    } finally {
      setTtsLoading(false);
    }
  };

  const stopRecording = () => {
    if (recTimerRef.current) {
      clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    recorderRef.current?.stop();
    setRecording(false);
  };

  const startRecording = async () => {
    if (!q) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      toast.error("Microphone recording is not supported in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      setRecSec(0);

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        setTranscribing(true);
        try {
          const form = new FormData();
          form.append("file", blob, "viva.webm");
          form.append("language", "auto");
          const r = await fetch(
            `/api/exams/attempts/${attemptId}/audio/transcribe`,
            { method: "POST", body: form }
          );
          const json = (await r.json().catch(() => null)) as {
            success?: boolean;
            error?: { message?: string };
            data?: { transcript: string; provider: string };
          } | null;
          if (!r.ok || !json?.success || !json.data) {
            throw new Error(json?.error?.message ?? "Transcription failed.");
          }
          await persistAnswer(q.id, {
            audioTranscript: json.data.transcript,
            visitStatus: "ANSWERED",
            isConfirmed: false,
          });
          toast.success("Speech transcribed! Review and submit your answer.");
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "STT error.");
        } finally {
          setTranscribing(false);
        }
      };

      recorder.start();
      setRecording(true);
      recTimerRef.current = setInterval(() => {
        setRecSec((s) => {
          if (s >= 29) {
            stopRecording();
            return 30;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      toast.error("Microphone permission denied.");
    }
  };

  const evaluateVivaAnswer = async () => {
    if (!q || !ans?.audioTranscript?.trim()) {
      toast.error("Record or enter your answer transcript first.");
      return;
    }
    setEvaluatingQ(true);
    try {
      const r = await fetch(`/api/exams/attempts/${attemptId}/evaluate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId: q.id,
          transcript: ans.audioTranscript.trim(),
          audioProvider: "sarvam:saaras:v4",
        }),
      });
      const json = (await r.json().catch(() => null)) as {
        success?: boolean;
        error?: { message?: string };
        data?: InstantEval;
      } | null;
      if (!r.ok || !json?.success || !json.data) {
        throw new Error(json?.error?.message ?? "Evaluation failed.");
      }
      setEvalOverrides((prev) => ({ ...prev, [q.id]: json.data! }));
      await persistAnswer(q.id, { isConfirmed: true, visitStatus: "ANSWERED" });
      toast.success(`Evaluated: ${json.data.marksAwarded}/${json.data.maximumMarks} marks!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Evaluation failed.");
    } finally {
      setEvaluatingQ(false);
    }
  };

  const toggleMarkReview = () => {
    if (!q) return;
    const hasResp = Boolean(
      ans?.selectedOption?.trim() ||
        ans?.writtenAnswer?.trim() ||
        ans?.audioTranscript?.trim()
    );
    const currentlyMarked =
      ans?.visitStatus === "MARKED_FOR_REVIEW" ||
      ans?.visitStatus === "ANSWERED_AND_MARKED";
    persistAnswer(q.id, {
      visitStatus: currentlyMarked
        ? hasResp
          ? "ANSWERED"
          : "NOT_ANSWERED"
        : hasResp
          ? "ANSWERED_AND_MARKED"
          : "MARKED_FOR_REVIEW",
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <audio
        ref={audioRef}
        onEnded={() => setPlayingQuestion(false)}
        onPause={() => setPlayingQuestion(false)}
      />

      {/* Top Exam Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-5 py-3 shadow-subtle">
        <div>
          <h1 className="text-base font-bold text-foreground">{attempt.exam.title}</h1>
          <p className="text-xs text-muted">
            {attempt.exam.subject} · {attempt.exam.mode.replace("_", " ")} · Question{" "}
            {currentIdx + 1} of {questions.length} · {attempt.exam.language}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold tabular-nums",
              (remainingSec ?? 999) < 120
                ? "bg-error text-error-foreground"
                : "bg-primary-soft text-primary"
            )}
          >
            <Clock className="h-4 w-4" />
            {formatClock(remainingSec ?? attempt.exam.durationMinutes * 60)}
          </div>
          <Button
            variant="orange"
            size="sm"
            isLoading={submitting}
            onClick={() => setConfirmOpen(true)}
          >
            <Send className="h-3.5 w-3.5" />
            Submit Exam
          </Button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Question Card */}
        <div className="rounded-3xl border border-border bg-surface p-6 shadow-subtle lg:col-span-8 flex flex-col justify-between min-h-[460px] gap-6">
          {q && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="violet">Q{currentIdx + 1}</Badge>
                  <Badge variant="neutral">{q.questionType.replace("_", " ")}</Badge>
                  <Badge variant={q.answerMethod === "AUDIO" ? "peach" : "success"}>
                    {q.answerMethod} Answer
                  </Badge>
                </div>
                <span className="text-xs font-semibold text-foreground">
                  {q.marks} {q.marks === 1 ? "mark" : "marks"}
                </span>
              </div>

              <h2 className="text-lg font-semibold leading-relaxed text-foreground">
                {q.prompt}
              </h2>

              {/* MCQ / TRUE_FALSE */}
              {q.answerMethod === "MCQ" && (
                <div className="space-y-2.5">
                  {(Array.isArray(q.options) ? q.options : []).map((opt, i) => {
                    const selected = ans?.selectedOption === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          persistAnswer(q.id, {
                            selectedOption: opt,
                            visitStatus: "ANSWERED",
                            isConfirmed: true,
                          })
                        }
                        className={cn(
                          "flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left text-sm transition-colors cursor-pointer",
                          selected
                            ? "border-primary bg-primary-soft text-primary font-semibold"
                            : "border-border bg-background text-foreground hover:border-primary/40"
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                            selected ? "bg-primary text-white" : "bg-surface text-muted border border-border"
                          )}
                        >
                          {String.fromCharCode(65 + i)}
                        </span>
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* WRITTEN */}
              {q.answerMethod === "WRITTEN" && (
                <div className="space-y-2">
                  <textarea
                    rows={8}
                    value={ans?.writtenAnswer ?? ""}
                    onChange={(e) =>
                      setAnswerOverrides((prev) => ({
                        ...prev,
                        [q.id]: {
                          ...(answers[q.id] ?? {
                            questionId: q.id,
                            selectedOption: null,
                            writtenAnswer: "",
                            audioTranscript: null,
                            visitStatus: "ANSWERED",
                            isConfirmed: false,
                          }),
                          writtenAnswer: e.target.value,
                        },
                      }))
                    }
                    onBlur={(e) =>
                      persistAnswer(q.id, {
                        writtenAnswer: e.target.value,
                        visitStatus: e.target.value.trim() ? "ANSWERED" : "NOT_ANSWERED",
                      })
                    }
                    placeholder="Type your detailed answer here (auto-saves when you navigate or click Save)…"
                    className="w-full rounded-2xl border border-border bg-background p-4 text-sm leading-relaxed text-foreground focus:border-primary focus:outline-none"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      persistAnswer(q.id, {
                        writtenAnswer: ans?.writtenAnswer ?? "",
                        visitStatus: ans?.writtenAnswer?.trim()
                          ? "ANSWERED"
                          : "NOT_ANSWERED",
                        isConfirmed: true,
                      }).then(() => toast.success("Answer saved."))
                    }
                  >
                    Save Answer
                  </Button>
                </div>
              )}

              {/* AUDIO VIVA */}
              {q.answerMethod === "AUDIO" && (
                <div className="space-y-4 rounded-2xl border border-border bg-background p-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <Button
                      variant="soft"
                      size="sm"
                      isLoading={ttsLoading}
                      onClick={speakQuestion}
                    >
                      {playingQuestion ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Volume2 className="h-4 w-4" />
                      )}
                      {playingQuestion ? "Pause Question" : "Play Question Aloud"}
                    </Button>

                    <Button
                      variant={recording ? "destructive" : "orange"}
                      size="sm"
                      disabled={transcribing}
                      onClick={recording ? stopRecording : startRecording}
                    >
                      {recording ? (
                        <>
                          <Square className="h-3.5 w-3.5 fill-current" />
                          Stop Recording ({recSec}s / 30s)
                        </>
                      ) : (
                        <>
                          <Mic className="h-4 w-4" />
                          {transcribing ? "Transcribing…" : "Record Answer"}
                        </>
                      )}
                    </Button>
                  </div>

                  {recording && (
                    <div className="flex items-center gap-2 text-xs font-medium text-error-foreground">
                      <span className="h-2.5 w-2.5 rounded-full bg-error-foreground animate-pulse" />
                      Listening… speak clearly into your microphone
                    </div>
                  )}

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-foreground">
                      Recognized Transcript (review or edit before evaluating)
                    </label>
                    <textarea
                      rows={4}
                      value={ans?.audioTranscript ?? ""}
                      onChange={(e) =>
                        setAnswerOverrides((prev) => ({
                          ...prev,
                          [q.id]: {
                            ...(answers[q.id] ?? {
                              questionId: q.id,
                              selectedOption: null,
                              writtenAnswer: null,
                              audioTranscript: "",
                              visitStatus: "ANSWERED",
                              isConfirmed: false,
                            }),
                            audioTranscript: e.target.value,
                          },
                        }))
                      }
                      placeholder="Your spoken answer transcript appears here…"
                      className="w-full rounded-xl border border-border bg-surface p-3 text-sm text-foreground"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      disabled={!ans?.audioTranscript?.trim()}
                      isLoading={evaluatingQ}
                      onClick={evaluateVivaAnswer}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Confirm &amp; Evaluate Answer
                    </Button>
                  </div>

                  {qEval && (
                    <div className="rounded-xl border border-teal/25 bg-teal-soft/50 p-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between font-bold text-foreground">
                        <span>Examiner Feedback ({qEval.correctness})</span>
                        <span className="text-teal">
                          {qEval.marksAwarded} / {qEval.maximumMarks} marks
                        </span>
                      </div>
                      <p className="text-foreground/90 leading-relaxed">{qEval.feedback}</p>
                      {qEval.missingConcepts?.length > 0 && (
                        <p className="text-muted">
                          <strong>Missing concepts:</strong>{" "}
                          {qEval.missingConcepts.join(", ")}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Footer Nav */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <Button
              variant="secondary"
              size="sm"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Previous
            </Button>

            <Button variant="ghost" size="sm" onClick={toggleMarkReview}>
              <Flag className="h-3.5 w-3.5" />
              Mark for Review
            </Button>

            <Button
              size="sm"
              onClick={() => {
                if (currentIdx < questions.length - 1) {
                  setCurrentIdx((i) => i + 1);
                } else {
                  setConfirmOpen(true);
                }
              }}
            >
              {currentIdx < questions.length - 1 ? "Next Question" : "Finish & Review"}
              {currentIdx < questions.length - 1 ? (
                <ArrowRight className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
        </div>

        {/* Question Palette */}
        <aside className="rounded-3xl border border-border bg-surface p-5 shadow-subtle lg:col-span-4 space-y-4">
          <h3 className="text-sm font-bold text-foreground">Question Navigator</h3>
          <div className="grid grid-cols-5 gap-2">
            {questions.map((item, idx) => {
              const st = answers[item.id]?.visitStatus ?? "NOT_VISITED";
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCurrentIdx(idx)}
                  className={cn(
                    "h-10 rounded-xl border text-xs font-bold transition-all cursor-pointer",
                    idx === currentIdx && "ring-2 ring-primary ring-offset-2",
                    st === "ANSWERED"
                      ? "border-teal bg-teal-soft text-teal"
                      : st === "ANSWERED_AND_MARKED"
                        ? "border-primary bg-primary text-white"
                        : st === "MARKED_FOR_REVIEW"
                          ? "border-primary/40 bg-primary-soft text-primary"
                          : st === "NOT_ANSWERED"
                            ? "border-orange/40 bg-peach text-orange"
                            : "border-border bg-background text-muted"
                  )}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div className="space-y-2 border-t border-border pt-4 text-xs text-muted">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded bg-teal-soft border border-teal" /> Answered
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded bg-primary" /> Answered &amp; Marked
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded bg-primary-soft border border-primary/40" /> Marked for Review
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded bg-peach border border-orange/40" /> Not Answered
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded bg-background border border-border" /> Not Visited
            </div>
          </div>
        </aside>
      </div>

      <ConfirmationDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Submit examination now?"
        description="Once submitted, your written and audio responses are graded by the server and AI examiner."
        confirmLabel="Submit & Evaluate"
        isLoading={submitting}
        onConfirm={handleSubmit}
      />
    </div>
  );
}
