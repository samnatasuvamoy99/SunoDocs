"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Download,
  FileText,
  Gauge,
  Headphones,
  HelpCircle,
  Pause,
  Play,
  Plus,
  Trash2,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { AudioPlayer } from "@/components/audio/audio-player";
import { useAppLanguage } from "@/components/providers";
import { SUPPORTED_LANGUAGES } from "@/constants";
import { formatBytes, formatDuration, formatRelativeDate } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

interface AudioRecord {
  id: string;
  title: string;
  sourceType: string;
  language: string;
  voiceSpeaker: string;
  durationSeconds: number;
  fileSizeBytes: number;
  createdAt: string;
  messageId?: string | null;
  summaryId?: string | null;
  sourceTextHash?: string;
  canSwitchLanguage?: boolean;
  document: { id: string; title: string } | null;
}

const PRISMA_LANG_TO_CODE: Record<string, "en-IN" | "bn-IN" | "hi-IN"> = {
  EN_IN: "en-IN",
  BN_IN: "bn-IN",
  HI_IN: "hi-IN",
};

const WAVE_BARS = [
  18, 30, 22, 42, 58, 36, 72, 48, 86, 62, 40, 76, 94, 68, 52, 82, 44, 60, 32,
  54, 70, 42, 64, 88, 50, 74, 46, 80, 62, 38, 56, 72, 48, 34, 24, 32, 20,
];

const SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const;

