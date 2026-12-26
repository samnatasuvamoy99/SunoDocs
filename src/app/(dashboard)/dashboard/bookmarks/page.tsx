"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Bookmark, BookOpen, Library } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { formatRelativeDate } from "@/lib/utils/format";

interface BookmarkItem {
  id: string;
  documentId: string;
  pageNumber: number;
  label: string | null;
  note: string | null;
  createdAt: string;
  document: {
    id: string;
    title: string;
    pageCount: number;
  };
}

export default function BookmarksPage() {
  const { data, isLoading, isError, refetch } = useQuery<{
    success: true;
    data: BookmarkItem[];
  }>({
    queryKey: ["bookmarks"],
    queryFn: async () => {
      const res = await fetch("/api/bookmarks");
      if (!res.ok) throw new Error("Failed to load bookmarks.");
      return res.json();
    },
  });

  const items = data?.data ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Bookmarks
        </h1>
        <p className="mt-1 text-sm text-muted">
          Revisit saved PDF pages, key excerpts, and personal study notes
          across your library.
        </p>
      </div>

      {isLoading && (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      )}

      {isError && (
        <ErrorState
          description="Could not fetch bookmarks."
          onRetry={() => refetch()}
        />
      )}

      {!isLoading && !isError && items.length === 0 && (
        <EmptyState
          icon={<Bookmark className="h-5 w-5" />}
          title="No bookmarks saved yet"
          description="While reading a PDF in SunoDocs, click the bookmark icon in the toolbar to save important pages here."
          action={
            <Link href="/dashboard/library">
              <Button variant="secondary">
                <Library className="h-4 w-4" />
                Browse Library
              </Button>
            </Link>
          }
        />
      )}

      {!isLoading && !isError && items.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {items.map((bm) => (
            <Card key={bm.id} className="flex items-center justify-between gap-4 p-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Bookmark className="h-4 w-4 shrink-0 fill-primary text-primary" />
                  <span className="truncate">{bm.document.title}</span>
                </div>
                <p className="mt-1 text-xs text-muted">
                  Page {bm.pageNumber} of {bm.document.pageCount} ·{" "}
                  {formatRelativeDate(bm.createdAt)}
                </p>
              </div>
              <Link href={`/dashboard/reader/${bm.documentId}`}>
                <Button variant="secondary" size="sm">
                  <BookOpen className="h-3.5 w-3.5" />
                  Open
                </Button>
              </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
