"use client";

import * as React from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark,
  BookOpen,
  ChevronLeft,
  FileText,
  Link2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LanguageSelector } from "@/components/ui/language-selector";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";
import { StudyChatPanel } from "@/components/chat/study-chat-panel";
import { SummaryPanel } from "@/components/reader/summary-panel";
import { useAppLanguage } from "@/components/providers";
import { DOCUMENT_STATUS_META } from "@/constants";
import { cn } from "@/lib/utils/cn";
import type { DocumentStatus, SourceCitation } from "@/types";

const PdfViewer = dynamic(
  () => import("@/components/reader/pdf-viewer").then((m) => m.PdfViewer),
  {
    ssr: false,
    loading: () => <LoadingState label="Initializing PDF viewer..." />,
  }
);

interface ReaderDocument {
  id: string;
  title: string;
  originalFilename: string;
  pageCount: number;
  status: DocumentStatus;
  processingError: string | null;
  readingProgress: Array<{
    currentPage: number;
    progressPercent: number;
  }>;
  bookmarks: Array<{
    id: string;
    pageNumber: number;
    label: string | null;
  }>;
  _count: {
    pages: number;
    chunks: number;
  };
}

interface ExtractedPage {
  id: string;
  pageNumber: number;
  content: string;
  tokenCount: number;
}

