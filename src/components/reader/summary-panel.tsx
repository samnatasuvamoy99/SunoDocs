"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Copy,
  FileText,
  Headphones,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { AudioPlayer } from "@/components/audio/audio-player";
import { useAppLanguage } from "@/components/providers";
import { SUMMARY_OPTIONS } from "@/constants";
import type { SummaryType } from "@/types";

interface SummaryRecord {
  id: string;
  title: string;
  summaryType: SummaryType;
  language: string;
  pageStart: number | null;
  pageEnd: number | null;
  content: string;
  mainConcepts: string[];
  keyTakeaways: string[];
  importantDefs: Array<{ term: string; definition: string }>;
  sourcePages: number[];
  updatedAt: string;
}

interface SummaryPanelProps {
  documentId: string;
  pageCount: number;
  enabled: boolean;
  onJumpToPage: (pageNumber: number) => void;
}

export function SummaryPanel({
  documentId,
  pageCount,
  enabled,
  onJumpToPage,
}: SummaryPanelProps) {
  const { language, t } = useAppLanguage();
  const queryClient = useQueryClient();

  const [summaryType, setSummaryType] = React.useState<SummaryType>("SHORT");
  const [pageStart, setPageStart] = React.useState("1");
  const [pageEnd, setPageEnd] = React.useState(String(Math.max(1, pageCount)));
  const [activeSummary, setActiveSummary] = React.useState<SummaryRecord | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [audioInfo, setAudioInfo] = React.useState<{
    id: string;
    durationSeconds: number;
    language: string;
    inlineAudioUrl?: string | null;
  } | null>(null);

  const { data: listRes } = useQuery<{ success: true; data: SummaryRecord[] }>({
    queryKey: ["summaries", documentId],
    enabled: enabled && Boolean(documentId),
    queryFn: async () => {
      const res = await fetch(`/api/documents/${documentId}/summaries`);
      if (!res.ok) throw new Error("Failed to load summaries.");
      return res.json();
    },
  });

  const saved = React.useMemo(() => listRes?.data ?? [], [listRes]);

  const generateMutation = useMutation({
    mutationFn: async (forceRegenerate: boolean) => {
      const ps = Math.max(1, Number(pageStart) || 1);
      const pe = Math.max(ps, Math.min(pageCount || ps, Number(pageEnd) || pageCount || ps));
      const res = await fetch("/api/summaries/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          summaryType,
          language,
          pageStart: ps,
          pageEnd: pe,
          forceRegenerate,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: { message?: string };
        data?: { summary: SummaryRecord; cached: boolean };
      } | null;
      if (!res.ok || !json?.success || !json.data) {
        throw new Error(json?.error?.message ?? "Could not generate summary.");
      }
      return json.data;
    },
    onSuccess: (data) => {
      setActiveSummary(data.summary);
      setAudioInfo(null);
      queryClient.invalidateQueries({ queryKey: ["summaries", documentId] });
      toast.success(data.cached ? "Loaded cached summary." : "Summary generated!");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const ttsMutation = useMutation({
    mutationFn: async (summaryId: string) => {
      const res = await fetch("/api/audio/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceType: "SUMMARY",
          summaryId,
          language,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: { message?: string };
        data?: {
          audio: { id: string; durationSeconds: number };
          cached: boolean;
          inlineAudioUrl?: string | null;
        };
      } | null;
      if (!res.ok || !json?.success || !json.data) {
        throw new Error(json?.error?.message ?? "Failed to generate audio.");
      }
      return json.data;
    },
    onSuccess: (data) => {
      setAudioInfo({
        ...data.audio,
        language,
        inlineAudioUrl: data.inlineAudioUrl ?? null,
      });
      queryClient.invalidateQueries({ queryKey: ["audio-assets"] });
      toast.success(data.cached ? "Loaded cached audio." : "Audio ready to play!");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/summaries/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete summary.");
      return id;
    },
    onSuccess: (id) => {
      if (activeSummary?.id === id) setActiveSummary(null);
      queryClient.invalidateQueries({ queryKey: ["summaries", documentId] });
      toast.success("Summary deleted.");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  if (!enabled) {
    return (
      <div className="p-4 text-center text-xs text-muted">
        {t.reader.summaryLocked}
      </div>
    );
  }

  const shown = activeSummary ?? saved[0] ?? null;

  const handleCopy = async () => {
    if (!shown) return;
    await navigator.clipboard.writeText(`${shown.title}\n\n${shown.content}`).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="space-y-4 p-3.5 text-xs">
      {/* Controls */}
      <div className="space-y-2.5 rounded-xl border border-border bg-background p-3">
        <Select
          aria-label="Summary type"
          value={summaryType}
          onChange={(v) => setSummaryType(v as SummaryType)}
          options={SUMMARY_OPTIONS.map((o) => ({
            value: o.id,
            label: t.reader.summaryModes[o.id] ?? o.label,
          }))}
        />
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[10px] font-medium text-muted">
              {t.reader.fromPage}
            </label>
            <input
              type="number"
              min={1}
              max={pageCount}
              value={pageStart}
              onChange={(e) => setPageStart(e.target.value)}
              className="h-8 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-medium text-muted">
              {t.reader.toPage}
            </label>
            <input
              type="number"
              min={1}
              max={pageCount}
              value={pageEnd}
              onChange={(e) => setPageEnd(e.target.value)}
              className="h-8 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
            />
          </div>
        </div>
        <Button
          size="sm"
          className="w-full"
          isLoading={generateMutation.isPending}
          onClick={() => generateMutation.mutate(false)}
        >
          <Sparkles className="h-3.5 w-3.5" />
          {t.reader.generate(language)}
        </Button>
      </div>

      {/* Active Summary */}
      {shown ? (
        <div className="space-y-3 rounded-xl border border-border bg-background p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-foreground leading-snug">
                {shown.title}
              </h3>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <Badge variant="violet" className="text-[10px] px-2 py-0">
                  {shown.summaryType.replace(/_/g, " ")}
                </Badge>
                <Badge variant="neutral" className="text-[10px] px-2 py-0">
                  {shown.language}
                </Badge>
              </div>
            </div>
            <button
              type="button"
              onClick={() => deleteMutation.mutate(shown.id)}
              aria-label="Delete summary"
              className="rounded-lg p-1 text-muted hover:bg-error/50 hover:text-error-foreground cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="whitespace-pre-wrap leading-relaxed text-foreground/90">
            {shown.content}
          </p>

          {Array.isArray(shown.mainConcepts) && shown.mainConcepts.length > 0 && (
            <div>
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
                {t.reader.mainConcepts}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {shown.mainConcepts.map((c) => (
                  <span
                    key={c}
                    className="rounded-lg bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-primary"
                  >
                    {c}
                  </span>
                ))}
              </div>
            </div>
          )}

          {Array.isArray(shown.keyTakeaways) && shown.keyTakeaways.length > 0 && (
            <div>
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
                {t.reader.keyTakeaways}
              </p>
              <ul className="list-disc space-y-1 pl-4 text-foreground/90">
                {shown.keyTakeaways.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
          )}

          {Array.isArray(shown.importantDefs) && shown.importantDefs.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                {t.reader.definitions}
              </p>
              {shown.importantDefs.map((d) => (
                <div
                  key={d.term}
                  className="rounded-lg border border-border bg-surface p-2"
                >
                  <span className="font-semibold text-foreground">{d.term}: </span>
                  <span className="text-muted">{d.definition}</span>
                </div>
              ))}
            </div>
          )}

          {shown.sourcePages.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {shown.sourcePages.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => onJumpToPage(p)}
                  className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-0.5 text-[10px] font-medium text-primary hover:border-primary/40 cursor-pointer"
                >
                  <FileText className="h-2.5 w-2.5" />
                  p. {p}
                </button>
              ))}
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleCopy}
            >
              {copied ? (
                <Check className="h-3 w-3 text-success-foreground" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              {t.reader.copy}
            </Button>
            <Button
              variant="peach"
              size="sm"
              isLoading={ttsMutation.isPending}
              onClick={() => ttsMutation.mutate(shown.id)}
            >
              <Headphones className="h-3 w-3" />
              {t.reader.listen}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              isLoading={generateMutation.isPending}
              onClick={() => generateMutation.mutate(true)}
            >
              <RefreshCw className="h-3 w-3" />
              {t.reader.regenerate}
            </Button>
          </div>

          {audioInfo && audioInfo.language === language && (
            <AudioPlayer
              compact
              autoPlay
              src={audioInfo.inlineAudioUrl ?? `/api/audio/${audioInfo.id}/file`}
              downloadUrl={
                audioInfo.inlineAudioUrl ??
                `/api/audio/${audioInfo.id}/file?mode=download`
              }
              initialDuration={audioInfo.durationSeconds}
            />
          )}
        </div>
      ) : (
        <p className="py-4 text-center text-muted">
          {t.reader.noSummaryYet}
        </p>
      )}

      {/* History */}
      {saved.length > 1 && (
        <div className="border-t border-border pt-3 space-y-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
            {t.reader.savedSummaries(saved.length)}
          </p>
          {saved.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveSummary(item);
                setAudioInfo(null);
              }}
              className="flex w-full items-center justify-between rounded-lg border border-border bg-surface px-2.5 py-1.5 text-left hover:border-primary/40 cursor-pointer"
            >
              <span className="truncate font-medium text-foreground">
                {item.title}
              </span>
              <span className="ml-2 shrink-0 text-[10px] text-muted">
                {item.language}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
