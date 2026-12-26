"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark,
  Download,
  ExternalLink,
  FileText,
  Globe2,
  History,
  Info,
  Search,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { useAppLanguage } from "@/components/providers";
import { cn } from "@/lib/utils/cn";
import type { LanguageCode } from "@/types";

type ResearchMode = "QUICK" | "DEEP" | "COMPARE" | "BEGINNER" | "WITH_DOCUMENTS";

interface ReadyDoc {
  id: string;
  title: string;
}

interface ResearchSourceItem {
  id: string;
  sourceKind: "WEB" | "DOCUMENT";
  title: string;
  url: string | null;
  websiteName: string | null;
  snippet: string;
  publishedAt: string | null;
  qualityType: string;
  documentId: string | null;
  pageNumber: number | null;
  wasFullPageRead: boolean;
}

interface ResearchSessionDetail {
  id: string;
  title: string;
  query: string;
  mode: ResearchMode;
  language: string;
  searchProvider: string | null;
  llmProvider: string | null;
  isSaved: boolean;
  summaryJson: {
    title?: string;
    overview?: string;
    detailedExplanation?: string;
    keyFindings?: string[];
    definitions?: Array<{ term: string; definition: string }>;
    examples?: string[];
    comparisonTable?: Array<{
      concept: string;
      sourceA: string;
      sourceB: string;
      implication?: string;
    }>;
    limitations?: string;
    conclusion?: string;
    citedSourceIndexes?: number[];
  } | null;
  sources: ResearchSourceItem[];
  messages: Array<{ id: string; role: string; content: string }>;
}

interface HistoryRes {
  sessions: Array<{
    id: string;
    title: string;
    mode: ResearchMode;
    isSaved: boolean;
    updatedAt: string;
    _count: { sources: number; messages: number };
  }>;
  providerStatus: {
    sarvamReady: boolean;
    geminiReady: boolean;
    webSearchReady: boolean;
    activeSearchProvider: string | null;
    activePrimaryLlm: string | null;
  };
}

const MODES: Array<{ id: ResearchMode; label: string }> = [
  { id: "QUICK", label: "Quick Answer" },
  { id: "DEEP", label: "Deep Research" },
  { id: "COMPARE", label: "Compare Sources" },
  { id: "BEGINNER", label: "Explain Simply" },
  { id: "WITH_DOCUMENTS", label: "With My Documents" },
];

const SUGGESTED_QUERIES = [
  "Compare PostgreSQL B-tree indexing with my DBMS notes",
  "Explain ACID properties with a banking transaction example",
  "Compare MongoDB and PostgreSQL using official documentation",
  "What is BCNF and how does it differ from 3NF?",
];

