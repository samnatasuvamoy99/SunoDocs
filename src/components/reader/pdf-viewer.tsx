"use client";

import * as React from "react";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Scan,
} from "lucide-react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/ui/loading-state";
import { cn } from "@/lib/utils/cn";

export interface PdfViewerProps {
  fileUrl: string;
  currentPage: number;
  onPageChange: (page: number) => void;
  onDocumentLoaded?: (pageCount: number) => void;
  isBookmarked?: boolean;
  onToggleBookmark?: () => void;
  className?: string;
}

export function PdfViewer({
  fileUrl,
  currentPage,
  onPageChange,
  onDocumentLoaded,
  isBookmarked = false,
  onToggleBookmark,
  className,
}: PdfViewerProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const scrollAreaRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const renderTaskRef = React.useRef<RenderTask | null>(null);

  const [pdfDoc, setPdfDoc] = React.useState<PDFDocumentProxy | null>(null);
  const [totalPages, setTotalPages] = React.useState(0);
  const [scale, setScale] = React.useState(1.1);
  const [fitWidth, setFitWidth] = React.useState(true);
  const [loadingDoc, setLoadingDoc] = React.useState(true);
  const [renderingPage, setRenderingPage] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = React.useState(0);
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const [draftPageInput, setDraftPageInput] = React.useState<string | null>(
    null
  );
  const pageInput = draftPageInput ?? String(currentPage);

  // Load PDF document lazily using local worker in /public/pdf.worker.min.mjs
  React.useEffect(() => {
    let cancelled = false;
    let loadingTask: { destroy: () => Promise<void> } | null = null;

    async function load() {
      setLoadingDoc(true);
      setError(null);
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const separator = fileUrl.includes("?") ? "&" : "?";
        const url = reloadNonce > 0 ? `${fileUrl}${separator}t=${reloadNonce}` : fileUrl;

        const task = pdfjs.getDocument({
          url,
          withCredentials: true,
        });
        loadingTask = task;

        const loadedDoc = await task.promise;
        if (cancelled) {
          await task.destroy();
          return;
        }
        setPdfDoc(loadedDoc);
        setTotalPages(loadedDoc.numPages);
        onDocumentLoaded?.(loadedDoc.numPages);
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof Error ? err.message : "Could not load PDF document.";
        setError(msg);
      } finally {
        if (!cancelled) setLoadingDoc(false);
      }
    }

    load();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
      if (loadingTask) {
        loadingTask.destroy().catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileUrl, reloadNonce]);

  // Render active page onto HiDPI canvas
  React.useEffect(() => {
    if (!pdfDoc || !canvasRef.current || !scrollAreaRef.current) return;
    let cancelled = false;
    const safePage = Math.max(1, Math.min(currentPage, pdfDoc.numPages));

    async function renderPage() {
      if (!pdfDoc || !canvasRef.current || !scrollAreaRef.current) return;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }

      setRenderingPage(true);
      try {
        const page = await pdfDoc.getPage(safePage);
        if (cancelled) return;

        let effectiveScale = scale;
        if (fitWidth) {
          const baseViewport = page.getViewport({ scale: 1 });
          const availWidth = Math.max(240, scrollAreaRef.current.clientWidth - 32);
          effectiveScale = Math.max(0.5, Math.min(2.5, availWidth / baseViewport.width));
        }

        const dpr = window.devicePixelRatio || 1;
        const viewport = page.getViewport({ scale: effectiveScale });
        const canvas = canvasRef.current;
        const context = canvas.getContext("2d");
        if (!context) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        context.setTransform(dpr, 0, 0, dpr, 0, 0);

        const task = page.render({
          canvas,
          canvasContext: context,
          viewport,
        });
        renderTaskRef.current = task;
        await task.promise;
        renderTaskRef.current = null;
      } catch (err) {
        // Ignore expected cancellations on rapid page/zoom changes
        const name = err instanceof Error ? err.name : "";
        if (name !== "RenderingCancelledException" && !cancelled) {
          console.error("[PDF_RENDER_ERROR]", err);
        }
      } finally {
        if (!cancelled) setRenderingPage(false);
      }
    }

    renderPage();

    const onResize = () => {
      if (fitWidth) renderPage();
    };
    window.addEventListener("resize", onResize);
    return () => {
      cancelled = true;
      window.removeEventListener("resize", onResize);
    };
  }, [pdfDoc, currentPage, scale, fitWidth]);

  // Listen to fullscreen exit via Escape
  React.useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen().catch(() => {});
    } else {
      await document.exitFullscreen().catch(() => {});
    }
  };

  const commitPageInput = () => {
    const num = Number(pageInput);
    setDraftPageInput(null);
    if (Number.isInteger(num) && num >= 1 && num <= Math.max(1, totalPages)) {
      onPageChange(num);
    }
  };

  return (
    <div
      ref={containerRef}
      className={cn(
        "flex h-full min-h-0 flex-col rounded-2xl border border-border bg-surface shadow-subtle overflow-hidden",
        isFullscreen && "rounded-none border-none",
        className
      )}
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-3 py-2 text-xs">
        {/* Page controls */}
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Previous page"
            disabled={currentPage <= 1 || loadingDoc}
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <input
            aria-label="Current page number"
            value={pageInput}
            onChange={(e) => setDraftPageInput(e.target.value)}
            onBlur={commitPageInput}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitPageInput();
            }}
            className="h-7 w-11 rounded-lg border border-border bg-background text-center text-xs font-medium text-foreground"
          />
          <span className="px-1 text-muted">/ {totalPages || 0}</span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Next page"
            disabled={totalPages === 0 || currentPage >= totalPages || loadingDoc}
            onClick={() =>
              onPageChange(Math.min(totalPages, currentPage + 1))
            }
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        {/* Zoom + Bookmark + Fullscreen */}
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Zoom out"
            onClick={() => {
              setFitWidth(false);
              setScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2))));
            }}
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </Button>
          <button
            type="button"
            onClick={() => setFitWidth(true)}
            title="Fit to width"
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium transition-colors cursor-pointer",
              fitWidth
                ? "bg-primary-soft text-primary"
                : "text-muted hover:bg-surface-muted hover:text-foreground"
            )}
          >
            <Scan className="h-3 w-3" />
            {fitWidth ? "Fit" : `${Math.round(scale * 100)}%`}
          </button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Zoom in"
            onClick={() => {
              setFitWidth(false);
              setScale((s) => Math.min(2.5, Number((s + 0.15).toFixed(2))));
            }}
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </Button>

          {onToggleBookmark && (
            <Button
              variant={isBookmarked ? "soft" : "ghost"}
              size="icon-sm"
              aria-label={isBookmarked ? "Remove bookmark" : "Bookmark this page"}
              onClick={onToggleBookmark}
            >
              <Bookmark
                className={cn("h-3.5 w-3.5", isBookmarked && "fill-current")}
              />
            </Button>
          )}

          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen reading"}
            onClick={toggleFullscreen}
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div
        ref={scrollAreaRef}
        className="relative flex flex-1 min-h-0 items-start justify-center overflow-auto bg-[#f1f0f6] p-4"
      >
        {loadingDoc && (
          <div className="my-auto">
            <LoadingState label="Loading PDF document..." />
          </div>
        )}

        {!loadingDoc && error && (
          <div className="my-auto max-w-sm rounded-2xl border border-[#f2d0d0] bg-surface p-6 text-center shadow-subtle">
            <p className="text-sm font-semibold text-foreground">
              Could not render PDF
            </p>
            <p className="mt-1.5 text-xs text-muted leading-relaxed">{error}</p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-4"
              onClick={() => setReloadNonce((n) => n + 1)}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reload PDF
            </Button>
          </div>
        )}

        {!loadingDoc && !error && (
          <div className="relative">
            <canvas
              ref={canvasRef}
              className="rounded-lg bg-white shadow-card"
            />
            {renderingPage && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-lg bg-white/40">
                <div className="h-5 w-5 rounded-full border-2 border-primary-soft border-t-primary animate-spin" />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