export default function AudioLearningPage() {
  const { language, setLanguage, t } = useAppLanguage();
  const queryClient = useQueryClient();

  const heroAudioRef = React.useRef<HTMLAudioElement>(null);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [inlineUrls, setInlineUrls] = React.useState<Record<string, string>>({});
  const [playing, setPlaying] = React.useState(false);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [duration, setDuration] = React.useState(0);
  const [speedIdx, setSpeedIdx] = React.useState(1);

  const [genOpen, setGenOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [text, setText] = React.useState("");
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const explanation = new URLSearchParams(window.location.search).get("text");
      if (explanation) {
        setText(explanation.slice(0, 2500));
        setTitle("Concept explanation");
        setGenOpen(true);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  const [deleteTarget, setDeleteTarget] = React.useState<AudioRecord | null>(null);

  const { data, isLoading } = useQuery<{ success: true; data: AudioRecord[] }>({
    queryKey: ["audio-assets"],
    queryFn: async () => {
      const res = await fetch("/api/audio");
      if (!res.ok) throw new Error("Failed to load audio assets.");
      return res.json();
    },
  });

  const items = React.useMemo(() => data?.data ?? [], [data]);
  const active = items.find((a) => a.id === selectedId) ?? items[0] ?? null;

  React.useEffect(() => {
    if (heroAudioRef.current) {
      heroAudioRef.current.playbackRate = SPEEDS[speedIdx];
    }
  }, [speedIdx]);

  const togglePlay = async () => {
    if (!active || !heroAudioRef.current) {
      setGenOpen(true);
      return;
    }
    if (playing) {
      heroAudioRef.current.pause();
      setPlaying(false);
    } else {
      try {
        await heroAudioRef.current.play();
        setPlaying(true);
      } catch {
        toast.error("Could not start playback. Try reloading.");
      }
    }
  };

  const generateMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/audio/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceType: "CUSTOM_TEXT",
          text: text.trim(),
          title: title.trim() || undefined,
          language,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: { message?: string };
        data?: { audio: AudioRecord; cached: boolean; inlineAudioUrl?: string | null };
      } | null;
      if (!res.ok || !json?.success || !json.data) {
        throw new Error(json?.error?.message ?? "Failed to generate audio.");
      }
      return json.data;
    },
    onSuccess: (res) => {
      toast.success(
        res.cached
          ? "Loaded cached audio from Cloudinary."
          : "Generated and saved privately to Cloudinary!"
      );
      if (res.inlineAudioUrl) {
        setInlineUrls((prev) => ({ ...prev, [res.audio.id]: res.inlineAudioUrl! }));
      }
      setSelectedId(res.audio.id);
      setTitle("");
      setText("");
      setGenOpen(false);
      queryClient.invalidateQueries({ queryKey: ["audio-assets"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/audio/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete audio.");
    },
    onSuccess: () => {
      if (deleteTarget?.id === selectedId) setSelectedId(null);
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["audio-assets"] });
      toast.success("Audio deleted.");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const switchLanguageMutation = useMutation({
    mutationFn: async (targetCode: "en-IN" | "bn-IN" | "hi-IN") => {
      if (!active) return null;
      const res = await fetch("/api/audio/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceType: active.messageId
            ? "CHAT_MESSAGE"
            : active.summaryId
              ? "SUMMARY"
              : "CUSTOM_TEXT",
          messageId: active.messageId ?? undefined,
          summaryId: active.summaryId ?? undefined,
          sourceAudioId: active.id,
          language: targetCode,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: { message?: string };
        data?: { audio: AudioRecord; cached: boolean; inlineAudioUrl?: string | null };
      } | null;
      if (!res.ok || !json?.success || !json.data) {
        throw new Error(
          json?.error?.message ?? "Failed to generate audio in this language."
        );
      }
      return json.data;
    },
    onSuccess: (res) => {
      if (!res) return;
      if (res.inlineAudioUrl) {
        setInlineUrls((prev) => ({ ...prev, [res.audio.id]: res.inlineAudioUrl! }));
      }
      setSelectedId(res.audio.id);
      setCurrentTime(0);
      setDuration(res.audio.durationSeconds || 0);
      setPlaying(false);
      queryClient.invalidateQueries({ queryKey: ["audio-assets"] });
      toast.success(
        res.cached
          ? `Switched to cached ${res.audio.language} audio!`
          : `Ready in ${res.audio.voiceSpeaker} (${res.audio.language})!`
      );
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleLanguagePick = (targetCode: "en-IN" | "bn-IN" | "hi-IN") => {
    setLanguage(targetCode);
    if (!active) return;

    const activeCode = PRISMA_LANG_TO_CODE[active.language] ?? "en-IN";
    if (activeCode === targetCode) return;

    // 1. Reuse an already-loaded clip for the exact same source message/summary/text in the target language
    const targetPrisma = targetCode.replace("-", "_").toUpperCase();
    const existing = items.find(
      (item) =>
        item.language === targetPrisma &&
        ((active.messageId && item.messageId === active.messageId) ||
          (active.summaryId && item.summaryId === active.summaryId) ||
          (active.sourceTextHash && item.sourceTextHash === active.sourceTextHash))
    );
    if (existing) {
      setSelectedId(existing.id);
      setCurrentTime(0);
      setDuration(existing.durationSeconds || 0);
      setPlaying(false);
      return;
    }

    // 2. Otherwise translate & synthesize through Sarvam 105B + Bulbul
    if (active.messageId || active.summaryId || active.canSwitchLanguage) {
      switchLanguageMutation.mutate(targetCode);
    } else {
      toast.info(
        "This older custom clip wasn't saved with its source text. Re-create it once using \"Generate Audio\" to enable instant language switching."
      );
    }
  };

  const effectiveDuration = duration || active?.durationSeconds || 0;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-foreground">
            {t.audio.title}
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            {t.audio.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setGenOpen(true)}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-orange px-5 text-sm font-semibold text-white shadow-subtle hover:bg-orange-hover cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {t.audio.generateAudio}
        </button>
      </div>

      {/* Main Layout matching reference image */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Hero Waveform Player Card */}
        <div className="rounded-3xl border border-border bg-gradient-to-b from-[#FFFFFF] via-[#F7F9FE] to-[#EEF2FC] p-5 sm:p-10 shadow-subtle lg:col-span-8 flex flex-col items-center justify-between min-h-[310px] sm:min-h-[340px] overflow-hidden">
          {active && (
            <audio
              ref={heroAudioRef}
              key={active.id}
              src={inlineUrls[active.id] ?? `/api/audio/${active.id}/file`}
              preload="metadata"
              onLoadedMetadata={(e) => {
                if (Number.isFinite(e.currentTarget.duration)) {
                  setDuration(e.currentTarget.duration);
                }
              }}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onEnded={() => setPlaying(false)}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
            />
          )}

          {/* Waveform + centered Play button */}
          <div className="relative flex w-full items-center justify-center py-8 overflow-hidden">
            <div className="flex h-28 w-full max-w-xl items-center justify-center gap-0.5 sm:gap-1.5 px-1">
              {WAVE_BARS.map((height, i) => {
                const isOrange = i >= WAVE_BARS.length * 0.56;
                return (
                  <span
                    key={i}
                    style={{
                      height: `${Math.max(14, height * 0.95)}%`,
                      animationDelay: `${(i % 7) * 0.14}s`,
                    }}
                    className={cn(
                      "flex-1 min-w-[2px] max-w-[8px] rounded-full transition-colors suno-wave-bar",
                      !playing && "suno-wave-paused",
                      isOrange
                        ? "bg-orange/80"
                        : "bg-primary/65"
                    )}
                  />
                );
              })}
            </div>

            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? "Pause audio" : "Play audio"}
              className="absolute flex h-16 w-16 items-center justify-center rounded-full bg-primary text-white shadow-card ring-8 ring-primary/15 transition-transform hover:scale-105 active:scale-95 cursor-pointer"
            >
              {playing ? (
                <Pause className="h-7 w-7 fill-current" />
              ) : (
                <Play className="h-7 w-7 fill-current ml-1" />
              )}
            </button>
          </div>

          <div className="text-center">
            <h2 className="text-lg font-bold text-foreground">
              {active ? active.title : t.audio.emptyHeroTitle}
            </h2>
            <p className="mt-1 text-xs text-muted">
              {switchLanguageMutation.isPending
                ? `Translating & synthesizing ${SUPPORTED_LANGUAGES.find((l) => l.code === language)?.nativeLabel ?? language} voice…`
                : active
                  ? `${t.audio.learnByListening} · ${active.voiceSpeaker} (${active.language})`
                  : t.audio.emptyHeroDesc}
            </p>
          </div>

          {/* Seek Bar */}
          <div className="mt-6 flex w-full max-w-xl items-center gap-3">
            <Volume2 className="h-4 w-4 shrink-0 text-foreground" />
            <input
              type="range"
              aria-label="Audio progress"
              min={0}
              max={effectiveDuration || 1}
              step={0.1}
              disabled={!active}
              value={Math.min(currentTime, effectiveDuration || 1)}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (heroAudioRef.current) heroAudioRef.current.currentTime = v;
                setCurrentTime(v);
              }}
              className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-border-strong accent-primary disabled:opacity-40"
            />
            <span className="text-xs font-medium tabular-nums text-muted">
              {formatDuration(currentTime)} / {formatDuration(effectiveDuration)}
            </span>
          </div>

          {/* Language Pills */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <span className="text-xs font-semibold text-foreground mr-1">
              {t.audio.chooseLanguage}
            </span>
            {SUPPORTED_LANGUAGES.map((lang) => {
              const isSelected = lang.code === language;
              return (
                <button
                  key={lang.code}
                  type="button"
                  disabled={switchLanguageMutation.isPending}
                  onClick={() => handleLanguagePick(lang.code)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all cursor-pointer disabled:opacity-60",
                    isSelected
                      ? "bg-primary text-white shadow-subtle"
                      : "bg-surface border border-border text-foreground hover:border-primary/40"
                  )}
                >
                  {switchLanguageMutation.isPending &&
                    switchLanguageMutation.variables === lang.code && (
                      <span className="h-3 w-3 rounded-full border-2 border-white border-t-transparent animate-spin" />
                    )}
                  {lang.nativeLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Features & Related Content Card */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-border bg-surface p-5 shadow-subtle">
            <h3 className="text-sm font-bold text-foreground">{t.audio.features}</h3>
            <div className="mt-3 divide-y divide-border/70 text-sm">
              <button
                type="button"
                onClick={togglePlay}
                className="flex w-full items-center gap-3 py-2.5 text-left text-foreground hover:text-primary cursor-pointer"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary-soft text-primary">
                  {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </span>
                <span className="font-medium text-xs">{t.audio.pausePlay}</span>
              </button>

              <button
                type="button"
                onClick={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
                className="flex w-full items-center justify-between py-2.5 text-left text-foreground hover:text-primary cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-surface-muted text-foreground">
                    <Gauge className="h-4 w-4" />
                  </span>
                  <span className="font-medium text-xs">{t.audio.changeSpeed}</span>
                </span>
                <span className="rounded-lg border border-border bg-background px-2 py-0.5 text-xs font-semibold">
                  {SPEEDS[speedIdx]}×
                </span>
              </button>

              {active ? (
                <a
                  href={`/api/audio/${active.id}/file?mode=download`}
                  className="flex w-full items-center gap-3 py-2.5 text-foreground hover:text-primary"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary-soft text-primary">
                    <Download className="h-4 w-4" />
                  </span>
                  <span className="font-medium text-xs">{t.audio.downloadAudio}</span>
                </a>
              ) : (
                <div className="flex items-center gap-3 py-2.5 opacity-45">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary-soft text-primary">
                    <Download className="h-4 w-4" />
                  </span>
                  <span className="font-medium text-xs">{t.audio.downloadAudio}</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setGenOpen(true)}
                className="flex w-full items-center gap-3 py-2.5 text-left text-foreground hover:text-teal cursor-pointer"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-soft text-teal">
                  <Headphones className="h-4 w-4" />
                </span>
                <span className="font-medium text-xs">{t.audio.createNew}</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-5 shadow-subtle">
            <h3 className="text-sm font-bold text-foreground">{t.audio.relatedContent}</h3>
            <div className="mt-3 space-y-2.5">
              <Link
                href={
                  active?.document
                    ? `/dashboard/reader/${active.document.id}`
                    : "/dashboard/library"
                }
                className="flex items-center justify-between rounded-xl border border-border bg-background p-3 hover:border-primary/40 transition-colors"
              >
                <span className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-soft text-primary">
                    <FileText className="h-4 w-4" />
                  </span>
                  {t.audio.chapterSummary}
                </span>
                <ArrowRight className="h-4 w-4 text-muted" />
              </Link>
              <Link
                href="/dashboard/quizzes"
                className="flex items-center justify-between rounded-xl border border-border bg-background p-3 hover:border-orange/50 transition-colors"
              >
                <span className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-peach text-orange">
                    <HelpCircle className="h-4 w-4" />
                  </span>
                  {t.audio.takeQuiz}
                </span>
                <ArrowRight className="h-4 w-4 text-muted" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Saved Audio History */}
      {!isLoading && items.length > 0 && (
        <div className="space-y-3 pt-2">
          <h2 className="text-sm font-bold text-foreground">
            {t.audio.savedLibrary(items.length)}
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {items.map((item) => (
              <div
                key={item.id}
                onClick={() => setSelectedId(item.id)}
                className={cn(
                  "rounded-2xl border bg-surface p-4 shadow-subtle transition-colors cursor-pointer",
                  active?.id === item.id
                    ? "border-primary/50"
                    : "border-border hover:border-border-strong"
                )}
              >
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-muted">
                      {formatDuration(item.durationSeconds)} ·{" "}
                      {formatBytes(item.fileSizeBytes)} ·{" "}
                      {formatRelativeDate(item.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="violet" className="text-[10px]">
                      {item.language}
                    </Badge>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTarget(item);
                      }}
                      aria-label="Delete audio"
                      className="rounded-lg p-1 text-muted hover:bg-error/60 hover:text-error-foreground cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <AudioPlayer
                  compact
                  src={inlineUrls[item.id] ?? `/api/audio/${item.id}/file`}
                  downloadUrl={
                    inlineUrls[item.id] ?? `/api/audio/${item.id}/file?mode=download`
                  }
                  initialDuration={item.durationSeconds}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Custom Generator Dialog */}
      <Dialog
        open={genOpen}
        onOpenChange={setGenOpen}
        title="Generate Spoken Explanation"
        description={`Powered by Sarvam Bulbul v4-flash in ${language}. Identical text reuses cached Cloudinary audio.`}
      >
        <div className="space-y-3">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (optional, e.g., DBMS Normalization Summary)"
          />
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 2500))}
            placeholder="Paste notes or explanation text (max 2,500 chars)..."
            className="min-h-[120px]"
          />
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{text.length} / 2500</span>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setGenOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={!text.trim()}
                isLoading={generateMutation.isPending}
                onClick={() => generateMutation.mutate()}
              >
                <Headphones className="h-4 w-4" />
                Generate
              </Button>
            </div>
          </div>
        </div>
      </Dialog>

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete audio explanation?"
        description="Removes metadata from Neon and deletes the authenticated audio asset from Cloudinary."
        confirmLabel="Delete"
        destructive
        isLoading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
      />
    </div>
  );
}
