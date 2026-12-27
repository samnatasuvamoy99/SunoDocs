"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  Bookmark,
  BookOpen,
  Code2,
  Cpu,
  Database,
  ExternalLink,
  FileText,
  FileUp,
  MoreHorizontal,
  Network,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { Dropdown } from "@/components/ui/dropdown";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { useAppLanguage } from "@/components/providers";
import { DOCUMENT_STATUS_META, LIMITS } from "@/constants";
import { formatBytes } from "@/lib/utils/format";
import { mapConcurrent } from "@/lib/utils/async";
import { cn } from "@/lib/utils/cn";
import type { DocumentStatus } from "@/types";

interface LibraryDocument {
  id: string;
  title: string;
  originalFilename: string;
  fileSizeBytes: number;
  pageCount: number;
  status: DocumentStatus;
  processingError: string | null;
  createdAt: string;
  readingProgress: Array<{
    currentPage: number;
    progressPercent: number;
  }>;
  _count: { pages: number; bookmarks: number };
}

interface ListResponse {
  success: true;
  data: { items: LibraryDocument[]; total: number };
}

const CARD_ACCENTS = [
  { bg: "bg-[#EDF2FD]", icon: Database, color: "text-primary" },
  { bg: "bg-[#E3F5F1]", icon: Code2, color: "text-teal" },
  { bg: "bg-[#FFF0E6]", icon: BookOpen, color: "text-orange" },
  { bg: "bg-[#F1EFFC]", icon: Cpu, color: "text-[#5B4BD5]" },
  { bg: "bg-[#EBF4FF]", icon: Network, color: "text-[#2563EB]" },
];

const PDF_COMPRESS_TOOLS = [
  { name: "iLovePDF", url: "https://www.ilovepdf.com/compress_pdf" },
  { name: "Smallpdf", url: "https://smallpdf.com/compress-pdf" },
  { name: "Adobe Acrobat", url: "https://www.adobe.com/acrobat/online/compress-pdf.html" },
] as const;

const FILTER_TABS = [
  { id: "ALL", label: "All" },
  { id: "COMPLETED", label: "Ready" },
  { id: "PROCESSING", label: "Processing" },
  { id: "FAILED", label: "Failed" },
] as const;