export default function ReaderWorkspacePage() {
  const router = useRouter();
  const params = useParams<{ documentId: string }>();
  const documentId = params?.documentId ?? "";
  const queryClient = useQueryClient();
  const { t } = useAppLanguage();

  const [mobileTab, setMobileTab] = React.useState<"pdf" | "chat" | "sources">(
    "pdf"
  );
  const [rightTab, setRightTab] = React.useState<
    "citations" | "summary" | "pageText"
  >("citations");
  const [currentPage, setCurrentPage] = React.useState(1);
  const [activeSources, setActiveSources] = React.useState<SourceCitation[]>([]);
  const [retrievalMode, setRetrievalMode] = React.useState<
    "vector" | "fts" | "hybrid" | null
  >(null);
  const [highlightedChunkId, setHighlightedChunkId] = React.useState<string | null>(
    null
  );
  const initializedPageRef = React.useRef("");

  const {
    data: docRes,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<{ success: true; data: ReaderDocument }>({
    queryKey: ["document", documentId],
    enabled: Boolean(documentId) && documentId !== "workspace",
    queryFn: async () => {
      const res = await fetch(`/api/documents/${documentId}`);
      if (!res.ok) throw new Error("Document not found or access denied.");
      return res.json();
    },
  });

  const doc = docRes?.data;

  React.useEffect(() => {
    if (doc && initializedPageRef.current !== doc.id) {
      initializedPageRef.current = doc.id;
      const linkedPage = Number(new URLSearchParams(window.location.search).get("page"));
      const savedPage = doc.readingProgress[0]?.currentPage ?? 1;
      setCurrentPage(Number.isInteger(linkedPage) && linkedPage >= 1 && linkedPage <= doc.pageCount ? linkedPage : Math.max(1, savedPage));
    }
  }, [doc]);

  // Poll status while processing
  React.useEffect(() => {
    if (!doc || (doc.status !== "QUEUED" && doc.status !== "PROCESSING")) return;
    let inFlight = false;
    const timer = setInterval(async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const res = await fetch(`/api/documents/${doc.id}/status`);
        if (res.ok) {
          const json = (await res.json()) as {
            data?: { status?: DocumentStatus };
          };
          if (json.data?.status && json.data.status !== doc.status) {
            queryClient.invalidateQueries({ queryKey: ["document", doc.id] });
            queryClient.invalidateQueries({
              queryKey: ["document-content", doc.id],
            });
            if (json.data.status === "COMPLETED") {
              toast.success("Extraction & indexing complete! AI chat unlocked.");
            }
          }
        }
      } catch {
        // ignore transient poll errors
      } finally {
        inFlight = false;
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [doc, queryClient]);

  const { data: contentRes } = useQuery<{
    success: true;
    data: { pages: ExtractedPage[] };
  }>({
    queryKey: ["document-content", documentId],
    enabled: doc?.status === "COMPLETED",
    queryFn: async () => {
      const res = await fetch(`/api/documents/${documentId}/content`);
      if (!res.ok) throw new Error("Failed to load extracted page content.");
      return res.json();
    },
  });

  const currentExtracted = React.useMemo(
    () =>
      contentRes?.data.pages.find((p) => p.pageNumber === currentPage) ?? null,
    [contentRes, currentPage]
  );

  // Dwell-based reading progress tracking
  React.useEffect(() => {
    if (!doc) return;
    const dwellTimer = setTimeout(() => {
      fetch(`/api/documents/${doc.id}/progress`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPage, markRead: true }),
      }).catch(() => {});
    }, 2000);
    return () => clearTimeout(dwellTimer);
  }, [doc, currentPage]);

  React.useEffect(() => {
    if (!doc) return;
    const tick = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetch(`/api/documents/${doc.id}/progress`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ currentPage, addSeconds: 30 }),
        }).catch(() => {});
      }
    }, 30_000);
    return () => clearInterval(tick);
  }, [doc, currentPage]);

  const bookmarkedPages = React.useMemo(
    () => new Set((doc?.bookmarks ?? []).map((b) => b.pageNumber)),
    [doc]
  );
  const isCurrentBookmarked = bookmarkedPages.has(currentPage);

  const toggleBookmarkMutation = useMutation({
    mutationFn: async () => {
      if (!doc) return;
      if (isCurrentBookmarked) {
        const res = await fetch(
          `/api/documents/${doc.id}/bookmarks?pageNumber=${currentPage}`,
          { method: "DELETE" }
        );
        if (!res.ok) throw new Error("Failed to remove bookmark.");
        return { action: "removed" as const };
      } else {
        const res = await fetch(`/api/documents/${doc.id}/bookmarks`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pageNumber: currentPage,
            label: `${doc.title} · p.${currentPage}`,
          }),
        });
        if (!res.ok) throw new Error("Failed to save bookmark.");
        return { action: "added" as const };
      }
    },
    onSuccess: (res) => {
      toast.success(
        res?.action === "added"
          ? `Bookmarked page ${currentPage}.`
          : `Removed bookmark from page ${currentPage}.`
      );
      queryClient.invalidateQueries({ queryKey: ["document", documentId] });
      queryClient.invalidateQueries({ queryKey: ["bookmarks"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const retryMutation = useMutation({
    mutationFn: async () => {
      if (!doc) return;
      const res = await fetch(`/api/documents/${doc.id}/process`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Failed to retry document processing.");
    },
    onSuccess: () => {
      toast.success("Re-queued for Sarvam Document AI extraction.");
      queryClient.invalidateQueries({ queryKey: ["document", documentId] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleCitationJump = (citation: SourceCitation) => {
    if (citation.documentId !== documentId) {
      router.push(`/dashboard/reader/${encodeURIComponent(citation.documentId)}?page=${citation.pageNumber}`);
      return;
    }
    setCurrentPage(citation.pageNumber);
    setHighlightedChunkId(citation.visualElementId ? null : citation.chunkId);
    setRightTab("citations");
    setMobileTab("pdf");
  };

  if (documentId === "workspace") {
    return (
      <div className="mx-auto max-w-2xl py-16 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
          <FileText className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-semibold text-foreground">
          Select a document to open the Reader
        </h1>
        <p className="mt-2 text-sm text-muted">
          Upload or choose a PDF from your Library to launch the 3-pane Reader
          workspace with real PDF rendering, cited AI chat, and bookmarks.
        </p>
        <Link href="/dashboard/library" className="mt-5 inline-block">
          <Button>Open My Library</Button>
        </Link>
      </div>
    );
  }

  if (isLoading) {
    return <LoadingState label="Opening document workspace..." />;
  }

  if (isError || !doc) {
    return (
      <div className="mx-auto max-w-xl py-12">
        <ErrorState
          title="Unable to open document"
          description={
            error instanceof Error
              ? error.message
              : "This document does not exist or belongs to another account."
          }
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const statusMeta = DOCUMENT_STATUS_META[doc.status];
  const isChatEnabled = doc.status === "COMPLETED";

  return (
    <div className="flex h-[calc(100dvh-11.5rem)] min-h-[480px] flex-col gap-3 lg:h-[calc(100vh-7.5rem)] lg:min-h-[580px]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-2.5 shadow-subtle">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/dashboard/library">
            <Button variant="ghost" size="icon-sm" aria-label="Back to library">
              <ChevronLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-semibold text-foreground">
                {doc.title}
              </h1>
              <Badge variant={statusMeta.tone}>
                {doc.status === "COMPLETED" ? t.reader.statusReady : statusMeta.label}
              </Badge>
            </div>
            <p className="text-[11px] text-muted">
              {t.reader.pageOf(
                currentPage,
                doc.pageCount,
                doc._count.pages,
                doc._count.chunks
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <LanguageSelector compact />
          {(doc.status === "FAILED" || doc.status === "UPLOADED") && (
            <Button
              variant="secondary"
              size="sm"
              isLoading={retryMutation.isPending}
              onClick={() => retryMutation.mutate()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {t.reader.retryExtraction}
            </Button>
          )}
        </div>
      </div>

      {/* Mobile Tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-border bg-surface p-1 lg:hidden">
        {(
          [
            { id: "pdf", label: t.reader.pdfTab, icon: BookOpen },
            { id: "chat", label: t.reader.chatTab, icon: Sparkles },
            { id: "sources", label: t.reader.sourcesTab(activeSources.length), icon: Link2 },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = mobileTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobileTab(tab.id)}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-colors cursor-pointer",
                active
                  ? "bg-primary-soft text-primary"
                  : "text-muted hover:text-foreground"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 3-Pane Workspace */}
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-12">
        {/* Left: Real PDF.js Viewer */}
        <section
          className={cn(
            "min-h-0 lg:col-span-5",
            mobileTab !== "pdf" && "hidden lg:block"
          )}
        >
          <PdfViewer
            fileUrl={`/api/documents/${doc.id}/file`}
            currentPage={currentPage}
            onPageChange={setCurrentPage}
            isBookmarked={isCurrentBookmarked}
            onToggleBookmark={() => toggleBookmarkMutation.mutate()}
          />
        </section>

        {/* Center: Grounded AI Study Chat */}
        <section
          className={cn(
            "min-h-0 lg:col-span-4",
            mobileTab !== "chat" && "hidden lg:block"
          )}
        >
          <StudyChatPanel
            key={doc.id}
            documentId={doc.id}
            currentPage={currentPage}
            disabled={!isChatEnabled}
            disabledReason={
              doc.status === "FAILED"
                ? doc.processingError ??
                  "Extraction failed. Retry extraction to enable AI chat."
                : "Sarvam Document AI is still processing this PDF. Chat unlocks automatically when COMPLETED."
            }
            onCitationClick={handleCitationJump}
            onSourcesChange={(sources, mode) => {
              setActiveSources(sources);
              setRetrievalMode(mode);
              if (sources.length > 0) setRightTab("citations");
            }}
          />
        </section>

        {/* Right: Source Citations & Extracted Page Text */}
        <section
          className={cn(
            "flex min-h-0 flex-col rounded-2xl border border-border bg-surface shadow-subtle lg:col-span-3 overflow-hidden",
            mobileTab !== "sources" && "hidden lg:flex"
          )}
        >
          <div className="grid grid-cols-3 border-b border-border p-1 gap-1 bg-background/60">
            <button
              type="button"
              onClick={() => setRightTab("citations")}
              className={cn(
                "rounded-lg py-1.5 text-[11px] font-semibold transition-colors cursor-pointer",
                rightTab === "citations"
                  ? "bg-surface text-primary shadow-subtle"
                  : "text-muted hover:text-foreground"
              )}
            >
              {t.reader.sourcesTab(activeSources.length)}
            </button>
            <button
              type="button"
              onClick={() => setRightTab("summary")}
              className={cn(
                "rounded-lg py-1.5 text-[11px] font-semibold transition-colors cursor-pointer",
                rightTab === "summary"
                  ? "bg-surface text-primary shadow-subtle"
                  : "text-muted hover:text-foreground"
              )}
            >
              {t.reader.summaryTab}
            </button>
            <button
              type="button"
              onClick={() => setRightTab("pageText")}
              className={cn(
                "rounded-lg py-1.5 text-[11px] font-semibold transition-colors cursor-pointer",
                rightTab === "pageText"
                  ? "bg-surface text-primary shadow-subtle"
                  : "text-muted hover:text-foreground"
              )}
            >
              {t.reader.pageTab(currentPage)}
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-0">
            {rightTab === "summary" ? (
              <SummaryPanel
                documentId={doc.id}
                pageCount={doc.pageCount}
                enabled={isChatEnabled}
                onJumpToPage={(pageNum) => {
                  setCurrentPage(pageNum);
                  setMobileTab("pdf");
                }}
              />
            ) : (
              <div className="p-3.5 space-y-3">
                {rightTab === "citations" ? (
              activeSources.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center px-3 py-8">
                  <Link2 className="h-5 w-5 text-muted mb-2" />
                  <p className="text-xs font-medium text-foreground">
                    {t.reader.verifiedCitationsTitle}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">
                    {t.reader.verifiedCitationsDesc}
                  </p>
                </div>
              ) : (
                <>
                  {retrievalMode && (
                    <div className="text-[10px] font-medium uppercase tracking-wider text-muted px-1">
                      {t.reader.retrievalLabel(retrievalMode)}
                    </div>
                  )}
                  {activeSources.map((src) => {
                    const active =
                      highlightedChunkId === src.chunkId ||
                      currentPage === src.pageNumber;
                    return (
                      <button
                        key={src.chunkId}
                        type="button"
                        onClick={() => handleCitationJump(src)}
                        className={cn(
                          "w-full rounded-xl border p-3 text-left transition-all cursor-pointer",
                          active
                            ? "border-primary bg-primary-soft/55"
                            : "border-border bg-background hover:border-primary/40"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                            <FileText className="h-3.5 w-3.5" />
                            {t.reader.pageTab(src.pageNumber)}
                          </span>
                          <span className="text-[10px] text-muted">
                            {t.reader.jump}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-foreground/90">
                          {src.excerpt}
                        </p>
                      </button>
                    );
                  })}
                </>
              )
            ) : currentExtracted ? (
              <div className="whitespace-pre-wrap text-xs leading-relaxed text-foreground">
                {currentExtracted.content || t.reader.noTextDetected}
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-muted">
                {doc.status === "COMPLETED"
                  ? t.reader.noExtractedPage
                  : t.reader.waitingExtraction}
              </p>
            )}

            {doc.bookmarks.length > 0 && (
              <div className="mt-4 border-t border-border pt-3">
                <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
                  <Bookmark className="h-3 w-3 text-primary" />
                  {t.reader.bookmarks}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {doc.bookmarks.map((bm) => (
                    <button
                      key={bm.id}
                      type="button"
                      onClick={() => setCurrentPage(bm.pageNumber)}
                      className={cn(
                        "rounded-lg border px-2 py-0.5 text-[11px] font-medium cursor-pointer",
                        bm.pageNumber === currentPage
                          ? "border-primary bg-primary-soft text-primary"
                          : "border-border bg-background text-foreground hover:border-primary/40"
                      )}
                    >
                      p. {bm.pageNumber}
                    </button>
                  ))}
                </div>
              </div>
            )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