export default function WebResearchPage() {
  const { language: appLang } = useAppLanguage();
  const queryClient = useQueryClient();

  const [query, setQuery] = React.useState("");
  const [mode, setMode] = React.useState<ResearchMode>("WITH_DOCUMENTS");
  const [resLang, setResLang] = React.useState<LanguageCode>(appLang);
  const [selectedDocIds, setSelectedDocIds] = React.useState<string[]>([]);
  const [active, setActive] = React.useState<ResearchSessionDetail | null>(null);
  const [followUp, setFollowUp] = React.useState("");

  const { data: docsRes } = useQuery<{
    success: true;
    data: { items: ReadyDoc[] };
  }>({
    queryKey: ["documents-ready-research"],
    queryFn: async () => {
      const r = await fetch("/api/documents?status=COMPLETED&limit=50");
      if (!r.ok) throw new Error("Failed to load docs.");
      return r.json();
    },
  });

  const { data: histRes } = useQuery<{ success: true; data: HistoryRes }>({
    queryKey: ["research-history"],
    queryFn: async () => {
      const r = await fetch("/api/research/history");
      if (!r.ok) throw new Error("Failed to load history.");
      return r.json();
    },
  });

  const readyDocs = docsRes?.data.items ?? [];
  const sessions = histRes?.data.sessions ?? [];
  const status = histRes?.data.providerStatus;

  const toggleDoc = (id: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const searchMutation = useMutation({
    mutationFn: async (qText?: string) => {
      const finalQuery = (qText ?? query).trim();
      if (finalQuery.length < 3) throw new Error("Enter a research topic.");
      const endpoint =
        mode === "DEEP"
          ? "/api/research/deep"
          : mode === "COMPARE"
            ? "/api/research/compare"
            : "/api/research/search";
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: finalQuery,
          mode,
          language: resLang,
          documentIds: selectedDocIds,
        }),
      });
      const json = (await r.json().catch(() => null)) as {
        success?: boolean;
        error?: { message?: string };
        data?: ResearchSessionDetail;
      } | null;
      if (!r.ok || !json?.success || !json.data) {
        throw new Error(json?.error?.message ?? "Research request failed.");
      }
      return json.data;
    },
    onSuccess: (session) => {
      setActive(session);
      queryClient.invalidateQueries({ queryKey: ["research-history"] });
      toast.success("Research synthesis ready!");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const openSession = async (id: string) => {
    try {
      const r = await fetch(`/api/research/${id}`);
      const json = (await r.json()) as { data?: ResearchSessionDetail };
      if (r.ok && json.data) setActive(json.data);
    } catch {
      toast.error("Could not load research session.");
    }
  };

  const followUpMutation = useMutation({
    mutationFn: async () => {
      if (!active || !followUp.trim()) return;
      const r = await fetch("/api/research/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: active.id, question: followUp.trim() }),
      });
      if (!r.ok) throw new Error("Follow-up failed.");
      await openSession(active.id);
      setFollowUp("");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!active) return;
      const r = await fetch(`/api/research/${active.id}/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customTitle: active.title }),
      });
      if (!r.ok) throw new Error("Could not save research.");
    },
    onSuccess: () => {
      setActive((prev) => (prev ? { ...prev, isSaved: true } : null));
      queryClient.invalidateQueries({ queryKey: ["research-history"] });
      toast.success("Saved to your Research Library!");
    },
  });

  const exportMarkdown = async () => {
    if (!active) return;
    const r = await fetch(`/api/research/${active.id}/export`, { method: "POST" });
    const json = (await r.json().catch(() => null)) as {
      data?: { filename: string; markdown: string };
    } | null;
    if (!r.ok || !json?.data) {
      toast.error("Export failed.");
      return;
    }
    const blob = new Blob([json.data.markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = json.data.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const r = await fetch(`/api/research/${id}`, { method: "DELETE" });
      if (!r.ok) throw new Error("Failed to delete.");
      return id;
    },
    onSuccess: (id) => {
      if (active?.id === id) setActive(null);
      queryClient.invalidateQueries({ queryKey: ["research-history"] });
      toast.success("Research deleted.");
    },
  });

  const summary = active?.summaryJson;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-foreground">
            Web Research Assistant
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            Research beyond your PDFs, compare web sources against your notes, and save cited briefings.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Badge variant={status?.sarvamReady ? "success" : "error"}>
            LLM: {status?.activePrimaryLlm ?? "Unconfigured"}
          </Badge>
          <Badge variant={status?.webSearchReady ? "violet" : "peach"}>
            Web Search: {status?.activeSearchProvider ?? "Add key in .env"}
          </Badge>
        </div>
      </div>

      {/* Honest provider setup notice when external web search key is not yet configured */}
      {status && !status.webSearchReady && (
        <div className="flex items-start gap-3 rounded-2xl border border-orange/25 bg-peach/60 px-4 py-3 text-xs text-foreground">
          <Info className="h-4 w-4 shrink-0 text-orange mt-0.5" />
          <p className="leading-relaxed">
            <strong>Live web search API not configured yet.</strong> Add{" "}
            <code className="rounded bg-surface px-1 py-0.5">TAVILY_API_KEY</code>,{" "}
            <code className="rounded bg-surface px-1 py-0.5">BRAVE_SEARCH_API_KEY</code>, or{" "}
            <code className="rounded bg-surface px-1 py-0.5">GEMINI_API_KEY</code> in{" "}
            <code className="rounded bg-surface px-1 py-0.5">.env</code> for external internet
            results. <strong>With My Documents</strong> mode already works live with your
            uploaded PDFs and Sarvam 105B.
          </p>
        </div>
      )}

      {/* Search Card */}
      <div className="rounded-3xl border border-border bg-surface p-4 sm:p-6 shadow-subtle space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !searchMutation.isPending) {
                  searchMutation.mutate(undefined);
                }
              }}
              placeholder="Ask a research question or compare concepts with your PDFs…"
              className="h-12 w-full rounded-2xl border border-border bg-background pl-11 pr-4 text-sm text-foreground focus:border-primary focus:outline-none"
            />
          </div>
          <Select
            aria-label="Research output language"
            value={resLang}
            onChange={(v) => setResLang(v as LanguageCode)}
            className="sm:w-40"
            options={[
              { value: "en-IN", label: "English" },
              { value: "bn-IN", label: "বাংলা" },
              { value: "hi-IN", label: "हिन्दी" },
            ]}
          />
          <Button
            variant="orange"
            size="lg"
            isLoading={searchMutation.isPending}
            onClick={() => searchMutation.mutate(undefined)}
          >
            <Sparkles className="h-4 w-4" />
            Research
          </Button>
        </div>

        {/* Mode Pills */}
        <div className="flex flex-wrap gap-2">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                mode === m.id
                  ? "bg-primary text-white shadow-subtle"
                  : "border border-border bg-background text-muted hover:text-foreground"
              )}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Optional Document Picker */}
        {readyDocs.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <span className="text-[11px] font-semibold text-muted">
              Include PDFs:
            </span>
            {readyDocs.map((doc) => {
              const on = selectedDocIds.includes(doc.id);
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => toggleDoc(doc.id)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer",
                    on
                      ? "border-primary bg-primary-soft text-primary"
                      : "border-border bg-background text-muted hover:text-foreground"
                  )}
                >
                  <FileText className="h-3 w-3" />
                  {doc.title}
                </button>
              );
            })}
          </div>
        )}

        {/* Suggestions */}
        {!active && (
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_QUERIES.map((sq) => (
              <button
                key={sq}
                type="button"
                onClick={() => {
                  setQuery(sq);
                  searchMutation.mutate(sq);
                }}
                className="rounded-xl border border-border bg-background px-3 py-1.5 text-[11px] font-medium text-muted hover:border-primary/40 hover:text-primary cursor-pointer"
              >
                {sq}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Results + Sources + History */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Main Answer */}
        <div className="lg:col-span-8 space-y-4">
          {active && summary ? (
            <div className="rounded-3xl border border-border bg-surface p-4 sm:p-6 shadow-subtle space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    <Badge variant="violet">{active.mode.replace("_", " ")}</Badge>
                    <Badge variant="neutral">{active.searchProvider ?? "none"}</Badge>
                    <Badge variant="neutral">{active.llmProvider ?? "none"}</Badge>
                  </div>
                  <h2 className="text-xl font-bold text-foreground">{active.title}</h2>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => saveMutation.mutate()}
                  >
                    <Bookmark className={cn("h-3.5 w-3.5", active.isSaved && "fill-primary text-primary")} />
                    {active.isSaved ? "Saved" : "Save"}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={exportMarkdown}>
                    <Download className="h-3.5 w-3.5" />
                    Export .md
                  </Button>
                </div>
              </div>

              {summary.overview && (
                <p className="rounded-2xl bg-primary-soft/50 p-4 text-sm leading-relaxed text-foreground">
                  {summary.overview}
                </p>
              )}

              {summary.detailedExplanation && (
                <div className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/95">
                  {summary.detailedExplanation}
                </div>
              )}

              {summary.keyFindings && summary.keyFindings.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted mb-2">
                    Key Findings
                  </h3>
                  <ul className="list-disc pl-5 space-y-1 text-sm text-foreground">
                    {summary.keyFindings.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>
              )}

              {summary.comparisonTable && summary.comparisonTable.length > 0 && (
                <div className="overflow-x-auto rounded-2xl border border-border">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-background text-muted">
                      <tr>
                        <th className="px-3.5 py-2.5 font-semibold">Concept</th>
                        <th className="px-3.5 py-2.5 font-semibold">Source A</th>
                        <th className="px-3.5 py-2.5 font-semibold">Source B</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {summary.comparisonTable.map((row, idx) => (
                        <tr key={idx}>
                          <td className="px-3.5 py-2.5 font-semibold text-foreground">{row.concept}</td>
                          <td className="px-3.5 py-2.5 text-muted">{row.sourceA}</td>
                          <td className="px-3.5 py-2.5 text-muted">{row.sourceB}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {summary.limitations && (
                <p className="rounded-xl bg-background border border-border px-3.5 py-2.5 text-xs text-muted">
                  <strong>Note / Limitations:</strong> {summary.limitations}
                </p>
              )}

              {summary.conclusion && (
                <p className="text-sm font-medium text-foreground border-t border-border pt-3">
                  {summary.conclusion}
                </p>
              )}

              {/* Follow-up Q&A */}
              {active.messages.length > 2 && (
                <div className="space-y-2 border-t border-border pt-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                    Follow-up Discussion
                  </h3>
                  {active.messages.slice(2).map((m) => (
                    <div
                      key={m.id}
                      className={cn(
                        "rounded-2xl px-4 py-2.5 text-xs leading-relaxed whitespace-pre-wrap",
                        m.role === "USER"
                          ? "ml-auto max-w-[85%] bg-primary text-white"
                          : "border border-border bg-background text-foreground"
                      )}
                    >
                      {m.content}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex gap-2 border-t border-border pt-4">
                <input
                  value={followUp}
                  onChange={(e) => setFollowUp(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !followUpMutation.isPending) {
                      followUpMutation.mutate();
                    }
                  }}
                  placeholder="Ask a follow-up question on these sources…"
                  className="h-10 flex-1 rounded-xl border border-border bg-background px-3.5 text-xs text-foreground"
                />
                <Button
                  size="sm"
                  disabled={!followUp.trim()}
                  isLoading={followUpMutation.isPending}
                  onClick={() => followUpMutation.mutate()}
                >
                  <Send className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-3xl border border-dashed border-border-strong bg-surface p-12 text-center">
              <Globe2 className="mx-auto h-8 w-8 text-primary/60 mb-3" />
              <h2 className="text-base font-bold text-foreground">
                Start a cited research session
              </h2>
              <p className="mt-1.5 mx-auto max-w-md text-xs leading-relaxed text-muted">
                Every source card distinguishes your uploaded PDFs from external
                web results — no fabricated URLs or unverified trust scores.
              </p>
            </div>
          )}
        </div>

        {/* Right Sidebar: Sources + History */}
        <aside className="space-y-4 lg:col-span-4">
          {active && active.sources.length > 0 && (
            <div className="rounded-2xl border border-border bg-surface p-4 shadow-subtle space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                Retrieved Sources ({active.sources.length})
              </h3>
              {active.sources.map((src, i) => (
                <div
                  key={src.id}
                  className="rounded-xl border border-border bg-background p-3 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={src.sourceKind === "DOCUMENT" ? "success" : "violet"}>
                      {src.sourceKind === "DOCUMENT" ? "My Document" : "Web Source"} #{i}
                    </Badge>
                    <span className="text-[10px] text-muted truncate">
                      {src.qualityType}
                    </span>
                  </div>
                  <p className="font-semibold text-foreground leading-snug">{src.title}</p>
                  <p className="text-[11px] text-muted line-clamp-3">{src.snippet}</p>
                  {src.sourceKind === "DOCUMENT" && src.documentId ? (
                    <Link
                      href={`/dashboard/reader/${src.documentId}`}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal"
                    >
                      <FileText className="h-3 w-3" />
                      Open Page {src.pageNumber}
                    </Link>
                  ) : src.url ? (
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary"
                    >
                      Open Source <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-border bg-surface p-4 shadow-subtle space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-foreground">
              <History className="h-3.5 w-3.5 text-primary" />
              History &amp; Saved ({sessions.length})
            </h3>
            {sessions.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted">
                Past research sessions appear here.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-80 overflow-y-auto">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-xl border px-3 py-2",
                      active?.id === s.id
                        ? "border-primary bg-primary-soft/50"
                        : "border-border bg-background"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => openSession(s.id)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <p className="truncate text-xs font-semibold text-foreground">
                        {s.isSaved ? "★ " : ""}
                        {s.title}
                      </p>
                      <p className="text-[10px] text-muted">
                        {s.mode.replace("_", " ")} · {s._count.sources} sources
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMutation.mutate(s.id)}
                      aria-label="Delete research"
                      className="text-muted hover:text-error-foreground cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