function LibraryContent() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get("search") ?? "";
  const queryClient = useQueryClient();
  const { language, t } = useAppLanguage();

  const [statusFilter, setStatusFilter] = React.useState("ALL");
  const [sortBy, setSortBy] = React.useState("newest");
  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState<number | null>(null);
  const [uploadTitle, setUploadTitle] = React.useState("");
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [renameTarget, setRenameTarget] = React.useState<LibraryDocument | null>(null);
  const [renameValue, setRenameValue] = React.useState("");
  const [deleteTarget, setDeleteTarget] = React.useState<LibraryDocument | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const { data, isLoading, isError, error, refetch } = useQuery<ListResponse>({
    queryKey: ["documents", initialSearch, statusFilter, sortBy],
    queryFn: async () => {
      const params = new URLSearchParams({
        status: statusFilter,
        sort: sortBy,
        limit: "50",
      });
      if (initialSearch.trim()) params.set("search", initialSearch.trim());
      const res = await fetch(`/api/documents?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch your document library.");
      return res.json();
    },
  });

  const documents = React.useMemo(() => data?.data.items ?? [], [data]);
  const activeDocs = React.useMemo(
    () => documents.filter((d) => d.status === "QUEUED" || d.status === "PROCESSING"),
    [documents]
  );

  React.useEffect(() => {
    if (activeDocs.length === 0) return;
    let inFlight = false;
    const timer = setInterval(async () => {
      if (inFlight) return;
      inFlight = true;
      let changed = false;
      await mapConcurrent(activeDocs, 3, async doc => {
        try {
          const res = await fetch(`/api/documents/${doc.id}/status`);
          if (res.ok) {
            const payload = (await res.json()) as { data?: { status?: DocumentStatus } };
            if (payload.data?.status && payload.data.status !== doc.status) {
              changed = true;
              if (payload.data.status === "COMPLETED") {
                toast.success(`"${doc.title}" is ready to study!`);
              }
            }
          }
        } catch {
          // ignore transient poll error
        }
      });
      if (changed) queryClient.invalidateQueries({ queryKey: ["documents"] });
      inFlight = false;
    }, 4500);
    return () => clearInterval(timer);
  }, [activeDocs, queryClient]);

  const maxUploadBytes = LIMITS.MAX_UPLOAD_MB * 1024 * 1024;
  const isFileTooLarge = Boolean(selectedFile && selectedFile.size > maxUploadBytes);

  const handleSelectFile = (file: File) => {
    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      toast.error("Please select a valid PDF file (.pdf).");
      return;
    }
    setSelectedFile(file);
    if (file.size > maxUploadBytes) {
      toast.error(
        `File too large (${formatBytes(file.size)}). Compress it to under ${LIMITS.MAX_UPLOAD_MB} MB first — links shown below.`,
        { duration: 7000 }
      );
    }
  };

  const handleUploadSubmit = async () => {
    if (!selectedFile) return;
    if (
      selectedFile.type !== "application/pdf" &&
      !selectedFile.name.toLowerCase().endsWith(".pdf")
    ) {
      toast.error("Please select a valid PDF file (.pdf).");
      return;
    }
    if (selectedFile.size > maxUploadBytes) {
      toast.error(
        `This PDF is ${formatBytes(selectedFile.size)}. Compress it to ${LIMITS.MAX_UPLOAD_MB} MB or less, then upload again.`,
        { duration: 7000 }
      );
      return;
    }

    setUploadProgress(5);
    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("language", language);
    if (uploadTitle.trim()) formData.append("title", uploadTitle.trim());

    await new Promise<void>((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/documents/upload");
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          setUploadProgress(Math.min(88, Math.round((e.loaded / e.total) * 85)));
        }
      };
      xhr.onload = () => {
        setUploadProgress(null);
        let json: { success?: boolean; error?: { message?: string }; data?: LibraryDocument } | null = null;
        try {
          json = JSON.parse(xhr.responseText);
        } catch {
          // ignore
        }
        if (xhr.status >= 200 && xhr.status < 300 && json?.success) {
          toast.success(`"${json.data?.title ?? selectedFile.name}" uploaded!`);
          setSelectedFile(null);
          setUploadTitle("");
          setUploadOpen(false);
          queryClient.invalidateQueries({ queryKey: ["documents"] });
        } else {
          toast.error(json?.error?.message ?? "PDF upload failed.");
        }
        resolve();
      };
      xhr.onerror = () => {
        setUploadProgress(null);
        toast.error("Network error during upload.");
        resolve();
      };
      xhr.send(formData);
    });
  };

  const renameMutation = useMutation({
    mutationFn: async ({ id, title }: { id: string; title: string }) => {
      const res = await fetch(`/api/documents/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      if (!res.ok) throw new Error("Could not rename document.");
    },
    onSuccess: () => {
      toast.success("Document renamed.");
      setRenameTarget(null);
      queryClient.invalidateQueries({ queryKey: ["documents"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Could not delete document.");
    },
    onSuccess: () => {
      toast.success("Document and Cloudinary assets deleted.");
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["documents"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const retryMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/documents/${id}/process`, { method: "POST" });
      if (!res.ok) throw new Error("Could not retry processing.");
    },
    onSuccess: () => {
      toast.success("Re-queued for Sarvam Document AI.");
      queryClient.invalidateQueries({ queryKey: ["documents"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header matching reference image */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-foreground">
            {t.library.title}
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            {t.library.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Select
            aria-label="Sort documents"
            value={sortBy}
            onChange={setSortBy}
            className="w-36"
            options={[
              { value: "newest", label: "Newest" },
              { value: "recent", label: "Recently Read" },
              { value: "title", label: "Title A–Z" },
              { value: "oldest", label: "Oldest" },
            ]}
          />
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-orange px-5 text-sm font-semibold text-white shadow-subtle transition-all hover:bg-orange-hover cursor-pointer"
          >
            {t.library.uploadPdf}
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Category / Status Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {FILTER_TABS.map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={cn(
                "rounded-full px-4 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                active
                  ? "bg-primary text-white shadow-subtle"
                  : "bg-surface border border-border text-muted hover:text-foreground"
              )}
            >
              {tab.id === "ALL"
                ? t.library.all
                : tab.id === "COMPLETED"
                  ? t.library.ready
                  : tab.id === "PROCESSING"
                    ? t.library.processing
                    : t.library.failed}
              {tab.id === "ALL" && data?.data.total !== undefined
                ? ` (${data.data.total})`
                : ""}
            </button>
          );
        })}
        {initialSearch && (
          <Badge variant="violet" className="ml-1">
            Search: {initialSearch}
          </Badge>
        )}
      </div>

      {isLoading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-52 w-full rounded-2xl" />
          ))}
        </div>
      )}

      {isError && (
        <ErrorState
          description={error instanceof Error ? error.message : "Could not load library."}
          onRetry={() => refetch()}
        />
      )}

      {!isLoading && !isError && documents.length === 0 && (
        <EmptyState
          icon={<FileText className="h-5 w-5" />}
          title={t.library.emptyTitle}
          description={t.library.emptyDesc}
          action={
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-orange px-5 text-sm font-semibold text-white shadow-subtle hover:bg-orange-hover cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              {t.library.uploadPdf}
            </button>
          }
        />
      )}

      {/* 4-column Card Grid matching reference image */}
      {!isLoading && !isError && documents.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {documents.map((doc, idx) => {
            const accent = CARD_ACCENTS[idx % CARD_ACCENTS.length];
            const Icon = accent.icon;
            const meta = DOCUMENT_STATUS_META[doc.status];
            const formattedDate = new Date(doc.createdAt).toLocaleDateString(
              "en-US",
              { month: "short", day: "numeric", year: "numeric" }
            );
            const isProcessing =
              doc.status === "QUEUED" || doc.status === "PROCESSING";

            return (
              <div
                key={doc.id}
                className="group relative flex flex-col justify-between rounded-2xl border border-border bg-surface p-4 shadow-subtle transition-all hover:border-primary/30 hover:shadow-card"
              >
                {/* Top Row: Bookmark indicator & menu */}
                <div>
                  <div
                    className={cn(
                      "relative flex h-24 items-center justify-center rounded-xl",
                      accent.bg
                    )}
                  >
                    <Icon className={cn("h-10 w-10", accent.color)} strokeWidth={1.8} />
                    <div className="absolute right-2 top-2 flex items-center gap-1">
                      {doc._count.bookmarks > 0 && (
                        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-surface/90 text-primary shadow-subtle">
                          <Bookmark className="h-3.5 w-3.5 fill-current" />
                        </span>
                      )}
                      <Dropdown
                        align="right"
                        trigger={
                          <button
                            type="button"
                            aria-label="More actions"
                            className="flex h-6 w-6 items-center justify-center rounded-lg bg-surface/90 text-muted hover:text-foreground cursor-pointer shadow-subtle"
                          >
                            <MoreHorizontal className="h-3.5 w-3.5" />
                          </button>
                        }
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setRenameTarget(doc);
                            setRenameValue(doc.title);
                          }}
                          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs text-foreground hover:bg-surface-muted cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5 text-muted" />
                          Rename
                        </button>
                        {(doc.status === "FAILED" || doc.status === "UPLOADED") && (
                          <button
                            type="button"
                            onClick={() => retryMutation.mutate(doc.id)}
                            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs text-foreground hover:bg-surface-muted cursor-pointer"
                          >
                            <RefreshCw className="h-3.5 w-3.5 text-muted" />
                            Retry Extraction
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(doc)}
                          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs text-error-foreground hover:bg-error/50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </Dropdown>
                    </div>
                  </div>

                  <Link
                    href={`/dashboard/reader/${doc.id}`}
                    className="mt-3 block truncate text-sm font-bold text-foreground group-hover:text-primary transition-colors"
                  >
                    {doc.title}
                  </Link>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {t.library.pages(doc.pageCount)} · {formattedDate}
                  </p>

                  {doc.status === "FAILED" && doc.processingError && (
                    <div className="mt-2 flex items-start gap-1 rounded-lg bg-error/70 px-2 py-1 text-[10px] text-error-foreground">
                      <AlertCircle className="h-3 w-3 shrink-0 mt-0.5" />
                      <span className="line-clamp-2">{doc.processingError}</span>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between pt-2 border-t border-border/70">
                  <Link
                    href={`/dashboard/reader/${doc.id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-orange hover:text-orange-hover"
                  >
                    {t.library.open}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Badge variant={meta.tone} className="text-[10px] px-2 py-0">
                    {isProcessing && (
                      <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" />
                    )}
                    {meta.label}
                  </Badge>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Upload Dialog */}
      <Dialog
        open={uploadOpen}
        onOpenChange={(open) => {
          if (uploadProgress !== null) return;
          setUploadOpen(open);
          if (!open) {
            setSelectedFile(null);
            setUploadTitle("");
          }
        }}
        title="Upload a PDF document"
        description={`Max ${LIMITS.MAX_UPLOAD_MB} MB · up to 100 pages. Stored privately in Cloudinary and extracted via Sarvam Document AI.`}
      >
        <div className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleSelectFile(f);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors",
              isFileTooLarge
                ? "border-orange bg-peach/50"
                : isDragging
                  ? "border-primary bg-primary-soft/50"
                  : "border-border-strong bg-background hover:border-primary/60"
            )}
          >
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
              <FileUp className="h-6 w-6" />
            </div>
            {selectedFile ? (
              <>
                <p className="text-sm font-semibold text-foreground">
                  {selectedFile.name}
                </p>
                <p
                  className={cn(
                    "mt-1 text-xs",
                    isFileTooLarge ? "font-semibold text-orange" : "text-muted"
                  )}
                >
                  {formatBytes(selectedFile.size)} ·{" "}
                  {isFileTooLarge
                    ? `Exceeds ${LIMITS.MAX_UPLOAD_MB} MB limit`
                    : "Click to change file"}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-semibold text-foreground">
                  Drag and drop your PDF here
                </p>
                <p className="mt-1 text-xs text-muted">
                  Supported size: up to {LIMITS.MAX_UPLOAD_MB} MB
                </p>
              </>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleSelectFile(f);
                e.target.value = "";
              }}
            />
          </div>

          {isFileTooLarge && selectedFile && (
            <div className="rounded-2xl border border-orange/35 bg-peach/70 p-4 space-y-2.5 text-xs">
              <div className="flex items-start gap-2 text-foreground">
                <AlertCircle className="h-4 w-4 shrink-0 text-orange mt-0.5" />
                <div>
                  <p className="font-bold">
                    File too large ({formatBytes(selectedFile.size)})
                  </p>
                  <p className="mt-0.5 leading-relaxed text-foreground/85">
                    Please compress this PDF to under{" "}
                    <strong>{LIMITS.MAX_UPLOAD_MB} MB</strong> (recommended range:{" "}
                    <strong>1 MB – {LIMITS.MAX_UPLOAD_MB} MB</strong>), then
                    upload it again.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pl-6">
                <span className="text-[11px] font-semibold text-muted">
                  Free compressors:
                </span>
                {PDF_COMPRESS_TOOLS.map((tool) => (
                  <a
                    key={tool.name}
                    href={tool.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-orange/30 bg-surface px-2.5 py-1 text-[11px] font-semibold text-orange hover:bg-orange hover:text-white transition-colors"
                  >
                    {tool.name}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ))}
              </div>
            </div>
          )}

          <Input
            value={uploadTitle}
            onChange={(e) => setUploadTitle(e.target.value)}
            placeholder="Custom title (optional)"
            disabled={uploadProgress !== null}
          />

          {uploadProgress !== null && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-muted">
                <span>Uploading to Cloudinary &amp; queueing AI…</span>
                <span>{uploadProgress}%</span>
              </div>
              <Progress value={uploadProgress} />
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              disabled={uploadProgress !== null}
              onClick={() => setUploadOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="orange"
              disabled={!selectedFile || isFileTooLarge || uploadProgress !== null}
              isLoading={uploadProgress !== null}
              onClick={handleUploadSubmit}
            >
              Upload &amp; Process
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(renameTarget)}
        onOpenChange={(open) => !open && setRenameTarget(null)}
        title="Rename document"
      >
        <div className="space-y-4">
          <Input value={renameValue} onChange={(e) => setRenameValue(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button
              disabled={!renameValue.trim()}
              isLoading={renameMutation.isPending}
              onClick={() =>
                renameTarget &&
                renameMutation.mutate({
                  id: renameTarget.id,
                  title: renameValue.trim(),
                })
              }
            >
              Save
            </Button>
          </div>
        </div>
      </Dialog>

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete document?"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.title}", extracted pages, chats, bookmarks, and Cloudinary assets?`
            : ""
        }
        confirmLabel="Delete permanently"
        destructive
        isLoading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
      />
    </div>
  );
}

export default function LibraryPage() {
  return (
    <React.Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
      <LibraryContent />
    </React.Suspense>
  );
}
