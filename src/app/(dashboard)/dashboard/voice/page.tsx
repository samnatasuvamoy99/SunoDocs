"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { FileText, Mic, Square, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { AudioPlayer } from "@/components/audio/audio-player";
import { useAppLanguage } from "@/components/providers";
import { formatDuration } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import type { SourceCitation } from "@/types";

interface ReadyDoc {
  id: string;
  title: string;
}

interface VoiceResult {
  transcript: string;
  detectedLanguage?: string;
  chat: {
    message: { content: string };
    sources: SourceCitation[];
  } | null;
  audio: {
    id: string;
    durationSeconds: number;
    inlineAudioUrl?: string | null;
  } | null;
}

const VOICE_LANG_LABELS: Record<string, string> = {
  auto: "Auto-detect (EN / বাংলা / हिन्दी)",
  "en-IN": "English",
  "bn-IN": "বাংলা (Bengali)",
  "hi-IN": "हिन्दी (Hindi)",
};

export default function VoiceQuestionsPage() {
  const { t } = useAppLanguage();
  const [docId, setDocId] = React.useState("");
  const [voiceLanguage, setVoiceLanguage] = React.useState<
    "auto" | "en-IN" | "bn-IN" | "hi-IN"
  >("auto");
  const [speakReply, setSpeakReply] = React.useState(true);
  const [recording, setRecording] = React.useState(false);
  const [seconds, setSeconds] = React.useState(0);
  const [processing, setProcessing] = React.useState(false);
  const [result, setResult] = React.useState<VoiceResult | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const recorderRef = React.useRef<MediaRecorder | null>(null);
  const chunksRef = React.useRef<Blob[]>([]);
  const timerRef = React.useRef<ReturnType<typeof setInterval> | null>(null);

  const { data: docsRes } = useQuery<{
    success: true;
    data: { items: ReadyDoc[] };
  }>({
    queryKey: ["documents-ready-voice"],
    queryFn: async () => {
      const res = await fetch("/api/documents?status=COMPLETED&limit=50");
      if (!res.ok) throw new Error("Failed to load docs.");
      return res.json();
    },
  });

  const docs = React.useMemo(() => docsRes?.data.items ?? [], [docsRes]);
  const effectiveDocId = docId || docs[0]?.id || "";

  const stopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    recorderRef.current?.stop();
    setRecording(false);
  };

  const startRecording = async () => {
    setErrorMsg(null);
    setResult(null);

    if (
      typeof window === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setErrorMsg("Voice recording is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      setSeconds(0);

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        await uploadAudio(blob);
      };

      recorder.start();
      setRecording(true);
      timerRef.current = setInterval(() => {
        setSeconds((s) => {
          if (s >= 29) {
            stopRecording();
            return 30;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setErrorMsg(
        "Microphone permission was denied. Allow mic access in your browser settings and try again."
      );
    }
  };

  const uploadAudio = async (blob: Blob) => {
    setProcessing(true);
    try {
      const form = new FormData();
      form.append("file", blob, "question.webm");
      form.append("language", voiceLanguage);
      form.append("speakAnswer", String(speakReply));
      if (effectiveDocId) form.append("documentId", effectiveDocId);

      const res = await fetch("/api/voice/transcribe", {
        method: "POST",
        body: form,
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: { message?: string };
        data?: VoiceResult;
      } | null;

      if (!res.ok || !json?.success || !json.data) {
        throw new Error(json?.error?.message ?? "Voice processing failed.");
      }

      setResult(json.data);
      toast.success("Transcribed and answered!");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Voice error.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Badge variant="violet" className="mb-2">
          Sarvam Saaras v4 STT → RAG → Bulbul TTS
        </Badge>
        <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-foreground">
          {t.voice.title}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {t.voice.subtitle}
        </p>
      </div>

      {/* Controls + Recorder Card */}
      <div className="rounded-3xl border border-border bg-surface p-8 shadow-subtle text-center space-y-6">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-center gap-3">
          <Select
            aria-label="Target document"
            value={effectiveDocId}
            onChange={setDocId}
            placeholder="Transcribe only (no PDF selected)"
            className="flex-1 min-w-[200px]"
            options={docs.map((d) => ({ value: d.id, label: d.title }))}
          />
          <Select
            aria-label="Voice language"
            value={voiceLanguage}
            onChange={(v) =>
              setVoiceLanguage(v as "auto" | "en-IN" | "bn-IN" | "hi-IN")
            }
            className="min-w-[210px]"
            options={[
              { value: "auto", label: "Auto-detect (EN / বাংলা / हिन्दी)" },
              { value: "hi-IN", label: "हिन्दी (Hindi)" },
              { value: "bn-IN", label: "বাংলা (Bengali)" },
              { value: "en-IN", label: "English" },
            ]}
          />
          <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={speakReply}
              onChange={(e) => setSpeakReply(e.target.checked)}
              className="accent-primary"
            />
            <Volume2 className="h-3.5 w-3.5 text-orange" />
            {t.voice.spokenReply}
          </label>
        </div>

        <div className="flex flex-col items-center gap-4">
          <button
            type="button"
            disabled={processing}
            onClick={recording ? stopRecording : startRecording}
            aria-label={recording ? "Stop recording" : "Start recording"}
            className={cn(
              "flex h-24 w-24 items-center justify-center rounded-full text-white shadow-card transition-all cursor-pointer disabled:opacity-50",
              recording
                ? "bg-error-foreground ring-8 ring-error animate-pulse"
                : "bg-primary ring-8 ring-primary/15 hover:scale-105"
            )}
          >
            {recording ? (
              <Square className="h-8 w-8 fill-current" />
            ) : (
              <Mic className="h-9 w-9" />
            )}
          </button>

          <div>
            <p className="text-sm font-semibold text-foreground">
              {processing
                ? t.voice.processing
                : recording
                  ? `${t.voice.recording} ${formatDuration(seconds)} / 0:30`
                  : t.voice.tapToAsk}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {VOICE_LANG_LABELS[voiceLanguage] ?? voiceLanguage}
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="mx-auto max-w-md rounded-xl border border-[#f2d0d0] bg-error/60 px-4 py-2.5 text-xs text-error-foreground">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Results */}
      {result && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-border bg-surface p-5 shadow-subtle">
            <div className="flex items-center justify-between gap-2 mb-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {t.voice.transcription}
              </p>
              {result.detectedLanguage && (
                <Badge variant="violet">
                  {VOICE_LANG_LABELS[result.detectedLanguage] ??
                    result.detectedLanguage}
                </Badge>
              )}
            </div>
            <p className="text-sm font-medium text-foreground">
              {result.transcript}
            </p>
          </div>

          {result.chat && (
            <div className="rounded-2xl border border-border bg-surface p-5 shadow-subtle space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                {t.voice.groundedAnswer}
              </p>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                {result.chat.message.content}
              </p>

              {result.chat.sources.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {result.chat.sources.map((src) => (
                    <Link
                      key={src.chunkId}
                      href={`/dashboard/reader/${src.documentId}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary"
                    >
                      <FileText className="h-3 w-3" />
                      Page {src.pageNumber}
                    </Link>
                  ))}
                </div>
              )}

              {result.audio && (
                <AudioPlayer
                  autoPlay
                  src={result.audio.inlineAudioUrl ?? `/api/audio/${result.audio.id}/file`}
                  downloadUrl={
                    result.audio.inlineAudioUrl ??
                    `/api/audio/${result.audio.id}/file?mode=download`
                  }
                  initialDuration={result.audio.durationSeconds}
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
