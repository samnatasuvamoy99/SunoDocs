"use client";

import * as React from "react";
import type { SourceCitation } from "@/types";

/** Crops the original, authenticated PDF in the browser. No private PDF URL or image is published. */
export function VisualEvidencePreview({ citation }: { citation: SourceCitation }) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const hostRef = React.useRef<HTMLDivElement>(null);
  const [visible, setVisible] = React.useState(false);
  const [error, setError] = React.useState(false);

  React.useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setVisible(true);
    }, { rootMargin: "150px" });
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  React.useEffect(() => {
    if (!visible || !citation.boundingBox || !canvasRef.current) return;
    let cancelled = false;
    let task: { destroy: () => Promise<void> } | null = null;
    async function render() {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const loading = pdfjs.getDocument({ url: `/api/documents/${encodeURIComponent(citation.documentId)}/file`, withCredentials: true });
        task = loading;
        const pdf = await loading.promise;
        const page = await pdf.getPage(citation.pageNumber);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(2, 900 / base.width) });
        const full = document.createElement("canvas");
        full.width = Math.ceil(viewport.width);
        full.height = Math.ceil(viewport.height);
        const context = full.getContext("2d");
        if (!context) throw new Error("Canvas unavailable");
        await page.render({ canvas: full, canvasContext: context, viewport }).promise;
        if (cancelled || !canvasRef.current || !citation.boundingBox) return;
        const box = citation.boundingBox;
        const x = Math.floor(full.width * box.x / 1000);
        const y = Math.floor(full.height * box.y / 1000);
        const width = Math.max(1, Math.min(full.width - x, Math.ceil(full.width * box.width / 1000)));
        const height = Math.max(1, Math.min(full.height - y, Math.ceil(full.height * box.height / 1000)));
        const canvas = canvasRef.current;
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d")?.drawImage(full, x, y, width, height, 0, 0, width, height);
      } catch { if (!cancelled) setError(true); }
    }
    render();
    return () => { cancelled = true; task?.destroy().catch(() => {}); };
  }, [visible, citation.documentId, citation.pageNumber, citation.boundingBox]);

  return <div ref={hostRef} className="flex min-h-24 items-center justify-center overflow-hidden rounded-xl border border-border bg-white">
    {error ? <span className="p-3 text-xs text-muted">Preview unavailable. Open the PDF page.</span> : <canvas ref={canvasRef} className="max-h-52 max-w-full object-contain" aria-label={`${citation.visualType ?? "Visual"} on page ${citation.pageNumber}`} />}
  </div>;
}
