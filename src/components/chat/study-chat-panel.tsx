"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark,
  Check,
  Copy,
  FileText,
  Headphones,
  History,
  MessageSquarePlus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dropdown } from "@/components/ui/dropdown";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { AudioPlayer } from "@/components/audio/audio-player";
import { VisualEvidencePreview } from "@/components/chat/visual-evidence-preview";
import { useAppLanguage } from "@/components/providers";
import { cn } from "@/lib/utils/cn";
import type { SourceCitation } from "@/types";

export interface ChatMessageItem {
  id: string;
  role: "USER" | "ASSISTANT" | "SYSTEM";
  content: string;
  sources: SourceCitation[] | null;
  isSaved: boolean;
  modelUsed: string | null;
  createdAt: string;
}

interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
  _count: { messages: number };
}

interface StudyChatPanelProps {
  currentPage?: number;
  documentId: string;
  documentIds?: string[];
  disabled?: boolean;
  disabledReason?: string;
  onCitationClick?: (citation: SourceCitation) => void;
  onSourcesChange?: (sources: SourceCitation[], mode: "vector" | "fts" | "hybrid" | null) => void;
  className?: string;
}

export function StudyChatPanel({
  currentPage,
  documentId,
  documentIds,
  disabled = false,
  disabledReason,
  onCitationClick,
  onSourcesChange,
  className,
}: StudyChatPanelProps) {
  const { language, t } = useAppLanguage();
  const queryClient = useQueryClient();

  const [activeConversationId, setActiveConversationId] = React.useState<string | null>(null);
  const [messages, setMessages] = React.useState<ChatMessageItem[]>([]);
  const [input, setInput] = React.useState("");
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = React.useState(false);
  const [audioByMessage, setAudioByMessage] = React.useState<
    Record<string, { id: string; durationSeconds: number; inlineAudioUrl?: string | null }>
  >({});
  const [ttsLoadingId, setTtsLoadingId] = React.useState<string | null>(null);
  const [lastMode, setLastMode] = React.useState<"vector" | "fts" | "hybrid" | null>(null);
  const bottomRef = React.useRef<HTMLDivElement>(null);
  const tempSeqRef = React.useRef(0);

  // List previous conversations for this document
  const { data: convListRes } = useQuery<{
    success: true;
    data: ConversationSummary[];
  }>({
    queryKey: ["conversations", documentId],
    enabled: Boolean(documentId),
    queryFn: async () => {
      const res = await fetch(
        `/api/conversations?documentId=${encodeURIComponent(documentId)}`
      );
      if (!res.ok) throw new Error("Failed to load conversation history.");
      return res.json();
    },
  });

  const conversations = convListRes?.data ?? [];
  const { data: visualProgress } = useQuery<{ data: { total: number; completed: number; failed: number; available: boolean; legacyElements?: number } }>({
    queryKey: ["visual-progress", documentId],
    enabled: Boolean(documentId) && !disabled,
    queryFn: async () => {
      const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}/visuals`);
      if (!response.ok) throw new Error("Could not load visual processing status.");
      return response.json();
    },
    refetchInterval: (query) => {
      const progress = query.state.data?.data;
      return progress?.available && progress.completed + progress.failed < progress.total ? 7000 : false;
    },
  });

  const loadConversation = async (conversationId: string) => {
    try {
      const res = await fetch(`/api/conversations/${conversationId}`);
      if (!res.ok) throw new Error("Could not load conversation.");
      const json = (await res.json()) as {
        data: { id: string; messages: ChatMessageItem[] };
      };
      setActiveConversationId(json.data.id);
      setMessages(json.data.messages);
      const lastAssistantWithSources = [...json.data.messages]
        .reverse()
        .find((m) => m.role === "ASSISTANT" && m.sources?.length);
      onSourcesChange?.(lastAssistantWithSources?.sources ?? [], null);
    } catch {
      toast.error("Failed to open conversation.");
    }
  };

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const askMutation = useMutation({
    mutationFn: async (question: string) => {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          ...(documentIds?.length ? { documentIds } : {}),
          ...(activeConversationId ? { conversationId: activeConversationId } : {}),
          question,
          language,
          ...(currentPage ? { currentPage } : {}),
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: { message?: string };
        data?: {
          conversationId: string;
          retrievalMode: "vector" | "fts" | "hybrid";
          message: ChatMessageItem;
          sources: SourceCitation[];
        };
      } | null;
      if (!res.ok || !json?.success || !json.data) {
        throw new Error(
          json?.error?.message ?? "Failed to generate grounded answer."
        );
      }
      return json.data;
    },
    onSuccess: (data) => {
      setActiveConversationId(data.conversationId);
      setLastMode(data.retrievalMode);
      setMessages((prev) => [...prev, data.message]);
      onSourcesChange?.(data.sources, data.retrievalMode);
      queryClient.invalidateQueries({ queryKey: ["conversations", documentId] });
    },
    onError: (err: Error) => {
      setMessages((prev) => prev.filter((m) => !m.id.startsWith("tmp-")));
      toast.error(err.message);
    },
  });

  const handleSend = (rawQuestion?: string) => {
    const q = (rawQuestion ?? input).trim();
    if (!q || disabled || askMutation.isPending) return;

    tempSeqRef.current += 1;
    const optimisticUser: ChatMessageItem = {
      id: `tmp-${tempSeqRef.current}`,
      role: "USER",
      content: q,
      sources: null,
      isSaved: false,
      modelUsed: null,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setInput("");
    askMutation.mutate(q);
  };

  const handleRegenerate = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === "USER");
    if (!lastUser || askMutation.isPending) return;
    handleSend(lastUser.content);
  };

  const handleCopy = async (id: string, content: string) => {
    await navigator.clipboard.writeText(content).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleListen = async (msg: ChatMessageItem) => {
    if (msg.id.startsWith("tmp-") || ttsLoadingId) return;
    const key = `${msg.id}:${language}`;
    if (audioByMessage[key]) return;
    setTtsLoadingId(msg.id);
    try {
      const res = await fetch("/api/audio/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceType: "CHAT_MESSAGE",
          messageId: msg.id,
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
      setAudioByMessage((prev) => ({
        ...prev,
        [key]: {
          ...json.data!.audio,
          inlineAudioUrl: json.data!.inlineAudioUrl ?? null,
        },
      }));
      toast.success(json.data.cached ? "Loaded cached audio." : "Audio ready!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Audio error.");
    } finally {
      setTtsLoadingId(null);
    }
  };

  const toggleSaveMutation = useMutation({
    mutationFn: async ({ id, next }: { id: string; next: boolean }) => {
      const res = await fetch(`/api/messages/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isSaved: next }),
      });
      if (!res.ok) throw new Error("Could not update saved state.");
      return { id, next };
    },
    onSuccess: ({ id, next }) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, isSaved: next } : m))
      );
      toast.success(next ? "Answer saved." : "Removed from saved answers.");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const clearMutation = useMutation({
    mutationFn: async () => {
      if (!activeConversationId) return;
      const res = await fetch(`/api/conversations/${activeConversationId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Could not clear conversation.");
    },
    onSuccess: () => {
      setActiveConversationId(null);
      setMessages([]);
      setLastMode(null);
      onSourcesChange?.([], null);
      setConfirmClearOpen(false);
      queryClient.invalidateQueries({ queryKey: ["conversations", documentId] });
      toast.success("Conversation cleared.");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const startNewConversation = () => {
    setActiveConversationId(null);
    setMessages([]);
    setLastMode(null);
    onSourcesChange?.([], null);
  };

  return (
    <div
      className={cn(
        "flex h-full min-h-0 flex-col rounded-2xl border border-border bg-surface shadow-subtle overflow-hidden",
        className
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="h-4 w-4 shrink-0 text-primary" />
          <span className="truncate text-xs font-semibold text-foreground">
            {t.chat.title}
          </span>
          {lastMode && (
            <Badge variant={lastMode === "hybrid" ? "success" : "violet"} className="text-[10px] px-2 py-0">
              {lastMode.toUpperCase()}
            </Badge>
          )}
          {visualProgress?.data.available && visualProgress.data.total > 0 && visualProgress.data.completed + visualProgress.data.failed < visualProgress.data.total && (
            <Badge variant="violet" className="text-[10px] px-2 py-0">Visuals {visualProgress.data.completed}/{visualProgress.data.total}</Badge>
          )}
          {visualProgress?.data.failed ? (
            <button type="button" className="text-[10px] text-primary hover:underline" onClick={async () => {
              const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}/visuals`, {
                method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ retry: true }),
              });
              if (response.ok) queryClient.invalidateQueries({ queryKey: ["visual-progress", documentId] });
              else toast.error("Could not retry visual processing.");
            }}>Retry visuals</button>
          ) : null}
          {visualProgress?.data.available && Boolean(visualProgress.data.legacyElements) && (
            <button type="button" className="text-[10px] text-primary hover:underline" onClick={async () => {
              const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}/visuals`, {
                method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reprocess: true }),
              });
              if (response.ok) { toast.success(language === "bn-IN" ? "ছবি পুনরায় বিশ্লেষণ শুরু হয়েছে।" : language === "hi-IN" ? "चित्रों का दोबारा विश्लेषण शुरू हुआ।" : "Visual evidence refresh queued."); queryClient.invalidateQueries({ queryKey: ["visual-progress", documentId] }); }
              else toast.error("Could not refresh visual evidence.");
            }}>{language === "bn-IN" ? "ছবি আবার বিশ্লেষণ" : language === "hi-IN" ? "चित्र दोबारा जाँचें" : "Refresh visual evidence"}</button>
          )}
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="New conversation"
            title="New conversation"
            onClick={startNewConversation}
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
          </Button>

          <Dropdown
            align="right"
            trigger={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Conversation history"
                title="History"
              >
                <History className="h-3.5 w-3.5" />
              </Button>
            }
          >
            <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted border-b border-border">
              {t.chat.history}
            </div>
            {conversations.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-muted">
                {t.chat.noHistory}
              </div>
            ) : (
              <div className="max-h-56 overflow-y-auto py-1">
                {conversations.map((conv) => (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => loadConversation(conv.id)}
                    className={cn(
                      "flex w-full flex-col rounded-xl px-3 py-2 text-left text-xs hover:bg-surface-muted cursor-pointer",
                      conv.id === activeConversationId && "bg-primary-soft text-primary"
                    )}
                  >
                    <span className="truncate font-medium">{conv.title}</span>
                    <span className="text-[10px] text-muted">
                      {t.chat.messageCount(conv._count.messages)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Dropdown>

          {activeConversationId && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Clear conversation"
              title="Clear conversation"
              onClick={() => setConfirmClearOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5 text-muted hover:text-error-foreground" />
            </Button>
          )}
        </div>
      </div>

      {/* Message List */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
        {disabled ? (
          <div className="flex h-full flex-col items-center justify-center text-center px-4">
            <p className="text-sm font-medium text-foreground">
              {t.chat.unavailableTitle}
            </p>
            <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-muted">
              {disabledReason ?? t.chat.unavailableDesc}
            </p>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center px-2">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-primary-soft text-primary">
              <Sparkles className="h-5 w-5" />
            </div>
            <p className="text-sm font-semibold text-foreground">
              {t.chat.askGrounded}
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">
              {t.chat.groundedDesc}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-1.5">
              {t.chat.suggestedPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => handleSend(prompt)}
                  className="rounded-xl border border-border bg-background px-2.5 py-1.5 text-[11px] font-medium text-muted hover:border-primary/40 hover:text-primary transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isUser = msg.role === "USER";
            const isLastAssistant =
              !isUser && idx === messages.length - 1;
            const sources = Array.isArray(msg.sources) ? msg.sources : [];

            return (
              <div
                key={msg.id}
                className={cn("flex flex-col gap-1.5", isUser ? "items-end" : "items-start")}
              >
                <div
                  className={cn(
                    "max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap",
                    isUser
                      ? "rounded-tr-sm bg-primary text-white shadow-subtle"
                      : "rounded-tl-sm border border-border bg-background text-foreground"
                  )}
                >
                  {msg.content}
                </div>

                {!isUser && (
                  <>
                  {sources.filter((source) => source.visualElementId).map((source) => (
                    <div key={source.visualElementId} className="w-full max-w-[95%] rounded-2xl border border-border bg-surface p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-foreground">
                        <span>{source.visualType} · Page {source.pageNumber}</span>
                        {onCitationClick ? <button type="button" onClick={() => onCitationClick(source)} className="text-primary hover:underline">Open in PDF</button>
                          : <a href={`/dashboard/reader/${encodeURIComponent(source.documentId)}?page=${source.pageNumber}`} className="text-primary hover:underline">Open in PDF</a>}
                      </div>
                      <VisualEvidencePreview citation={source} />
                      <p className="text-xs leading-relaxed text-muted">{source.excerpt}</p>
                      {source.visualEvidence && (
                        <div className="space-y-1 text-[11px] leading-relaxed text-muted">
                          <p><strong>{language === "bn-IN" ? "দৃশ্যমান তথ্য" : language === "hi-IN" ? "दृश्य तथ्य" : "Visual observations"}:</strong> {[...source.visualEvidence.objects, ...source.visualEvidence.visibleLabels].slice(0, 6).join("; ")}</p>
                          {source.visualEvidence.uncertainties.length > 0 && <p><strong>{language === "bn-IN" ? "অনিশ্চয়তা" : language === "hi-IN" ? "अनिश्चितता" : "Uncertainty"}:</strong> {source.visualEvidence.uncertainties.join("; ")}</p>}
                        </div>
                      )}
                    </div>
                  ))}
                  <div className="flex flex-wrap items-center gap-1.5 max-w-[95%]">
                    {sources.map((src) => (
                      <button
                        key={src.chunkId}
                        type="button"
                        onClick={() => onCitationClick?.(src)}
                        className="inline-flex items-center gap-1 rounded-lg bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-primary hover:bg-[#e5e0ff] transition-colors cursor-pointer"
                      >
                        <FileText className="h-3 w-3" />
                        {t.chat.pageLabel(src.pageNumber)}
                      </button>
                    ))}

                    <div className="flex items-center gap-0.5 ml-1">
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.content)}
                        aria-label="Copy answer"
                        className="rounded-lg p-1 text-muted hover:bg-surface-muted hover:text-foreground cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <Check className="h-3 w-3 text-success-foreground" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                      {!msg.id.startsWith("tmp-") && (
                        <button
                          type="button"
                          onClick={() => handleListen(msg)}
                          disabled={ttsLoadingId === msg.id}
                          aria-label="Listen to answer"
                          title="Listen with Bulbul TTS"
                          className="rounded-lg p-1 text-muted hover:bg-peach hover:text-[#b85823] disabled:opacity-50 cursor-pointer"
                        >
                          <Headphones className="h-3 w-3" />
                        </button>
                      )}
                      {!msg.id.startsWith("tmp-") && (
                        <button
                          type="button"
                          onClick={() =>
                            toggleSaveMutation.mutate({
                              id: msg.id,
                              next: !msg.isSaved,
                            })
                          }
                          aria-label={msg.isSaved ? "Unsave answer" : "Save answer"}
                          className={cn(
                            "rounded-lg p-1 hover:bg-surface-muted cursor-pointer",
                            msg.isSaved ? "text-primary" : "text-muted hover:text-foreground"
                          )}
                        >
                          <Bookmark
                            className={cn("h-3 w-3", msg.isSaved && "fill-current")}
                          />
                        </button>
                      )}
                      {isLastAssistant && (
                        <button
                          type="button"
                          onClick={handleRegenerate}
                          aria-label="Regenerate answer"
                          disabled={askMutation.isPending}
                          className="rounded-lg p-1 text-muted hover:bg-surface-muted hover:text-foreground disabled:opacity-40 cursor-pointer"
                        >
                          <RefreshCw className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  </>
                )}

                {!isUser && audioByMessage[`${msg.id}:${language}`] && (
                  <div className="w-full max-w-[92%]">
                    <AudioPlayer
                      compact
                      autoPlay
                      src={
                        audioByMessage[`${msg.id}:${language}`].inlineAudioUrl ??
                        `/api/audio/${audioByMessage[`${msg.id}:${language}`].id}/file`
                      }
                      downloadUrl={
                        audioByMessage[`${msg.id}:${language}`].inlineAudioUrl ??
                        `/api/audio/${audioByMessage[`${msg.id}:${language}`].id}/file?mode=download`
                      }
                      initialDuration={audioByMessage[`${msg.id}:${language}`].durationSeconds}
                    />
                  </div>
                )}
              </div>
            );
          })
        )}

        {askMutation.isPending && (
          <div className="flex items-center gap-2 rounded-2xl border border-border bg-background px-3.5 py-2.5 text-xs text-muted w-fit">
            <span className="h-3.5 w-3.5 rounded-full border-2 border-primary-soft border-t-primary animate-spin" />
            {t.chat.thinking}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t border-border p-3 bg-surface">
        <div className="flex items-end gap-2 rounded-xl border border-border bg-background p-2 focus-within:border-primary">
          <textarea
            rows={2}
            disabled={disabled || askMutation.isPending}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder={
              disabled
                ? t.chat.docNotReadyPlaceholder
                : t.chat.inputPlaceholder
            }
            className="flex-1 resize-none bg-transparent px-1.5 py-0.5 text-xs sm:text-sm text-foreground placeholder:text-muted focus:outline-none disabled:opacity-50"
          />
          <Button
            size="icon-sm"
            disabled={disabled || !input.trim() || askMutation.isPending}
            onClick={() => handleSend()}
            aria-label="Send question"
          >
            <Send className="h-3.5 w-3.5" />
          </Button>
        </div>
        <div className="mt-1.5 flex items-center justify-between px-1 text-[10px] text-muted">
          <span>{t.chat.languageLabel(language)}</span>
          <span>Sarvam 105B · Grounded RAG</span>
        </div>
      </div>

      <ConfirmationDialog
        open={confirmClearOpen}
        onOpenChange={setConfirmClearOpen}
        title="Clear this conversation?"
        description="All messages in this chat thread will be permanently deleted."
        confirmLabel="Clear chat"
        destructive
        isLoading={clearMutation.isPending}
        onConfirm={() => clearMutation.mutate()}
      />
    </div>
  );
}
