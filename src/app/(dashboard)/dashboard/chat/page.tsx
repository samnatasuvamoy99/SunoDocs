"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { FileText, Sparkles, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingState } from "@/components/ui/loading-state";
import { StudyChatPanel } from "@/components/chat/study-chat-panel";
import { useAppLanguage } from "@/components/providers";
import type { DocumentStatus, SourceCitation } from "@/types";

interface ReadyDoc {
  id: string;
  title: string;
  pageCount: number;
  status: DocumentStatus;
}

export default function AiStudyPage() {
  const { t } = useAppLanguage();
  const [selectedDocId, setSelectedDocId] = React.useState("");
  const [sources, setSources] = React.useState<SourceCitation[]>([]);

  const { data, isLoading } = useQuery<{
    success: true;
    data: { items: ReadyDoc[] };
  }>({
    queryKey: ["documents-ready-chat"],
    queryFn: async () => {
      const res = await fetch("/api/documents?status=COMPLETED&limit=50");
      if (!res.ok) throw new Error("Failed to load ready documents.");
      return res.json();
    },
  });

  const readyDocs = React.useMemo(() => data?.data.items ?? [], [data]);

  const effectiveDocId =
    selectedDocId && readyDocs.some((d) => d.id === selectedDocId)
      ? selectedDocId
      : readyDocs[0]?.id ?? "";

  return (
    <div className="mx-auto flex h-[calc(100dvh-11.5rem)] min-h-[460px] max-w-6xl flex-col gap-4 lg:h-[calc(100vh-7.5rem)] lg:min-h-[580px]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Badge variant="violet" className="mb-1.5">
            Sarvam 105B · Hybrid RAG
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {t.nav.aiChat}
          </h1>
        </div>

        {readyDocs.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
            <Select
              aria-label="Select document to study"
              value={effectiveDocId}
              onChange={(id) => {
                setSelectedDocId(id);
                setSources([]);
              }}
              className="min-w-0 flex-1 sm:w-72 sm:flex-none"
              options={readyDocs.map((d) => ({
                value: d.id,
                label: `${d.title} (${d.pageCount}p)`,
              }))}
            />
            {effectiveDocId && (
              <Link href={`/dashboard/reader/${effectiveDocId}`} className="shrink-0">
                <Button variant="secondary" size="md">
                  {t.chat.openReader}
                </Button>
              </Link>
            )}
          </div>
        )}
      </div>

      {isLoading ? (
        <LoadingState label="Loading your indexed documents..." />
      ) : readyDocs.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-5 w-5" />}
          title={t.chat.emptyDocsTitle}
          description={t.chat.emptyDocsDesc}
          action={
            <Link href="/dashboard/library">
              <Button>
                <Upload className="h-4 w-4" />
                {t.chat.uploadPdf}
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-12">
          <div className="min-h-0 lg:col-span-8">
            <StudyChatPanel
              key={effectiveDocId}
              documentId={effectiveDocId}
              onSourcesChange={(nextSources) => setSources(nextSources)}
            />
          </div>

          <aside className="hidden lg:flex min-h-0 flex-col rounded-2xl border border-border bg-surface shadow-subtle lg:col-span-4 overflow-hidden">
            <div className="border-b border-border px-4 py-3 text-xs font-semibold text-foreground">
              {t.chat.retrievedCitations(sources.length)}
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {sources.length === 0 ? (
                <p className="text-xs leading-relaxed text-muted">
                  {t.chat.citationsHint}
                </p>
              ) : (
                sources.map((src) => (
                  <Link
                    key={src.chunkId}
                    href={`/dashboard/reader/${src.documentId}`}
                    className="block rounded-xl border border-border bg-background p-3 hover:border-primary/40 transition-colors"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-primary">
                      <span className="inline-flex items-center gap-1">
                        <FileText className="h-3.5 w-3.5" />
                        {t.chat.pageLabel(src.pageNumber)}
                      </span>
                      <span className="text-[10px] font-normal text-muted">
                        {t.chat.jumpToReader}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-foreground/90">
                      {src.excerpt}
                    </p>
                  </Link>
                ))
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
